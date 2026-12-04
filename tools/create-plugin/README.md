# @picloom/create-plugin

Scaffold a standalone Picloom plugin project with Bun 1.4.5+.

```sh
bun create @picloom/plugin@0.2.0 ./my-plugin
# Or choose a starter kind:
# bun create @picloom/plugin@0.2.0 ./my-plugin --kind path|storage|upload|access|post-save
cd my-plugin
bun install
bun run typecheck
bun run check
bun run build
```

Generates a UTC date-path plugin (`--kind path`) by default. Pass `--kind` to scaffold `path`, `storage`, `upload`, `access`, or `post-save` plugins. The target directory must not exist and its parent must exist. Type checking and building are separate commands; see the generated README for project files and installation steps.

[Plugin tutorial (中文)](https://llleixx.github.io/picloom/development/plugin-tooling.html)

## 中文

使用 Bun 1.4.5+ 创建独立的 Picloom 插件工程。默认生成按 UTC 日期命名的路径插件（`--kind path`），也可通过 `--kind` 指定模板类型：`path`（路径）、`storage`（存储）、`upload`（上传处理链）、`access`（访问处理链）或 `post-save`（保存后处理链）。

目标目录必须不存在，父目录必须存在。进入生成目录后依次执行 `bun install`、`bun run typecheck`、`bun run check` 和 `bun run build`（类型检查与构建分别执行）；文件说明与安装方式见生成项目内的 README。

[插件教程](https://llleixx.github.io/picloom/development/plugin-tooling.html)
