export type Json =
  null | boolean | number | string | Json[] | { [key: string]: Json };

export type Config = Record<string, Json>;

export type SchemaType =
  "object" | "array" | "string" | "number" | "integer" | "boolean" | "null";

export type SchemaFormat =
  | "date"
  | "time"
  | "date-time"
  | "duration"
  | "email"
  | "hostname"
  | "ipv4"
  | "ipv6"
  | "uri"
  | "uri-reference"
  | "uuid"
  | "regex";

export interface FieldHint {
  labelKey?: string;
  descriptionKey?: string;
  enumKeys?: readonly string[];
  groupKey?: string;
  order?: number;
  advanced?: boolean;
  widget?: "textarea" | "password";
  visibleWhen?: { path: string; equals: Json };
}

interface Composition<T> {
  allOf?: readonly T[];
  anyOf?: readonly T[];
  oneOf?: readonly T[];
  not?: T;
  if?: T;
  then?: T;
  else?: T;
}

interface ScalarConstraints {
  enum?: readonly Json[];
  const?: Json;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  multipleOf?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: SchemaFormat;
}

/** Constraint branches narrow existing fields without introducing structure, defaults or extensions. */
export interface SchemaConstraint
  extends ScalarConstraints, Composition<SchemaConstraint> {
  $schema?: string;
  type?: SchemaType;
  properties?: Record<string, SchemaConstraint>;
  items?: SchemaConstraint;
  required?: readonly string[];
  additionalProperties?: false;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  default?: never;
  "x-ui"?: never;
  "x-sensitive"?: never;
  "x-immutable"?: never;
  "x-localized"?: never;
}

export interface FieldSchema extends Omit<
  SchemaConstraint,
  | "type"
  | "properties"
  | "items"
  | "default"
  | "x-ui"
  | "x-sensitive"
  | "x-immutable"
  | "x-localized"
> {
  type: SchemaType;
  properties?: Record<string, FieldSchema>;
  items?: FieldSchema;
  default?: Json;
  "x-ui"?: FieldHint;
  "x-sensitive"?: boolean;
  "x-immutable"?: boolean;
  "x-localized"?: boolean;
}

export interface ConfigSchema extends FieldSchema {
  type: "object";
  "x-sensitive"?: false;
}

export type ParameterType = "string" | "number" | "integer" | "boolean";
export type ParameterValue = string | number | boolean;

export interface ParameterConstraint
  extends ScalarConstraints, Composition<ParameterConstraint> {
  $schema?: string;
  type?: ParameterType;
  enum?: readonly ParameterValue[];
  const?: ParameterValue;
  default?: never;
  "x-ui"?: never;
  "x-sensitive"?: never;
  "x-immutable"?: never;
  "x-localized"?: never;
}

export interface ParameterSchema extends Omit<
  ParameterConstraint,
  "type" | "default" | "x-ui"
> {
  type: ParameterType;
  default?: ParameterValue;
  "x-ui"?: FieldHint;
}

export interface ParamsSchema {
  $schema?: string;
  type: "object";
  properties?: Record<string, ParameterSchema>;
  additionalProperties?: false;
  "x-ui"?: FieldHint;
}

/** Permissive structural representation used by shared traversal and validation. */
export interface Schema {
  $schema?: string;
  type?: string;
  properties?: Record<string, Schema>;
  items?: Schema;
  required?: readonly string[];
  additionalProperties?: boolean;
  enum?: readonly Json[];
  const?: Json;
  default?: Json;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  multipleOf?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: string;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  allOf?: readonly Schema[];
  anyOf?: readonly Schema[];
  oneOf?: readonly Schema[];
  not?: Schema;
  if?: Schema;
  then?: Schema;
  else?: Schema;
  "x-ui"?: FieldHint;
  "x-sensitive"?: boolean;
  "x-immutable"?: boolean;
  "x-localized"?: boolean;
}

const declarationError = Symbol.for("@picloom/package-rules/DeclarationError");

export class DeclarationError extends Error {
  readonly [declarationError] = true;

  static [Symbol.hasInstance](value: unknown): boolean {
    return value instanceof Error && declarationError in value;
  }
}

