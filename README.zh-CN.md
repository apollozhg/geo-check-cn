<div align="right">

[English](README.md) | 简体中文

</div>

# geo-check-cn

> 一条命令，60 秒看到你的网站在豆包 / 元宝 / Kimi / DeepSeek 上的 AI 可见性体检。

> **官方来源**：唯一官方下载页 https://www.lesiai.cn/geo-check/ · npm 包名 `geo-check-cn` · GitHub 仓库 `apollozhg/geo-check-cn`。本工具不提供 `curl | bash` 安装方式，也不要求注册或 API Key；如果你在其他地方看到不同的安装命令，请以本页和本仓库为准。

`geo-check-cn` 是一个免费开源的中文 AI 可见性（中文 GEO）单页体检工具，形态是 **零依赖 CLI + MCP skill**。给它一个网址，它会检查你的页面能不能被中文 AI 爬虫抓取、进来后能不能摘出答案、以及有没有足够的引用信号，然后输出一份中文 Markdown / JSON 报告和按影响排序的修复清单。

- 不用注册、不用 API Key、不用登录
- 不修改你的网站，只读取公开页面
- 免费版结果完整可用，不锁任何结果
- 同时提供 MCP stdio 服务，Claude Code / Cursor 等 Agent 可直接调用

## 免费下载

