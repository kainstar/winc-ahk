#!/usr/bin/env node
// 按上游「Use in other editors」的方式更新本地语言服务器：
// 下载 tools/install.js，在临时目录运行它从 VS Marketplace 解出语言服务器文件，校验后再替换 lsp/。
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LSP_DIR = join(ROOT, 'lsp');
const INSTALLER_URL =
  'https://raw.githubusercontent.com/thqby/vscode-autohotkey2-lsp/main/tools/install.js';

function log(message) {
  console.log(`[download-lsp] ${message}`);
}

function formatBytes(bytes) {
  return bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KiB`
      : `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
}

function listFiles(dir) {
  const files = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        files.push(relative(dir, full).split(sep).join('/'));
      } else {
        throw new Error(`服务器目录中出现非普通文件: ${full}`);
      }
    }
  };
  walk(dir);
  return files.sort();
}

async function download(url) {
  let response;
  try {
    response = await fetch(url, { headers: { 'user-agent': 'kainstar-ahk-lsp-download' } });
  } catch (error) {
    throw new Error(`无法请求 ${url}: ${error.message}`);
  }
  if (!response.ok) {
    throw new Error(`下载失败 ${url}: HTTP ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function main() {
  log('上游: thqby/vscode-autohotkey2-lsp@main');
  // 与目标目录同一磁盘，方便最后直接 rename 替换。
  const staging = mkdtempSync(join(ROOT, '.lsp-download-'));
  let backup = null;
  try {
    const installerBytes = await download(INSTALLER_URL);
    if (installerBytes.length === 0) {
      throw new Error(`下载到的 install.js 为空: ${INSTALLER_URL}`);
    }
    const installer = join(staging, 'install.js');
    writeFileSync(installer, installerBytes);
    log(`已下载上游 install.js (${installerBytes.length} B)`);

    const run = spawnSync(process.execPath, [installer], {
      cwd: staging,
      stdio: 'inherit',
    });
    if (run.error) {
      throw new Error(`无法运行上游 install.js: ${run.error.message}`);
    }
    if (run.status !== 0) {
      throw new Error(`上游 install.js 退出码 ${run.status ?? run.signal}`);
    }

    // install.js 自身不是语言服务器文件，不随 lsp/ 保留。
    rmSync(installer, { force: true });

    const pkgPath = join(staging, 'package.json');
    const entry = join(staging, 'server', 'dist', 'server.js');
    const provider = join(staging, 'server', 'dist', 'ahkProvider.ahk');
    const license = join(staging, 'LICENSE.txt');
    for (const [label, file] of [
      ['package.json', pkgPath],
      ['server/dist/server.js', entry],
      ['server/dist/ahkProvider.ahk', provider],
      ['LICENSE.txt', license],
    ]) {
      if (!existsSync(file)) {
        throw new Error(`上游 install.js 未生成 ${label}，服务器更新中止`);
      }
    }

    let version;
    try {
      version = JSON.parse(readFileSync(pkgPath, 'utf8')).version;
    } catch (error) {
      throw new Error(`无法读取上游 package.json: ${error.message}`);
    }
    if (typeof version !== 'string' || version.length === 0) {
      throw new Error('上游 package.json 没有有效的 version');
    }
    log(`上游服务器版本: ${version}`);

    if (existsSync(LSP_DIR)) {
      backup = join(ROOT, `.lsp-backup-${process.pid}-${Date.now()}`);
      renameSync(LSP_DIR, backup);
    }
    try {
      renameSync(staging, LSP_DIR);
    } catch (error) {
      if (backup && !existsSync(LSP_DIR)) {
        try {
          renameSync(backup, LSP_DIR);
          backup = null;
        } catch (restoreError) {
          throw new Error(
            `替换 lsp 目录失败且恢复旧版本失败: ${error.message}; 备份在 ${backup}; 恢复错误: ${restoreError.message}`,
          );
        }
      }
      throw new Error(`无法替换 lsp 目录（请先关闭 Winc 后重试）: ${error.message}`);
    }
    if (backup) {
      try {
        rmSync(backup, { recursive: true, force: true });
      } catch (error) {
        log(`警告: 旧服务器备份未能删除 ${backup}: ${error.message}`);
      }
    }

    const files = listFiles(LSP_DIR);
    const bytes = files.reduce((sum, file) => sum + statSync(join(LSP_DIR, file)).size, 0);
    log(`已更新 ${LSP_DIR}: ${files.length} 个文件, ${formatBytes(bytes)}`);
    log(`服务器入口: ${join(LSP_DIR, 'server', 'dist', 'server.js')}`);
  } finally {
    if (existsSync(staging)) {
      rmSync(staging, { recursive: true, force: true });
    }
  }
}

main().catch((error) => {
  console.error(`[download-lsp] 失败: ${error.message}`);
  process.exitCode = 1;
});
