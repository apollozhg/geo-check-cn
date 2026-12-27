// 轻量语言解析：显式参数 > GEO_CHECK_LANG > LC_ALL/LC_MESSAGES/LANG > 默认英文。
// 只翻译人类可读文本，JSON 字段名始终保留英文。

export function normalizeLang(value) {
  const v = String(value || '').trim().toLowerCase();
  if (!v) return null;
  if (v === 'zh' || v.startsWith('zh-') || v.startsWith('zh_')) return 'zh';
  if (v === 'en' || v.startsWith('en-') || v.startsWith('en_')) return 'en';
  return null;
}

export function resolveLang(explicit, env = process.env) {
  const candidates = [
    explicit,
    env.GEO_CHECK_LANG,
    env.LC_ALL,
    env.LC_MESSAGES,
    env.LANG,
  ];
  for (const candidate of candidates) {
    const lang = normalizeLang(candidate);
    if (lang) return lang;
  }
  return 'en';
}