export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function pointer(key: string): string {
  return key.replace(/~/g, "~0").replace(/\//g, "~1");
}

export function readPointer(value: Config, path: string): Json | undefined {
  if (path === "") return value;
  let current: any = value;
  for (const token of path.slice(1).split("/")) {
    const key = token.replace(/~1/g, "/").replace(/~0/g, "~");
    if (!current || typeof current !== "object") return undefined;
    const child = current[key];
    if (!Object.hasOwn(current, key)) return undefined;
    current = child;
  }
  return current;
}

export function writePointer(
  value: Config,
  path: string,
  item: Json | undefined,
): void {
  const keys = path
    .slice(1)
    .split("/")
    .map((k) => k.replace(/~1/g, "/").replace(/~0/g, "~"));
  if (keys.some((k) => ["__proto__", "constructor", "prototype"].includes(k)))
    throw new Error("Unsafe field");
  let current: any = value;
  for (const key of keys.slice(0, -1)) {
    if (
      !Object.hasOwn(current, key) ||
      !current[key] ||
      typeof current[key] !== "object"
    ) {
      if (item === undefined) return;
      current[key] = {};
    }
    current = current[key];
  }
  if (item === undefined) delete current[keys.at(-1)!];
  else current[keys.at(-1)!] = item;
}

export function equalJson(a: Json | undefined, b: Json | undefined): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  if (Array.isArray(a) && Array.isArray(b))
    return (
      a.length === b.length &&
      a.every((value, index) => equalJson(value, b[index]))
    );
  const left = a as Config,
    right = b as Config;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every(
      (key) => Object.hasOwn(right, key) && equalJson(left[key], right[key]),
    )
  );
}

export function schemaOrEmpty<T>(schema: T | undefined) {
  return schema === undefined
    ? {
        type: "object" as const,
        properties: {},
        additionalProperties: false as const,
      }
    : schema;
}

export function sensitivePaths(schema: Schema, path = ""): string[] {
  if (
    schema["x-sensitive"] === true ||
    (schema.type === "array" &&
      schema.items &&
      sensitivePaths(schema.items).length > 0)
  )
    return [path];
  return Object.entries(schema.properties ?? {}).flatMap(([key, rule]) =>
    sensitivePaths(rule, path + "/" + pointer(key)),
  );
}

/** Defaults initialize drafts only; never used as save/read-time fallbacks. */
export function initialValue(schema: Schema, value?: Json): Json | undefined {
  if (
    schema["x-sensitive"] === true ||
    (schema.type === "array" && sensitivePaths(schema).length > 0)
  )
    return undefined;
  const seed = value === undefined ? schema.default : value;
  if (schema.type === "object") {
    if (
      seed !== undefined &&
      (!seed || typeof seed !== "object" || Array.isArray(seed))
    )
      return cloneJson(seed);
    const result = seed === undefined ? {} : (cloneJson(seed) as Config);
    for (const [key, rule] of Object.entries(schema.properties ?? {})) {
      const child = initialValue(
        rule,
        Object.hasOwn(result, key) ? result[key] : undefined,
      );
      if (child !== undefined) result[key] = child;
      else delete result[key];
    }
    return seed !== undefined || Object.keys(result).length > 0
      ? result
      : undefined;
  }
  if (schema.type === "array" && Array.isArray(seed))
    return seed.map((item) => initialValue(schema.items!, item) ?? null);
  return seed === undefined ? undefined : cloneJson(seed);
}

export function initialConfig(
  schema: Schema | undefined,
  value?: Config,
): Config {
  const next = initialValue(schemaOrEmpty(schema), value);
  return next && typeof next === "object" && !Array.isArray(next)
    ? (next as Config)
    : {};
}

export function sameParameterConstraints(a: Schema, b: Schema): boolean {
  const strip = (rule: Schema) =>
    Object.fromEntries(
      Object.entries(rule).filter(
        ([key]) => !["x-ui", "default"].includes(key),
      ),
    ) as Json;
  return equalJson(strip(a), strip(b));
}

export function sameParameterDefault(a: Schema, b: Schema): boolean {
  return equalJson(a.default, b.default);
}

export function schemaEntries(
  schema: Schema,
  includeConstraints = true,
): Array<{ node: Schema; path: string }> {
  const entries: Array<{ node: Schema; path: string }> = [];
  function visit(node: Schema, path: string) {
    entries.push({ node, path });
    for (const [key, child] of Object.entries(node.properties ?? {}))
      visit(child, path + "/properties/" + pointer(key));
    for (const key of includeConstraints
      ? (["items", "if", "then", "else", "not"] as const)
      : (["items"] as const))
      if (node[key]) visit(node[key]!, path + "/" + key);
    for (const key of includeConstraints
      ? (["allOf", "anyOf", "oneOf"] as const)
      : [])
      for (const [index, child] of (node[key] ?? []).entries())
        visit(child, path + "/" + key + "/" + index);
  }
  visit(schema, "");
  return entries;
}

export function schemaNodes(schema: Schema): Schema[] {
  return schemaEntries(schema).map((entry) => entry.node);
}

