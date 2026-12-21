const RESERVED_WINDOWS_SEGMENT =
  /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

/** Lowercase dot/hyphen/underscore package identifier (1-100 chars, no trailing dot). */
export function isValidPackageId(
  value: unknown,
  options: { allowBuiltin?: boolean } = {},
): value is string {
  if (
    typeof value !== "string" ||
    !/^[a-z][a-z0-9._-]{0,99}$/.test(value) ||
    value.endsWith(".")
  )
    return false;
  if (!options.allowBuiltin && value.startsWith("builtin.")) return false;
  return true;
}

/** Standard SemVer version string (1-64 chars). */
export function isValidVersion(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 64 &&
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(
      value,
    )
  );
}

/** Safe relative archive/package asset path without traversal, spaces at end, or reserved names. */
export function assetPath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 240 &&
    !/[\\:< >"|?#*\x00-\x1f\x7f]/.test(value) &&
    value
      .split("/")
      .every(
        (part) =>
          !!part &&
          part !== "." &&
          part !== ".." &&
          !/[. ]$/.test(part) &&
          !RESERVED_WINDOWS_SEGMENT.test(part),
      )
  );
}

/** Validated relative logical/storage key (up to 2048 chars, forward-slash separated). */
export function isValidLogicalKey(key: unknown): key is string {
  return (
    typeof key === "string" &&
    key.length > 0 &&
    key.length <= 2048 &&
    !/[\\\x00-\x1f\x7f?#:]/.test(key) &&
    key
      .split("/")
      .every((segment) => !!segment && segment !== "." && segment !== "..")
  );
}

export function themeAssetUrl(baseUrl: string, path: string): string {
  const prefix = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
  return prefix + path.split("/").map(encodeURIComponent).join("/");
}
