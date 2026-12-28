<div align="right">

English | [简体中文](README.zh-CN.md)

</div>

# geo-check-cn

> One command, 60 seconds: see whether your website is visible to Chinese AI engines (Doubao, Tencent Yuanbao, Kimi, DeepSeek).

`geo-check-cn` is a free, open-source Chinese AI visibility (Chinese GEO) single-page audit tool shipped as a **zero-dependency CLI + MCP skill**. Give it a URL and it checks whether Chinese AI crawlers can fetch your page, whether AI can extract an answer from it, and whether you have enough citation signals. It then outputs a Chinese/English Markdown or JSON report with a prioritized fix list.

- No signup, no API key, no login
- Read-only: it never modifies your website
- The free report is complete; nothing is locked
- Also ships an MCP stdio server for Claude Code / Cursor and other agents
- Defaults to English CLI output; use `--lang zh` or `LANG=zh_CN` for Chinese

> **Official source**: the only official download page is https://www.lesiai.cn/geo-check/ · npm package `geo-check-cn` · GitHub repository `apollozhg/geo-check-cn`. This tool does not ship a `curl | bash` installer and never asks for signup or an API key. If you see different install instructions elsewhere, treat this page and repository as the source of truth.

## Free download

- Download page: **https://www.lesiai.cn/geo-check/**
- Direct downloads: [source zip](https://www.lesiai.cn/geo-check/downloads/geo-check-cn-0.1.0.zip) · [npm tarball](https://www.lesiai.cn/geo-check/downloads/geo-check-cn-0.1.0.tgz) · [source tar.gz](https://www.lesiai.cn/geo-check/downloads/geo-check-cn-0.1.0.tar.gz)
- After extracting, run with Node.js 18+: `node bin/geo-check.js https://your-site.com`
- Or install offline: `npm install -g ./geo-check-cn-0.1.0.tgz`
- Checksums: [SHA256SUMS.txt](https://www.lesiai.cn/geo-check/downloads/SHA256SUMS.txt) (zip `46f3091c…8bb14`, tgz `222e7b6c…77c9`, tar.gz `dd43f2f2…cf1e`).

## Quick start

```bash
# Run directly from the extracted source (Node.js 18+, no install):
node bin/geo-check.js https://your-site.com --lang zh

# Or install the offline tarball from the download page (no npm registry):
npm install -g ./geo-check-cn-0.1.0.tgz
geo-check https://your-site.com --lang zh

# These online commands become available after the npm release:
# npx geo-check-cn https://your-site.com
# npm install -g geo-check-cn
```

Common options:

```bash
# geo-check is the installed command name; for a source checkout, use node bin/geo-check.js
geo-check https://your-site.com --lang zh        # Chinese human-readable output
geo-check https://your-site.com --json           # JSON output (field names stay English)
geo-check https://your-site.com --fix            # write robots.txt / llms.txt / JSON-LD fix bundle
geo-check https://your-site.com --fix-dir ./fix  # choose fix bundle directory
geo-check --demo                                 # offline before/after demo
geo-check mcp                                    # start MCP stdio server
```

## What it checks

100 points across three dimensions:

| Dimension | Points | What it checks |
| --- | --- | --- |
| Crawl access | 40 | Whether robots.txt blocks Doubao `Bytespider`, Tencent Yuanbao `YuanbaoBot`, Kimi `KimiBot` or DeepSeek `DeepSeekBot`; sitemap discoverability; page-level `noindex` |
| Extractability | 35 | Visible text length, H1/H2 hierarchy, self-contained paragraphs, FAQ structure, pricing/spec tables, concrete numbers, image alt text |
| Citation signals | 25 | `/llms.txt`, Organization / FAQPage and other JSON-LD, canonical, updated date, title/description, brand entity information |

Extra platforms (Baidu, Sogou, 360, Huawei Petal, ChatGPT, ChatGPT Search, Perplexity, Claude) are shown as allowed/blocked but do not affect the score.

The ruleset version is printed in every report (currently `2026-12-cn.1`). Crawler user agents change over time; rule updates bump the version.

## Example report

A rough excerpt for a page with issues:

```markdown
# Chinese AI Visibility Audit Report

- URL: https://demo-shop.example/
- Ruleset: geo-check-cn 0.1.0 · 2026-12-cn.1

## Score: 27 / 100 · Grade D (Critical)

- Crawl access (Can AI crawlers get in): `█████░░░░░` 20/40
- Extractability (Can AI pull out an answer): `█░░░░░░░░░` 4/35
- Citation signals (Will AI cite and link you): `█░░░░░░░░░` 3/25

**TL;DR:** Doubao, Kimi currently blocked by robots.txt; weakest dimension: Extractability 4/35. Start with fix #1: Doubao crawler (Bytespider) is allowed.

## Chinese AI crawler access

| Engine | Crawler UA | Result | Evidence |
| --- | --- | --- | --- |
| Doubao | `Bytespider` | ❌ Blocked | Disallow: / (bot-specific rule) |
| Tencent Yuanbao | `YuanbaoBot` | ✅ Allowed | Allow: / (wildcard rule) |
| Kimi | `KimiBot` | ❌ Blocked | Disallow: / (bot-specific rule) |
| DeepSeek | `DeepSeekBot` | ✅ Allowed | Allow: / (wildcard rule) |

## Priority fixes

### 1. Doubao crawler (Bytespider) is allowed (+8 pts · Crawl access)

- Current: Matched Disallow: / (bot-specific rule)
- Action: Add a dedicated "User-agent: Bytespider" group with "Allow: /" in robots.txt ...
```

Full samples: [`examples/sample-report.en.md`](examples/sample-report.en.md) · [`examples/sample-report.md`](examples/sample-report.md) (Chinese).

## Before vs after

`node bin/geo-check.js --demo` uses an offline fixture to show how far on-site file changes alone can move the score under the same ruleset:

| Metric | Before | After | Change |
| --- | --- | --- | --- |
| Total | 27/100 (D) | 100/100 (S) | +73 |
| Crawl access | 20/40 | 40/40 | +20 |
| Extractability | 4/35 | 35/35 | +31 |
| Citation signals | 3/25 | 25/25 | +22 |

Chinese engines blocked before: Doubao, Kimi → after: none.

## Generate fix files

```bash
node bin/geo-check.js https://your-site.com --fix
```

Writes into `./geo-check-fix` (or a timestamped directory if it already exists, so old files are not overwritten):

- `robots-snippet.txt`: robots.txt snippet allowing blocked Chinese AI crawlers
- `llms.txt`: scaffold for site positioning, key pages and key facts
- `jsonld-organization.json`: Organization template (brand, site, sameAs, contact)
- `jsonld-faq.json`: FAQPage template based on questions found on the page
- `README-FIX.md`: merge order and priority fix list

The output is copy-ready templates; it never edits your website automatically. Fill in placeholders, deploy, then re-run `node bin/geo-check.js` to re-audit.

## MCP skill for AI coding agents

`geo-check-cn` includes an MCP stdio server exposing two tools:

| Tool | Purpose |
| --- | --- |
| `geo_check` | Audit one URL and return Markdown or JSON; optionally append fix material |
| `geo_fix` | Return robots.txt snippet, llms.txt scaffold and JSON-LD template text |

Claude Code (offline source, point to the local script):

```bash
claude mcp add geo-check -- node /your/path/bin/geo-check.js mcp
```

Once the npm package is published, `npx -y geo-check-cn mcp` also works. Cursor / Claude Desktop examples: [`examples/mcp.json`](examples/mcp.json) and [`examples/mcp.windows.json`](examples/mcp.windows.json). Pass `"lang": "zh"` in tool arguments for Chinese output; JSON field names always stay English.

You can also copy [`SKILL.md`](SKILL.md) to `~/.claude/skills/geo-check/SKILL.md` (or `.claude/skills/geo-check/SKILL.md` inside a project).

## Language behavior

- `--lang zh` / `--lang en` overrides everything.
- Otherwise `GEO_CHECK_LANG`, then `LC_ALL`, `LC_MESSAGES`, `LANG` are checked; any `zh*` value selects Chinese.
- Default is English.
- JSON keys are always English (`score`, `checks`, `evidence`, `fixes`, ...); only human-readable values are localized.

## Free and boundaries

- The free audit is complete: no hidden paywall, no registration wall, no "upgrade to see results".
- Public pages only: no login, no CAPTCHA bypass, no client-side JS execution, no personal data collection.
- A single audit is a snapshot: it answers "can I be found right now", not "will AI recommend me". Results depend on server-rendered content and changing crawler user agents.
- The Chinese AI crawler list (`Bytespider`, `YuanbaoBot`, `KimiBot`, `DeepSeekBot`) is a community-maintained best-effort list. PRs are welcome when platforms rename or add crawlers.
- Scores are heuristic rules, not an official statement from any search or AI platform.

## Development

```bash
git clone https://github.com/apollozhg/geo-check-cn.git
cd geo-check-cn
npm test          # node:test, no dependencies to install
npm run demo      # offline demo (English; add --lang zh for Chinese)
npm pack --dry-run
```

Requires Node.js 18+. Zero runtime dependencies; uses built-in `fetch`, `node:test` and native ESM.

```
bin/geo-check.js        CLI entry
src/cli.js              argument parsing and output
src/audit.js            fetch orchestration
src/fetcher.js          timeout, size cap, GBK/GB18030 support
src/robots.js           robots.txt parser (longest match / wildcards / $ anchor)
src/html.js             dependency-free HTML signal extraction
src/scoring.js          three-dimension scoring
src/constants.js        ruleset version and platform list
src/i18n.js             lightweight language resolution
src/localize.js         English presentation layer
src/fixes.js            fix artifact generation
src/fixWriter.js        write fixes to a timestamped directory (never overwrite)
src/report.js           Markdown / JSON report renderers
src/mcp.js              MCP stdio server
src/demo.js             offline demo fixture orchestration
fixtures/demo/          offline demo fixtures
test/                   unit and CLI tests
site/                   public download page (Cloudflare Worker static assets)
```

## License

MIT

---

A single audit only answers "can I be found right now". If you want to know whether Doubao / Yuanbao / Kimi / DeepSeek keep recommending you, whether your site is cited, and whether competitors are taking your place, that is a different question: continuous weekly tracking, cross-platform comparison, event timeline and an evidence library live at **https://lesiai.cn**.
