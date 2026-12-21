import { logicalKey } from "./fs";
import { PluginError } from "./errors";

const MAX_CURSOR_LENGTH = 32_768;

export function scanScope(scope?: string): string {
  const value = (scope ?? "").trim().replace(/^\/+|\/+$/g, "");
  return value ? logicalKey(value) : "";
}

export function encodeCursor(scope: string, state: unknown): string {
  const cursor = Buffer.from(JSON.stringify({ v: 1, scope, state })).toString(
    "base64url",
  );
  if (cursor.length > MAX_CURSOR_LENGTH)
    throw new PluginError("INVALID_INPUT", "Scan cursor exceeds length limit");
  return cursor;
}

export function decodeCursor<T>(
  cursor: string | undefined,
  scope: string,
): T | null {
  if (cursor === undefined) return null;
  if (!cursor || cursor.length > MAX_CURSOR_LENGTH)
    throw new PluginError("INVALID_INPUT", "Invalid scan cursor");
  let parsed: any;
  try {
    parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw new PluginError("INVALID_INPUT", "Invalid scan cursor");
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    parsed.v !== 1 ||
    parsed.scope !== scope ||
    !("state" in parsed)
  )
    throw new PluginError("INVALID_INPUT", "Invalid scan cursor");
  return parsed.state as T;
}
