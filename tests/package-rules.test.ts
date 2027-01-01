import { expect, test } from "bun:test";
import {
  assetPath,
  initialValue,
  isValidPackageId,
  isValidVersion,
  localizePackage,
  messageText,
  resolveLocalizedValue,
  formatMessage,
} from "@picloom/package-rules";
import {
  validatePluginManifest,
  validateThemeConfig,
  validateThemeManifest,
} from "@picloom/package-rules/validate";
import { definePlugin } from "../plugin-sdk";
import { defineTheme } from "../theme-sdk";

test("plugin and theme declarations require the name in the default dictionary", () => {
  const identity = {
    id: "example.catalog",
    version: "1.0.0",
    defaultLocale: "fr",
    messages: { en: {}, fr: { "package.name": "Galerie" } },
  } as const;
  const plugin = {
    ...identity,
    kind: "path" as const,
    configSchemaVersion: 1,
    async createInstance() {
      throw new Error("Unused");
    },
  };
  const theme = {
    ...identity,
    mount() {
      return { dispose() {} };
    },
  };
  const manifests = [
    [validatePluginManifest, definePlugin(plugin).manifest],
    [validateThemeManifest, defineTheme(theme).manifest],
  ] as const;
  const messages = { en: { "package.name": "Gallery" }, fr: {} };
  // @ts-expect-error Only the non-default dictionary has a name.
  definePlugin({ ...plugin, messages });
  // @ts-expect-error Only the non-default dictionary has a name.
  defineTheme({ ...theme, messages });
  for (const [validate, manifest] of manifests) {
    expect(validate(manifest).messages).toEqual(identity.messages);
    expect(() => validate({ ...manifest, messages })).toThrow("package.name");
    for (const key of ["nameKey", "descriptionKey"])
      expect(() => validate({ ...manifest, [key]: "package.name" })).toThrow(
        `/${key}: Unknown manifest field`,
      );
  }
});

test("package descriptions resolve per locale and stay empty when absent", () => {
  const theme = {
    id: "example.theme",
    version: "1.0.0",
    apiVersion: 1,
    pages: { home: { entry: "entry.js" } },
  };
  const withoutDescription = validateThemeManifest({
    ...theme,
    defaultLocale: "en-US",
    messages: { "en-US": { "package.name": "Theme" } },
  });
  expect(localizePackage(withoutDescription, "en-US")).toMatchObject({
    name: "Theme",
    description: "",
  });
  expect(localizePackage(withoutDescription, "fr").description).toBe("");

  const withDescription = validateThemeManifest({
    ...theme,
    defaultLocale: "en-US",
    messages: {
      "en-US": { "package.name": "Theme", "package.description": "Summary" },
      zh: { "package.description": "主题简介" },
    },
  });
  expect(localizePackage(withDescription, "zh-CN")).toMatchObject({
    name: "Theme",
    description: "主题简介",
  });
  expect(localizePackage(withDescription, "fr").description).toBe("Summary");

  expect(() =>
    validateThemeManifest({
      ...theme,
      defaultLocale: "en-US",
      messages: {
        "en-US": { "package.name": "Theme" },
        zh: { "package.description": "主题简介" },
      },
    }),
  ).toThrow("Missing default locale message for key: package.description");

  const defaults = {
    "package.name": "Theme",
    "package.description": "Summary",
  };
  for (const locale of ["en-US", "zh"])
    for (const key of ["package.name", "package.description"])
      expect(() =>
        validateThemeManifest({
          ...theme,
          defaultLocale: "en-US",
          messages: {
            "en-US": defaults,
            zh: { "package.description": "主题简介" },
            [locale]: { ...defaults, [key]: "  " },
          },
        }),
      ).toThrow();
});

test("packaged validation errors are instances of the public DeclarationError", async () => {
  const { DeclarationError } = await import("../package-rules/dist/index.js");
  const { validatePluginManifest } =
    await import("../package-rules/dist/validate.js");
  expect(() => validatePluginManifest({})).toThrow(DeclarationError);
  expect(new Error() instanceof DeclarationError).toBe(false);
});

