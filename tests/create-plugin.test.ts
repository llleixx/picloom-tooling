import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import sdk from "../plugin-sdk/package.json";
import tools from "../tools/plugin-tools/package.json";

test("standalone plugin projects pin the current SDK and packaging CLI", async () => {
  const root = await mkdtemp(join(tmpdir(), "picloom-create-plugin-"));
  try {
    const cli = resolve(import.meta.dir, "../tools/create-plugin/index.js");
    const project = join(root, "my-plugin");
    await Bun.$`${process.execPath} ${cli} ${project} --kind post-save`.quiet();
    const pkg = await Bun.file(join(project, "package.json")).json();
    expect(pkg.devDependencies).toMatchObject({
      [sdk.name]: sdk.version,
      [tools.name]: tools.version,
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
