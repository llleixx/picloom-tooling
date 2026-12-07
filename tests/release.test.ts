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

  test("formats Keep a Changelog sections and clickable commit links", () => {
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
      date: "2026-12-06",
      previousTag: "plugin-sdk-v0.3.1",
      commits: parseGitLog(raw),
    });

    expect(notes).toContain(
      "## [0.4.0](https://github.com/llleixx/picloom-tooling/compare/plugin-sdk-v0.3.1...plugin-sdk-v0.4.0) - 2026-12-06",
    );
    expect(notes).toContain(
      "### Added\n\n- Add cursor helpers ([1111111](https://github.com/llleixx/picloom-tooling/commit/1111111111111111))",
    );
    expect(notes).toContain(
      "### Fixed\n\n- Guard stream cancellation ([2222222](https://github.com/llleixx/picloom-tooling/commit/2222222222222222))",
    );
    expect(notes).toContain(
      "- npm: [`@picloom/plugin-sdk@0.4.0`](https://www.npmjs.com/package/@picloom/plugin-sdk/v/0.4.0)",
    );
    expect(notes).toContain(
      "**Full Changelog**: https://github.com/llleixx/picloom-tooling/compare/plugin-sdk-v0.3.1...plugin-sdk-v0.4.0",
    );
    expect(notes).toContain(
      "- Commit: [abcdef1](https://github.com/llleixx/picloom-tooling/commit/abcdef1234567890abcdef1234567890abcdef12)",
    );
  });
});
