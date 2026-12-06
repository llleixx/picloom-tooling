/** Browser-only public contract and helpers for Picloom themes. */
export type Json =
  | null
  | boolean
  | number
  | string
  | Json[]
  | { [key: string]: Json };

export type Config = Record<string, Json>;
export type Page = "home" | "login";
export type Locale = string;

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

export interface FieldHint<MKey extends string = string> {
  labelKey?: MKey;
  descriptionKey?: MKey;
  enumKeys?: readonly MKey[];
  groupKey?: MKey;
  order?: number;
  advanced?: boolean;
  widget?: "textarea" | "password";
  visibleWhen?: { path: string; equals: Json };
}

export interface Field<MKey extends string = string> {
  $schema?: string;
  type:
    | "object"
    | "array"
    | "string"
    | "number"
    | "integer"
    | "boolean"
    | "null";
  properties?: Record<string, Field<MKey>>;
  items?: Field<MKey>;
  required?: readonly string[];
  additionalProperties?: false;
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
  format?: SchemaFormat;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  allOf?: readonly Constraint[];
  anyOf?: readonly Constraint[];
  oneOf?: readonly Constraint[];
  not?: Constraint;
  if?: Constraint;
  then?: Constraint;
  else?: Constraint;
  "x-localized"?: boolean;
  "x-ui"?: FieldHint<MKey>;
}

export type Constraint = Omit<
  Partial<Field>,
  "properties" | "items" | "default" | "x-ui" | "x-localized"
> & {
  properties?: Record<string, Constraint>;
  items?: Constraint;
  default?: never;
  "x-ui"?: never;
  "x-localized"?: never;
};

export type ThemeConfigSchema<MKey extends string = string> = Field<MKey> & {
  type: "object";
};

// --- Compile-time Theme Config Inference ---

type Simplify<T> = { [K in keyof T]: T[K] } & {};

type RequiredKeys<S> = S extends { readonly required: readonly (infer K)[] }
  ? Extract<K, string>
  : never;

type InferThemeScalar<N> = N extends { readonly "x-localized": true }
  ? Readonly<Record<string, string>>
  : N extends { readonly const: infer C }
    ? C
    : N extends { readonly enum: readonly (infer E)[] }
      ? E
      : N extends { readonly type: "string" }
        ? string
        : N extends { readonly type: "number" | "integer" }
          ? number
          : N extends { readonly type: "boolean" }
            ? boolean
            : N extends { readonly type: "null" }
              ? null
              : Json;

type InferThemeNode<N> = N extends {
  readonly type: "array";
  readonly items: infer I;
}
  ? readonly InferThemeNode<I>[]
  : N extends { readonly type: "object"; readonly properties: infer P }
    ? string extends keyof P
      ? Readonly<Config>
      : Simplify<
          {
            readonly [K in keyof P as K extends RequiredKeys<N>
              ? K
              : never]: InferThemeNode<P[K]>;
          } & {
            readonly [K in keyof P as K extends RequiredKeys<N>
              ? never
              : K]?: InferThemeNode<P[K]>;
          }
        >
    : N extends { readonly type: "object" }
      ? Readonly<Record<string, never>>
      : InferThemeScalar<N>;

export type InferThemeConfig<S> = [S] extends [undefined]
  ? Readonly<Record<string, never>>
  : ThemeConfigSchema extends S
    ? Readonly<Config>
    : InferThemeNode<S>;

export interface Manifest {
  id: string;
  version: string;
  apiVersion: 1;
  author?: string;
  defaultLocale: Locale;
  pages: Partial<Record<Page, { entry: string; styles?: string[] }>>;
  styles?: string[];
  preview?: string;
  configSchema: ThemeConfigSchema;
  messages: Record<Locale, Record<string, string>>;
}

export type ThemeManifest = Manifest;

export interface ThemeView {
  manifest: Manifest;
  config: Config;
  baseUrl: string;
  source: "builtin" | "external";
}

export interface InstalledTheme extends ThemeView {
  active: boolean;
  compatible: boolean;
  canUninstall: boolean;
}

export interface Profile {
  id: string;
  name: string;
  enabled: boolean;
  available: boolean;
  maxUploadBytes: number;
  allowedMimeTypes: string[];
  reason: string | null;
}

export interface Upload {
  id: string;
  name: string;
  size: number;
  profileName: string;
  sourceUrl?: string;
  status:
    | "queued"
    | "uploading"
    | "processing"
    | "success"
    | "failed"
    | "cancelled";
  progress: number;
  resumable?: boolean;
  error?: string;
  result?: { id: string; url: string };
}

export type OrganizationKind = "tags" | "collections";

export interface OrganizationItem {
  id: string;
  name: string;
}

export interface OrganizationSelection {
  tagIds: readonly string[];
  collectionIds: readonly string[];
}

export interface Snapshot {
  organization: OrganizationSelection;
  page: Page;
  site: {
    name: string;
    description: string;
    logoUrl: string;
    faviconUrl: string;
  };
  user: { name: string } | null;
  locale: Locale;
  locales: readonly Locale[];
  languages: readonly { tag: string; name: string; direction: string }[];
  defaultLocale: string;
  mode: "light" | "dark" | "auto";
  dark: boolean;
  profiles: readonly Profile[];
  selectedProfileId: string;
  uploads: readonly Upload[];
  loading: boolean;
  error: string;
  login: {
    busy: boolean;
    error: string;
    expired: boolean;
    unavailable: boolean;
  };
  copy: { format: string; auto: boolean; formats: readonly string[] };
  notice: string;
}

