// 把修复产物写入本地目录。默认不覆盖已有目录里的文件，而是落到带时间戳的新目录。

import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildFixFiles, buildFixReadme } from './fixes.js';

function timestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function dirExistsNonEmpty(dir) {
  try {
    const entries = await readdir(dir);
    return entries.length > 0;
  } catch {
    return false;
  }
}

/**
 * 写入修复包。
 * @param {object} result auditUrl 返回值
 * @param {{dir?: string, force?: boolean, lang?: 'zh'|'en'}} options
 */
export async function writeFixBundle(result, options = {}) {
  const requestedDir = path.resolve(options.dir || 'geo-check-fix');
  let dir = requestedDir;
  if (!options.force && await dirExistsNonEmpty(requestedDir)) {
    dir = `${requestedDir}-${timestamp()}`;
  }
  await mkdir(dir, { recursive: true });

  const { brand, files } = buildFixFiles(result, options.lang || 'zh');
  const readme = buildFixReadme(result, files.map((f) => f.name), options.lang || 'zh');
  const all = [
    ...files.map((f) => ({ name: f.name, content: f.content })),
    { name: 'README-FIX.md', content: readme },
  ];

  for (const file of all) {
    await writeFile(path.join(dir, file.name), file.content, 'utf8');
  }

  return {
    dir,
    brand,
    files: all.map((f) => f.name),
  };
}
