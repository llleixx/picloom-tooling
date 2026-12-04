# @picloom/create-theme

Create a standalone Picloom Vue 3 theme with Bun 1.4.5+.

```sh
bun create @picloom/theme@0.2.0 ./my-theme
cd my-theme
bun install
bun run dev
bun run typecheck
bun run check
bun run build
bun run preview
```

The target directory must not exist and its parent must exist. `bun run dev` and `bun run preview` provide a simulated host preview; type checking and building are separate commands. Follow the generated README to edit and install the ZIP.

[Theme tutorial (中文)](https://llleixx.github.io/picloom/development/theme-tooling.html)

## 中文

使用 Bun 1.4.5+ 创建独立的 Picloom Vue 3 主题工程。目标目录必须不存在，父目录必须存在。

进入生成目录后运行 `bun install`，可通过 `bun run dev` 启动模拟预览，并分别运行 `bun run typecheck`、`bun run check`、`bun run build` 与 `bun run preview`。项目文件与安装步骤见生成目录中的 README。

[主题教程](https://llleixx.github.io/picloom/development/theme-tooling.html)
