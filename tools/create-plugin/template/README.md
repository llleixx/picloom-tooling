# My Picloom plugin

A Picloom plugin project for Bun 1.4.5+.

## Develop

```sh
bun install
bun run typecheck
bun run check
bun run build
```

- `src/index.ts`: plugin declaration (`definePlugin`) with ID, version, localized messages, configuration schema and runtime implementation. Set `"package.name"` and an optional `"package.description"` in `messages[defaultLocale]`.
- `package.json`, `tsconfig.json`: dependencies, scripts and TypeScript configuration.
- `dist/<plugin-id>-<version>.zip`: installable archive built by `bun run build` containing the generated `plugin.json` manifest and bundled code.

## Install

Upload `dist/<plugin-id>-<version>.zip` as Owner on Picloom's **Plugins** page. Increment `version` in `src/index.ts` before building a new release, upload the new ZIP, and apply the upgrade preview to existing configurations.

[Plugin tutorial (中文)](https://llleixx.github.io/picloom/development/plugin-tooling.html)

## 中文

面向 Bun 1.4.5+ 的 Picloom 插件项目。

### 开发

```sh
bun install
bun run typecheck
bun run check
bun run build
```

- `src/index.ts`：通过 `definePlugin` 声明插件 ID、版本、多语言文案、配置 Schema 与运行实现。在 `messages[defaultLocale]` 中设置 `"package.name"`，并可按需添加 `"package.description"`。
- `package.json`、`tsconfig.json`：项目依赖、脚本命令与 TypeScript 配置。
- `dist/<插件ID>-<版本>.zip`：`bun run build` 输出的安装包，包含自动生成的 `plugin.json` 清单与打包代码。

### 安装

以 Owner 在 Picloom **插件** 页面上传 `dist/<插件ID>-<版本>.zip`。发布新版本前递增 `src/index.ts` 中的 `version`，重新构建上传后对已有配置执行升级预览并应用。

[插件教程](https://llleixx.github.io/picloom/development/plugin-tooling.html)
