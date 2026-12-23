#!/usr/bin/env node
// 自行打包 Winc 插件（包含 winc plugin pack 不会带上的 lsp/ 目录）。
// 清单通过插件设置 serverPath 引用 server.js，不写死用户路径。
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import process from 'node:process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function usage() {
  console.log(`用法: node scripts/package.mjs [选项]

选项:
  --out <file.zip>     输出文件；默认 dist/<id>-<version>.zip
  --skip-winc-check    跳过 winc plugin check（未设置 WINC_CLI 且 PATH 中无 winc 时可用）
  -h, --help           显示本帮助

发布的 zip 内清单使用 \${setting:serverPath} 引用 lsp/server/dist/server.js，
默认按平台指向 Winc 插件目录下的 kainstar.ahk-lsp（Windows / macOS / Linux），
安装到默认目录时可直接使用，其他位置可在插件设置里改选 lsp/server/dist/server.js。`);
}

function parseArgs(argv) {
  const options = { out: null, skipCheck: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') {
      const value = argv[i + 1];
      if (!value) {
        throw new Error(`${arg} 需要参数`);
      }
      options.out = value;
      i += 1;
    } else if (arg.startsWith('--out=')) {
      options.out = arg.slice('--out='.length);
    } else if (arg === '--skip-winc-check') {
      options.skipCheck = true;
    } else if (arg === '-h' || arg === '--help') {
      options.help = true;
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }
  return options;
}

function toPosix(path) {
  return path.replace(/\\/g, '/');
}

function formatBytes(bytes) {
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KiB` : `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
}

function listFiles(dir) {
  const files = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'install.js') continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        files.push(relative(dir, full).split(sep).join('/'));
      } else {
        throw new Error(`不支持打包非普通文件: ${full}`);
      }
    }
  };
  walk(dir);
  return files.sort();
}

function copyTree(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'install.js') continue;
    const src = join(from, entry.name);
    const dest = join(to, entry.name);
    if (entry.isDirectory()) {
      copyTree(src, dest);
    } else if (entry.isFile()) {
      copyFileSync(src, dest);
    } else {
      throw new Error(`不支持打包非普通文件: ${src}`);
    }
  }
}

function findWinc() {
  if (process.env.WINC_CLI) return process.env.WINC_CLI;
  const locator = process.platform === 'win32' ? 'where' : 'which';
  const result = spawnSync(locator, ['winc'], { encoding: 'utf8' });
  if (result.status !== 0) return null;
  const candidates = result.stdout
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);

  // 优先直接可执行文件；Windows 的 PATH 里可能只有 sh/cmd 启动器。
  for (const candidate of candidates) {
    if (process.platform !== 'win32' || /\.exe$/i.test(candidate)) {
      if (existsSync(candidate)) return candidate;
    }
  }
  if (process.platform === 'win32') {
    for (const candidate of candidates) {
      const dir = dirname(candidate);
      for (const exe of [join(dir, 'winc.exe'), join(dir, '..', 'winc.exe')]) {
        if (existsSync(exe)) return exe;
      }
    }
  }
  return null;
}

