'use strict';

/**
 * npm publish helper with web 2FA authorization.
 * Adapted from Core-Engine/packages/lesiai-mcp/publish_web.cjs.
 *
 * 1. runs `npm publish --json --access public`
 * 2. extracts authUrl / doneUrl from the EOTP response
 * 3. opens the authorization page in the default browser
 * 4. polls the done URL for a fresh token
 * 5. publishes with that token
 */

const { spawn, exec } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const CWD = path.resolve(__dirname, '..');
const log = (msg) => process.stdout.write(`${new Date().toISOString()} ${msg}\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function runPublish(extraArgs = []) {
  const args = ['publish', '--json', '--access', 'public', ...extraArgs];
  return new Promise((resolve) => {
    const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, {
      cwd: CWD,
      shell: process.platform === 'win32',
      env: process.env,
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d.toString()));
    child.stderr.on('data', (d) => (out += d.toString()));
    child.on('close', (code) => resolve({ code, out }));
  });
}

function openUrl(url) {
  if (process.platform === 'win32') exec(`start "" "${url}"`);
  else if (process.platform === 'darwin') exec(`open "${url}"`);
  else exec(`xdg-open "${url}"`);
}

function extractAuth(out) {
  const authUrl = (out.match(/https:\/\/www\.npmjs\.com\/auth\/cli\/[0-9a-f-]{36}/) || [])[0];
  const doneUrl = (out.match(/https:\/\/registry\.npmjs\.org\/-\/v1\/done\?authId=[0-9a-f-]{36}/) || [])[0];
  return { authUrl, doneUrl };
}

(async () => {
  log('running npm publish --json ...');
  const first = await runPublish();
  if (first.code === 0) {
    log('publish succeeded without extra auth');
    process.stdout.write(first.out);
    process.exit(0);
  }

  const { authUrl, doneUrl } = extractAuth(first.out);
  if (!authUrl || !doneUrl) {
    log('no web-auth URL in output:');
    process.stdout.write(first.out);
    process.exit(1);
  }

  log('opening npm authorization page. Sign in if asked, then click Authorize.');
  log(`AUTH_URL ${authUrl}`);
  openUrl(authUrl);

  const deadline = Date.now() + 15 * 60 * 1000;
  let token = null;
  while (Date.now() < deadline) {
    await sleep(3000);
    try {
      const res = await fetch(doneUrl, { headers: { accept: 'application/json' } });
      const text = await res.text();
      if (res.ok) {
        let payload = {};
        try {
          payload = JSON.parse(text);
        } catch {
          payload = { token: text.trim() };
        }
        token = payload.token || payload.accessToken || payload.access_token;
        if (token) break;
        log(`authorization pending (HTTP ${res.status})`);
      }
    } catch (err) {
      log(`poll error: ${err.message}`);
    }
  }

  if (!token) {
    log('timed out waiting for authorization');
    process.exit(2);
  }

  log('authorized, publishing with fresh token');
  const rc = path.join(CWD, '.npmrc.publish-tmp');
  fs.writeFileSync(rc, `//registry.npmjs.org/:_authToken=${token}\n`, { mode: 0o600 });
  try {
    const second = await runPublish([`--userconfig=${rc}`]);
    process.stdout.write(second.out);
    log(second.code === 0 ? 'published geo-check-cn@0.1.0' : 'publish failed after authorization');
    process.exit(second.code === 0 ? 0 : second.code || 1);
  } finally {
    fs.rmSync(rc, { force: true });
  }
})();
