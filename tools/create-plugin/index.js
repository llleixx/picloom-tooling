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

const USAGE =
  "Usage: bun create @picloom/plugin <new-directory> [--kind path|storage|upload|access|post-save]";

const KINDS = ["path", "storage", "upload", "access", "post-save"];

const args = process.argv.slice(2);
if (args.length === 1 && ["--help", "-h"].includes(args[0])) {
  console.log(USAGE);
} else {
  let targetArg = null;
  let kind = "path";
  let valid = true;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--kind") {
      const next = args[++i];
      if (!next || !KINDS.includes(next)) {
        valid = false;
        break;
      }
      kind = next;
    } else if (arg.startsWith("-")) {
      valid = false;
      break;
    } else if (targetArg === null) {
      targetArg = arg;
    } else {
      valid = false;
      break;
    }
  }

  if (!valid || !targetArg) {
    console.error(USAGE);
    process.exitCode = 1;
  } else {
    try {
      const target = resolve(targetArg);
      await mkdir(target);
      const template = fileURLToPath(new URL("./template/", import.meta.url));
      for (const entry of await readdir(template)) {
        if (entry === "starters") continue;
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
          .replace(/\.+$/, "") || "my-plugin";
      const id = `example.${name}`;
      const starterPath =
        kind === "path"
          ? resolve(template, "src/index.ts")
          : resolve(template, "starters", `${kind}.ts`);
      const starterSource = await readFile(starterPath, "utf8");
      await writeFile(
        resolve(target, "src/index.ts"),
        starterSource.replace(
          'id: "example.my-plugin"',
          `id: ${JSON.stringify(id)}`,
        ),
      );
      const packagePath = resolve(target, "package.json");
      const pkg = JSON.parse(await readFile(packagePath, "utf8"));
      pkg.name = name;
      await writeFile(packagePath, JSON.stringify(pkg, null, 2) + "\n");
      console.log(
        `Created ${target}\n\nNext:\n  cd ${JSON.stringify(targetArg)}\n  bun install\n  bun run typecheck\n  bun run build\n\nUpload dist/${id}-0.1.0.zip to Picloom.`,
      );
    } catch (error) {
      console.error(
        error.code === "EEXIST"
          ? "Target already exists. Choose a new directory; no existing files were changed."
          : `Could not create plugin: ${error.message}`,
      );
      process.exitCode = 1;
    }
  }
}