test("draft defaults omit sensitive fields, including sensitive array items", () => {
  expect(
    initialValue(
      {
        type: "object",
        properties: {
          title: { type: "string", default: "Gallery" },
          password: { type: "string", "x-sensitive": true, default: "secret" },
          accounts: {
            type: "array",
            items: {
              type: "object",
              properties: { token: { type: "string", "x-sensitive": true } },
            },
          },
        },
      },
      { accounts: [{ token: "secret" }] },
    ),
  ).toEqual({ title: "Gallery" });
});

test("package messages, localized values and identity/asset rules behave consistently", () => {
  const catalog = {
    defaultLocale: "en-US",
    messages: {
      "en-US": { title: "Gallery", err: "Minimum is {min}" },
      zh: { title: "画廊", err: "最小值为 {min}" },
    },
  };
  expect(messageText(catalog, "zh-CN", "title")).toBe("画廊");
  expect(formatMessage(catalog, "zh-CN", "err", { min: 10 })).toBe(
    "最小值为 10",
  );
  expect(resolveLocalizedValue({ "zh-CN": "你好" }, "en-US", ["en-US"])).toBe(
    "你好",
  );
  expect(resolveLocalizedValue({ "zh-CN": "" }, "en-US", ["en-US"])).toBe("");
  expect(assetPath("../outside.png")).toBe(false);
  expect(assetPath("assets/photo.png")).toBe(true);
  expect(isValidPackageId("picloom.openlist")).toBe(true);
  expect(isValidPackageId("builtin.s3")).toBe(false);
  expect(isValidPackageId("builtin.s3", { allowBuiltin: true })).toBe(true);
  expect(isValidVersion("1.2.3-beta.1")).toBe(true);
  expect(["1.0.0-01", "1.0.0-alpha..1"].filter(isValidVersion)).toEqual([]);
  expect(isValidVersion("v1")).toBe(false);
});

test("conditional theme constraints require a translation and validate each language", () => {
  const schema = {
    type: "object",
    properties: {
      enabled: { type: "boolean" },
      heading: { type: "string", "x-localized": true },
    },
    if: { properties: { enabled: { const: true } }, required: ["enabled"] },
    then: {
      required: ["heading"],
      allOf: [{ properties: { heading: { minLength: 3 } } }],
    },
  } as const;
  const valid = (config: unknown) => validateThemeConfig(schema, config).ok;
  expect(valid({ enabled: true, heading: { "en-US": "A" } })).toBe(false);
  expect(valid({ enabled: true, heading: {} })).toBe(false);
  expect(valid({ enabled: true })).toBe(false);
  expect(valid({ enabled: true, heading: { "en-US": "Gallery" } })).toBe(true);
  expect(valid({ enabled: false, heading: {} })).toBe(true);
});

test("single-pass theme x-localized validation and plugin manifest validation", () => {
  const theme = validateThemeManifest({
    id: "example.theme",
    version: "1.0.0",
    apiVersion: 1,
    defaultLocale: "en-US",
    messages: {
      "en-US": {
        "package.name": "Theme",
        "package.description": "Clean theme",
      },
    },
    pages: { home: { entry: "entry.js" } },
    configSchema: {
      type: "object",
      properties: {
        heading: {
          type: "string",
          allOf: [{ minLength: 2 }],
          not: { const: "reserved" },
          "x-localized": true,
          default: { "en-US": "Hello", "zh-CN": "你好" },
        },
      },
      required: ["heading"],
    },
  });
  expect(
    validateThemeConfig(theme.configSchema, { heading: { "zh-CN": "你好" } })
      .ok,
  ).toBe(true);
  const failed = validateThemeConfig(theme.configSchema, {
    heading: { "zh-CN": "a" },
  });
  expect(failed.ok).toBe(false);
  if (!failed.ok) {
    expect(failed.errors[0]?.path).toBe("/config/heading/zh-CN");
  }

  expect(
    validateThemeConfig(theme.configSchema, {
      heading: { "en-US": "Hello", "zh-CN": "reserved" },
    }).ok,
  ).toBe(false);

  expect(() =>
    validatePluginManifest({
      id: "example.bad",
      version: "1.0.0",
      apiVersion: 1,
      kind: "path",
      entry: "index.js",
      defaultLocale: "en-US",
      messages: { "en-US": { "package.name": "Bad" } },
      configSchemaVersion: 1,
      configSchema: {
        type: "object",
        properties: {
          width: { type: "integer", minimum: 10, default: 2 },
        },
      },
    }),
  ).toThrow("Default does not satisfy field constraints");
});

