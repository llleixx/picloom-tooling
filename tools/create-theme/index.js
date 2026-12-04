#!/usr/bin/env bun
import {
  cp,
  mkdir,
  readFile,
  readdir,
  rename,
  writeFile,
} from "node:fs/promises";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
if (args.length === 1 && ["--help", "-h"].includes(args[0])) {
  console.log("Usage: bun create @picloom/theme <new-directory>");
} else if (args.length !== 1 || args[0].startsWith("-")) {
  console.error("Usage: bun create @picloom/theme <new-directory>");
  process.exitCode = 1;
} else {
  try {
    const target = resolve(args[0]);
    await mkdir(target);
    const template = fileURLToPath(
      new URL("./dist/template/", import.meta.url),
    );
    for (const entry of await readdir(template)) {
      await cp(resolve(template, entry), resolve(target, entry), {
        recursive: true,
        force: false,
        errorOnExist: true,
      });
    }
    await rename(resolve(target, "gitignore"), resolve(target, ".gitignore"));
    const name =
      basename(target)
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, "-")
        .replace(/^[^a-z]+/, "")
        .slice(0, 80)
        .replace(/\.+$/, "") || "my-theme";
    const id = `example.${name}`;
    const entryPath = resolve(target, "src/index.ts");
    const entrySource = await readFile(entryPath, "utf8");
    await writeFile(
      entryPath,
      entrySource.replace('id: "example.default"', `id: ${JSON.stringify(id)}`),
    );
    const packagePath = resolve(target, "package.json");
    const pkg = JSON.parse(await readFile(packagePath, "utf8"));
    pkg.name = name;
    await writeFile(packagePath, JSON.stringify(pkg, null, 2) + "\n");
    const quotedDirectory = "'" + args[0].replaceAll("'", "'\\''") + "'";
    console.log(
      `Created ${target}\n\nNext:\n  cd ${quotedDirectory}\n  bun install\n  bun run typecheck\n  bun run dev\n  bun run build\n\nUpload dist/${id}-0.1.0.zip to Picloom.`,
    );
  } catch (error) {
    console.error(
      error.code === "EEXIST"
        ? "Target already exists. Choose a new directory; no existing files were changed."
        : `Could not create theme: ${error.message}`,
    );
    process.exitCode = 1;
  }
}
