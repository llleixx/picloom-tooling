import { expect, expectTypeOf, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { contained, safePath } from "../plugin-sdk/fs";
import {
  definePlugin,
  PluginError,
  type InferSecretConfig,
  type PostSaveProcessInput,
} from "../plugin-sdk/index";
import { decodeCursor, encodeCursor } from "../plugin-sdk/scan";
import {
  createMemoryFile,
  createTestContext,
  createTestOutputStore,
  createTestFileContext,
  createTestServices,
} from "../plugin-sdk/testing";

test("paths allow dot-prefixed names while rejecting traversal and symlinks", async () => {
  const directory = await mkdtemp(join(tmpdir(), "picloom-sdk-paths-"));
  const root = join(directory, "root");
  try {
    await mkdir(join(root, "..photos"), { recursive: true });
    const image = join(root, "..photos", "image.png");
    await writeFile(image, "image");
    expect(contained(root, "..photos/image.png")).toBe(image);
    expect(await safePath(root, "..photos/image.png")).toBe(image);
    expect(await safePath(root, "..new/image.png", true)).toBe(
      join(root, "..new", "image.png"),
    );
    const { package: resources } = createTestServices({ packageRoot: root });
    await mkdir(join(root, "assets"));
    await writeFile(join(root, "assets/banner.txt"), "banner");
    const banner = "assets/banner.txt";
    expect(await resources.resolveAsset(banner)).toBe(join(root, banner));
    expect(new TextDecoder().decode(await resources.readAsset(banner))).toBe(
      "banner",
    );
    expect(await new Response(await resources.openAsset(banner)).text()).toBe(
      "banner",
    );
    expect(() => contained(root, "../outside.png")).toThrow();
    await expect(
      safePath(root, "..photos/../../outside.png"),
    ).rejects.toThrow();
    await symlink(directory, join(root, "linked"));
    await expect(safePath(root, "linked/outside.png")).rejects.toThrow(
      "Symbolic links are not supported",
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("a required object with only optional secrets can be absent from readSecrets", async () => {
  const _schema = {
    type: "object",
    properties: {
      connection: {
        type: "object",
        properties: {
          endpoint: { type: "string" },
          token: { type: "string", "x-sensitive": true },
        },
        required: ["endpoint"],
      },
    },
    required: ["connection"],
  } as const;
  type Secrets = InferSecretConfig<typeof _schema>;
  expectTypeOf<Secrets>().toEqualTypeOf<{
    readonly connection?: { readonly token?: string };
  }>();
  const services = createTestServices<Secrets>({ secrets: {} });
  expect((await services.readSecrets()).connection).toBeUndefined();
});

test("definePlugin infers public vs secret config and testing helpers enforce byte limits", async () => {
  const plugin = definePlugin({
    id: "example.typed",
    version: "1.0.0",
    kind: "storage",
    defaultLocale: "en-US",
    messages: { "en-US": { "package.name": "Typed" } },
    maxFileBytes: 1024,
    configSchemaVersion: 1,
    configSchema: {
      type: "object",
      properties: {
        endpoint: { type: "string" },
        token: { type: "string", "x-sensitive": true },
        retries: { type: "integer", default: 3 },
      },
      required: ["endpoint", "token"],
    },
    async validateConfig(full) {
      const check: string = full.token;
      return check ? [] : [{ path: "/token", message: "Missing token" }];
    },
    async createInstance({ config, services }) {
      const endpoint: string = config.endpoint;
      // @ts-expect-error sensitive field is excluded from public config at compile time
      void config.token;
      const secretToken: string = (await services.readSecrets()).token;
      expect(endpoint).toBe("https://example.com");
      expect(secretToken).toBe("s3cr3t");
      return {
        async write() {
          return {};
        },
        async read() {
          throw new PluginError("NOT_FOUND", "Missing", { retryable: false });
        },
        async delete() {},
      };
    },
  });

  expect(plugin.manifest.maxFileBytes).toBe(1024);
  const services = createTestServices({ secrets: { token: "s3cr3t" } });
  const runtime = await plugin.module.createInstance({
    id: "inst-1",
    config: { endpoint: "https://example.com" },
    services,
  });
  await expect(
    runtime.read(
      { storageKey: "a.png", locator: null, mode: "auto" },
      { signal: new AbortController().signal, requestId: "r", log() {} },
    ),
  ).rejects.toMatchObject({ code: "NOT_FOUND", retryable: false });

  const mem = createMemoryFile(new Uint8Array([1, 2, 3, 4]));
  expect(await mem.readBytes({ maxBytes: 4 })).toEqual(
    new Uint8Array([1, 2, 3, 4]),
  );
  await expect(mem.readBytes({ maxBytes: 2 })).rejects.toMatchObject({
    code: "RESOURCE_LIMIT",
  });
});

test("scan cursors round-trip at the host limit and reject longer values", () => {
  const state = "a".repeat(
    24_576 - Buffer.byteLength(JSON.stringify({ v: 1, scope: "", state: "" })),
  );
  const cursor = encodeCursor("", state);
  expect(cursor.length).toBe(32_768);
  expect(decodeCursor<string>(cursor, "")).toBe(state);
  expect(() => encodeCursor("", state + "a")).toThrow(
    expect.objectContaining({ code: "INVALID_INPUT" }),
  );
  expect(() => decodeCursor(cursor + "a", "")).toThrow(
    expect.objectContaining({ code: "INVALID_INPUT" }),
  );
});

test("testing helpers honor cancellation, explicit null metadata and file ownership", async () => {
  const controller = new AbortController();
  let cancelled = false;
  const pending = createTestOutputStore(controller.signal).writeOutput(
    new ReadableStream({
      cancel() {
        cancelled = true;
      },
    }),
  );
  controller.abort(new Error("stopped"));
  await expect(pending).rejects.toThrow("stopped");
  expect(cancelled).toBe(true);
  const file = createMemoryFile(new Uint8Array(), { mimeType: null });
  expect(file.metadata.mimeType).toBeNull();
  await expect(file.readBytes({ signal: controller.signal })).rejects.toThrow(
    "stopped",
  );

  const record = createTestFileContext();
  expect(record.ownerId).toBeTruthy();
  expect(record.origin.userId).toBe(record.ownerId);
  const guest = createTestFileContext({ ownerId: null });
  const ctx = createTestContext(undefined, guest.ownerId);
  await expect(ctx.organization.ensureTag({ name: "tag" })).rejects.toThrow(
    "owner",
  );
  await expect(
    ctx.organization.ensureCollection({ name: "album" }),
  ).rejects.toThrow("owner");
});

test("processor definitions retain the declared stages, public config and parameters", () => {
  const plugin = definePlugin({
    kind: "processor",
    id: "example.typed-stage",
    version: "1.0.0",
    defaultLocale: "en-US",
    messages: { "en-US": { "package.name": "Typed" } },
    stages: {
      upload: {
        configSchemaVersion: 1,
        configSchema: {
          type: "object",
          properties: { size: { type: "integer" } },
          required: ["size"],
        },
        paramsSchema: {
          type: "object",
          properties: { mode: { type: "string" } },
        },
        async createInstance() {
          return {
            async process() {
              return { status: "pass" };
            },
          };
        },
      },
    },
  });
  const _create = plugin.module.stages.upload.createInstance;
  expectTypeOf<keyof typeof plugin.module.stages>().toEqualTypeOf<"upload">();
  expectTypeOf<Parameters<typeof _create>[0]["config"]>().toEqualTypeOf<{
    readonly size: number;
  }>();
  type Process = Awaited<ReturnType<typeof _create>>["process"];
  expectTypeOf<Parameters<Process>[0]["params"]>().toEqualTypeOf<{
    readonly mode?: string;
  }>();
});

test("computed processor stages preserve their runtime declarations", () => {
  for (const stage of ["upload", "access"] as const) {
    const plugin = definePlugin({
      kind: "processor",
      id: "example.dynamic",
      version: "1.0.0",
      defaultLocale: "en-US",
      messages: { "en-US": { "package.name": "Dynamic" } },
      stages: {
        [stage]: {
          configSchemaVersion: 1,
          async createInstance() {
            return {
              async process() {
                return { status: "pass" as const };
              },
            };
          },
        },
      },
    });
    expect(plugin.module.stages[stage]?.createInstance).toBeFunction();
  }
});

test("manual post-save parameters are inferred separately from fixed configuration", () => {
  const plugin = definePlugin({
    kind: "processor",
    id: "example.manual",
    version: "1.0.0",
    defaultLocale: "en",
    messages: { en: { "package.name": "Manual", tint: "Tint" } },
    stages: {
      post_save: {
        configSchemaVersion: 1,
        manual: {
          kind: "transform",
          direct: true,
          external: false,
          paramsSchema: {
            type: "object",
            properties: {
              tint: {
                type: "string",
                enum: ["warm", "cool"],
                "x-ui": { labelKey: "tint" },
              },
              count: { type: "integer" },
            },
          },
        },
        async createInstance() {
          return {
            async process(input) {
              expectTypeOf(input.manual?.params.count).toEqualTypeOf<
                number | undefined
              >();
              return { status: "pass" };
            },
          };
        },
      },
    },
  });
  const manifest = plugin.manifest.stages.post_save;
  expect(manifest.manual?.paramsSchema?.properties?.tint?.enum).toEqual([
    "warm",
    "cool",
  ]);
  expect(manifest).not.toHaveProperty("paramsSchema");
  type Process = Awaited<
    ReturnType<typeof plugin.module.stages.post_save.createInstance>
  >["process"];
  expectTypeOf<Parameters<Process>[0]["manual"]>().toEqualTypeOf<
    | {
        readonly params: {
          readonly tint?: "warm" | "cool";
          readonly count?: number;
        };
      }
    | undefined
  >();
});

test("existing post-save definitions keep accepting PostSaveProcessInput", () => {
  const plugin = definePlugin({
    kind: "processor",
    id: "example.automatic",
    version: "1.0.0",
    defaultLocale: "en",
    messages: { en: { "package.name": "Automatic" } },
    stages: {
      post_save: {
        configSchemaVersion: 1,
        async createInstance() {
          return {
            async process() {
              return { status: "pass" };
            },
          };
        },
      },
    },
  });
  expect(plugin.manifest.stages.post_save).not.toHaveProperty("manual");
  type Process = Awaited<
    ReturnType<typeof plugin.module.stages.post_save.createInstance>
  >["process"];
  expectTypeOf<
    PostSaveProcessInput extends Parameters<Process>[0] ? true : false
  >().toEqualTypeOf<true>();
});
