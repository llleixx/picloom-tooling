# My Picloom plugin

A Picloom plugin project for Bun 1.5.0+.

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

The post-save starter checks image width in an automatic pipeline. To let users [process existing images](https://llleixx.github.io/picloom/development/processors/post-save.html), declare `kind`, `direct` and `external` under `stages.post_save.manual`. Handle `input.manual` separately in `process()` because manual runs cannot return the starter's `block` result.

## Install

Upload `dist/<plugin-id>-<version>.zip` as Owner on Picloom's **Plugins** page. Increment `version` in `src/index.ts` before building a new release, upload the new ZIP, and apply the upgrade preview to existing configurations.

[Plugin tutorial](https://llleixx.github.io/picloom/development/plugin-tooling.html)

## 中文

面向 Bun 1.5.0+ 的 Picloom 插件项目。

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

保存后处理模板在自动处理链中检查图片宽度。若要支持[单独处理已有图片](https://llleixx.github.io/picloom/zh/development/processors/post-save.html)，请在 `stages.post_save.manual` 下声明 `kind`、`direct` 和 `external`。手动运行时不能返回模板中的 `block` 结果，请在 `process()` 中单独处理 `input.manual`。

### 安装

以 Owner 在 Picloom **插件** 页面上传 `dist/<插件ID>-<版本>.zip`。发布新版本前递增 `src/index.ts` 中的 `version`，重新构建上传后对已有配置执行升级预览并应用。

[插件教程](https://llleixx.github.io/picloom/zh/development/plugin-tooling.html)
