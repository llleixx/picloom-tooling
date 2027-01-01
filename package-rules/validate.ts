import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { assetPath, isValidPackageId, isValidVersion } from "./identity";
import {
  assertPackageLocalization,
  assertSchemaFieldMessages,
  isCanonicalLocale,
} from "./package-localization";
import {
  DeclarationError,
  assertParamsSchema,
  assertSchema,
  cloneJson,
  initialConfig,
  pointer,
  schemaEntries,
  schemaOrEmpty,
  type Config,
  type ConfigSchema,
  type FieldSchema,
  type ParamsSchema,
  type Schema,
} from "./schema";
import type {
  ManualProcessing,
  PluginKind,
  PluginManifest,
  Stage,
  StageManifest,
  ThemeManifest,
  ThemePage,
} from "./manifests";

export interface ValidationIssue {
  instancePath: string;
  keyword: string;
  params: Record<string, any>;
  message?: string;
}

export interface SchemaValidator {
  (value: unknown): boolean;
  errors?: ValidationIssue[] | null;
}

const ajv = new Ajv2020({
  allErrors: true,
  strict: false,
  strictNumbers: true,
  useDefaults: false,
  coerceTypes: false,
  removeAdditional: false,
  ownProperties: true,
});
addFormats(ajv);
ajv.addFormat("bcp47-locale", {
  type: "string",
  validate: (value: string) => isCanonicalLocale(value),
});

function decimalParts(value: number): [bigint, number] {
  const [coefficient, exponent = "0"] = value.toString().split("e");
  return [
    BigInt(coefficient!.replace(".", "")),
    Number(exponent) - (coefficient!.split(".")[1]?.length ?? 0),
  ];
}

ajv.removeKeyword("multipleOf");
ajv.addKeyword({
  keyword: "multipleOf",
  type: "number",
  schemaType: "number",
  validate: (step: number, value: number) => {
    if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0)
      return false;
    const [dividend, valueExponent] = decimalParts(value);
    const [divisor, stepExponent] = decimalParts(step);
    const exponent = valueExponent - stepExponent;
    return exponent >= 0
      ? (dividend * 10n ** BigInt(exponent)) % divisor === 0n
      : dividend % (divisor * 10n ** BigInt(-exponent)) === 0n;
  },
});

for (const keyword of ["x-sensitive", "x-immutable", "x-localized"])
  ajv.addKeyword({ keyword, schemaType: "boolean", valid: true });
ajv.addKeyword({ keyword: "x-ui", schemaType: "object", valid: true });

export function schemaErrors(
  errors: readonly ValidationIssue[] | null | undefined,
): Array<{ path: string; message: string }> {
  return (errors ?? []).map((e) => ({
    path:
      e.instancePath +
      (e.keyword === "required"
        ? "/" + pointer(e.params.missingProperty)
        : e.keyword === "additionalProperties"
          ? "/" + pointer(e.params.additionalProperty)
          : e.keyword === "propertyNames"
            ? "/" + pointer(e.params.propertyName)
            : ""),
    message: e.message ?? "Invalid field",
  }));
}

/**
 * Transform static schema nodes into runtime Ajv schemas:
 * - Adds safe integer bounds on `integer`
 * - Enforces closed objects (`additionalProperties: false`)
 * - Expands `x-localized: true` theme strings into `{ [locale]: string }` dictionaries in a single pass
 */
