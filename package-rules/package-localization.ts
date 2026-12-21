import {
  DeclarationError,
  schemaEntries,
  type Json,
  type Schema,
} from "./schema";

export interface MessageCatalog {
  defaultLocale: string;
  messages: Record<string, Record<string, string>>;
}

export type PackageLocalization = MessageCatalog;

export interface FieldTextHints {
  labelKey?: string;
  descriptionKey?: string;
  enumKeys?: readonly string[];
}

export function isCanonicalLocale(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false;
  try {
    return Intl.getCanonicalLocales(value)[0] === value;
  } catch {
    return false;
  }
}

function canonicalTag(locale: string): string | null {
  try {
    return Intl.getCanonicalLocales(locale)[0] ?? null;
  } catch {
    return null;
  }
}

function localeCandidates(
  locale: string,
  fallbacks: readonly string[],
): string[] {
  const candidates: string[] = [];
  for (const item of [locale, ...fallbacks]) {
    const tag = canonicalTag(item);
    if (!tag) continue;
    candidates.push(tag, tag.split("-")[0]!);
  }
  return [...new Set(candidates)];
}

function findMessage(
  resource: MessageCatalog,
  locale: string,
  key: string,
): string | undefined {
  for (const tag of localeCandidates(locale, [resource.defaultLocale])) {
    const dictionary = resource.messages[tag];
    const value =
      dictionary && Object.hasOwn(dictionary, key)
        ? dictionary[key]
        : undefined;
    if (value !== undefined) return value;
  }
}

/** Resolve author-owned message key with fallback to base language and defaultLocale. */
export function messageText(
  resource: MessageCatalog,
  locale: string,
  key: string,
): string {
  return findMessage(resource, locale, key) ?? key;
}

