# AutoHotkey v2 (Winc plugin `kainstar.ahk-lsp`)

[中文](README.zh-CN.md)

Provides AutoHotkey v2 syntax highlighting and language server support for Winc on Windows, macOS and Linux.

## Features

- **Syntax highlighting**: limn `ahk` grammar for `.ahk` / `.ahk2`, language id `autohotkey`; works without Node.js or the language server
- **Language server**: integrates [thqby/vscode-autohotkey2-lsp](https://github.com/thqby/vscode-autohotkey2-lsp) for hover docs, go to definition, completion, signature help, rename, references, diagnostics, outline, folding, semantic highlighting and formatting
- **UI language**: English and Simplified Chinese, following the Winc UI language

## Requirements

- Winc `>= 0.3.1030`
- Node.js available in `PATH` (`node --version` works)
- Approve the `node` process permission after installing the plugin

## Installation and usage

1. In Winc, open **Settings › Plugins › Add plugin**, choose **Git URL**, and enter the HTTPS address of this repository (the plugin lives in `plugins/winc-ahk/`); alternatively, select the `plugins/winc-ahk` folder directly
2. Enable the plugin and approve the `node` process permission
3. Open an `.ahk` / `.ahk2` file

The plugin bundles the complete language server; no extra downloads are needed.

## Language server path

The **Language server path** setting (`serverPath`) is empty by default, which enables automatic discovery:

| Platform | Default location |
| --- | --- |
| Windows | `%APPDATA%\winc\plugins\kainstar.ahk-lsp` |
| macOS | `~/Library/Application Support/winc/plugins/kainstar.ahk-lsp` |
| Linux / others | `~/.config/winc/plugins/kainstar.ahk-lsp` |

Automatic discovery uses Winc's default config directory. On Linux, if `XDG_CONFIG_HOME` is customized, the config directory moves and automatic discovery will not find the server; select the server path manually in the plugin settings.

The language server entry point is `lsp/server/dist/server.js` inside the plugin directory. If Winc installed the plugin elsewhere (for example `kainstar.ahk-lsp-2`), select or browse to that file in the settings. If `node` is missing or `server.js` cannot be found, the plugin page shows a notice.

## Development and maintenance

The language server files live in `lsp/` and are committed directly to the repository. To update the upstream server, run the following in the plugin directory (close Winc first so `lsp/` is not locked):

```powershell
node scripts/download-lsp.mjs
```

The script follows the upstream [Use in other editors](https://github.com/thqby/vscode-autohotkey2-lsp#use-in-other-editors) instructions, downloads the server from the VS Marketplace through the upstream `tools/install.js`, and replaces `lsp/` atomically; the previous version is kept if it fails. Server files are not modified locally.

UI strings live in `locales/en-US.json` and `locales/zh-CN.json` and are referenced from `plugin.json` via `%key%`. Before committing, run `winc plugin check plugins/winc-ahk` from the repository root to validate the manifest.

## Notes

- Syntax highlighting works on every platform. Static analysis in the language server is cross-platform, but features that execute the AHK interpreter are limited to Windows.
- The upstream language server is licensed under LGPLv3 and keeps its `lsp/LICENSE.txt`; the plugin manifest is MIT licensed.