export function valueSchema(
  schema: Schema,
  mode: "complete" | "default" = "complete",
  scenario: "plugin" | "theme" | "params" = "plugin",
  isRequired = false,
  structure: Schema = schema,
): Schema {
  if (scenario === "theme" && structure["x-localized"] === true) {
    const stringRule: Schema = {
      type: schema.type ?? "string",
      maxLength: schema.maxLength ?? structure.maxLength ?? 10000,
    };
    for (const key of [
      "minLength",
      "pattern",
      "format",
      "enum",
      "const",
      "allOf",
      "anyOf",
      "oneOf",
      "not",
      "if",
      "then",
      "else",
    ] as const) {
      if (schema[key] !== undefined) (stringRule as any)[key] = schema[key];
    }
    return {
      type: "object",
      propertyNames: { format: "bcp47-locale" },
      ...(mode === "complete" && isRequired ? { minProperties: 1 } : {}),
      additionalProperties: stringRule as any,
    } as Schema;
  }

  const result: Schema = { ...schema };
  if (mode === "default" && ["object", "array"].includes(String(schema.type))) {
    for (const key of [
      "required",
      "if",
      "then",
      "else",
      "allOf",
      "anyOf",
      "oneOf",
      "not",
    ] as const)
      delete result[key];
  }
  if (schema === structure && schema.type === "string" && scenario === "theme")
    result.maxLength ??= 10000;
  if (schema === structure && schema.type === "integer") {
    result.minimum = Math.max(
      Number(schema.minimum ?? -Number.MAX_SAFE_INTEGER),
      -Number.MAX_SAFE_INTEGER,
    );
    result.maximum = Math.min(
      Number(schema.maximum ?? Number.MAX_SAFE_INTEGER),
      Number.MAX_SAFE_INTEGER,
    );
  }
  if (schema === structure && schema.type === "object") {
    result.additionalProperties ??= false;
  }
  if (schema.properties || result.required) {
    const required = new Set(result.required);
    const properties = { ...schema.properties };
    if (scenario === "theme" && schema.additionalProperties !== false) {
      for (const key of required) {
        if (
          !Object.hasOwn(properties, key) &&
          structure.properties?.[key]?.["x-localized"]
        )
          properties[key] = {};
      }
    }
    result.properties = Object.fromEntries(
      Object.entries(properties).map(([key, child]) => [
        key,
        valueSchema(
          child,
          mode,
          scenario,
          required.has(key),
          structure.properties?.[key],
        ),
      ]),
    );
  }
  if (schema.items) {
    result.items = valueSchema(
      schema.items,
      mode,
      scenario,
      false,
      structure.items,
    );
  }
  if (scenario === "theme") {
    const transform = (branch: Schema) =>
      valueSchema(branch, mode, scenario, false, structure);
    for (const key of ["if", "then", "else", "not"] as const) {
      if (result[key]) result[key] = transform(result[key]);
    }
    for (const key of ["allOf", "anyOf", "oneOf"] as const) {
      if (result[key]) result[key] = result[key].map(transform);
    }
  }
  return result;
}

const validatorCache = new WeakMap<Schema, Map<string, SchemaValidator>>();

export function compileSchema(
  schema: Schema,
  scenario: "plugin" | "theme" | "params" = "plugin",
  mode: "complete" | "default" = "complete",
): SchemaValidator {
  let byMode = validatorCache.get(schema);
  if (!byMode) {
    byMode = new Map();
    validatorCache.set(schema, byMode);
  }
  const cacheKey = `${scenario}:${mode}`;
  let validate = byMode.get(cacheKey);
  if (!validate) {
    const rule = valueSchema(schema, mode, scenario, false);
    validate = ajv.compile(rule) as unknown as SchemaValidator;
    ajv.removeSchema(rule);
    byMode.set(cacheKey, validate);
  }
  return validate;
}

export function assertDeclaration(
  schema: Schema,
  path: string,
  scenario: "plugin" | "theme" | "params" = "plugin",
): void {
  const transformed = valueSchema(schema, "complete", scenario, false);
  if (!ajv.validateSchema(transformed)) {
    const issue = ajv.errors?.[0];
    throw new DeclarationError(
      `${path}${issue?.instancePath ?? ""}: Invalid ${issue?.keyword ?? "schema"} declaration`,
    );
  }
  try {
    compileSchema(schema, scenario, "complete");
  } catch {
    throw new DeclarationError(
      `${path}: Schema constraints cannot be compiled`,
    );
  }
  for (const entry of schemaEntries(schema, false)) {
    const node = entry.node;
    const check = (value: unknown, rule: Schema, label: string) => {
      const fn = ajv.compile(rule);
      ajv.removeSchema(rule);
      if (!fn(value))
        throw new DeclarationError(
          `${path}${entry.path}: ${label} does not satisfy field constraints`,
        );
    };
    if (node.default !== undefined) {
      check(
        node.default,
        valueSchema(node, "default", scenario, false),
        "Default",
      );
    }
    if (Array.isArray(node.enum)) {
      const base = { ...node };
      delete base.enum;
      delete base["x-localized"];
      const itemRule = valueSchema(base, "complete", scenario, false);
      for (const option of node.enum) {
        check(option, itemRule, "Enum option");
      }
    }
  }
}

export function validConfigPointer(path: unknown): path is string {
  return (
    typeof path === "string" &&
    /^\/(?:[^~/]|~[01])+(?:\/(?:[^~/]|~[01])+)*$/.test(path) &&
    !path
      .split("/")
      .slice(1)
      .some((k) =>
        ["__proto__", "prototype", "constructor"].includes(
          k.replace(/~1/g, "/").replace(/~0/g, "~"),
        ),
      )
  );
}

