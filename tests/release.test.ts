import { describe, expect, test } from "bun:test";
import {
  formatToolingReleaseNotes,
  parseGitLog,
  resolvePackageTag,
  selectPreviousPackageTag,
} from "../scripts/release";

describe("tooling package release helpers", () => {
  test("builds clean per-package tag names and rejects invalid names or versions", () => {
    expect(resolvePackageTag("@picloom/plugin-sdk", "0.4.0")).toEqual({
      shortName: "plugin-sdk",
      tag: "plugin-sdk-v0.4.0",
      title: "@picloom/plugin-sdk 0.4.0",
    });
    expect(() => resolvePackageTag("plugin-sdk", "0.4.0")).toThrow();
    expect(() => resolvePackageTag("@picloom/plugin-sdk", "0.4")).toThrow();
  });

  test("selects highest preceding SemVer tag for the same package only", () => {
    const tags = [
      "package-rules-v0.9.0",
      "plugin-sdk-v0.2.0",
      "plugin-sdk-v0.3.1",
      "plugin-sdk-v0.4.0",
      "plugin-sdk-v1.0.0",
    ];
    expect(selectPreviousPackageTag("plugin-sdk", "0.4.0", tags)).toBe(
      "plugin-sdk-v0.3.1",
    );
    expect(selectPreviousPackageTag("plugin-sdk", "0.2.0", tags)).toBeNull();
  });

  test("formats scoped package commits and metadata", () => {
    const raw = [
      "2222222222222222\x1ffix(plugin-sdk): guard stream cancellation\x1f",
      "1111111111111111\x1ffeat(plugin-sdk): add cursor helpers\x1f",
    ].join("\0");
    const notes = formatToolingReleaseNotes({
      repo: "llleixx/picloom-tooling",
      packageName: "@picloom/plugin-sdk",
      packageDir: "plugin-sdk",
      version: "0.4.0",
      tag: "plugin-sdk-v0.4.0",
      sha: "abcdef1234567890abcdef1234567890abcdef12",
      previousTag: "plugin-sdk-v0.3.1",
      commits: parseGitLog(raw),
    });

    expect(notes).toContain("### Features\n\n- add cursor helpers (`1111111`)");
    expect(notes).toContain(
      "### Fixes\n\n- guard stream cancellation (`2222222`)",
    );
    expect(notes).toContain("- npm: `@picloom/plugin-sdk@0.4.0`");
    expect(notes).toContain("compare/plugin-sdk-v0.3.1...plugin-sdk-v0.4.0");
  });
});
