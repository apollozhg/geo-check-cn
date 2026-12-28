# Chinese AI Visibility Audit Report

- URL: https://demo-shop.example/
- Audited at: 2026-12-28 10:37
- Ruleset: geo-check-cn 0.1.0 · 2026-12-cn.1

## Score: 27 / 100 · Grade D (Critical)

- Crawl access (Can AI crawlers get in): `█████░░░░░` 20/40
- Extractability (Can AI pull out an answer): `█░░░░░░░░░` 4/35
- Citation signals (Will AI cite and link you): `█░░░░░░░░░` 3/25

**TL;DR:** Doubao, Kimi currently blocked by robots.txt;  weakest dimension: Extractability 4/35. Start with fix #1: Doubao crawler (Bytespider) is allowed.

## Dimension breakdown

| Dimension | Score | Share | What it checks |
| --- | --- | --- | --- |
| Crawl access | 20/40 | 50% | Can AI crawlers get in |
| Extractability | 4/35 | 11% | Can AI pull out an answer |
| Citation signals | 3/25 | 12% | Will AI cite and link you |

## Chinese AI crawler access

| Engine | Crawler UA | Result | Evidence |
| --- | --- | --- | --- |
| Doubao | `Bytespider` | ❌ Blocked | Disallow: / (bot-specific rule) |
| Tencent Yuanbao | `YuanbaoBot` | ✅ Allowed | Allow: / (wildcard rule) |
| Kimi | `KimiBot` | ❌ Blocked | Disallow: / (bot-specific rule) |
| DeepSeek | `DeepSeekBot` | ✅ Allowed | Allow: / (wildcard rule) |

Extra platforms (not scored): allowed Baidu, Sogou, 360 Search, Huawei Petal, ChatGPT, ChatGPT Search, Perplexity, Claude; blocked none.

## Priority fixes

Do these 3 things first for the highest gain:

### 1. Doubao crawler (Bytespider) is allowed (+8 pts · Crawl access)

- Current: Matched Disallow: / (bot-specific rule)
- Action: Add a dedicated "User-agent: Bytespider" group with "Allow: /" in robots.txt and make sure no longer Disallow rule matches this path. --fix can generate a ready-to-merge snippet.

### 2. Kimi crawler (KimiBot) is allowed (+8 pts · Crawl access)

- Current: Matched Disallow: / (bot-specific rule)
- Action: Add a dedicated "User-agent: KimiBot" group with "Allow: /" in robots.txt and make sure no longer Disallow rule matches this path. --fix can generate a ready-to-merge snippet.

### 3. Paragraphs are self-contained answer capsules (+8 pts · Extractability)

- Current: Self-contained paragraphs 0/1 (0%)
- Action: Start each H2 section with a 40-200 char conclusion: what it is, how much it costs, who it is for. Avoid opening with "Additionally / Meanwhile / Because".

Other fixes:

- 4. Structured data explains who you are (+8 pts): Add at least Organization (name, site, contact, sameAs) and FAQPage (or Product/Article) JSON-LD. --fix can generate templates.
- 5. Extractable FAQ structure (+6 pts): Turn 3-5 real user questions into H3 questions each followed by a direct answer, and add FAQPage JSON-LD (--fix can generate a template).
- 6. Provides /llms.txt (+6 pts): Place /llms.txt at the site root listing your positioning, key pages, pricing and contact info. --fix can generate a scaffold.
- 7. Main content is directly extractable (+4 pts): Put the core description, pricing and service details into server-rendered text (at least 400-800 chars), not only images or client-side JS.
- 8. Sitemap is discoverable (+4 pts): Add "Sitemap: https://your-domain/sitemap.xml" to robots.txt and make sure it returns 200 with your key pages.
- 9. Pricing and specs live in tables or lists (+4 pts): Put plans, prices and specs into tables or lists with headers so AI can pick out price and inclusions row by row.
- 10. Key facts have concrete numbers (+4 pts): Replace vague phrases like "price on request / industry leading" with concrete numbers, e.g. "Starter 299 CNY/year, delivery in 3 days".
- 11. Images have alt text (+3 pts): Add descriptive alt text to product, team and certificate images; do not hide key facts only inside images.
- 12. Declares a canonical URL (+3 pts): Add <link rel="canonical" href="main URL of this page"> in <head> so duplicate URLs do not split citation signals.
- 13. Shows a clear updated date (+3 pts): Show "Last updated: YYYY-MM-DD" prominently and add dateModified to Article/WebPage JSON-LD.
- 14. Clear heading hierarchy (+2 pts): Keep one H1 per page saying what you offer and for whom; use H2/H3 to split services, pricing and FAQ.
- 15. Verifiable brand entity information (+2 pts): Describe your brand with Organization JSON-LD: name, site, logo, contact and sameAs (social/wiki profiles), and add og:site_name.

