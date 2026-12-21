import { mkdir, link } from "node:fs/promises";
import { resolve } from "node:path";
import { definePlugin, PluginError, retainStream } from "@picloom/plugin-sdk";
import { remove, safePath, writeStream } from "@picloom/plugin-sdk/fs";

export default definePlugin({
  id: "example.my-plugin",
  version: "0.1.0",
  kind: "storage",
  defaultLocale: "en-US",
  messages: {
    "en-US": {
      "package.name": "My local storage",
      "settings.root.label": "Root directory",
    },
  },
  localDirectory: { configPath: "/root" },
  configSchemaVersion: 1,
  configSchema: {
    type: "object",
    properties: {
      root: {
        type: "string",
        minLength: 1,
        "x-immutable": true,
        "x-ui": { labelKey: "settings.root.label" },
      },
    },
    required: ["root"],
  },
  async createInstance({ config }) {
    const root = resolve(config.root);
    await mkdir(root, { recursive: true });
    return {
      async write({ operationId, storageKey, file }, ctx) {
        const target = await safePath(root, storageKey, true);
        const temp = `${target}.${operationId}.part`;
        await remove(temp);
        try {
          await writeStream(
            temp,
            await file.openRead(),
            file.metadata.byteSize ?? 0,
            ctx.signal,
          );
          await link(temp, target);
          await remove(temp);
          return { locator: { key: storageKey } };
        } catch (error) {
          await remove(temp);
          throw error;
        }
      },
      async read({ storageKey, locator }, ctx) {
        const key =
          locator &&
          typeof locator === "object" &&
          typeof locator.key === "string"
            ? locator.key
            : storageKey;
        const path = await safePath(root, key);
        const file = Bun.file(path);
        if (!(await file.exists())) {
          throw new PluginError("NOT_FOUND", "Object not found");
        }
        return {
          type: "stream",
          stream: retainStream(file.stream(), () => {}, ctx.signal),
        };
      },
      async delete({ locator }, { signal }) {
        signal.throwIfAborted();
        if (
          !locator ||
          typeof locator !== "object" ||
          typeof locator.key !== "string"
        )
          throw new PluginError(
            "INVALID_INPUT",
            "Missing confirmed local locator",
          );
        await remove(await safePath(root, locator.key));
      },
    };
  },
});