const SUPPORTED_KEYWORDS = new Set([
  "$schema",
  "type",
  "properties",
  "required",
  "additionalProperties",
  "items",
  "enum",
  "const",
  "default",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minLength",
  "maxLength",
  "pattern",
  "format",
  "minItems",
  "maxItems",
  "uniqueItems",
  "if",
  "then",
  "else",
  "allOf",
  "anyOf",
  "oneOf",
  "not",
  "x-localized",
  "x-sensitive",
  "x-immutable",
  "x-ui",
]);

const SUPPORTED_TYPES = [
  "object",
  "array",
  "string",
  "number",
  "integer",
  "boolean",
  "null",
] as const;

const SUPPORTED_FORMATS = [
  "date",
  "time",
  "date-time",
  "duration",
  "email",
  "hostname",
  "ipv4",
  "ipv6",
  "uri",
  "uri-reference",
  "uuid",
  "regex",
] as const;

function assertSerializable(value: unknown): void {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    value === undefined
  )
    return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Non-finite JSON value");
    return;
  }
  if (
    typeof value !== "object" ||
    (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype)
  )
    throw new Error("Description must be JSON data");
  for (const child of Object.values(value)) assertSerializable(child);
}

function containsSensitiveValue(
  schema: Schema,
  value: Json | undefined,
): boolean {
  if (value === undefined) return false;
  if (schema["x-sensitive"] === true) return true;
  if (schema.type === "array" && Array.isArray(value))
    return sensitivePaths(schema).length > 0;
  if (value && typeof value === "object" && !Array.isArray(value))
    return Object.entries(schema.properties ?? {}).some(
      ([key, child]) =>
        Object.hasOwn(value, key) && containsSensitiveValue(child, value[key]),
    );
  return false;
}

export function assertSchema(
  schema: unknown,
  path = "",
  scenario: "plugin" | "theme" | "params" = "plugin",
): void {
  try {
    assertSerializable(schema);
  } catch (error) {
    throw new DeclarationError(
      `${path || "/"}: ${error instanceof Error ? error.message : "Invalid schema"}`,
    );
  }
  const rule = schema as Schema;
  assertSchemaNode(rule, path, rule, false, false);
  function checkScenario(node: Schema) {
    if (
      scenario !== "plugin" &&
      ("x-sensitive" in node || "x-immutable" in node)
    )
      throw new DeclarationError(
        `${path || "/"}: Unsupported storage extension`,
      );
    if (
      "x-localized" in node &&
      (scenario !== "theme" ||
        typeof node["x-localized"] !== "boolean" ||
        (node["x-localized"] && node.type !== "string"))
    )
      throw new DeclarationError(
        `${path || "/"}: Only theme text can be localized`,
      );
    for (const child of Object.values(node.properties ?? {}))
      checkScenario(child);
    if (node.items) checkScenario(node.items);
  }
  checkScenario(rule);
}

function assertSchemaNode(
  schema: Schema,
  path: string,
  structure: Schema,
  constraint: boolean,
  inItems: boolean,
): void {
  try {
    validateSchemaNode(schema, path, structure, constraint, inItems);
  } catch (error) {
    if (error instanceof DeclarationError) throw error;
    throw new DeclarationError(
      `${path || "/"}: ${error instanceof Error ? error.message : "Invalid schema"}`,
    );
  }
}

