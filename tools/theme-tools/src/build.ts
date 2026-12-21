import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "vite";
import { strToU8, zipSync } from "fflate";
import { assetPath, type ThemeManifest } from "@picloom/package-rules";
import { validateThemeManifest } from "@picloom/package-rules/validate";
import { defaultViteBuildConfig } from "./vite-defaults";

async function cleanStaleZipArchives() {
  try {
    for (const name of await readdir("dist")) {
      if (name.endsWith(".zip")) {
        await rm(resolve("dist", name), { force: true });
      }
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
}

async function scanFiles(root: string): Promise<string[]> {
  if ((await lstat(root)).isSymbolicLink())
    throw Error(`Do not package symbolic links: ${root}`);
  const result: string[] = [];
  for (const name of await readdir(root)) {
    const path = resolve(root, name);
    const stat = await lstat(path);
    if (stat.isSymbolicLink())
      throw Error(`Do not package symbolic links: ${path}`);
    if (stat.isDirectory()) result.push(...(await scanFiles(path)));
    else if (stat.isFile()) result.push(path);
    else throw Error(`Unsupported file: ${path}`);
  }
  return result;
}

async function compileEntryAndExtractManifest(
  output: string,
): Promise<ThemeManifest> {
  if (!(await Bun.file("src/index.ts").exists())) {
    throw Error(
      "Expected theme entry at src/index.ts exporting defineTheme({ ... })",
    );
  }
  await build(await defaultViteBuildConfig(output));

  const entryPath = resolve(output, "entry.js");
  if (!(await Bun.file(entryPath).exists())) {
    throw Error("Theme build did not produce entry.js");
  }
  const mod = await import(
    pathToFileURL(entryPath).href + "?v=" + crypto.randomUUID()
  );
  const defined = mod.default;
  if (
    !defined ||
    typeof defined !== "object" ||
    !defined.manifest ||
    typeof defined.mount !== "function"
  ) {
    throw Error(
      "src/index.ts must default-export defineTheme({ ... }) from @picloom/theme-sdk",
    );
  }

  const rawManifest = structuredClone(defined.manifest);
  if (await Bun.file(resolve(output, "style.css")).exists()) {
    const styles = new Set<string>(rawManifest.styles ?? []);
    styles.add("style.css");
    rawManifest.styles = [...styles];
  }

  const manifest = validateThemeManifest(rawManifest);
  if (
    Object.values(manifest.pages).some((page) => page?.entry !== "entry.js")
  ) {
    throw Error(
      "Theme tools build src/index.ts to entry.js for declared pages",
    );
  }
  try {
    for (const path of await scanFiles(resolve("public/assets"))) {
      const name = relative(resolve("public"), path).replaceAll("\\", "/");
      if (
        !assetPath(name) ||
        /(?:^|\/)\./.test(name) ||
        /\.(?:map|env|pem|key|ts|vue)$/i.test(name)
      )
        throw Error(`Not a distributable theme asset: ${name}`);
      const destination = resolve(output, name);
      if (await Bun.file(destination).exists())
        throw Error(`Asset collides with build output: ${name}`);
      await mkdir(dirname(destination), { recursive: true });
      await cp(path, destination);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  for (const name of [
    ...(manifest.styles ?? []),
    ...(manifest.preview ? [manifest.preview] : []),
    ...Object.values(manifest.pages).flatMap((page) =>
      page ? [page.entry, ...(page.styles ?? [])] : [],
    ),
  ]) {
    if (!(await Bun.file(resolve(output, name)).exists()))
      throw Error(`Missing theme resource: ${name}`);
  }

  return manifest;
}

export async function checkTheme(): Promise<ThemeManifest> {
  const output = await mkdtemp(resolve(tmpdir(), "picloom-theme-check-"));
  try {
    return await compileEntryAndExtractManifest(output);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
}

export async function buildTheme(): Promise<string> {
  await cleanStaleZipArchives();
  const output = resolve("dist/package");
  const manifest = await compileEntryAndExtractManifest(output);
  const archive = resolve("dist", `${manifest.id}-${manifest.version}.zip`);

  if (await Bun.file("LICENSE").exists()) {
    await cp("LICENSE", output + "/LICENSE");
  }

  const declaration = JSON.stringify(manifest, null, 2) + "\n";
  if (strToU8(declaration).byteLength > 256 * 1024)
    throw Error("theme.json exceeds 256 KiB");
  await writeFile(output + "/theme.json", declaration);

  const entries: Record<string, Uint8Array> = {};
  const names = new Set<string>();
  let total = 0;

  for (const path of await scanFiles(output)) {
    const name = relative(output, path).replaceAll("\\", "/");
    if (
      !assetPath(name) ||
      names.has(name.toLowerCase()) ||
      /(?:^|\/)\./.test(name) ||
      name.endsWith(".map")
    )
      throw Error(`Invalid or duplicate package path: ${name}`);
    names.add(name.toLowerCase());
    const bytes = new Uint8Array(await readFile(path));
    total += bytes.byteLength;
    if (total > 50 * 1024 * 1024 || names.size > 512)
      throw Error("Theme exceeds 50 MiB expanded or 512 files");
    if (/\.m?js$/.test(name)) {
      const code = new TextDecoder().decode(bytes);
      const imports = new Bun.Transpiler({
        loader: "js",
        target: "browser",
      }).scanImports(code);
      if (imports.length)
        throw Error(
          `Unbundled runtime imports in ${name}; theme entry must be self-contained`,
        );
      if (
        /["'`]\/(?:@vite|@id|@fs|src|dev)\/|localhost:\d|127\.0\.0\.1:\d|\/\/[#@]\s*sourceMappingURL=/.test(
          code,
        )
      )
        throw Error(`Development reference in ${name}`);
    }
    if (
      name.endsWith(".css") &&
      /localhost:\d|127\.0\.0\.1:\d|(?:url|@import)\s*\(?["']?\/(?:src|dev|@vite)\//.test(
        new TextDecoder().decode(bytes),
      )
    )
      throw Error(`Development reference in ${name}`);
    entries[name] = bytes;
  }

  const zip = zipSync(entries);
  if (zip.byteLength > 20 * 1024 * 1024)
    throw Error("Theme ZIP exceeds 20 MiB");
  await Bun.write(archive, zip);
  console.log(archive);
  return archive;
}
