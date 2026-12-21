import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import type {
  Config,
  FileContext,
  FileInput,
  InstanceServices,
  Json,
  Metadata,
  OrganizationWriter,
  OutputToken,
  PipelineContext,
  PipelineData,
} from "./api";
import { PluginError } from "./errors";
import { safePath } from "./fs";

export function createMemoryFile(
  bytes: Uint8Array,
  metadata: Partial<Metadata> = {},
  signal?: AbortSignal,
): FileInput {
  const meta: Metadata = Object.freeze({
    mimeType: metadata.mimeType === undefined ? "image/png" : metadata.mimeType,
    byteSize:
      metadata.byteSize === undefined ? bytes.byteLength : metadata.byteSize,
    width: metadata.width ?? null,
    height: metadata.height ?? null,
    ...(metadata.animated !== undefined ? { animated: metadata.animated } : {}),
    ...(metadata.alpha !== undefined ? { alpha: metadata.alpha } : {}),
  });
  return {
    metadata: meta,
    async openRead() {
      signal?.throwIfAborted();
      return new Blob([bytes as Uint8Array<ArrayBuffer>]).stream();
    },
    async readBytes(options) {
      signal?.throwIfAborted();
      options?.signal?.throwIfAborted();
      if (
        options?.maxBytes !== undefined &&
        bytes.byteLength > options.maxBytes
      ) {
        throw new PluginError("RESOURCE_LIMIT", "File exceeds size limit");
      }
      return new Uint8Array(bytes);
    },
  };
}

export function createTestOutputStore(signal?: AbortSignal) {
  const outputs = new WeakMap<OutputToken, Uint8Array>();
  return {
    async writeOutput(
      source: ReadableStream<Uint8Array> | Uint8Array,
    ): Promise<OutputToken> {
      signal?.throwIfAborted();
      let data: Uint8Array;
      if (source instanceof Uint8Array) {
        data = new Uint8Array(source);
      } else {
        const reader = source.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        const abort = () => {
          void reader.cancel(signal?.reason).catch(() => {});
        };
        signal?.addEventListener("abort", abort, { once: true });
        try {
          for (;;) {
            signal?.throwIfAborted();
            const next = await reader.read();
            signal?.throwIfAborted();
            if (next.done) break;
            chunks.push(next.value);
            total += next.value.byteLength;
          }
          data = Buffer.concat(chunks, total);
        } finally {
          signal?.removeEventListener("abort", abort);
          reader.releaseLock();
        }
      }
      const token = Object.freeze({}) as OutputToken;
      outputs.set(token, data);
      return token;
    },
    readOutput(token: OutputToken): Uint8Array {
      const value = outputs.get(token);
      if (!value) throw new Error("Unknown output token");
      return value;
    },
  };
}

export function createTestFileContext(
  overrides: Partial<FileContext> = {},
): FileContext {
  const ownerId =
    overrides.ownerId !== undefined
      ? overrides.ownerId
      : overrides.origin
        ? overrides.origin.userId
        : "test-owner";
  return {
    id: overrides.id ?? "test-file-id",
    createdAt: overrides.createdAt ?? Date.now(),
    origin: overrides.origin ?? { kind: "upload", userId: ownerId },
    ownerId,
    organization: overrides.organization ?? { tags: [], collections: [] },
  };
}

export { createTestFileContext as createTestRecord };

export function createTestPipelineData(): PipelineData {
  const store = new Map<string, string>();
  return {
    get(ns) {
      const raw = store.get(ns);
      return raw === undefined ? undefined : (JSON.parse(raw) as Json);
    },
    set(ns, value) {
      store.set(ns, JSON.stringify(value));
    },
  };
}

export function createTestOrganization(
  ownerId: string | null = "test-owner",
): OrganizationWriter {
  function requireOwner() {
    if (ownerId === null)
      throw new Error("Organization requires a registered owner");
  }
  const tags = new Map<string, { id: string; name: string }>();
  const collections = new Map<string, { id: string; name: string }>();
  return {
    async listTags() {
      requireOwner();
      return { items: [...tags.values()], total: tags.size };
    },
    async listCollections() {
      requireOwner();
      return { items: [...collections.values()], total: collections.size };
    },
    async ensureTag({ name }) {
      requireOwner();
      const key = name.trim().toLowerCase();
      let item = tags.get(key);
      if (!item) {
        item = { id: `tag-${tags.size + 1}`, name: name.trim() };
        tags.set(key, item);
      }
      return item;
    },
    async ensureCollection({ name }) {
      requireOwner();
      const key = name.trim().toLowerCase();
      let item = collections.get(key);
      if (!item) {
        item = { id: `col-${collections.size + 1}`, name: name.trim() };
        collections.set(key, item);
      }
      return item;
    },
  };
}

export function createTestContext(
  signal = new AbortController().signal,
  ownerId: string | null = "test-owner",
): PipelineContext & {
  organization: OrganizationWriter;
  logs: Array<{
    level: string;
    event: string;
    fields?: Record<string, unknown>;
  }>;
} {
  const logs: Array<{
    level: string;
    event: string;
    fields?: Record<string, unknown>;
  }> = [];
  return {
    signal,
    requestId: "test-request",
    data: createTestPipelineData(),
    organization: createTestOrganization(ownerId),
    logs,
    log(level, event, fields) {
      logs.push({ level, event, fields });
    },
  };
}

export function createTestServices<
  TSecrets extends Record<string, any> = Config,
>(
  options: {
    secrets?: TSecrets;
    packageRoot?: string;
  } = {},
): InstanceServices<TSecrets> & {
  disposeWorkers(): void;
  logs: Array<{
    level: string;
    event: string;
    fields?: Record<string, unknown>;
  }>;
} {
  function freeze(value: unknown) {
    if (value && typeof value === "object") {
      for (const child of Object.values(value)) freeze(child);
      Object.freeze(value);
    }
  }
  const secrets = structuredClone(options.secrets ?? ({} as TSecrets));
  freeze(secrets);
  const root = resolve(options.packageRoot ?? process.cwd());
  const workers = new Set<Worker>();
  const logs: Array<{
    level: string;
    event: string;
    fields?: Record<string, unknown>;
  }> = [];

  return {
    images: { sharp },
    package: {
      async resolveAsset(rel) {
        const full = await safePath(root, rel);
        if (!(await Bun.file(full).exists()))
          throw new PluginError("NOT_FOUND", `Asset not found: ${rel}`);
        return full;
      },
      async readAsset(rel) {
        const full = await safePath(root, rel);
        return new Uint8Array(await readFile(full));
      },
      async openAsset(rel) {
        const full = await safePath(root, rel);
        return Bun.file(full).stream();
      },
      createWorker(entry) {
        const target = resolve(root, entry);
        const worker = new Worker(pathToFileURL(target).href);
        workers.add(worker);
        return worker;
      },
    },
    logs,
    log(level, event, fields) {
      logs.push({ level, event, fields });
    },
    async readSecrets() {
      return secrets;
    },
    disposeWorkers() {
      for (const w of workers) w.terminate();
      workers.clear();
    },
  };
}
