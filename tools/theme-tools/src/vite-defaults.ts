import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  loadConfigFromFile,
  mergeConfig,
  type ConfigEnv,
  type InlineConfig,
  type PluginOption,
} from "vite";

async function pluginNames(options: PluginOption[]): Promise<string[]> {
  const names: string[] = [];
  for (const option of options) {
    const plugin = await option;
    if (Array.isArray(plugin)) names.push(...(await pluginNames(plugin)));
    else if (plugin) names.push(plugin.name);
  }
  return names;
}

export async function themeViteConfig(
  command: ConfigEnv["command"],
  defaults: InlineConfig,
): Promise<InlineConfig> {
  const custom = await loadConfigFromFile({
    command,
    mode: command === "build" ? "production" : "development",
  });
  const names = await pluginNames(custom?.config.plugins ?? []);
  const pkgFile = Bun.file(resolve("package.json"));
  const pkg = (await pkgFile.exists()) ? await pkgFile.json() : {};
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const req = createRequire(resolve("package.json"));
  const plugins: PluginOption[] = [];

  if (deps["@vitejs/plugin-vue"] && !names.includes("vite:vue")) {
    const vueMod = await import(
      pathToFileURL(req.resolve("@vitejs/plugin-vue")).href
    );
    plugins.push((vueMod.default ?? vueMod)());
  }
  if (
    deps["@tailwindcss/vite"] &&
    !names.some((name) => name.startsWith("@tailwindcss/vite:"))
  ) {
    const twMod = await import(
      pathToFileURL(req.resolve("@tailwindcss/vite")).href
    );
    plugins.push((twMod.default ?? twMod)());
  }
  return mergeConfig(
    { ...defaults, configFile: false, plugins },
    custom?.config ?? {},
  );
}

export async function defaultViteBuildConfig(
  outDir: string,
): Promise<InlineConfig> {
  const config = await themeViteConfig("build", {
    publicDir: false,
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    build: {
      sourcemap: false,
      lib: {
        entry: resolve("src/index.ts"),
        formats: ["es"],
        fileName: () => "entry.js",
        cssFileName: "style",
      },
    },
  });
  return { ...config, build: { ...config.build, outDir, emptyOutDir: true } };
}