export function assertLocalDirectory(
  configPath: unknown,
  configSchema: Schema,
): { configPath: string } {
  if (!validConfigPointer(configPath))
    throw new DeclarationError("/localDirectory: Invalid configPath pointer");
  let schema: Schema = configSchema;
  for (const key of configPath.slice(1).split("/")) {
    if (schema["x-sensitive"])
      throw new DeclarationError(
        "/localDirectory: Local directory must be public configuration",
      );
    const next =
      schema.properties?.[key.replace(/~1/g, "/").replace(/~0/g, "~")];
    if (!next)
      throw new DeclarationError(
        "/localDirectory: Unknown local directory field",
      );
    schema = next;
  }
  if (
    schema.type !== "string" ||
    schema["x-sensitive"] ||
    schema["x-immutable"] !== true
  )
    throw new DeclarationError(
      "/localDirectory: Local directory must be an immutable, non-sensitive string",
    );
  return { configPath };
}

function assertMaxFileBytes(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0)
    throw new DeclarationError("/maxFileBytes: Expected positive safe integer");
  return value;
}

function assertPlainRecord(v: unknown, label: string): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v))
    throw new DeclarationError(`/: Expected ${label} object`);
  return v as Record<string, unknown>;
}

function parseAuthor(author: unknown): string | undefined {
  if (author === undefined) return undefined;
  if (typeof author !== "string" || !author.trim() || author.length > 200)
    throw new DeclarationError(
      "/author: Expected 1-200 non-whitespace characters",
    );
  return author.trim();
}

function validateParamsSchema(raw: unknown, path: string): ParamsSchema {
  const schema = cloneJson(raw as ParamsSchema);
  assertParamsSchema(schema);
  assertDeclaration(schema, path, "params");
  return schema;
}

function validateManual(raw: unknown, stage: Stage | null): ManualProcessing {
  const path = stage ? `/stages/${stage}/manual` : "/manual";
  if (stage !== "post_save")
    throw new DeclarationError(`${path}: manual requires the post_save stage`);
  const input = assertPlainRecord(raw, path);
  if (
    (input.kind !== "transform" && input.kind !== "organize") ||
    typeof input.direct !== "boolean" ||
    typeof input.external !== "boolean" ||
    Object.keys(input).some(
      (key) => !["kind", "direct", "external", "paramsSchema"].includes(key),
    )
  )
    throw new DeclarationError(
      `${path}: Invalid manual processing declaration`,
    );
  return {
    kind: input.kind,
    direct: input.direct,
    external: input.external,
    ...(input.paramsSchema !== undefined
      ? {
          paramsSchema: validateParamsSchema(
            input.paramsSchema,
            `${path}/paramsSchema`,
          ),
        }
      : {}),
  };
}

function validateStageDeclaration(
  catalog: Parameters<typeof assertSchemaFieldMessages>[0],
  raw: unknown,
  stage: Stage | null,
): StageManifest {
  const prefix = stage ? `/stages/${stage}` : "";
  const desc = assertPlainRecord(raw, stage ?? "descriptor");
  if (
    stage !== null &&
    [
      "messages",
      "defaultLocale",
      "nameKey",
      "descriptionKey",
      "name",
      "description",
      "content",
      "translations",
      "uiHints",
    ].some((k) => k in desc)
  )
    throw new DeclarationError(
      `${prefix}: Stage localization is not supported; use the package catalog`,
    );
  if (
    typeof desc.configSchemaVersion !== "number" ||
    !Number.isInteger(desc.configSchemaVersion) ||
    desc.configSchemaVersion < 1
  )
    throw new DeclarationError(
      `${prefix}/configSchemaVersion: Expected integer >= 1`,
    );
  const configSchema = cloneJson(
    schemaOrEmpty(desc.configSchema as ConfigSchema | undefined),
  ) as ConfigSchema;
  assertSchema(configSchema, `${prefix}/configSchema`, "plugin");
  if (configSchema.type !== "object" || configSchema["x-sensitive"])
    throw new DeclarationError(
      `${prefix}/configSchema: Root must be a non-sensitive object`,
    );
  assertDeclaration(configSchema, `${prefix}/configSchema`, "plugin");

  let paramsSchema: ParamsSchema | undefined;
  if (desc.paramsSchema !== undefined) {
    if (stage !== "upload" && stage !== "access")
      throw new DeclarationError(
        `${prefix}/paramsSchema: Request parameters require upload or access stage`,
      );
    paramsSchema = validateParamsSchema(
      desc.paramsSchema,
      `${prefix}/paramsSchema`,
    );
  } else if (stage === "upload" || stage === "access") {
    paramsSchema = schemaOrEmpty(undefined);
  }

  if (desc.cacheable !== undefined) {
    if (stage !== "access" || typeof desc.cacheable !== "boolean")
      throw new DeclarationError(
        `${prefix}/cacheable: cacheable boolean is only valid on access stage`,
      );
  }

  const manual =
    desc.manual === undefined ? undefined : validateManual(desc.manual, stage);
  assertSchemaFieldMessages(
    catalog,
    configSchema,
    manual?.paramsSchema ?? paramsSchema,
  );

  return {
    ...(manual ? { manual } : {}),
    configSchemaVersion: desc.configSchemaVersion,
    configSchema,
    ...(paramsSchema !== undefined ? { paramsSchema } : {}),
    ...(desc.cacheable !== undefined
      ? { cacheable: desc.cacheable as boolean }
      : {}),
  };
}

