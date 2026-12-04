import { definePlugin, PluginError } from "@picloom/plugin-sdk";

export default definePlugin({
  id: "example.my-plugin",
  version: "0.1.0",
  kind: "path",
  defaultLocale: "en-US",
  messages: {
    "en-US": { "package.name": "My date path" },
  },
  configSchemaVersion: 1,
  async createInstance() {
    return {
      async generate({ record, metadata }) {
        const extensions: Record<string, string> = {
          "image/jpeg": "jpg",
          "image/png": "png",
          "image/gif": "gif",
          "image/webp": "webp",
          "image/avif": "avif",
          "image/svg+xml": "svg",
        };
        const extension = extensions[metadata.mimeType ?? ""];
        if (!extension) {
          throw new PluginError("UNSUPPORTED", "Unsupported image format");
        }
        const date = new Date(record.createdAt)
          .toISOString()
          .slice(0, 10)
          .replaceAll("-", "/");
        return { logicalKey: `${date}/${record.id}.${extension}` };
      },
    };
  },
});