function validateSchemaNode(
  schema: Schema,
  path: string,
  structure: Schema,
  constraint: boolean,
  inItems: boolean,
): void {
  if (!schema || typeof schema !== "object" || Array.isArray(schema))
    throw new Error("Expected schema object");
  if (
    constraint &&
    Object.keys(schema).some((key) => key === "default" || key.startsWith("x-"))
  )
    throw new Error("Constraints cannot declare defaults or field extensions");
  if (inItems && "x-immutable" in schema)
    throw new Error("Declare immutability on the containing array");
  if (containsSensitiveValue(structure, schema.default))
    throw new Error("Sensitive fields cannot have defaults");
  for (const key of Object.keys(schema))
    if (!SUPPORTED_KEYWORDS.has(key))
      throw new Error(`Unsupported schema keyword: ${key}`);
  if (
    schema.type !== undefined &&
    (typeof schema.type !== "string" ||
      !(SUPPORTED_TYPES as readonly string[]).includes(schema.type))
  )
    throw new Error("Unsupported schema type");
  if (!constraint && !schema.type)
    throw new Error("Static fields require a type");
  const type = schema.type ?? structure.type;
  for (const [keys, types] of [
    [["properties", "required", "additionalProperties"], ["object"]],
    [["items", "minItems", "maxItems", "uniqueItems"], ["array"]],
    [
      [
        "minimum",
        "maximum",
        "exclusiveMinimum",
        "exclusiveMaximum",
        "multipleOf",
      ],
      ["number", "integer"],
    ],
    [["minLength", "maxLength", "pattern", "format"], ["string"]],
  ] as const)
    if (
      keys.some((key) => key in schema) &&
      !(types as readonly string[]).includes(String(type))
    )
      throw new Error("Constraint does not match field type");
  for (const key of [
    "minimum",
    "maximum",
    "exclusiveMinimum",
    "exclusiveMaximum",
    "multipleOf",
  ] as const) {
    if (key in schema) {
      const value = schema[key];
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        (key === "multipleOf" && value <= 0)
      )
        throw new Error(`Invalid numeric constraint: ${key}`);
    }
  }
  for (const key of [
    "minLength",
    "maxLength",
    "minItems",
    "maxItems",
  ] as const) {
    if (key in schema) {
      const value = schema[key];
      if (
        typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < 0
      )
        throw new Error(`Invalid length constraint: ${key}`);
    }
  }
  if ("pattern" in schema && typeof schema.pattern !== "string")
    throw new Error("Invalid pattern constraint");
  if ("uniqueItems" in schema && typeof schema.uniqueItems !== "boolean")
    throw new Error("Invalid uniqueItems constraint");
  for (const [min, max] of [
    ["minimum", "maximum"],
    ["minLength", "maxLength"],
    ["minItems", "maxItems"],
  ] as const)
    if (
      typeof schema[min] === "number" &&
      typeof schema[max] === "number" &&
      schema[min]! > schema[max]!
    )
      throw new Error("Invalid constraint range");
  if (
    schema.required &&
    (!Array.isArray(schema.required) ||
      schema.required.some(
        (key) =>
          typeof key !== "string" ||
          !Object.hasOwn(structure.properties ?? {}, key),
      ))
  )
    throw new Error("Undeclared required field");
  if (
    !constraint &&
    schema.type === "array" &&
    (!schema.items ||
      typeof schema.items !== "object" ||
      Array.isArray(schema.items))
  )
    throw new Error("Arrays require one item schema");
  if (
    schema.format &&
    !(SUPPORTED_FORMATS as readonly string[]).includes(String(schema.format))
  )
    throw new Error("Unsupported format");
  if (
    schema.additionalProperties !== undefined &&
    schema.additionalProperties !== false
  )
    throw new Error("Open object schemas are not supported");
  for (const [key, rule] of Object.entries(schema.properties ?? {})) {
    if (["__proto__", "constructor", "prototype"].includes(key))
      throw new Error("Unsafe field");
    const fields = structure.properties ?? {};
    const target = fields[key];
    if (constraint && !Object.hasOwn(fields, key))
      throw new DeclarationError(
        `${path}/properties/${pointer(key)}: Constraint cannot introduce fields`,
      );
    assertSchemaNode(
      rule,
      path + "/properties/" + pointer(key),
      constraint ? target! : rule,
      constraint,
      inItems,
    );
  }
  if (schema.items) {
    if (constraint && !structure.items)
      throw new Error("Constraint cannot introduce array items");
    assertSchemaNode(
      schema.items,
      path + "/items",
      (constraint ? structure.items : schema.items)!,
      constraint,
      true,
    );
  }
  for (const key of ["if", "then", "else", "not"] as const)
    if (schema[key])
      assertSchemaNode(
        schema[key]!,
        path + "/" + key,
        structure,
        true,
        inItems,
      );
  for (const key of ["allOf", "anyOf", "oneOf"] as const)
    for (const [index, item] of (schema[key] ?? []).entries())
      assertSchemaNode(
        item,
        path + "/" + key + "/" + index,
        structure,
        true,
        inItems,
      );
}

export function assertParamsSchema(schema: Schema): void {
  assertSchema(schema, "/paramsSchema", "params");
  if (
    schema.type !== "object" ||
    Object.keys(schema).some(
      (k) =>
        ![
          "$schema",
          "type",
          "properties",
          "additionalProperties",
          "x-ui",
        ].includes(k),
    )
  )
    throw new DeclarationError(
      "/paramsSchema: Parameter schema must describe optional scalar parameters",
    );
  for (const [name, rule] of Object.entries(schema.properties ?? {})) {
    if (
      !name ||
      !["string", "number", "integer", "boolean"].includes(String(rule.type))
    )
      throw new DeclarationError(
        `/paramsSchema/properties/${pointer(name)}: Unsupported request parameter`,
      );
  }
}
