# winc-ahk

[中文](README.zh-CN.md)

Winc plugin repository providing AutoHotkey v2 syntax highlighting and language server support.

## Plugin

- [`plugins/winc-ahk`](plugins/winc-ahk/README.md) — `kainstar.ahk-lsp`, version `0.1.0`: syntax highlighting for `.ahk` / `.ahk2`, language server (hover, completion, go to definition, diagnostics, etc.), and English / Simplified Chinese UI.

## Installation

In Winc, open **Settings › Plugins › Add plugin**, choose **Git URL**, and enter:

```text
https://github.com/kainstar/winc-ahk
```

Enable the plugin and approve the `node` process permission. The language server requires `node` in `PATH`. See the [plugin README](plugins/winc-ahk/README.md) for details.

## Development and Release

Requires Node.js, pnpm, Git, and the Winc CLI. The root `package.json` and lockfile are only for release tooling and are not part of the plugin.

```powershell
pnpm install
pnpm run plugin:check     # wp check plugins/winc-ahk
pnpm run plugin:release   # wp release plugins/winc-ahk
pnpm run plugin:publish   # wp publish plugins/winc-ahk
```

To update the upstream language server, run from `plugins/winc-ahk`:

```powershell
node scripts/download-lsp.mjs
```
