// 重新生成 examples/ 下的中英文示例报告与修复输出，供 README 与发布使用。
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { auditUrl } from '../src/audit.js';
import { createDemoFetcher, DEMO_URL } from '../src/demo.js';
import { buildFixFiles } from '../src/fixes.js';
import { renderMarkdown } from '../src/report.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'examples');
await mkdir(OUT, { recursive: true });

const before = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('before') });

function fixText(result, lang) {
  const parts = [];
  for (const file of buildFixFiles(result, { lang }).files) {
    parts.push(`===== ${file.name} =====`);
    parts.push(file.content.trim());
    parts.push('');
  }
  return parts.join('\n');
}

await writeFile(path.join(OUT, 'sample-report.md'), renderMarkdown(before, { lang: 'zh' }), 'utf8');
await writeFile(path.join(OUT, 'sample-fix-output.txt'), fixText(before, 'zh'), 'utf8');
await writeFile(path.join(OUT, 'sample-report.en.md'), renderMarkdown(before, { lang: 'en' }), 'utf8');
await writeFile(path.join(OUT, 'sample-fix-output.en.txt'), fixText(before, 'en'), 'utf8');

process.stdout.write(
  `generated examples/sample-report{,.en}.md and examples/sample-fix-output{,.en}.txt (score ${before.total})\n`,
);
