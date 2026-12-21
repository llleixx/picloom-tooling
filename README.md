# Picloom tooling

**English** · [简体中文](README.zh-CN.md)

SDKs, build/preview tools and project generators for Picloom extension authors. This is an independent Bun workspace: building or creating a project does not require the Picloom application checkout.

| Package                  | Source                 | Purpose                                                                                            |
| ------------------------ | ---------------------- | -------------------------------------------------------------------------------------------------- |
| `@picloom/plugin-sdk`    | `plugin-sdk/`          | `definePlugin`, typed contracts, errors, and `/fs`, `/http`, `/scan`, `/testing` helpers           |
| `@picloom/theme-sdk`     | `theme-sdk/`           | `defineTheme`, browser theme contracts, and `/vue` reactive helper (`useTheme`)                    |
| `@picloom/package-rules` | `package-rules/`       | Manifest/schema validation, localization fallback, and initial draft defaults shared with the host |
| `@picloom/plugin-tools`  | `tools/plugin-tools/`  | Extract `plugin.json`, bundle entries/workers/assets, and package plugin ZIPs                      |
| `@picloom/theme-tools`   | `tools/theme-tools/`   | Simulated preview, built-in Vite bundling, `theme.json` extraction, and theme ZIPs                 |
| `@picloom/create-plugin` | `tools/create-plugin/` | Generate a standalone plugin (`--kind path\|storage\|upload\|access\|post-save`)                   |
| `@picloom/create-theme`  | `tools/create-theme/`  | Generate a standalone theme                                                                        |

## Create an extension

Use the npm creators directly; no checkout of this repository is required:

```sh
bun create @picloom/plugin@0.2.3 ./my-plugin
# Optional: --kind path|storage|upload|access|post-save
bun create @picloom/theme@0.2.3 ./my-theme
```

`@picloom/plugin` scaffolds a date-path plugin by default, or pass `--kind` to choose `path`, `storage`, `upload`, `access`, or `post-save`. Enter the generated directory and run `bun install`, then `bun run typecheck` and `bun run build` separately. Themes also support `bun run dev` and `bun run preview`.

In `src/index.ts`, set the display name in `messages[defaultLocale]["package.name"]` and add `"package.description"` for an optional summary. Use the same keys for translations.

[Plugin tutorial](https://llleixx.github.io/picloom/development/plugin-tooling.html) · [Theme tutorial](https://llleixx.github.io/picloom/development/theme-tooling.html) · [Application](https://github.com/llleixx/picloom) · [Official extensions](https://github.com/llleixx/picloom-extensions)

## Develop

Use Linux Bun 1.5.0+. From this repository:

```sh
bun install --frozen-lockfile
bun run build
bun run typecheck
bun test ./tests
```

SDKs and tools have independent package versions. Workspace references are development dependencies; distributed tools bundle their shared implementation. Theme SDK remains browser-only and does not pull in plugin SDK or Bun types.

## Local integration

To test tooling source changes, run from this repository:

```sh
bun run dev:sync -- ../picloom ../picloom-extensions
```

This builds local packages, updates consumer dependencies and installs them. You can also pass a standalone plugin or theme project. Afterwards, run `bun run dev:registry -- <target>` to restore npm dependencies, then `bun install` in the target to update its lockfile.

See [tooling maintenance](https://llleixx.github.io/picloom/development/tooling-maintenance.html).
