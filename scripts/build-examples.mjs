// 重新生成 examples/ 下的示例报告与修复输出，供 README 与发布使用。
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
await writeFile(path.join(OUT, 'sample-report.md'), renderMarkdown(before), 'utf8');

const parts = [];
for (const file of buildFixFiles(before).files) {
  parts.push(`===== ${file.name} =====`);
  parts.push(file.content.trim());
  parts.push('');
}
await writeFile(path.join(OUT, 'sample-fix-output.txt'), parts.join('\n'), 'utf8');
process.stdout.write(`generated examples/sample-report.md and examples/sample-fix-output.txt (score ${before.total})\n`);
