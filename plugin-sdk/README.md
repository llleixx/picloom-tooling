# @picloom/plugin-sdk

Public TypeScript contracts and runtime helpers for Picloom plugins. Maintained in the independent [picloom-tooling](https://github.com/llleixx/picloom-tooling) workspace; plugin authors do not need an application or tooling checkout.

Install from npm with Bun:

```sh
bun add --dev @picloom/plugin-sdk@0.5.0 sharp@0.35.6
```

```ts
import { definePlugin, PluginError } from "@picloom/plugin-sdk";
```

Subpath helpers:

- `@picloom/plugin-sdk`: `definePlugin`, `PluginError`, `isPluginError`, `logicalKey`, `retainStream`, `withAbortSignal`, and typed contracts (`config`, secrets, parameters, and message keys inferred from schema/messages).
- `@picloom/plugin-sdk/fs`: `logicalKey`, `contained`, `safePath`, `writeStream`, `remove`, `retainStream`, `withAbortSignal`.
- `@picloom/plugin-sdk/http`: `safeHttpUrl`, `timeoutSignal`, `withMultipart`.
- `@picloom/plugin-sdk/scan`: `scanScope`, `encodeCursor`, `decodeCursor`.
- `@picloom/plugin-sdk/testing`: `createTestServices`, `createTestContext`, `createMemoryFile`.

Use `services.images.sharp` at runtime. Install Sharp only as a development dependency for TypeScript types; do not bundle a second native runtime. Bundle SDK runtime helpers with the plugin (`@picloom/plugin-tools` handles this automatically). Picloom installs plugins from ZIP archives and does not install dependencies declared inside the archive.

To support [manual processing](https://llleixx.github.io/picloom/development/processors/post-save.html), declare `stages.post_save.manual` with `kind` (`transform` or `organize`), `direct`, `external` and an optional `paramsSchema`. The SDK infers `input.manual.params` from that schema. Automatic pipelines omit `input.manual`. Use plugin-tools 0.3.0 or later to package this declaration.

## Documentation

- [Quick start](https://llleixx.github.io/picloom/development/plugin-tooling.html)
- [Configuration, secrets, and host capabilities](https://llleixx.github.io/picloom/development/plugin-config.html)
- [Errors, cancellation, and packaging](https://llleixx.github.io/picloom/development/plugin-errors.html)
- [Schema and localization](https://llleixx.github.io/picloom/development/schema.html)

## 中文

Picloom 插件公共 TypeScript 协议与运行辅助库，在独立的 [picloom-tooling](https://github.com/llleixx/picloom-tooling) 仓库维护，开发插件无需检出主仓库或工具链源码。

使用 Bun 从 npm 安装：

```sh
bun add --dev @picloom/plugin-sdk@0.5.0 sharp@0.35.6
```

子路径导出：

- `@picloom/plugin-sdk`：`definePlugin`、`PluginError`、`isPluginError`、`logicalKey`、`retainStream`、`withAbortSignal` 及类型协议（从 Schema 与文案字典自动推导 `config`、机密、参数和文案键）。
- `@picloom/plugin-sdk/fs`：`logicalKey`、`contained`、`safePath`、`writeStream`、`remove`、`retainStream`、`withAbortSignal`。
- `@picloom/plugin-sdk/http`：`safeHttpUrl`、`timeoutSignal`、`withMultipart`。
- `@picloom/plugin-sdk/scan`：`scanScope`、`encodeCursor`、`decodeCursor`。
- `@picloom/plugin-sdk/testing`：`createTestServices`、`createTestContext`、`createMemoryFile`。

运行时图片处理使用 `services.images.sharp`；`sharp` 开发依赖仅提供 TypeScript 类型，不要将另一套原生库打入插件。SDK 辅助函数随插件一起打包（`@picloom/plugin-tools` 自动处理），Picloom 通过 ZIP 安装插件，不会安装压缩包内声明的依赖。

若要支持[单独处理已有图片](https://llleixx.github.io/picloom/zh/development/processors/post-save.html)，在 `stages.post_save.manual` 中声明 `kind`（`transform` 或 `organize`）、`direct`、`external` 和可选的 `paramsSchema`。SDK 根据该 Schema 推导 `input.manual.params` 类型。自动处理链不传入 `input.manual`。打包此声明需要 plugin-tools 0.3.0 或更高版本。

### 文档

- [快速开始](https://llleixx.github.io/picloom/zh/development/plugin-tooling.html)
- [配置、机密与宿主能力](https://llleixx.github.io/picloom/zh/development/plugin-config.html)
- [错误、取消与打包](https://llleixx.github.io/picloom/zh/development/plugin-errors.html)
- [Schema 与多语言](https://llleixx.github.io/picloom/zh/development/schema.html)
