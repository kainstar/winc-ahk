# winc-ahk

[English](README.md)

为 Winc 提供 AutoHotkey v2 语法高亮与语言服务的插件仓库。

## 插件

- [`plugins/winc-ahk`](plugins/winc-ahk/README.md) — `kainstar.ahk-lsp`，版本 `0.1.0`：提供 `.ahk` / `.ahk2` 语法高亮、语言服务器（悬浮文档、补全、跳转、诊断等）以及中英文界面。

## 安装

在 Winc 的「设置 › 插件 › 添加插件」中选择 **Git 地址**，填入：

```text
https://github.com/kainstar/winc-ahk
```

启用插件并批准 `node` 进程权限。语言服务器需要本机 `node` 在 `PATH` 中，详细说明见[插件 README](plugins/winc-ahk/README.zh-CN.md)。

## 开发与发布

需要 Node.js、pnpm、Git 和 Winc CLI。根目录的 `package.json` 与 lockfile 仅用于发布维护，不属于插件内容。

```powershell
pnpm install
pnpm run plugin:check     # wp check plugins/winc-ahk
pnpm run plugin:release   # wp release plugins/winc-ahk
pnpm run plugin:publish   # wp publish plugins/winc-ahk
```

更新上游语言服务器时，进入 `plugins/winc-ahk` 运行：

```powershell
node scripts/download-lsp.mjs
```
