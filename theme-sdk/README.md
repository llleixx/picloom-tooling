# @picloom/theme-sdk

TypeScript contracts and browser helpers for trusted Picloom home and login themes.
Create a project with `bun create @picloom/theme@0.2.3 ./my-theme`, or install with `bun add --dev @picloom/theme-sdk@0.3.1`.

```ts
import { defineTheme } from "@picloom/theme-sdk";

export default defineTheme({
  id: "example.my-theme",
  version: "1.0.0",
  defaultLocale: "en-US",
  messages: {
    "en-US": {
      "package.name": "My theme",
      "package.description": "A gallery home page",
    },
  },
  pages: ["home"],
  mount(container, context) {
    const unsubscribe = context.subscribe((state) => {
      container.textContent = state.site.name;
    });
    return {
      dispose() {
        unsubscribe();
        container.replaceChildren();
      },
    };
  },
});
```

For Vue 3 themes, `@picloom/theme-sdk/vue` exports `useTheme(context)`, which returns `{ ctx, config, state, t, localized, formatLink }` — binding the snapshot into a reactive `shallowRef` (`state`), tracking `state.value.locale` and `state.value.copy.format` automatically inside `t`, `localized`, and `formatLink`, and cleaning up subscriptions on unmount.

Signed-in themes can use `organization.list(kind, query)` and `organization.create(kind, name)` with `kind: "tags" | "collections"` to search or create categories, `organization.select({ tagIds, collectionIds })` to set initial categories for queued uploads, and `logout()` to end the current session in place.

Bundle your own framework and dispose listeners and framework instances when unmounted. Theme configuration and package assets are public. Theme code is trusted and login themes can read entered credentials; install reviewed packages only.

## Development tools

`@picloom/theme-tools` provides the `picloom-theme` CLI (`dev`, `preview`, `build`, `check`) with built-in Vite + Vue bundling, `theme.json` extraction, and ZIP packaging. `@picloom/create-theme` scaffolds a standalone project.

## Documentation

- [Quick start](https://llleixx.github.io/picloom/development/theme-tooling.html)
- [Theme development guide](https://llleixx.github.io/picloom/development/themes.html)
- [Configuration schema and localization](https://llleixx.github.io/picloom/development/schema.html)

## 中文

Picloom 首页与登录页主题的 TypeScript 协议和浏览器端辅助库。可使用 `bun create @picloom/theme@0.2.3 ./my-theme` 创建独立工程，或通过 `bun add --dev @picloom/theme-sdk@0.3.1` 安装。

- `@picloom/theme-sdk`：提供单点声明 `defineTheme` 与浏览器端主题运行协议。
- `@picloom/theme-sdk/vue`：面向 Vue 3 提供 `useTheme(context)`，返回 `{ ctx, config, state, t, localized, formatLink }`，自动同步响应式快照、当前语言和复制格式，并在组件卸载时清理订阅。

已登录状态下可通过 `organization.list(kind, query)`、`organization.create(kind, name)`（`kind: "tags" | "collections"`）检索或新建标签与集合，通过 `organization.select({ tagIds, collectionIds })` 设置待上传图片的初始归类，并通过 `logout()` 在当前页原地退出登录。

主题需自行打包前端框架，并在卸载时销毁监听器与框架实例。主题配置和包内静态资源公开可见；主题代码在同源受信环境运行，登录页主题可接触输入的凭据，仅安装经过审查的主题包。

### 开发工具与文档

`@picloom/theme-tools` 提供 `picloom-theme` CLI（`dev`、`preview`、`build`、`check`），内置 Vite + Vue 构建、`theme.json` 提取与 ZIP 打包；`@picloom/create-theme` 用于生成独立主题工程。

- [快速开始](https://llleixx.github.io/picloom/zh/development/theme-tooling.html)
- [主题开发指南](https://llleixx.github.io/picloom/zh/development/themes.html)
- [配置 Schema 与多语言](https://llleixx.github.io/picloom/zh/development/schema.html)