// 最小 ZIP 写入器：UTF-8 文件名、固定时间戳、对可压缩内容使用 deflate。
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZip(entries) {
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(toPosix(name), 'utf8');
    const deflated = deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const method = useDeflate ? 8 : 0;
    const body = useDeflate ? deflated : data;
    const checksum = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBytes, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBytes);

    offset += local.length + nameBytes.length + body.length;
  }

  const central = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, central, end]);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }

  const manifestPath = join(ROOT, 'plugin.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (!manifest.id || !manifest.version) {
    throw new Error('plugin.json 缺少 id 或 version');
  }

  for (const [label, file] of [
    ['README.md', join(ROOT, 'README.md')],
    ['syntax/ahk.syntax', join(ROOT, 'syntax', 'ahk.syntax')],
    ['locales/en-US.json', join(ROOT, 'locales', 'en-US.json')],
    ['locales/zh-CN.json', join(ROOT, 'locales', 'zh-CN.json')],
    ['lsp/server/dist/server.js', join(ROOT, 'lsp', 'server', 'dist', 'server.js')],
    ['lsp/server/dist/ahkProvider.ahk', join(ROOT, 'lsp', 'server', 'dist', 'ahkProvider.ahk')],
    ['lsp/LICENSE.txt', join(ROOT, 'lsp', 'LICENSE.txt')],
    ['lsp/package.json', join(ROOT, 'lsp', 'package.json')],
  ]) {
    if (!existsSync(file)) {
      throw new Error(`缺少 ${label}；请先运行 node scripts/download-lsp.mjs`);
    }
  }

  const servers = Array.isArray(manifest.contributes?.languageServers)
    ? manifest.contributes.languageServers
    : [];
  if (
    !servers.some(
      (server) =>
        server.command === 'node' &&
        Array.isArray(server.args) &&
        server.args[0] === '${setting:serverPath}',
    )
  ) {
    throw new Error('plugin.json 的 languageServers 应通过 ${setting:serverPath} 引用服务器入口');
  }
  if (!manifest.contributes?.settings?.some((setting) => setting.key === 'serverPath')) {
    throw new Error('plugin.json 缺少 serverPath 设置');
  }

  const serverVersion = JSON.parse(readFileSync(join(ROOT, 'lsp', 'package.json'), 'utf8')).version;
  const out = options.out
    ? resolve(options.out)
    : join(ROOT, 'dist', `${manifest.id}-${manifest.version}.zip`);

  const stage = mkdtempSync(join(tmpdir(), 'winc-ahk-package-'));
  try {
    copyFileSync(join(ROOT, 'README.md'), join(stage, 'README.md'));
    copyTree(join(ROOT, 'syntax'), join(stage, 'syntax'));
    copyTree(join(ROOT, 'locales'), join(stage, 'locales'));
    copyTree(join(ROOT, 'lsp'), join(stage, 'lsp'));
    writeFileSync(
      join(stage, 'plugin.json'),
      `${JSON.stringify(manifest, null, 2)}\n`,
      'utf8',
    );

    if (!options.skipCheck) {
      const winc = findWinc();
      if (!winc) {
        throw new Error('找不到 winc CLI；请设置 WINC_CLI 或 PATH，或使用 --skip-winc-check');
      }
      const check = spawnSync(winc, ['plugin', 'check', stage], { stdio: 'inherit' });
      if (check.error) {
        throw new Error(`无法运行 winc plugin check: ${check.error.message}`);
      }
      if (check.status !== 0) {
        throw new Error(`winc plugin check 未通过（退出码 ${check.status}）`);
      }
    }

    const names = [
      'plugin.json',
      'README.md',
      ...listFiles(join(stage, 'syntax')).map((name) => `syntax/${name}`),
      ...listFiles(join(stage, 'locales')).map((name) => `locales/${name}`),
      ...listFiles(join(stage, 'lsp')).map((name) => `lsp/${name}`),
    ].sort();

    const entries = names.map((name) => ({
      name,
      data: readFileSync(join(stage, name)),
    }));
    const archive = createZip(entries);

    mkdirSync(dirname(out), { recursive: true });
    const tempOut = `${out}.tmp-${process.pid}`;
    writeFileSync(tempOut, archive);
    renameSync(tempOut, out);

    const rawBytes = entries.reduce((sum, entry) => sum + entry.data.length, 0);
    console.log(`[package] 服务器版本: ${serverVersion}`);
    console.log('[package] 清单通过 ${setting:serverPath} 引用服务器入口');
    console.log(
      `[package] 已生成 ${out}: ${entries.length} 个文件, 原始 ${formatBytes(rawBytes)}, 压缩后 ${formatBytes(archive.length)}`,
    );
    console.log(
      '[package] 可直接分发：对方安装该 zip 并启用插件；若安装目录不是默认的 kainstar.ahk-lsp，在插件设置里改选 lsp/server/dist/server.js',
    );
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(`[package] 失败: ${error.message}`);
  process.exitCode = 1;
}
