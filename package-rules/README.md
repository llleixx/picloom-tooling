# @picloom/package-rules

Browser-safe package, manifest, schema, and localization rules shared between Picloom's host and standalone extension tools:

- Package identity (`isValidPackageId`, `isValidVersion`), resource paths (`assetPath`, `themeAssetUrl`), and schema structure assertions (`assertSchema`, `assertParamsSchema`).
- Manifest and schema validation (`@picloom/package-rules/validate`: `validatePluginManifest`, `validateThemeManifest`, `validateThemeConfig`, `compileSchema`).
- `validatePluginManifest` accepts `manual` only under `stages.post_save`. It validates `kind`, `direct`, `external` and the optional `manual.paramsSchema`, including its field labels and defaults.
- Author message lookup (`messageText`, `fieldText`, `localizePackage`) and localized theme config resolution (`resolveLocalizedValue`).
- Editor/preview draft initialization (`initialConfig`, `initialValue`), not applied automatically when saving or reading data.

No host, database, Bun, or Node runtime dependency. Public authoring APIs remain in `@picloom/plugin-sdk` and `@picloom/theme-sdk`.

## 中文

维护 Picloom 宿主与独立扩展工具共享的纯浏览器安全规则：

- 包标识与版本校验（`isValidPackageId`、`isValidVersion`）、资源路径约束（`assetPath`、`themeAssetUrl`）与 Schema 结构断言（`assertSchema`、`assertParamsSchema`）。
- 清单与 Schema 校验（`@picloom/package-rules/validate`：`validatePluginManifest`、`validateThemeManifest`、`validateThemeConfig`、`compileSchema`）。
- `validatePluginManifest` 仅允许在 `stages.post_save` 下声明 `manual`，校验 `kind`、`direct`、`external` 和可选的 `manual.paramsSchema`，包括字段文案与默认值。
- 作者多语言文案查找（`messageText`、`fieldText`、`localizePackage`）与多语言主题配置读取（`resolveLocalizedValue`）。
- 编辑器与预览草稿初始值生成（`initialConfig`、`initialValue`），不在读写数据时隐式套用。

不依赖宿主、数据库、Bun 或 Node 运行时；面向扩展作者的公共接口位于 `@picloom/plugin-sdk` 与 `@picloom/theme-sdk`。
