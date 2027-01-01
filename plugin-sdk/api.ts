import type {
  Config,
  Json,
  LogFields,
  LogLevel,
  PluginLocalization,
} from "./config";
import type {
  ConfigSchema,
  InferFullConfig,
  InferParams,
  InferPublicConfig,
  InferSecretConfig,
  ParameterValue,
  ParamsSchema,
} from "./schema";
import { PluginError, isPluginError, type PluginErrorCode } from "./errors";

export { PluginError, isPluginError, type PluginErrorCode };
export type { Config, Json, LogFields, LogLevel };

export type Kind = "path" | "storage" | "processor";
export type PluginKind = Kind;
export type Stage = "upload" | "access" | "post_save";
export type Locator = string | Config | null;
export type Parameters = Partial<Record<string, ParameterValue>>;
export type Query = Record<string, string[]>;

export interface Metadata {
  mimeType: string | null;
  byteSize: number | null;
  width: number | null;
  height: number | null;
  animated?: boolean;
  alpha?: boolean;
}

export interface FileInput {
  readonly metadata: Readonly<Metadata>;
  openRead(): Promise<ReadableStream<Uint8Array>>;
  /** Safely read the complete file into memory within `maxBytes` under the active AbortSignal. */
  readBytes(options?: {
    maxBytes?: number;
    signal?: AbortSignal;
  }): Promise<Uint8Array>;
}

declare const outputToken: unique symbol;

/** Opaque token produced after a replacement stream or buffer has been written. */
export interface OutputToken {
  readonly [outputToken]: true;
}

export interface Context {
  readonly signal: AbortSignal;
  readonly requestId: string;
  log(level: LogLevel, event: string, fields?: LogFields): void;
}

export interface PipelineDataReader {
  get(namespace: string): Json | undefined;
}

export interface PipelineData extends PipelineDataReader {
  set(namespace: string, value: Json): void;
}

export interface PipelineContext extends Context {
  readonly data: PipelineData;
}

export interface FileOrigin {
  readonly kind: "upload" | "import";
  readonly userId: string | null;
}

export interface OrganizationItem {
  readonly id: string;
  readonly name: string;
}

export interface FileOrganization {
  readonly tags: readonly OrganizationItem[];
  readonly collections: readonly OrganizationItem[];
}

export interface OrganizationUpdate {
  readonly tagIds?: readonly string[];
  readonly collectionIds?: readonly string[];
}

export interface FileContext {
  readonly id: string;
  readonly createdAt: number;
  readonly origin: Readonly<FileOrigin>;
  readonly ownerId: string | null;
  readonly organization: Readonly<FileOrganization>;
}

export interface OrganizationQuery {
  q?: string;
  limit?: number;
  offset?: number;
}

export interface OrganizationPage {
  items: OrganizationItem[];
  total: number;
}

export interface OrganizationReader {
  listTags(query?: OrganizationQuery): Promise<OrganizationPage>;
  listCollections(query?: OrganizationQuery): Promise<OrganizationPage>;
}

export interface OrganizationWriter extends OrganizationReader {
  ensureTag(input: { name: string }): Promise<OrganizationItem>;
  ensureCollection(input: { name: string }): Promise<OrganizationItem>;
}

export interface UploadProcessContext extends PipelineContext {
  readonly organization: OrganizationWriter;
}

export interface PostSaveContext extends PipelineContext {
  readonly organization: OrganizationWriter;
}

export interface UploadProcessInput<P = Readonly<Parameters>> {
  readonly params: P;
  readonly file: FileInput;
  readonly limits: {
    readonly maxDimension: number;
    readonly maxPixels: number;
  };
  readonly record: FileContext;
  writeOutput(
    source: ReadableStream<Uint8Array> | Uint8Array,
  ): Promise<OutputToken>;
}

export interface AccessProcessorInput<P = Readonly<Parameters>> {
  readonly params: P;
  readonly limits: {
    readonly maxDimension: number;
    readonly maxPixels: number;
  };
  readonly metadata: Readonly<Metadata>;
  getFile(): Promise<FileInput>;
  writeOutput(
    source: ReadableStream<Uint8Array> | Uint8Array,
  ): Promise<OutputToken>;
}

export type PostSaveDisposition = "pass" | "block" | "delete";

interface PostSaveResultFields {
  readonly organization?: OrganizationUpdate;
  readonly details?: Config;
}

export type PostSaveResult = PostSaveResultFields &
  (
    | { readonly status: "pass" | "block" | "delete" }
    | { readonly status: "replace"; readonly output: OutputToken }
  );