export function validatePluginManifest(
  input: unknown,
  options: { allowBuiltin?: boolean } = {},
): PluginManifest {
  const raw = assertPlainRecord(input, "plugin manifest");
  if (!isValidPackageId(raw.id, options))
    throw new DeclarationError("/id: Invalid plugin package ID");
  if (!isValidVersion(raw.version))
    throw new DeclarationError("/version: Expected valid SemVer version");
  if (raw.apiVersion !== 1)
    throw new DeclarationError("/apiVersion: Unsupported API version");
  if (!["path", "storage", "processor"].includes(String(raw.kind)))
    throw new DeclarationError("/kind: Invalid plugin kind");
  const kind = raw.kind as PluginKind;
  if (
    typeof raw.entry !== "string" ||
    !assetPath(raw.entry) ||
    !raw.entry.endsWith(".js")
  )
    throw new DeclarationError("/entry: Expected safe relative .js path");
  let workers: string[] | undefined;
  if (raw.workers !== undefined) {
    if (
      !Array.isArray(raw.workers) ||
      new Set(raw.workers).size !== raw.workers.length ||
      raw.workers.some(
        (w) => typeof w !== "string" || !assetPath(w) || !w.endsWith(".js"),
      )
    )
      throw new DeclarationError(
        "/workers: Expected unique safe relative .js worker paths",
      );
    if (raw.workers.length > 0) workers = [...raw.workers];
  }
  const author = parseAuthor(raw.author);
  assertPackageLocalization(raw);
  const base = {
    id: raw.id,
    version: raw.version,
    apiVersion: 1 as const,
    kind,
    entry: raw.entry,
    ...(workers ? { workers } : {}),
    ...(author !== undefined ? { author } : {}),
    defaultLocale: raw.defaultLocale as string,
    messages: cloneJson(raw.messages as Record<string, Record<string, string>>),
  };

  if ("supportedStages" in raw)
    throw new DeclarationError("/supportedStages: Unknown manifest field");
  if ("capabilities" in raw)
    throw new DeclarationError("/capabilities: Unknown manifest field");
  if (kind === "processor") {
    if (raw.manual !== undefined)
      throw new DeclarationError(
        "/manual: manual requires the post_save stage",
      );
    if (
      "localDirectory" in raw ||
      "maxFileBytes" in raw ||
      "configSchema" in raw
    )
      throw new DeclarationError(
        "/: Processor configuration belongs in stages",
      );
    const rawStages = assertPlainRecord(raw.stages, "stages");
    const entries = Object.entries(rawStages).filter(
      ([, v]) => v !== undefined,
    );
    if (!entries.length)
      throw new DeclarationError("/stages: At least one stage is required");
    const stages: Partial<Record<Stage, StageManifest>> = {};
    for (const [stageName, stageDesc] of entries) {
      if (!["upload", "access", "post_save"].includes(stageName))
        throw new DeclarationError(`/stages/${stageName}: Unknown stage`);
      const stage = stageName as Stage;
      stages[stage] = validateStageDeclaration(base, stageDesc, stage);
    }
    return {
      ...base,
      kind: "processor",
      stages,
    };
  }

  const descriptor = validateStageDeclaration(base, raw, null);
  if (kind === "path") {
    if ("localDirectory" in raw || "maxFileBytes" in raw)
      throw new DeclarationError("/: Unsupported path plugin attribute");
    return {
      ...base,
      kind: "path",
      configSchemaVersion: descriptor.configSchemaVersion,
      configSchema: descriptor.configSchema,
    };
  }

  let localDirectory: { configPath: string } | undefined;
  if (raw.localDirectory !== undefined) {
    const ld = assertPlainRecord(raw.localDirectory, "localDirectory");
    if (Object.keys(ld).some((k) => k !== "configPath"))
      throw new DeclarationError("/localDirectory: Unexpected property");
    localDirectory = assertLocalDirectory(
      ld.configPath,
      descriptor.configSchema,
    );
  }
  const maxFileBytes = assertMaxFileBytes(raw.maxFileBytes);
  return {
    ...base,
    kind: "storage",
    configSchemaVersion: descriptor.configSchemaVersion,
    configSchema: descriptor.configSchema,
    ...(localDirectory ? { localDirectory } : {}),
    ...(maxFileBytes !== undefined ? { maxFileBytes } : {}),
  };
}

