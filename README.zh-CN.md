# Picloom 工具链

[English](README.md) · **简体中文**

独立维护插件和主题 SDK、开发工具与脚手架，使用 Bun workspace 管理。构建工具链或创建扩展项目不需要 Picloom 主仓库源码。

| 包                       | 目录                   | 职责                                                                              |
| ------------------------ | ---------------------- | --------------------------------------------------------------------------------- |
| `@picloom/plugin-sdk`    | `plugin-sdk/`          | `definePlugin`、公共协议、错误，以及 `/fs`、`/http`、`/scan`、`/testing` 辅助模块 |
| `@picloom/theme-sdk`     | `theme-sdk/`           | `defineTheme`、浏览器主题协议与 `/vue` 响应式辅助函数（`useTheme`）               |
| `@picloom/package-rules` | `package-rules/`       | 宿主与工具共享的清单／Schema 校验、多语言回退和草稿初始值规则                     |
| `@picloom/plugin-tools`  | `tools/plugin-tools/`  | 提取 `plugin.json`、打包入口／Worker／静态资源并生成插件 ZIP                      |
| `@picloom/theme-tools`   | `tools/theme-tools/`   | 模拟预览、内置 Vite 构建、提取 `theme.json` 及生成主题 ZIP                        |
| `@picloom/create-plugin` | `tools/create-plugin/` | 插件工程生成（支持 `--kind path\|storage\|upload\|access\|post-save`）            |
| `@picloom/create-theme`  | `tools/create-theme/`  | 主题工程生成                                                                      |

## 创建扩展项目

常规开发直接使用 npm 脚手架，不需要 clone 本仓库：

```sh
bun create @picloom/plugin@0.2.3 ./my-plugin
# 可选：--kind path|storage|upload|access|post-save
bun create @picloom/theme@0.2.3 ./my-theme
```

`@picloom/plugin` 默认生成日期路径插件，也可通过 `--kind` 选择 `path`、`storage`、`upload`、`access` 或 `post-save`。进入生成目录运行 `bun install`，再分别执行 `bun run typecheck` 和 `bun run build`；主题还可运行 `bun run dev` 和 `bun run preview`。

在 `src/index.ts` 的 `messages[defaultLocale]` 中填写 `"package.name"` 作为显示名称，可填写 `"package.description"` 作为简介。其他语言使用相同的键。

[插件教程](https://llleixx.github.io/picloom/zh/development/plugin-tooling.html) · [主题教程](https://llleixx.github.io/picloom/zh/development/theme-tooling.html) · [应用仓库](https://github.com/llleixx/picloom) · [官方扩展](https://github.com/llleixx/picloom-extensions)

## 开发

使用 Linux 中的 Bun 1.5.0+：

```sh
bun install --frozen-lockfile
bun run build
bun run typecheck
bun test ./tests
```

各包独立维护版本。workspace 依赖用于工具链开发，工具分发包包含共用实现。主题 SDK 保持纯浏览器环境，不依赖插件 SDK 或 Bun 类型。

## 本地联调

验证工具链源码改动时，在本仓库执行：

```sh
bun run dev:sync -- ../picloom ../picloom-extensions
```

命令构建本地包、更新目标仓库依赖并安装，也可传入独立插件或主题项目路径。验证后运行 `bun run dev:registry -- <目标目录>` 恢复 npm 依赖，再在目标目录执行 `bun install` 更新锁文件。

工具链维护细节见[工具链维护](https://llleixx.github.io/picloom/zh/development/tooling-maintenance.html)。
