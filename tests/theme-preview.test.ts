import { expect, test } from "bun:test";
import { createPreview } from "../tools/theme-tools/src/context";

test("theme preview resolves literal package paths with the host's path rules", async () => {
  const globals = {
    location: { pathname: "/", origin: "http://localhost:5173" },
    document: { documentElement: { lang: "", classList: { toggle() {} } } },
    matchMedia: () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }),
  };
  const previous = new Map(
    Object.keys(globals).map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  );
  for (const [key, value] of Object.entries(globals))
    Object.defineProperty(globalThis, key, { configurable: true, value });
  let preview: ReturnType<typeof createPreview> | undefined;
  try {
    const manifest: Parameters<typeof createPreview>[0] = {
      id: "example.theme",
      version: "1.0.0",
      apiVersion: 1,
      defaultLocale: "en-US",
      messages: { "en-US": { "package.name": "Example" } },
      pages: { home: { entry: "entry.js" } },
      configSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    };
    preview = createPreview(manifest, {}, () => {});
    preview.ctx.setLocale("zh-CN");
    expect(preview.ctx.getSnapshot().locale).toBe("zh-CN");
    expect(preview.ctx.t("package.name")).toBe("Example");
    preview.setUser(true);
    preview.ctx.organization.select({ tagIds: ["t1"], collectionIds: ["c1"] });
    expect(preview.ctx.getSnapshot().user).toEqual({ name: "Preview user" });
    await preview.ctx.logout();
    expect(preview.ctx.getSnapshot().user).toBeNull();
    expect(preview.ctx.getSnapshot().organization).toEqual({
      tagIds: [],
      collectionIds: [],
    });
    for (const path of [
      "assets/100%.png",
      "assets/%23.png",
      "assets/登录.css",
    ]) {
      const url = new URL(preview.ctx.asset(path));
      expect(url.origin).toBe(globals.location.origin);
      expect(url.search).toBe("");
      expect(url.hash).toBe("");
      expect(decodeURIComponent(url.pathname)).toBe("/" + path);
    }
    for (const path of [
      "assets/a#1.png",
      "assets/a?b.png",
      "assets/a b.png",
      "../outside.png",
      "assets/a\x7f.png",
    ])
      expect(() => preview!.ctx.asset(path)).toThrow(
        "Invalid package asset path",
      );
  } finally {
    preview?.dispose();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