## All checks

### Crawl access (20/40)

| Check | Score | Status | Evidence |
| --- | --- | --- | --- |
| Doubao crawler (Bytespider) is allowed | 0/8 | ❌ Fail | Matched Disallow: / (bot-specific rule) |
| Tencent Yuanbao crawler (YuanbaoBot) is allowed | 8/8 | ✅ Pass | Matched Allow: / (wildcard rule) |
| Kimi crawler (KimiBot) is allowed | 0/8 | ❌ Fail | Matched Disallow: / (bot-specific rule) |
| DeepSeek crawler (DeepSeekBot) is allowed | 8/8 | ✅ Pass | Matched Allow: / (wildcard rule) |
| Sitemap is discoverable | 0/4 | ❌ Fail | No usable sitemap found (HTTP 404) |
| Page is not blocked by noindex | 4/4 | ✅ Pass | No meta robots / X-Robots-Tag noindex found |

### Extractability (4/35)

| Check | Score | Status | Evidence |
| --- | --- | --- | --- |
| Main content is directly extractable | 1/5 | ⚠️ Partial | Visible text: about 125 chars |
| Clear heading hierarchy | 3/5 | ⚠️ Partial | H1 count 1; levels found: H1 |
| Paragraphs are self-contained answer capsules | 0/8 | ❌ Fail | Self-contained paragraphs 0/1 (0%) |
| Extractable FAQ structure | 0/6 | ❌ Fail | Question headings: 0; FAQPage schema: no |
| Pricing and specs live in tables or lists | 0/4 | ❌ Fail | Tables: 0 (0 rows); price matches: 0; spec matches: 0 |
| Key facts have concrete numbers | 0/4 | ❌ Fail | Price numbers: 0; spec/duration numbers: 0 |
| Images have alt text | 0/3 | ❌ Fail | Images: 2; with alt: 0 (0%) |

### Citation signals (3/25)

| Check | Score | Status | Evidence |
| --- | --- | --- | --- |
| Provides /llms.txt | 0/6 | ❌ Fail | No usable /llms.txt found (HTTP 404) |
| Structured data explains who you are | 0/8 | ❌ Fail | No JSON-LD structured data found |
| Declares a canonical URL | 0/3 | ❌ Fail | No canonical link found |
| Shows a clear updated date | 0/3 | ❌ Fail | No update-time signal found |
| Complete title and description | 2/2 | ✅ Pass | title 11 chars, description 21 chars |
| Verifiable brand entity information | 1/3 | ⚠️ Partial | No Organization entity; Open Graph present |

## Next steps

- Generate fix files: `node bin/geo-check.js https://demo-shop.example/ --fix`
- Re-audit after deploying: `node bin/geo-check.js https://demo-shop.example/`
- A single audit only answers "can I be found right now"; it does not guarantee an AI recommendation.

---
The free tool is complete and nothing is locked. Want continuous tracking of mentions, citations and competitors across Doubao / Yuanbao / Kimi / DeepSeek? → https://lesiai.cn
