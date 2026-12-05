import assert from "node:assert/strict";
import { appendFile } from "node:fs/promises";
import { join } from "node:path";

const allowedPackages = new Set([
  "package-rules",
  "plugin-sdk",
  "theme-sdk",
  "tools/create-plugin",
  "tools/create-theme",
  "tools/plugin-tools",
  "tools/theme-tools",
]);

const semverPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const scopedNamePattern = /^@picloom\/([a-z0-9-]+)$/;
const commitHeaderPattern = /^([a-z]+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/;

export interface CommitRecord {
  sha: string;
  subject: string;
  body?: string;
}

export function compareSemver(a: string, b: string): number {
  assert.ok(semverPattern.test(a) && semverPattern.test(b), "Invalid SemVer");
  const left = a.split(".").map((part) => BigInt(part));
  const right = b.split(".").map((part) => BigInt(part));
  for (let i = 0; i < 3; i++) {
    const lv = left[i]!;
    const rv = right[i]!;
    if (lv !== rv) return lv > rv ? 1 : -1;
  }
  return 0;
}

export function resolvePackageTag(name: string, version: string) {
  const nameMatch = scopedNamePattern.exec(name);
  assert.ok(nameMatch?.[1], `Expected @picloom/* package name, got ${name}`);
  assert.ok(semverPattern.test(version), `Expected X.Y.Z SemVer, got ${version}`);
  const shortName = nameMatch[1];
  return {
    shortName,
    tag: `${shortName}-v${version}`,
    title: `${name} ${version}`,
  };
}

export function selectPreviousPackageTag(
  shortName: string,
  version: string,
  tags: string[],
): string | null {
  const prefix = `${shortName}-v`;
  let bestVersion: string | null = null;
  for (const tag of tags) {
    if (!tag.startsWith(prefix)) continue;
    const candidate = tag.slice(prefix.length);
    if (!semverPattern.test(candidate)) continue;
    if (compareSemver(candidate, version) >= 0) continue;
    if (!bestVersion || compareSemver(candidate, bestVersion) > 0) {
      bestVersion = candidate;
    }
  }
  return bestVersion ? `${prefix}${bestVersion}` : null;
}

export function parseGitLog(raw: string): CommitRecord[] {
  if (!raw) return [];
  const commits: CommitRecord[] = [];
  for (const entry of raw.split("\0")) {
    const trimmed = entry.replace(/^\n+/, "");
    if (!trimmed) continue;
    const parts = trimmed.split("\x1f");
    const sha = parts[0]?.trim();
    const subject = parts[1]?.trim();
    const body = parts[2]?.trim() ?? "";
    if (sha && subject) {
      commits.push({ sha, subject, body });
    }
  }
  return commits;
}

export function formatToolingReleaseNotes(input: {
  repo: string;
  packageName: string;
  packageDir: string;
  version: string;
  tag: string;
  sha: string;
  previousTag?: string | null;
  commits?: CommitRecord[];
}): string {
  const breaking: string[] = [];
  const features: string[] = [];
  const fixes: string[] = [];
  const other: string[] = [];

  for (const commit of [...(input.commits ?? [])].reverse()) {
    const match = commitHeaderPattern.exec(commit.subject);
    const bodyBreaking = /^BREAKING[ -]CHANGE:\s*(.+)$/m.exec(
      commit.body ?? "",
    )?.[1];
    if (!match) {
      if (bodyBreaking) {
        breaking.push(
          `- ${commit.subject} — ${bodyBreaking.trim()} (\`${commit.sha.slice(0, 7)}\`)`,
        );
      }
      continue;
    }
    const type = match[1]!;
    const bang = match[3];
    const summary = match[4]!;
    const isBreaking = Boolean(bang || bodyBreaking);
    if (!isBreaking && type === "chore" && summary.startsWith("bump ")) continue;
    const note =
      bodyBreaking && bodyBreaking.trim() !== summary.trim()
        ? ` — ${bodyBreaking.trim()}`
        : "";
    const line = `- ${summary.trim()}${note} (\`${commit.sha.slice(0, 7)}\`)`;
    if (isBreaking) breaking.push(line);
    else if (type === "feat") features.push(line);
    else if (type === "fix" || type === "perf") fixes.push(line);
    else if (type === "refactor") other.push(line);
  }

  const sections: string[] = [];
  if (breaking.length) {
    sections.push(`### Breaking Changes\n\n${breaking.join("\n")}`);
  }
  if (features.length) {
    sections.push(`### Features\n\n${features.join("\n")}`);
  }
  if (fixes.length) {
    sections.push(`### Fixes\n\n${fixes.join("\n")}`);
  }
  if (!breaking.length && !features.length && !fixes.length && other.length) {
    sections.push(`### Changes\n\n${other.join("\n")}`);
  }
  sections.push(
    [
      "### Package",
      "",
      `- npm: \`${input.packageName}@${input.version}\``,
      `- Directory: \`${input.packageDir}\``,
      `- Source: https://github.com/${input.repo}/commit/${input.sha}`,
    ].join("\n"),
  );
  if (input.previousTag) {
    sections.push(
      `**Full Changelog**: https://github.com/${input.repo}/compare/${input.previousTag}...${input.tag}`,
    );
  }
  return `${sections.join("\n\n")}\n`;
}

async function run(cmd: string[]) {
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  assert.equal(code, 0, `${cmd[0]} ${cmd[1] ?? ""} failed: ${err}`);
  return out.trim();
}

async function tryRun(cmd: string[]) {
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const [out, code] = await Promise.all([
    new Response(proc.stdout).text(),
    proc.exited,
  ]);
  return code === 0 ? out : null;
}

async function loadWorkspace(packageDir: string) {
  assert.ok(
    allowedPackages.has(packageDir),
    `Unknown workspace directory: ${packageDir}`,
  );
  const pkg = (await Bun.file(join(packageDir, "package.json")).json()) as {
    name: string;
    version: string;
  };
  return { pkg, ...resolvePackageTag(pkg.name, pkg.version) };
}

async function prepare(packageDir: string) {
  const { tag } = await loadWorkspace(packageDir);
  const existingTag = await tryRun([
    "git",
    "rev-parse",
    "--verify",
    "--quiet",
    `refs/tags/${tag}`,
  ]);
  assert.equal(existingTag, null, `Git tag already exists: ${tag}`);
  const sha = await run(["git", "rev-parse", "HEAD"]);
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `sha=${sha}\ntag=${tag}\n`);
  }
  console.log(`Prepared ${tag} at ${sha}`);
}

