export const pluginErrorCodes = [
  "INVALID_CONFIG",
  "INVALID_INPUT",
  "ACCESS_DENIED",
  "NOT_FOUND",
  "CONFLICT",
  "RESOURCE_LIMIT",
  "RATE_LIMITED",
  "UNSUPPORTED",
  "NETWORK",
  "IO",
  "INVALID_DATA",
  "SERVICE",
  "FAILED",
] as const;

export type PluginErrorCode = (typeof pluginErrorCodes)[number];

export function normalizePluginErrorCode(code: string): PluginErrorCode {
  return pluginErrorCodes.includes(code as PluginErrorCode)
    ? (code as PluginErrorCode)
    : "FAILED";
}

export interface PluginErrorOptions {
  retryable?: boolean;
  cause?: unknown;
}

export class PluginError extends Error {
  readonly retryable: boolean;

  constructor(
    public code: PluginErrorCode,
    message: string,
    options?: PluginErrorOptions,
  ) {
    super(
      message,
      options?.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = "PluginError";
    this.retryable = options?.retryable === true;
  }

  static [Symbol.hasInstance](value: unknown): boolean {
    return isPluginError(value);
  }
}

/** Structural error protocol across independently bundled plugin packages. */
export function isPluginError(error: unknown): error is Error & {
  code: string;
  retryable: boolean;
} {
  if (!error || typeof error !== "object") return false;
  const e = error as Partial<PluginError>;
  return (
    e.name === "PluginError" &&
    typeof e.message === "string" &&
    typeof e.code === "string" &&
    typeof e.retryable === "boolean"
  );
}
