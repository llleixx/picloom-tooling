# My Picloom theme

A Vue 3 theme for Picloom home and login pages. Requires Bun 1.4.5+.

## Develop

```sh
bun install
bun run dev
```

Open `http://127.0.0.1:5173/`; pass `--port 5174` to change the port. The preview panel simulates pages, languages, appearance, login and upload states.

- `src/index.ts`: theme declaration (`defineTheme`) with ID, version, localized messages, configuration schema and `mount()` entry. Set `"package.name"` and an optional `"package.description"` in `messages[defaultLocale]`.
- `src/Page.vue`, `src/style.css`, `src/env.d.ts`: home/login view, styles and module types using `useTheme(context)` from `@picloom/theme-sdk/vue`.
- `src/OrganizationPicker.vue`: tag and collection selector for signed-in uploads.
- `public/`: place static files under `public/assets/` to package them and reference them with `context.asset("assets/...")`.
- `package.json`, `tsconfig.json`: dependencies, scripts and TypeScript configuration.
- `dev/config.json`: generated on first `dev` or `preview` from schema defaults; edit to test configuration values.

## Build and install

```sh
bun run typecheck
bun run check
bun run build
bun run preview
```

Upload `dist/<theme-id>-<version>.zip` as Owner on Picloom's **Themes** page, configure, preview and apply. Increment `version` in `src/index.ts` before building a new release.

[Theme tutorial (中文)](https://llleixx.github.io/picloom/development/theme-tooling.html) · [Theme development guide (中文)](https://llleixx.github.io/picloom/development/themes.html)

## 中文

面向 Picloom 首页与登录页的 Vue 3 主题项目，需要 Bun 1.4.5+。

### 开发

```sh
bun install
bun run dev
```

打开 `http://127.0.0.1:5173/`；可通过 `--port 5174` 更换端口。预览面板可模拟页面、语言、外观、登录与上传状态。

- `src/index.ts`：通过 `defineTheme` 声明主题 ID、版本、多语言文案、配置 Schema 与 `mount()` 入口。在 `messages[defaultLocale]` 中设置 `"package.name"`，并可按需添加 `"package.description"`。
- `src/Page.vue`、`src/style.css`、`src/env.d.ts`：页面组件、样式与类型声明，使用 `@picloom/theme-sdk/vue` 的 `useTheme(context)` 绑定响应式状态与多语言。
- `src/OrganizationPicker.vue`：已登录用户的上传标签与集合选择组件。
- `public/`：将静态文件放入 `public/assets/` 随包分发，并通过 `context.asset("assets/...")` 引用。
- `package.json`、`tsconfig.json`：项目依赖、脚本命令与 TypeScript 配置。
- `dev/config.json`：首次运行 `dev` 或 `preview` 时按默认值生成，可直接编辑调试配置项。

### 构建与安装

```sh
bun run typecheck
bun run check
bun run build
bun run preview
```

以 Owner 在 Picloom **主题** 页面上传 `dist/<主题ID>-<版本>.zip`，完成配置、预览后应用。发布新版本前递增 `src/index.ts` 中的 `version`。

[主题教程](https://llleixx.github.io/picloom/development/theme-tooling.html) · [主题开发指南](https://llleixx.github.io/picloom/development/themes.html)
