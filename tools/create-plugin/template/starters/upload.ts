import { definePlugin, withAbortSignal } from "@picloom/plugin-sdk";

export default definePlugin({
  id: "example.my-plugin",
  version: "0.1.0",
  kind: "processor",
  defaultLocale: "en-US",
  messages: {
    "en-US": {
      "package.name": "My upload processor",
      "settings.width.label": "Maximum width",
    },
  },
  stages: {
    upload: {
      configSchemaVersion: 1,
      configSchema: {
        type: "object",
        properties: {
          width: {
            type: "integer",
            minimum: 1,
            maximum: 8192,
            default: 1280,
            "x-ui": { labelKey: "settings.width.label" },
          },
        },
        required: ["width"],
      },
      paramsSchema: {
        type: "object",
        properties: {
          width: {
            type: "integer",
            minimum: 1,
            maximum: 8192,
            "x-ui": { labelKey: "settings.width.label" },
          },
        },
      },
      async createInstance({ config, services }) {
        const { sharp } = services.images;
        return {
          async process(input, ctx) {
            if (
              !["image/jpeg", "image/png", "image/webp"].includes(
                input.file.metadata.mimeType ?? "",
              )
            ) {
              return { status: "unsupported" };
            }
            const width = input.params.width ?? config.width;
            const bytes = await input.file.readBytes();
            const image = sharp(bytes, {
              limitInputPixels: input.limits.maxPixels,
            })
              .rotate()
              .resize({ width, withoutEnlargement: true });
            const resized = await withAbortSignal(image, ctx.signal, () =>
              image.toBuffer(),
            );
            return {
              status: "replace",
              output: await input.writeOutput(resized),
            };
          },
        };
      },
    },
  },
});
