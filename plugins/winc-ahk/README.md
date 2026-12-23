# AutoHotkey v2（Winc 插件 `kainstar.ahk-lsp`）

为 Winc 提供 AutoHotkey v2 的语法高亮与语言服务，支持 Windows、macOS 和 Linux。

## 功能

- **语法高亮**：基于 limn 的 `ahk` 词法，识别 `.ahk` / `.ahk2`，语言标识为 `autohotkey`；不依赖 Node 和语言服务器
- **语言服务**：集成 [thqby/vscode-autohotkey2-lsp](https://github.com/thqby/vscode-autohotkey2-lsp)，提供悬浮文档、转到定义、补全、签名帮助、重命名、引用查找、诊断、大纲、折叠、语义高亮与格式化
- **界面语言**：内置英文与简体中文，跟随 Winc 界面语言

## 环境要求

- Winc `>= 0.3.1030`
- Node.js 已加入 `PATH`（`node --version` 可用）
- 安装插件后允许其启动 `node` 的进程权限

## 安装与使用

1. 在 Winc 中安装 `dist/kainstar.ahk-lsp-0.1.0.zip`
2. 启用插件并批准 `node` 进程权限
3. 打开 `.ahk` / `.ahk2` 文件

插件已自带完整语言服务器，无需额外下载。

## 语言服务器路径

设置项“语言服务器路径”（`serverPath`）默认留空，即自动定位：

| 平台 | 默认位置 |
| --- | --- |
| Windows | `%APPDATA%\winc\plugins\kainstar.ahk-lsp` |
| macOS | `~/Library/Application Support/winc/plugins/kainstar.ahk-lsp` |
| Linux / 其他 | `~/.config/winc/plugins/kainstar.ahk-lsp` |

语言服务器入口为插件目录下的 `lsp/server/dist/server.js`。如果 Winc 将插件装到了别的目录（如 `kainstar.ahk-lsp-2`），在设置中从列表选择或通过“浏览…”指定该文件即可。缺少 `node` 或找不到 `server.js` 时，插件页会给出提示。

## 开发与维护

依赖 Node.js，脚本在插件根目录运行：

```powershell
# 更新语言服务器（先关闭 Winc，避免 lsp 目录被占用）
node scripts/download-lsp.mjs

# 生成发布包 dist/kainstar.ahk-lsp-0.1.0.zip
node scripts/package.mjs
```

- `download-lsp.mjs` 按上游 [Use in other editors](https://github.com/thqby/vscode-autohotkey2-lsp#use-in-other-editors) 的方式，经上游 `tools/install.js` 从 VS Marketplace 下载服务器并整体替换 `lsp/`，失败时保留旧版本；服务器文件不做本地修改
- `package.mjs` 将 `plugin.json`、`README.md`、`syntax/`、`locales/` 与完整 `lsp/` 打包，并运行 `winc plugin check`；`winc plugin pack` 不会包含 `lsp/`，不用于发布。支持 `--out <file.zip>` 与 `--skip-winc-check`
- 界面文案位于 `locales/en-US.json` 与 `locales/zh-CN.json`，`plugin.json` 中通过 `%key%` 引用

## 说明

- 语法高亮在任意平台均可用；语言服务的静态分析跨平台，但涉及 AHK 解释器运行的功能仅限 Windows
- 上游语言服务器采用 LGPLv3，随包保留 `lsp/LICENSE.txt`；插件清单采用 MIT
