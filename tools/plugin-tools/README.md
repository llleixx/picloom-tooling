# @picloom/plugin-tools

Build and validate Picloom plugins with Bun 1.5.0+.
Install with `bun add --dev @picloom/plugin-tools@0.3.0`.

```json
{
  "typecheck": "bun check --no-script",
  "build": "bun --bun picloom-plugin build",
  "check": "bun --bun picloom-plugin check"
}
```

Run from the plugin directory:

- Bundles `src/index.ts` (exporting `definePlugin({...})`) into `index.js` and extracts static metadata into `plugin.json`.
- Validates `stages.post_save.manual` from SDK 0.5.0 or later, including its optional parameter schema and localization keys.
- Bundles optional `src/workers/*.ts` into `workers/*.js` and records them in `plugin.json#workers` for `services.package.createWorker(...)`.
- Includes optional `assets/**`, `licenses/**`, `LICENSE*`, and `THIRD_PARTY_NOTICES` files in `dist/<id>-<version>.zip` (up to 200 MiB compressed, 400 MiB expanded, 512 entries).

Bun/Node builtins remain external; ordinary dependencies and SDK helpers are bundled. Runtime Sharp imports are rejected — use `services.images.sharp` at runtime and install `sharp` only for development types. Keep module top-level code free of external network requests.

## 中文

使用 Bun 1.5.0+ 构建和校验 Picloom 插件。通过 `bun add --dev @picloom/plugin-tools@0.3.0` 安装，提供 CLI 命令 `picloom-plugin build` 与 `picloom-plugin check`：

- 从 `src/index.ts` 的 `definePlugin({...})` 默认导出提取静态元数据生成 `plugin.json`，并将入口与依赖打包为 `index.js`。
- 校验 SDK 0.5.0 及以上版本的 `stages.post_save.manual` 声明，包括可选的参数 Schema 和多语言文案键。
- 将可选的 `src/workers/*.ts` 打包为 `workers/*.js`，并写入 `plugin.json#workers` 供 `services.package.createWorker(...)` 调用。
- 将可选的 `assets/**`、`licenses/**`、`LICENSE*` 和 `THIRD_PARTY_NOTICES` 一并打入 `dist/<id>-<version>.zip`（压缩上限 200 MiB，解压上限 400 MiB，最多 512 个文件）。

Bun／Node 内置模块保持外部引用，常规依赖与 SDK 辅助函数随包打入。构建会拒绝运行时导入 `sharp`——运行时图片处理使用 `services.images.sharp`，`sharp` 仅作为开发依赖提供类型；模块顶层代码应避免发起外部网络请求。