export interface PostSaveStepResult extends PostSaveResultFields {
  readonly status: PostSaveResult["status"];
  readonly stepId: string;
  readonly pluginId: string;
  readonly pluginVersion: string;
  readonly completedAt: number;
}

export interface PostSaveProcessInput<P = Parameters> {
  /** Only present for independent runs. Automatic pipelines retain their fixed configuration. */
  readonly manual?: { readonly params: Readonly<P> };
  readonly operationId: string;
  readonly record: FileContext;
  readonly publicPath: string;
  readonly currentDisposition: PostSaveDisposition;
  readonly previousResults: readonly Readonly<PostSaveStepResult>[];
  readonly url: string;
  readonly file: FileInput;
  readonly limits: {
    readonly maxDimension: number;
    readonly maxPixels: number;
  };
  writeOutput(
    source: ReadableStream<Uint8Array> | Uint8Array,
  ): Promise<OutputToken>;
}

export interface Runtime {
  dispose?(): void | Promise<void>;
}

export interface PathPlugin extends Runtime {
  generate(
    input: {
      readonly record: FileContext;
      readonly metadata: Readonly<Metadata>;
      readonly originalName?: string;
    },
    context: Context,
  ): Promise<{ logicalKey: string; storageKey?: string }>;
}

export type ReadResult =
  | {
      type: "stream";
      stream: ReadableStream<Uint8Array>;
    }
  | {
      type: "redirect";
      url: string;
      expiresAt?: number;
    };

export interface StoragePlugin extends Runtime {
  write(
    input: {
      operationId: string;
      fileId: string;
      storageKey: string;
      file: FileInput;
    },
    context: Context,
  ): Promise<{ locator?: Locator }>;
  read(
    input: { storageKey: string; locator: Locator; mode: "auto" | "stream" },
    context: Context,
  ): Promise<ReadResult>;
  delete(
    input: { operationId: string; storageKey: string; locator: Locator },
    context: Context,
  ): Promise<void>;
  listFiles?(
    input: { scope?: string; cursor?: string; limit: number },
    context: Context,
  ): Promise<{
    items: Array<{
      storageKey: string;
      locator?: Locator;
      byteSize?: number;
      mimeType?: string;
    }>;
    nextCursor: string | null;
  }>;
}

export type UploadResult =
  | { status: "pass"; organization?: OrganizationUpdate }
  | {
      status: "replace";
      output: OutputToken;
      organization?: OrganizationUpdate;
    }
  | { status: "reject"; reason: string }
  | { status: "unsupported"; reason?: string };

export interface UploadPlugin<P = Readonly<Parameters>> extends Runtime {
  process(
    input: UploadProcessInput<P>,
    context: UploadProcessContext,
  ): Promise<UploadResult>;
}

export type ImageProcessResult =
  | { status: "pass" }
  | { status: "replace"; output: OutputToken }
  | { status: "reject"; reason: string }
  | { status: "unsupported"; reason?: string };

export interface AccessPlugin<P = Readonly<Parameters>> extends Runtime {
  process(
    input: AccessProcessorInput<P>,
    context: PipelineContext,
  ): Promise<ImageProcessResult>;
}

export interface PostSavePlugin<P = Parameters> extends Runtime {
  process(
    input: PostSaveProcessInput<P>,
    context: PostSaveContext,
  ): Promise<PostSaveResult>;
}

export interface Runtimes {
  path: PathPlugin;
  storage: StoragePlugin;
  upload: UploadPlugin;
  access: AccessPlugin;
  post_save: PostSavePlugin;
}

export interface PackageResources {
  /** Resolve a read-only file relative to the package root (e.g. `assets/banner.txt`). */
  resolveAsset(relativePath: string): Promise<string>;
  readAsset(relativePath: string): Promise<Uint8Array>;
  openAsset(relativePath: string): Promise<ReadableStream<Uint8Array>>;
  /** Start a bundled worker script relative to the package root; tracked for instance disposal. */
  createWorker(entry: string): Worker;
}

export interface InstanceServices<TSecrets = Config> {
  readonly images: { readonly sharp: (typeof import("sharp"))["default"] };
  readonly package: PackageResources;
  log(level: LogLevel, event: string, fields?: LogFields): void;
  readSecrets(): Promise<Readonly<TSecrets>>;
}

// --- Static Manifest & Pure Runtime Module ---

export interface ManualProcessing<
  P extends ParamsSchema | undefined = ParamsSchema,
> {
  kind: "transform" | "organize";
  direct: boolean;
  external: boolean;
  paramsSchema?: P;
}

export interface StageManifest {
  manual?: ManualProcessing;
  configSchemaVersion: number;
  configSchema: ConfigSchema;
  paramsSchema?: ParamsSchema;
  cacheable?: boolean;
}

