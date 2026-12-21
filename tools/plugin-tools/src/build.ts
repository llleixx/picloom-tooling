import { lstat, mkdir, readFile, readdir, rm } from "node:fs/promises";
import { isBuiltin } from "node:module";
import { relative, resolve } from "node:path";
import { strToU8, zipSync } from "fflate";
import { assetPath, type PluginManifest } from "@picloom/package-rules";
import { validatePluginManifest } from "@picloom/package-rules/validate";

const MAX_EXPANDED_BYTES = 400 * 1024 * 1024;
const MAX_ZIP_BYTES = 200 * 1024 * 1024;
const MAX_ENTRIES = 512;

async function cleanArchiveOutputs() {
  try {
    for (const entry of await readdir("dist")) {
      if (entry.endsWith(".zip")) {
        await rm(resolve("dist", entry), { force: true });
      }
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
}

function assertSelfContainedBundle(code: string, label: string) {
  const imports = new Bun.Transpiler({
    loader: "js",
    target: "bun",
  }).scanImports(code);
  for (const item of imports) {
    if (
      item.path !== "bun" &&
      !item.path.startsWith("bun:") &&
      !isBuiltin(item.path)
    ) {
      throw new Error(`Unbundled runtime import in ${label}: ${item.path}`);
    }
  }
}

async function bundleEntry(entrypoint: string, label: string): Promise<string> {
  const build = await Bun.build({
    entrypoints: [entrypoint],
    target: "bun",
    format: "esm",
    plugins: [
      {
        name: "host-sharp",
        setup(builder) {
          builder.onResolve({ filter: /^sharp(?:\/|$)/ }, () => {
            throw new Error(
              "Use services.images.sharp; do not import the Sharp runtime",
            );
          });
        },
      },
    ],
  });
  if (!build.success) throw new Error(build.logs.join("\n"));
  if (build.outputs.length !== 1 || build.outputs[0]?.kind !== "entry-point") {
    throw new Error(
      `${label} must compile to a single JavaScript bundle without external chunks`,
    );
  }
  const code = await build.outputs[0].text();
  assertSelfContainedBundle(code, label);
  return code;
}

async function scanFiles(root: string): Promise<string[]> {
  const st = await lstat(root);
  if (st.isSymbolicLink())
    throw new Error(`Do not package symbolic links: ${root}`);
  const out: string[] = [];
  for (const name of await readdir(root)) {
    const full = resolve(root, name);
    const childStat = await lstat(full);
    if (childStat.isSymbolicLink())
      throw new Error(`Do not package symbolic links: ${full}`);
    if (childStat.isDirectory()) out.push(...(await scanFiles(full)));
    else if (childStat.isFile()) out.push(full);
    else throw new Error(`Unsupported file type: ${full}`);
  }
  return out;
}

function assertRuntimeModule(manifest: PluginManifest, mod: any) {
  if (!mod || typeof mod !== "object")
    throw new Error("Plugin must export a runtime module via definePlugin()");
  const checkHooks = (desc: any, where: string) => {
    if (!desc || typeof desc.createInstance !== "function")
      throw new Error(`Missing createInstance() function on ${where}`);
    for (const optionalHook of ["validateConfig", "migrateConfig"] as const) {
      if (
        desc[optionalHook] !== undefined &&
        typeof desc[optionalHook] !== "function"
      )
        throw new Error(
          `Invalid ${optionalHook} on ${where}: expected function`,
        );
    }
  };
  if (manifest.kind === "processor") {
    for (const stage of Object.keys(manifest.stages)) {
      checkHooks(mod.stages?.[stage], `stages.${stage}`);
    }
  } else {
    checkHooks(mod, manifest.kind);
  }
}

async function compileAndValidate() {
  if (!(await Bun.file("src/index.ts").exists())) {
    throw new Error("Expected plugin source entry at src/index.ts");
  }

  const workerBundles = new Map<string, Uint8Array>();
  if (
    await lstat("src/workers").then(
      (s) => s.isDirectory(),
      () => false,
    )
  ) {
    for (const file of (await readdir("src/workers")).sort()) {
      if (!file.endsWith(".ts") || file.endsWith(".d.ts")) continue;
      const workerRel = `workers/${file.slice(0, -3)}.js`;
      if (!assetPath(workerRel))
        throw new Error(`Invalid worker file name: ${file}`);
      const workerCode = await bundleEntry(`src/workers/${file}`, workerRel);
      workerBundles.set(workerRel, strToU8(workerCode));
    }
  }

  const code = await bundleEntry("src/index.ts", "src/index.ts");
  const evaluated = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
  );
  const definition = evaluated.default;
  if (
    !definition ||
    typeof definition !== "object" ||
    !definition.manifest ||
    !definition.module
  ) {
    throw new Error(
      "Default export must be created with definePlugin({ ... }) from @picloom/plugin-sdk",
    );
  }

  const rawManifest = structuredClone(definition.manifest);
  rawManifest.workers = [...workerBundles.keys()];
  const manifest = validatePluginManifest(rawManifest);
  if (manifest.entry !== "index.js") {
    throw new Error(
      "Plugin tools build src/index.ts to index.js; entry must be index.js",
    );
  }
  assertRuntimeModule(manifest, definition.module);

  return { manifest, code, workerBundles };
}

export async function checkPlugin(): Promise<PluginManifest> {
  const { manifest } = await compileAndValidate();
  return manifest;
}

export async function buildPlugin(): Promise<string> {
  await cleanArchiveOutputs();
  const { manifest, code, workerBundles } = await compileAndValidate();
  const output = resolve("dist", `${manifest.id}-${manifest.version}.zip`);

  const entries: Record<string, Uint8Array> = {};
  const seenLower = new Set<string>();
  let totalBytes = 0;

  const addEntry = (archivePath: string, bytes: Uint8Array) => {
    if (
      !assetPath(archivePath) ||
      /(?:^|\/)\./.test(archivePath) ||
      seenLower.has(archivePath.toLowerCase())
    ) {
      throw new Error(`Invalid or duplicate archive path: ${archivePath}`);
    }
    seenLower.add(archivePath.toLowerCase());
    totalBytes += bytes.byteLength;
    if (seenLower.size > MAX_ENTRIES) {
      throw new Error(`Plugin exceeds Picloom's ${MAX_ENTRIES} file limit`);
    }
    if (totalBytes > MAX_EXPANDED_BYTES) {
      throw new Error(
        "Plugin expanded content exceeds Picloom's 400 MiB limit",
      );
    }
    entries[archivePath] = bytes;
  };

  const manifestBytes = strToU8(JSON.stringify(manifest, null, 2) + "\n");
  if (manifestBytes.byteLength > 256 * 1024) {
    throw new Error("plugin.json exceeds 256 KiB");
  }
  addEntry("plugin.json", manifestBytes);
  addEntry("index.js", strToU8(code));

  for (const [workerPath, workerBytes] of workerBundles) {
    addEntry(workerPath, workerBytes);
  }

  for (const entry of await readdir(".", { withFileTypes: true })) {
    const name = entry.name;
    if (name === "assets" || name === "licenses") {
      for (const file of (await scanFiles(name)).sort()) {
        const rel = relative(".", file).replaceAll("\\", "/");
        if (name === "assets" && /\.(?:map|env|pem|key|ts)$/i.test(rel))
          throw new Error(`Disallowed plugin asset file: ${rel}`);
        addEntry(rel, await readFile(file));
      }
    } else if (name.startsWith("LICENSE") || name === "THIRD_PARTY_NOTICES") {
      if (entry.isSymbolicLink())
        throw new Error(`Do not package symbolic links: ${name}`);
      if (entry.isFile()) addEntry(name, await readFile(name));
    }
  }

  const zip = zipSync(entries);
  if (zip.byteLength > MAX_ZIP_BYTES) {
    throw new Error("Plugin ZIP exceeds Picloom's 200 MiB upload limit");
  }
  await mkdir("dist", { recursive: true });
  await Bun.write(output, zip);
  console.log(output);
  return output;
}
