# @picloom/theme-tools

Shared development CLI for Picloom themes. Requires Bun 1.5.0+.
Install with `bun add --dev @picloom/theme-tools@0.2.2`.

```json
{
  "dev": "bun --bun picloom-theme dev",
  "typecheck": "bun check --no-script --runExternalCode",
  "build": "bun --bun picloom-theme build",
  "preview": "bun --bun picloom-theme preview",
  "check": "bun --bun picloom-theme check"
}
```

Run from the theme directory. `dev` and `preview` accept `--port 5174`.

- Single-source authoring: reads `defineTheme({...})` from `src/index.ts` and generates `theme.json` during `build`.
- Built-in Vite + Vue 3 bundling; merges an optional `vite.config.ts` if present.
- `dev` provides source HMR; `preview` serves existing `dist/package/` output. Both simulate the host, uploads, and login, and initialize `dev/config.json` from schema defaults only when absent.
- `build` bundles browser ESM assets, copies `public/assets/` and `LICENSE`, validates the manifest and asset references, and writes `dist/<id>-<version>.zip`.

## 中文

Picloom 主题开发 CLI，需要 Bun 1.5.0+。通过 `bun add --dev @picloom/theme-tools@0.2.2` 安装，在主题目录运行 `picloom-theme dev | preview | build | check`（`dev` 与 `preview` 支持 `--port 5174`）：

- 单点声明：构建时从 `src/index.ts` 的 `defineTheme({...})` 提取生成 `theme.json`。
- 内置 Vite + Vue 3 构建配置；项目存在可选 `vite.config.ts` 时自动合并。
- `dev` 提供源码热更新，`preview` 预览已构建的 `dist/package/`；两者均模拟宿主、上传与登录流程，且仅在缺少 `dev/config.json` 时按 Schema 默认值初始化。
- `build` 打包浏览器 ESM 产物，复制 `public/assets/` 与 `LICENSE`，校验清单与资源引用，输出 `dist/<id>-<version>.zip`。