interface BaseManifest<K extends Kind> extends PluginLocalization {
  id: string;
  version: string;
  apiVersion: 1;
  kind: K;
  entry: string;
  workers?: string[];
  author?: string;
}

export type PluginManifest<K extends Kind = Kind> = K extends "path"
  ? BaseManifest<"path"> & {
      configSchemaVersion: number;
      configSchema: ConfigSchema;
    }
  : K extends "storage"
    ? BaseManifest<"storage"> & {
        configSchemaVersion: number;
        configSchema: ConfigSchema;
        localDirectory?: { configPath: string };
        maxFileBytes?: number;
      }
    : K extends "processor"
      ? BaseManifest<"processor"> & {
          stages: Partial<Record<Stage, StageManifest>>;
        }
      : never;

export interface StageModule<
  R extends Runtime = Runtime,
  TFull = Readonly<Config>,
  TPublic = Readonly<Config>,
  TSecrets = Readonly<Config>,
> {
  migrateConfig?(input: {
    from: { pluginVersion: string; configSchemaVersion: number };
    apiVersion: 1;
    config: Config;
  }): Promise<Config>;
  validateConfig?(
    config: TFull,
  ): Promise<Array<{ path?: string; message: string }>>;
  createInstance(input: {
    id: string;
    config: TPublic;
    services: InstanceServices<TSecrets>;
  }): Promise<R>;
}

// Host registries hold modules with different schemas and validate config before calling them.
type RegisteredModule<R extends Runtime> = StageModule<R, any, any, any>;

export type PluginModule<K extends Kind = Kind> = K extends "processor"
  ? {
      stages: {
        upload?: RegisteredModule<UploadPlugin>;
        access?: RegisteredModule<AccessPlugin>;
        post_save?: RegisteredModule<PostSavePlugin>;
      };
    }
  : K extends "path" | "storage"
    ? RegisteredModule<Runtimes[K]>
    : never;

export interface DefinedPlugin<K extends Kind = Kind> {
  readonly manifest: PluginManifest<K>;
  readonly module: PluginModule<K>;
}

// --- Single-Source `definePlugin` Builder ---

type MessageKeyOf<
  M extends Record<string, Record<string, string>>,
  DL extends keyof M & string,
> = keyof M[DL] & string;

interface IdentityInput<
  K extends Kind,
  M extends Record<string, Record<string, string>>,
  DL extends keyof M & string,
> {
  id: string;
  version: string;
  apiVersion?: 1;
  kind: K;
  author?: string;
  defaultLocale: DL;
  messages: M & Record<NoInfer<DL>, { "package.name": string }>;
}

type DeclaredStages<
  K extends string,
  T extends Record<Stage, unknown>,
> = string extends K ? Partial<T> : Pick<T, K & Stage>;

type StageKeys<K extends string> = {
  [P in K]: string extends P
    ? { configSchemaVersion: number; [field: string]: unknown }
    : P extends Stage
      ? object
      : never;
};

type ManualParams<P> = [P] extends [undefined] ? Parameters : InferParams<P>;

type TypedModule<R extends Runtime, S> = StageModule<
  R,
  InferFullConfig<S>,
  InferPublicConfig<S>,
  InferSecretConfig<S>
>;

interface DescriptorInput<
  R extends Runtime,
  S extends ConfigSchema<MKey> | undefined,
  MKey extends string,
> extends TypedModule<R, S> {
  configSchemaVersion: number;
  configSchema?: S;
}

export function definePlugin<
  const K extends Kind,
  const M extends Record<string, Record<string, string>>,
  const DL extends keyof M & string,
  const SK extends string = never,
  const S extends ConfigSchema<MessageKeyOf<M, DL>> | undefined = undefined,
  const SU extends ConfigSchema<MessageKeyOf<M, DL>> | undefined = undefined,
  const PU extends ParamsSchema<MessageKeyOf<M, DL>> | undefined = undefined,
  const SA extends ConfigSchema<MessageKeyOf<M, DL>> | undefined = undefined,
  const PA extends ParamsSchema<MessageKeyOf<M, DL>> | undefined = undefined,
  const SP extends ConfigSchema<MessageKeyOf<M, DL>> | undefined = undefined,
  const PM extends ParamsSchema<MessageKeyOf<M, DL>> | undefined = undefined,
