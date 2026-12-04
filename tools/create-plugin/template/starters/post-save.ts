import { definePlugin } from "@picloom/plugin-sdk";

export default definePlugin({
  id: "example.my-plugin",
  version: "0.1.0",
  kind: "processor",
  defaultLocale: "en-US",
  messages: {
    "en-US": {
      "package.name": "My post-save review",
      "settings.maxWidth.label": "Maximum allowed width",
    },
  },
  stages: {
    post_save: {
      configSchemaVersion: 1,
      configSchema: {
        type: "object",
        properties: {
          maxWidth: {
            type: "integer",
            minimum: 1,
            default: 4096,
            "x-ui": { labelKey: "settings.maxWidth.label" },
          },
        },
        required: ["maxWidth"],
      },
      async createInstance({ config }) {
        return {
          async process(input) {
            const width = input.file.metadata.width ?? 0;
            return {
              status: width > config.maxWidth ? "block" : "pass",
              details: { width, maxWidth: config.maxWidth },
            };
          },
        };
      },
    },
  },
});