export function validateThemeManifest(
  input: unknown,
  options: { allowBuiltin?: boolean } = {},
): ThemeManifest {
  const raw = assertPlainRecord(input, "theme manifest");
  if (!isValidPackageId(raw.id, options))
    throw new DeclarationError("/id: Invalid theme package ID");
  if (!isValidVersion(raw.version))
    throw new DeclarationError("/version: Expected valid SemVer version");
  if (raw.apiVersion !== 1)
    throw new DeclarationError("/apiVersion: Unsupported API version");
  const author = parseAuthor(raw.author);
  assertPackageLocalization(raw);

  const rawPages = assertPlainRecord(raw.pages, "pages");
  const pageEntries = Object.entries(rawPages).filter(
    ([, v]) => v !== undefined,
  );
  if (
    !pageEntries.length ||
    pageEntries.some(([k]) => !["home", "login"].includes(k))
  )
    throw new DeclarationError("/pages: Declare home and/or login pages");

  const checkStyles = (
    value: unknown,
    location: string,
  ): string[] | undefined => {
    if (value === undefined) return undefined;
    if (
      !Array.isArray(value) ||
      value.some(
        (p) => typeof p !== "string" || !assetPath(p) || !p.endsWith(".css"),
      )
    )
      throw new DeclarationError(`${location}: Expected safe .css paths`);
    return [...value];
  };

  const styles = checkStyles(raw.styles, "/styles");
  const pages: Partial<
    Record<ThemePage, { entry: string; styles?: string[] }>
  > = {};
  for (const [key, pageVal] of pageEntries) {
    const p = assertPlainRecord(pageVal, `page ${key}`);
    if (
      typeof p.entry !== "string" ||
      !assetPath(p.entry) ||
      !/\.m?js$/.test(p.entry)
    )
      throw new DeclarationError(`/pages/${key}/entry: Expected safe .js path`);
    const pageStyles = checkStyles(p.styles, `/pages/${key}/styles`);
    pages[key as ThemePage] = {
      entry: p.entry,
      ...(pageStyles ? { styles: pageStyles } : {}),
    };
  }

  let preview: string | undefined;
  if (raw.preview !== undefined) {
    if (
      typeof raw.preview !== "string" ||
      !assetPath(raw.preview) ||
      !/\.(png|jpe?g|webp|svg)$/i.test(raw.preview)
    )
      throw new DeclarationError("/preview: Expected safe image path");
    preview = raw.preview;
  }

  const configSchema = cloneJson(
    schemaOrEmpty(
      raw.configSchema as (FieldSchema & { type: "object" }) | undefined,
    ),
  ) as FieldSchema & { type: "object" };
  assertSchema(configSchema, "/configSchema", "theme");
  if (configSchema.type !== "object")
    throw new DeclarationError("/configSchema: Root must be an object");
  assertDeclaration(configSchema, "/configSchema", "theme");
  assertSchemaFieldMessages(
    raw as unknown as Parameters<typeof assertSchemaFieldMessages>[0],
    configSchema,
  );

  // Verify initial draft defaults are structurally valid.
  initialConfig(configSchema);

  return {
    id: raw.id,
    version: raw.version,
    apiVersion: 1,
    ...(author !== undefined ? { author } : {}),
    defaultLocale: raw.defaultLocale as string,
    messages: cloneJson(raw.messages as Record<string, Record<string, string>>),
    pages,
    ...(styles ? { styles } : {}),
    ...(preview ? { preview } : {}),
    configSchema,
  };
}

export function validateThemeConfig(
  schema: FieldSchema | undefined,
  input: unknown,
  options: { initialize?: boolean } = {},
):
  | { ok: true; value: Config }
  | { ok: false; errors: Array<{ path: string; message: string }> } {
  const rule = schemaOrEmpty(schema);
  const candidate = options.initialize
    ? initialConfig(rule, input as Config | undefined)
    : input;
  const validate = compileSchema(rule, "theme", "complete");
  if (!validate(candidate)) {
    return {
      ok: false,
      errors: schemaErrors(validate.errors).map((e) => ({
        path: "/config" + e.path,
        message: e.message,
      })),
    };
  }
  return { ok: true, value: cloneJson(candidate as Config) };
}
