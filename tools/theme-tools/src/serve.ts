import { createServer, mergeConfig, type Alias, type Plugin } from "vite";
import { resolve } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { assetPath, initialConfig } from "./helpers";
import {
  validateThemeConfig,
  validateThemeManifest,
} from "@picloom/package-rules/validate";
import type { ThemeManifest } from "@picloom/package-rules";
import { themeViteConfig } from "./vite-defaults";

async function loadSourceManifest(
  aliases: readonly Alias[],
): Promise<ThemeManifest> {
  const built = await Bun.build({
    entrypoints: [resolve("src/index.ts")],
    target: "bun",
    format: "esm",
    plugins: [
      {
        name: "theme-manifest-imports",
        setup(build) {
          build.onResolve({ filter: /.*/ }, ({ path, importer }) => {
            const alias = aliases.find(({ find }) =>
              typeof find === "string"
                ? path === find || path.startsWith(find + "/")
                : find.test(path),
            );
            const target = alias
              ? path.replace(alias.find, alias.replacement)
              : path;
            if (
              /\.(?:vue|css|scss|sass|less|styl|svg|png|jpe?g|webp|gif|avif|woff2?|ttf|eot)$/i.test(
                target,
              )
            )
              return { path: target, namespace: "stub" };
            if (alias) return { path: Bun.resolveSync(target, importer) };
          });
          build.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
            contents: "export default {};",
            loader: "js",
          }));
        },
      },
    ],
  });
  if (!built.success) {
    throw Error(
      built.logs.map((l) => l.message).join("\n") ||
        "Failed to load src/index.ts",
    );
  }
  const code = await built.outputs[0]!.text();
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
  );
  const defined = mod.default;
  if (!defined?.manifest || typeof defined.mount !== "function") {
    throw Error("src/index.ts must default-export defineTheme({ ... })");
  }
  return validateThemeManifest(defined.manifest);
}

async function ensureDevConfig(manifest: ThemeManifest) {
  try {
    if (!(await Bun.file("dev/config.json").exists())) {
      await mkdir("dev", { recursive: true });
      await writeFile(
        "dev/config.json",
        JSON.stringify(initialConfig(manifest.configSchema), null, 2) + "\n",
        { flag: "wx" },
      );
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
      console.error(String(error));
    }
  }
}

export async function preview(args = process.argv.slice(2)) {
  const sdkDirectory = import.meta.dir;
  const production = args.includes("--preview");
  const portIndex = args.indexOf("--port");
  const port = portIndex === -1 ? 5173 : Number(args[portIndex + 1]);
  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    args.some(
      (arg, i) =>
        arg !== "--preview" &&
        arg !== "--port" &&
        !(portIndex >= 0 && i === portIndex + 1),
    )
  )
    throw Error(
      "Usage: bun run dev [--port 5173] / bun run preview [--port 5173]",
    );

  if (production && !(await Bun.file("dist/package/entry.js").exists())) {
    throw Error("No production build. Run bun run build first.");
  }
  if (!production && !(await Bun.file("src/index.ts").exists())) {
    throw Error("Expected theme entry at src/index.ts");
  }

  const virtual = "virtual:picloom-preview";
  const resolved = "\0" + virtual;
  let aliases: readonly Alias[] = [];
  async function loadManifest(): Promise<ThemeManifest> {
    if (!production) return loadSourceManifest(aliases);
    const raw = JSON.parse(await readFile("dist/package/theme.json", "utf8"));
    return validateThemeManifest(raw);
  }

  const plugin: Plugin = {
    name: "picloom-preview",
    async configResolved(config) {
      aliases = config.resolve.alias;
      // Create the config before Vite starts watching the project.
      await ensureDevConfig(await loadManifest());
    },
    resolveId(id) {
      if (id === virtual) return resolved;
    },
    async load(id) {
      if (id !== resolved) return;
      const manifest = await loadManifest();
      await ensureDevConfig(manifest);
      const input = JSON.parse(await readFile("dev/config.json", "utf8"));
      const result = validateThemeConfig(manifest.configSchema, input);
      if (!result.ok) {
        const details = result.errors
          .map(({ path, message }) => `${path}: ${message}`)
          .join(", ");
        throw Error(`Invalid dev/config.json: ${details}`);
      }
      const config = result.value;
      return `export const manifest=${JSON.stringify(manifest)};export const config=${JSON.stringify(config)};export const production=${production};`;
    },
    configureServer(server) {
      const watched = production
        ? ["dist/package/theme.json", "dev/config.json"]
        : ["src/index.ts", "dev/config.json"];
      const srcRoot = resolve("src") + "/";
      server.watcher.add(watched);
      server.watcher.on("all", (_event, path) => {
        const full = resolve(path);
        const isWatched =
          watched.some((name) => full === resolve(name)) ||
          (!production &&
            full.startsWith(srcRoot) &&
            /\.(?:[cm]?[jt]s|json)$/i.test(full));
        if (isWatched) {
          const module = server.moduleGraph.getModuleById(resolved);
          if (module) server.moduleGraph.invalidateModule(module);
          const fileModules = server.moduleGraph.getModulesByFile(full);
          if (fileModules) {
            for (const m of fileModules) server.moduleGraph.invalidateModule(m);
          }
          server.ws.send({ type: "full-reload" });
        }
      });
      server.middlewares.use(async (req, res, next) => {
        try {
          const path = decodeURIComponent(req.url?.split("?")[0] ?? "");
          if (production && assetPath(path.slice(1))) {
            const file = Bun.file(resolve("dist/package", path.slice(1)));
            if (await file.exists()) {
              res.setHeader("Content-Type", file.type);
              res.setHeader("Cache-Control", "no-cache");
              res.end(new Uint8Array(await file.arrayBuffer()));
              return;
            }
          }
          if (path !== "/" && path !== "/login") return next();
          const html = await server.transformIndexHtml(
            req.url!,
            (
              await readFile(resolve(sdkDirectory, "index.html"), "utf8")
            ).replace("/dev/main.ts", `/@fs/${sdkDirectory}/client.js`),
          );
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(html);
        } catch (error) {
          next(error);
        }
      });
    },
  };

  const config = await themeViteConfig("serve", {});
  const server = await createServer(
    mergeConfig(config, {
      appType: "mpa",
      plugins: [plugin],
      publicDir: production ? false : "public",
      server: {
        fs: { allow: [process.cwd(), sdkDirectory] },
        host: "127.0.0.1",
        port,
        strictPort: true,
        watch: { usePolling: true, interval: 150 },
      },
    }),
  );

  await server.listen();
  console.log(
    `${production ? "Production build" : "Source HMR"} · SIMULATED uploads and login / 模拟上传与登录`,
  );
  server.printUrls();
  let closing = false;
  async function close() {
    if (closing) return;
    closing = true;
    await server.close();
    process.exit(0);
  }
  process.on("SIGINT", close);
  process.on("SIGTERM", close);
}