export interface ThemeContext<
  TConfig = Config,
  TKey extends string = string,
> {
  apiVersion: 1;
  config: TConfig;
  getSnapshot(): Snapshot;
  subscribe(listener: (snapshot: Snapshot) => void): () => void;
  asset(path: string): string;
  t(key: TKey, params?: Record<string, string | number>): string;
  localized(value: Json | Record<string, string> | undefined): string;
  setLocale(locale: Locale): void;
  setMode(mode: Snapshot["mode"]): void;
  navigate(page: Page | "app"): void;
  selectProfile(id: string): void;
  refresh(): Promise<void>;
  organization: {
    list(
      kind: OrganizationKind,
      query?: { q?: string; limit?: number; offset?: number },
    ): Promise<{ items: OrganizationItem[]; total: number }>;
    create(kind: OrganizationKind, name: string): Promise<OrganizationItem>;
    select(selection: OrganizationSelection): void;
  };
  uploads: {
    add(files: File[]): void;
    addUrls(urls: string[]): void;
    cancel(id: string): Promise<void>;
    resume(id: string): void;
    dismiss(id: string): Promise<void>;
  };
  links: {
    format(url: string): string;
    copy(url: string): Promise<void>;
    copyAll(): Promise<void>;
    setPreferences(format: string, auto: boolean): void;
  };
  login(username: string, password: string): Promise<void>;
  logout(): Promise<void>;
}

export interface ThemeModule<
  TConfig = Config,
  TKey extends string = string,
> {
  mount(
    container: HTMLElement,
    context: ThemeContext<TConfig, TKey>,
  ): { dispose(): void } | Promise<{ dispose(): void }>;
}

export interface DefinedTheme<
  TConfig = Config,
  TKey extends string = string,
> extends ThemeModule<TConfig, TKey> {
  readonly manifest: Manifest;
}

export type ThemeContextOf<T extends DefinedTheme<any, any>> =
  T extends DefinedTheme<infer C, infer K> ? ThemeContext<C, K> : never;

type MessageKeyOf<
  M extends Record<string, Record<string, string>>,
  DL extends keyof M & string,
> = keyof M[DL] & string;

export function defineTheme<
  const M extends Record<string, Record<string, string>>,
  const DL extends keyof M & string,
  const S extends ThemeConfigSchema<MessageKeyOf<M, DL>> | undefined = undefined,
>(spec: {
  id: string;
  version: string;
  apiVersion?: 1;
  author?: string;
  defaultLocale: DL;
  messages: M & Record<NoInfer<DL>, { "package.name": string }>;
  pages?:
    | readonly Page[]
    | Partial<Record<Page, { styles?: readonly string[] }>>;
  styles?: readonly string[];
  preview?: string;
  configSchema?: S;
  mount(
    container: HTMLElement,
    context: ThemeContext<InferThemeConfig<S>, MessageKeyOf<M, DL>>,
  ): { dispose(): void } | Promise<{ dispose(): void }>;
}): DefinedTheme<InferThemeConfig<S>, MessageKeyOf<M, DL>> {
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
  const pages: Partial<Record<Page, { entry: string; styles?: string[] }>> = {};
  if (!spec.pages) {
    pages.home = { entry: "entry.js" };
    pages.login = { entry: "entry.js" };
  } else if (Array.isArray(spec.pages)) {
    for (const p of spec.pages as readonly Page[]) {
      pages[p] = { entry: "entry.js" };
    }
  } else {
    const record = spec.pages as Partial<
      Record<Page, { styles?: readonly string[] }>
    >;
    for (const [k, val] of Object.entries(record)) {
      if (!val) continue;
      pages[k as Page] = {
        entry: "entry.js",
        ...(val.styles?.length ? { styles: [...val.styles] } : {}),
      };
    }
  }

  const manifest: Manifest = {
    id: spec.id,
    version: spec.version,
    apiVersion: (spec.apiVersion ?? 1) as 1,
    ...(spec.author !== undefined ? { author: spec.author } : {}),
    defaultLocale: spec.defaultLocale,
    messages: clone(spec.messages as Record<string, Record<string, string>>),
    pages,
    ...(spec.styles?.length ? { styles: [...spec.styles] } : {}),
    ...(spec.preview !== undefined ? { preview: spec.preview } : {}),
    configSchema: spec.configSchema
      ? clone(spec.configSchema as ThemeConfigSchema)
      : { type: "object", properties: {}, additionalProperties: false },
  };

  return {
    manifest,
    mount: spec.mount,
  };
}

/** Check whether a DOM event target is an editable text input/textarea/contentEditable. */
export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

/** Extract files or HTTP(S) image URLs from a ClipboardEvent's DataTransfer. */
export function extractClipboardUploads(
  data: DataTransfer | null | undefined,
): { files: File[]; urls: string[] } {
  if (!data) return { files: [], urls: [] };
  const files = Array.from(data.files ?? []);
  if (files.length > 0) return { files, urls: [] };
  const text = data.getData("text/plain")?.trim() ?? "";
  const urls = text
    .split(/\s+/)
    .filter((line) => /^https?:\/\/\S+$/i.test(line));
  return { files: [], urls };
}

/** Format a byte count into a compact human-readable label (B, KB, MB, GB). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  return `${value >= 10 || Number.isInteger(value) ? Math.round(value) : value.toFixed(1)} ${units[index]}`;
}