>(
  spec:
    | (IdentityInput<K & "path", M, DL> &
        DescriptorInput<PathPlugin, S, MessageKeyOf<M, DL>>)
    | (IdentityInput<K & "storage", M, DL> &
        DescriptorInput<StoragePlugin, S, MessageKeyOf<M, DL>> & {
          localDirectory?: { configPath: string };
          maxFileBytes?: number;
        })
    | (IdentityInput<K & "processor", M, DL> & {
        stages: StageKeys<SK> & {
          upload?: DescriptorInput<
            UploadPlugin<InferParams<PU>>,
            SU,
            MessageKeyOf<M, DL>
          > & { paramsSchema?: PU };
          access?: DescriptorInput<
            AccessPlugin<InferParams<PA>>,
            SA,
            MessageKeyOf<M, DL>
          > & { paramsSchema?: PA; cacheable?: boolean };
          post_save?: DescriptorInput<
            PostSavePlugin<ManualParams<PM>>,
            SP,
            MessageKeyOf<M, DL>
          > & { manual?: ManualProcessing<PM> };
        };
      }),
): K extends "path"
  ? {
      readonly manifest: PluginManifest<"path">;
      readonly module: TypedModule<PathPlugin, S>;
    }
  : K extends "storage"
    ? {
        readonly manifest: PluginManifest<"storage">;
        readonly module: TypedModule<StoragePlugin, S>;
      }
    : {
        readonly manifest: Omit<PluginManifest<"processor">, "stages"> & {
          stages: DeclaredStages<SK, Record<Stage, StageManifest>>;
        };
        readonly module: {
          stages: DeclaredStages<
            SK,
            {
              upload: TypedModule<UploadPlugin<InferParams<PU>>, SU>;
              access: TypedModule<AccessPlugin<InferParams<PA>>, SA>;
              post_save: TypedModule<PostSavePlugin<ManualParams<PM>>, SP>;
            }
          >;
        };
      };

export function definePlugin(spec: any): DefinedPlugin<any> {
  const rejectManual = (path: string): never => {
    throw new TypeError(`${path}: manual requires the post_save stage`);
  };
  if (spec.manual !== undefined) rejectManual("/manual");
  const emptySchema = () => ({
    type: "object" as const,
    properties: {},
    additionalProperties: false as const,
  });
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
  const base = {
    id: spec.id,
    version: spec.version,
    apiVersion: (spec.apiVersion ?? 1) as 1,
    kind: spec.kind as Kind,
    entry: "index.js",
    ...(spec.author !== undefined ? { author: spec.author } : {}),
    defaultLocale: spec.defaultLocale,
    messages: clone(spec.messages),
  };

  const extractModule = (d: any): StageModule<any> => ({
    createInstance: d.createInstance,
    ...(d.validateConfig ? { validateConfig: d.validateConfig } : {}),
    ...(d.migrateConfig ? { migrateConfig: d.migrateConfig } : {}),
  });

  if (spec.kind === "processor") {
    if (spec.stages?.manual !== undefined) rejectManual("/stages/manual");
    const manifestStages: Partial<Record<Stage, StageManifest>> = {};
    const moduleStages: Record<string, StageModule<any>> = {};
    for (const stage of ["upload", "access", "post_save"] as const) {
      const desc = spec.stages?.[stage];
      if (!desc) continue;
      if (stage !== "post_save" && desc.manual !== undefined)
        rejectManual(`/stages/${stage}/manual`);
      manifestStages[stage] = {
        configSchemaVersion: desc.configSchemaVersion,
        configSchema: desc.configSchema
          ? clone(desc.configSchema)
          : emptySchema(),
        ...(stage === "upload" || stage === "access"
          ? {
              paramsSchema: desc.paramsSchema
                ? clone(desc.paramsSchema)
                : emptySchema(),
            }
          : {}),
        ...(desc.manual !== undefined ? { manual: clone(desc.manual) } : {}),
        ...(stage === "access" && desc.cacheable !== undefined
          ? { cacheable: desc.cacheable }
          : {}),
      };
      moduleStages[stage] = extractModule(desc);
    }
    return {
      manifest: {
        ...base,
        kind: "processor",
        stages: manifestStages,
      },
      module: { stages: moduleStages },
    };
  }

  const configSchema = spec.configSchema
    ? clone(spec.configSchema)
    : emptySchema();
  if (spec.kind === "storage") {
    return {
      manifest: {
        ...base,
        kind: "storage",
        configSchemaVersion: spec.configSchemaVersion,
        configSchema,
        ...(spec.localDirectory
          ? { localDirectory: clone(spec.localDirectory) }
          : {}),
        ...(spec.maxFileBytes !== undefined
          ? { maxFileBytes: spec.maxFileBytes }
          : {}),
      },
      module: extractModule(spec),
    };
  }

  return {
    manifest: {
      ...base,
      kind: "path",
      configSchemaVersion: spec.configSchemaVersion,
      configSchema,
    },
    module: extractModule(spec),
  };
}