test("processor manifests derive supported stages and require a schema version for each stage", () => {
  const manifest = {
    id: "example.processor",
    version: "1.0.0",
    apiVersion: 1,
    kind: "processor",
    entry: "index.js",
    defaultLocale: "en-US",
    messages: { "en-US": { "package.name": "Processor" } },
    stages: {
      upload: { configSchemaVersion: 1, configSchema: { type: "object" } },
    },
  };
  expect(validatePluginManifest(manifest)).not.toHaveProperty(
    "supportedStages",
  );
  expect(() =>
    validatePluginManifest({ ...manifest, supportedStages: ["upload"] }),
  ).toThrow("supportedStages");
  expect(() =>
    validatePluginManifest({ ...manifest, stages: { upload: {} } }),
  ).toThrow("configSchemaVersion");
  expect(() =>
    validatePluginManifest({
      ...manifest,
      manual: { kind: "transform", direct: true, external: false },
    }),
  ).toThrow("/manual:");
});

test("definePlugin preserves manual post-save processing and rejects misplaced declarations before extraction", () => {
  const identity = {
    id: "example.manual",
    version: "1.0.0",
    defaultLocale: "en",
    messages: { en: { "package.name": "Manual" } },
  } as const;
  const stage = {
    configSchemaVersion: 1,
    async createInstance() {
      throw new Error("Unused");
    },
  };
  const manual = { kind: "transform", direct: true, external: false } as const;
  const composed = { ...stage, manual };
  const processor = { ...identity, kind: "processor" } as const;
  const plugin = definePlugin({
    ...processor,
    stages: { post_save: composed },
  });
  expect(validatePluginManifest(plugin.manifest)).toMatchObject({
    stages: { post_save: { manual } },
  });
  expect(() =>
    definePlugin({ ...processor, stages: { upload: composed } }),
  ).toThrow("/stages/upload/manual:");
  expect(() =>
    definePlugin({ ...processor, stages: { access: composed } }),
  ).toThrow("/stages/access/manual:");
  const misplaced = { ...processor, manual, stages: { post_save: stage } };
  expect(() => definePlugin(misplaced)).toThrow("/manual:");
  const stages = { post_save: stage, manual };
  expect(() =>
    // @ts-expect-error A JavaScript plugin can put manual alongside post_save.
    definePlugin({ ...processor, stages }),
  ).toThrow("/stages/manual:");
  for (const kind of ["path", "storage"] as const)
    expect(() => definePlugin({ ...identity, kind, ...composed })).toThrow(
      "/manual:",
    );
});

test("only post-save stages may opt into declared manual processing", () => {
  const declaration = (manual: unknown, stage = "post_save") =>
    validatePluginManifest({
      id: "example.batch",
      version: "1.0.0",
      apiVersion: 1,
      kind: "processor",
      entry: "index.js",
      defaultLocale: "en",
      messages: { en: { "package.name": "Batch", strength: "Strength" } },
      stages: { [stage]: { configSchemaVersion: 1, manual } },
    });
  const manual = {
    kind: "transform",
    direct: true,
    external: false,
    paramsSchema: {
      type: "object",
      properties: {
        amount: { type: "number", "x-ui": { labelKey: "strength" } },
      },
    },
  };
  expect(declaration(manual)).toMatchObject({
    stages: { post_save: { manual } },
  });
  const presetOnly = { kind: "organize", direct: false, external: true };
  expect(declaration(presetOnly)).toMatchObject({
    stages: { post_save: { manual: presetOnly } },
  });
  for (const invalid of [
    null,
    {},
    { ...manual, direct: 1 },
    { ...manual, external: "true" },
    { ...manual, kind: "notify" },
    { ...manual, unknown: 0 },
  ])
    expect(() => declaration(invalid)).toThrow("manual");
  for (const stage of ["upload", "access"])
    expect(() => declaration(manual, stage)).toThrow("manual");
  for (const field of [
    { type: "array" },
    { type: "string", "x-sensitive": true },
    { type: "string", "x-ui": { labelKey: "missing" } },
    { type: "integer", minimum: 1, default: 0 },
  ])
    expect(() =>
      declaration({
        ...manual,
        paramsSchema: { type: "object", properties: { amount: field } },
      }),
    ).toThrow();
});