async function finalize(packageDir: string, expectedSha: string) {
  assert.ok(
    /^[0-9a-f]{40}$/i.test(expectedSha),
    `Invalid commit SHA: ${expectedSha}`,
  );
  const headSha = await run(["git", "rev-parse", "HEAD"]);
  assert.equal(
    headSha.toLowerCase(),
    expectedSha.toLowerCase(),
    "Checked out commit differs from published commit",
  );
  const { pkg, shortName, tag, title } = await loadWorkspace(packageDir);
  const repo = JSON.parse(
    await run(["gh", "repo", "view", "--json", "nameWithOwner"]),
  ).nameWithOwner as string;

  const releases = JSON.parse(
    await run([
      "gh",
      "api",
      "--paginate",
      "--slurp",
      `repos/${repo}/releases?per_page=100`,
    ]),
  ).flat() as Array<{ tag_name: string; body?: string }>;
  const existing = releases.find((r) => r.tag_name === tag);
  if (existing) {
    assert.ok(
      existing.body?.includes(`/commit/${headSha}`),
      `Release ${tag} already exists for a different commit`,
    );
    console.log(`Release ${tag} already exists`);
    return;
  }

  const rawTags = await run(["git", "tag", "-l", `${shortName}-v*`]);
  const tagList = rawTags ? rawTags.split("\n").map((s) => s.trim()) : [];
  let previousTag = selectPreviousPackageTag(shortName, pkg.version, tagList);
  let commits: CommitRecord[] = [];

  if (previousTag) {
    const rawLog = await tryRun([
      "git",
      "log",
      "-z",
      "--no-merges",
      "--format=%H%x1f%s%x1f%b",
      `${previousTag}..${headSha}`,
      "--",
      packageDir,
    ]);
    if (rawLog !== null) commits = parseGitLog(rawLog);
    else previousTag = null;
  }

  const notes = formatToolingReleaseNotes({
    repo,
    packageName: pkg.name,
    packageDir,
    version: pkg.version,
    tag,
    sha: headSha,
    previousTag,
    commits,
  });

  await run([
    "gh",
    "release",
    "create",
    tag,
    "--target",
    headSha,
    "--title",
    title,
    "--notes",
    notes,
    "--latest=false",
  ]);
  console.log(`Published GitHub Release ${tag}`);
}

if (import.meta.main) {
  const mode = process.argv[2];
  const packageDir = process.argv[3];
  assert.ok(packageDir, "Package directory argument is required");
  if (mode === "prepare") {
    await prepare(packageDir);
  } else if (mode === "finalize") {
    const sha = process.argv[4];
    assert.ok(sha, "Commit SHA argument is required");
    await finalize(packageDir, sha);
  } else {
    throw new Error("Expected prepare or finalize");
  }
}