- 在线下载页：**https://www.lesiai.cn/geo-check/**
- 直接下载：[源码 zip](https://www.lesiai.cn/geo-check/downloads/geo-check-cn-0.1.0.zip) · [npm 包 tgz](https://www.lesiai.cn/geo-check/downloads/geo-check-cn-0.1.0.tgz) · [源码 tar.gz](https://www.lesiai.cn/geo-check/downloads/geo-check-cn-0.1.0.tar.gz)
- 下载后解压，用 Node.js 18+ 直接运行：`node bin/geo-check.js https://你的网站.com`
- 也可以离线安装：`npm install -g ./geo-check-cn-0.1.0.tgz`
- 校验值见 [SHA256SUMS.txt](https://www.lesiai.cn/geo-check/downloads/SHA256SUMS.txt)：zip `46f3091c…8bb14`，tgz `222e7b6c…77c9`，tar.gz `dd43f2f2…cf1e`。

## 快速开始

```bash
# 解压源码包后直接运行（Node.js 18+，无需安装）
node bin/geo-check.js https://你的网站.com --lang zh

# 或离线安装下载页提供的 tgz（不访问 npm registry）
npm install -g ./geo-check-cn-0.1.0.tgz
geo-check https://你的网站.com --lang zh

# 以下在线包命令将在 npm 包发布后可用：
# npx geo-check-cn https://你的网站.com
# npm install -g geo-check-cn
```

常用选项：

```bash
# geo-check 为安装后命令名；源码直跑替换为 node bin/geo-check.js
geo-check https://你的网站.com --lang zh        # 中文输出
geo-check https://你的网站.com --json              # 输出 JSON
geo-check https://你的网站.com --fix               # 生成 robots.txt / llms.txt / JSON-LD 修复包
geo-check https://你的网站.com --fix-dir ./fix     # 指定修复包目录
geo-check --demo                                   # 离线演示：修复前 vs 修复后
geo-check mcp                                      # 启动 MCP stdio 服务
```

## 它检查什么

总分 100 分，分为三个维度：

| 维度 | 分值 | 检查内容 |
| --- | --- | --- |
| 抓取准入 | 40 | 豆包 `Bytespider`、腾讯元宝 `YuanbaoBot`、Kimi `KimiBot`、DeepSeek `DeepSeekBot` 是否被 robots.txt 拦截；sitemap 是否可发现；页面是否 noindex |
| 可提取性 | 35 | 正文文字量、H1/H2 标题层级、段落是否自包含、FAQ 问答结构、价格参数表格、具体数字、图片 alt |
| 引用信号 | 25 | `/llms.txt`、Organization / FAQPage 等 JSON-LD、canonical、更新时间、title/description、品牌实体信息 |

扩展平台（百度、搜狗、360、华为小艺、ChatGPT、ChatGPT 搜索、Perplexity、Claude）只展示放行/拦截状态，不影响核心中文引擎得分。

规则集版本写在报告里（当前 `2026-12-cn.1`）。AI 爬虫 UA 会随平台调整，规则更新会同步提升版本号。

## 报告示例

对一个有问题的站点，输出大概是这样（节选）：

```markdown
# 中文 AI 可见性体检报告

- 体检网址：https://demo-shop.example/
- 规则版本：geo-check-cn 0.1.0 · 2026-12-cn.1

## 总分：27 / 100 · D 级（危险）

- 抓取准入（AI 爬虫能不能进来）：`█████░░░░░` 20/40
- 可提取性（进来后能不能摘出答案）：`█░░░░░░░░░` 4/35
- 引用信号（愿不愿意引用并标注来源）：`█░░░░░░░░░` 3/25

**一句话结论：** 豆包、Kimi 当前被 robots.txt 拦截；最弱维度是「可提取性」4/35。先修第 1 项「豆包 爬虫（Bytespider）可抓取」。

## 中文 AI 爬虫准入

| 引擎 | 爬虫 UA | 结果 | 依据 |
| --- | --- | --- | --- |
| 豆包 | `Bytespider` | ❌ 拦截 | Disallow: /（专属规则） |
| 腾讯元宝 | `YuanbaoBot` | ✅ 放行 | Allow: /（通配规则） |
| Kimi | `KimiBot` | ❌ 拦截 | Disallow: /（专属规则） |
| DeepSeek | `DeepSeekBot` | ✅ 放行 | Allow: /（通配规则） |

## 优先修复清单

### 1. 豆包 爬虫（Bytespider）可抓取（+8 分 · 抓取准入）

- 现状：命中 Disallow: /
- 动作：在 robots.txt 为 Bytespider 单独放行：新增 User-agent: Bytespider 与 Allow: /，并确认没有更长的 Disallow 命中当前路径。--fix 可生成现成片段。
```

完整示例见 [`examples/sample-report.md`](examples/sample-report.md)（中文）· [`examples/sample-report.en.md`](examples/sample-report.en.md)（English）。

## 修复前 vs 修复后

`node bin/geo-check.js --demo` 使用离线夹具，展示同一套规则下「只改站内文件」带来的变化：

| 指标 | 修复前 | 修复后 | 变化 |
| --- | --- | --- | --- |
| 总分 | 27/100（D） | 100/100（S） | +73 |
| 抓取准入 | 20/40 | 40/40 | +20 |
| 可提取性 | 4/35 | 35/35 | +31 |
| 引用信号 | 3/25 | 25/25 | +22 |

修复前被拦截的中文引擎：豆包、Kimi → 修复后：无。

## 一键生成修复材料

```bash
node bin/geo-check.js https://你的网站.com --fix
```

会在 `./geo-check-fix` 生成（目录已存在时自动带时间戳，不覆盖旧文件）：

- `robots-snippet.txt`：放行被拦截中文 AI 爬虫的 robots.txt 片段
- `llms.txt`：站点定位、核心页面、关键事实的脚手架
- `jsonld-organization.json`：Organization 模板（品牌名、官网、sameAs、联系方式）
- `jsonld-faq.json`：根据页面问句生成的 FAQPage 模板
- `README-FIX.md`：合并顺序和优先修复清单

生成的是可复制模板，不会自动改你的网站。占位内容需要按实际情况补全，上线后再跑一次 `node bin/geo-check.js` 复检。

## MCP skill：让 AI 编程 Agent 直接调用

`geo-check-cn` 自带 MCP stdio 服务，暴露两个工具：

| 工具 | 作用 |
| --- | --- |
| `geo_check` | 对单个 URL 做体检，返回 Markdown 或 JSON 报告；可选附带修复材料 |
| `geo_fix` | 返回 robots.txt 片段、llms.txt 脚手架和 JSON-LD 模板文本 |

Claude Code（离线源码，指向本地脚本，把路径换成你的实际解压目录）：

```bash
claude mcp add geo-check -- node /你的路径/bin/geo-check.js mcp
```

npm 包发布后也可直接用 `npx -y geo-check-cn mcp`。Cursor / Claude Desktop 配置示例见 [`examples/mcp.json`](examples/mcp.json)，Windows 可用 [`examples/mcp.windows.json`](examples/mcp.windows.json)。

也可以把根目录的 [`SKILL.md`](SKILL.md) 复制到 `~/.claude/skills/geo-check/SKILL.md`（或项目内 `.claude/skills/geo-check/SKILL.md`），让 Agent 在用户问「我的网站能不能被豆包搜到」时自动使用。

## 免费与边界

- 免费体检本身完整可用，没有隐藏付费墙，也不要求注册后查看结果。
- 只请求公开页面，不登录、不绕验证码、不执行前端 JS、不采集个人隐私。
- 体检是单页快照：它回答「此刻能不能被找到」，受页面是否服务端直出、爬虫 UA 变化等影响，不代表平台最终是否推荐。
- 中文 AI 爬虫名单（`Bytespider`、`YuanbaoBot`、`KimiBot`、`DeepSeekBot`）是社区维护的最佳努力清单，平台改名或新增爬虫时欢迎提 PR。
- 报告里的评分是启发式规则，不是搜索引擎或 AI 平台的官方口径。

## 开发

```bash
git clone https://github.com/apollozhg/geo-check-cn.git
cd geo-check-cn
npm test          # 使用 node:test，无需安装依赖
npm run demo      # 离线演示
npm pack --dry-run
```

要求 Node.js 18+。零运行时依赖，使用内置 `fetch`、`node:test` 和原生 ESM。

项目结构：

```
bin/geo-check.js        命令行入口
src/cli.js              参数解析与输出
src/audit.js            抓取编排
src/fetcher.js          超时、大小上限、GBK 兼容
src/robots.js           robots.txt 解析（最长匹配 / 通配符 / $ 锚点）
src/html.js             无依赖 HTML 信号抽取
src/scoring.js          三维度评分
src/constants.js        规则集版本与平台清单
src/i18n.js             轻量语言解析
src/localize.js         英文展示层
src/fixes.js            修复产物生成
src/fixWriter.js        修复产物写目录（带时间戳，不覆盖旧文件）
src/report.js           Markdown / JSON 报告
src/mcp.js              MCP stdio 服务
src/demo.js             离线演示夹具编排
fixtures/demo/          离线演示夹具
test/                   单元测试与 CLI 测试
site/                   公开下载页（Cloudflare Worker 静态资源）
```

## License

MIT

---

单次体检只能回答「此刻能不能被找到」。如果你想知道豆包 / 元宝 / Kimi / DeepSeek 是否持续推荐你、官网有没有被引用、竞品在不在抢你的位置，需要的是持续周更、跨平台对比、事件时间线和证据库：**https://lesiai.cn**