/** Resolve author-owned message key with `{name}` parameter interpolation. */
export function formatMessage(
  resource: MessageCatalog,
  locale: string,
  key: string,
  params: Record<string, string | number> = {},
): string {
  return messageText(resource, locale, key).replace(
    /\{(\w+)\}/g,
    (match, name: string) =>
      Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

export function sanitizePlainMessage(text: string, maxLength = 500): string {
  return text
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "")
    .trim()
    .slice(0, maxLength);
}

/**
 * Read administrator-configured localized text (`x-localized: true`).
 * Falls back across current locale -> base language -> site/package fallbacks -> first non-empty translation.
 * Returns "" when unset or explicitly cleared in all languages.
 */
export function resolveLocalizedValue(
  value: Json | undefined,
  locale: string,
  fallbacks: readonly string[] = [],
): string {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const dict = value as Record<string, Json>;
  for (const tag of localeCandidates(locale, fallbacks)) {
    const entry = Object.hasOwn(dict, tag) ? dict[tag] : undefined;
    if (typeof entry === "string" && entry.length > 0) return entry;
  }
  for (const entry of Object.values(dict)) {
    if (typeof entry === "string" && entry.length > 0) return entry;
  }
  return "";
}

export function fieldText(
  resource: MessageCatalog,
  locale: string,
  hints: FieldTextHints = {},
): {
  label?: string;
  description?: string;
  enumLabels?: string[];
} {
  return {
    label: hints.labelKey
      ? messageText(resource, locale, hints.labelKey)
      : undefined,
    description: hints.descriptionKey
      ? messageText(resource, locale, hints.descriptionKey)
      : undefined,
    enumLabels: hints.enumKeys?.map((key) =>
      messageText(resource, locale, key),
    ),
  };
}

export type LocalizedPackage<T> = T & { name: string; description: string };

export function localizePackage<T extends PackageLocalization>(
  resource: T,
  locale: string,
): LocalizedPackage<T> {
  return {
    ...resource,
    name: messageText(resource, locale, "package.name"),
    description: findMessage(resource, locale, "package.description") ?? "",
  };
}

function assertPlainObject(v: unknown): asserts v is Record<string, unknown> {
  if (
    !v ||
    typeof v !== "object" ||
    Array.isArray(v) ||
    Object.getPrototypeOf(v) !== Object.prototype
  )
    throw new Error("Expected a JSON object");
}

export function assertMessageCatalog(resource: MessageCatalog): void {
  if (!isCanonicalLocale(resource.defaultLocale))
    throw new Error("Invalid default locale");
  assertPlainObject(resource.messages);
  const defaults = resource.messages[resource.defaultLocale];
  assertPlainObject(defaults);
  for (const [locale, dictionary] of Object.entries(resource.messages)) {
    if (!isCanonicalLocale(locale))
      throw new Error(`Invalid locale: ${locale}`);
    assertPlainObject(dictionary);
    for (const [key, value] of Object.entries(dictionary)) {
      if (!key.trim() || typeof value !== "string" || !value.trim())
        throw new Error("Invalid message entry");
      if (!Object.hasOwn(defaults, key))
        throw new Error(`Missing default locale message for key: ${key}`);
    }
  }
}

export function assertMessageKey(
  resource: MessageCatalog,
  key: unknown,
): asserts key is string {
  if (typeof key !== "string" || !key.trim())
    throw new Error("Expected non-empty message key");
  const defaults = resource.messages?.[resource.defaultLocale];
  if (!defaults || !Object.hasOwn(defaults, key))
    throw new Error(`Unknown message key: ${key}`);
}

export function assertFieldHints(resource: MessageCatalog, node: Schema): void {
  if (
    "title" in (node as Record<string, unknown>) ||
    "description" in (node as Record<string, unknown>)
  )
    throw new Error(
      "Use x-ui message keys instead of inline title or description",
    );
  if (!("x-ui" in node) || node["x-ui"] === undefined) return;
  const ui = node["x-ui"] as Record<string, unknown>;
  assertPlainObject(ui);
  if (
    Object.keys(ui).some(
      (k) =>
        ![
          "labelKey",
          "descriptionKey",
          "enumKeys",
          "widget",
          "groupKey",
          "order",
          "advanced",
          "visibleWhen",
        ].includes(k),
    )
  )
    throw new Error("Unsupported UI hint");
  if (ui.labelKey !== undefined) assertMessageKey(resource, ui.labelKey);
  if (ui.descriptionKey !== undefined)
    assertMessageKey(resource, ui.descriptionKey);
  if (ui.groupKey !== undefined) assertMessageKey(resource, ui.groupKey);
  if (ui.enumKeys !== undefined) {
    if (
      !Array.isArray(ui.enumKeys) ||
      !Array.isArray(node.enum) ||
      ui.enumKeys.length !== node.enum.length
    )
      throw new Error("enumKeys must match enum length");
    for (const key of ui.enumKeys) assertMessageKey(resource, key);
  }
  if (
    ui.widget !== undefined &&
    (typeof ui.widget !== "string" ||
      !["textarea", "password"].includes(ui.widget) ||
      node.type !== "string")
  )
    throw new Error("Invalid widget");
  if (
    ui.order !== undefined &&
    (typeof ui.order !== "number" || !Number.isFinite(ui.order))
  )
    throw new Error("Invalid order");
  if (ui.advanced !== undefined && typeof ui.advanced !== "boolean")
    throw new Error("Invalid advanced flag");
  if (ui.visibleWhen !== undefined) {
    assertPlainObject(ui.visibleWhen);
    if (
      typeof ui.visibleWhen.path !== "string" ||
      !ui.visibleWhen.path.startsWith("/") ||
      ui.visibleWhen.equals === undefined ||
      Object.keys(ui.visibleWhen).some((k) => !["path", "equals"].includes(k))
    )
      throw new Error("Invalid visibility condition");
  }
}

export function assertPackageLocalization(
  resource: Record<string, unknown>,
): void {
  for (const key of ["nameKey", "descriptionKey"])
    if (Object.hasOwn(resource, key))
      throw new DeclarationError(`/${key}: Unknown manifest field`);
  if (
    ["name", "description", "content", "translations", "uiHints"].some(
      (k) => k in resource,
    )
  )
    throw new DeclarationError("/: Use message keys and inline x-ui hints");
  try {
    const catalog = resource as unknown as MessageCatalog;
    assertMessageCatalog(catalog);
    assertMessageKey(catalog, "package.name");
  } catch (error) {
    throw new DeclarationError(
      `/messages: ${error instanceof Error ? error.message : "Invalid catalog"}`,
    );
  }
}

export function assertSchemaFieldMessages(
  resource: MessageCatalog,
  schema?: Schema,
  paramsSchema?: Schema,
): void {
  for (const { node, path } of [
    ...(schema
      ? schemaEntries(schema).map((entry) => ({
          ...entry,
          path: "/configSchema" + entry.path,
        }))
      : []),
    ...(paramsSchema
      ? schemaEntries(paramsSchema).map((entry) => ({
          ...entry,
          path: "/paramsSchema" + entry.path,
        }))
      : []),
  ]) {
    try {
      assertFieldHints(resource, node);
    } catch (error) {
      throw new DeclarationError(
        `${path}: ${error instanceof Error ? error.message : "Invalid field hints"}`,
      );
    }
  }
}
