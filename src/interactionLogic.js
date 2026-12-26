export function revealPercent(clientX, left, width) {
  if (![clientX, left, width].every(Number.isFinite) || width <= 0) return 50;
  return Math.max(
    0,
    Math.min(100, Math.round(((clientX - left) / width) * 100)),
  );
}
export function evidenceParts(text, sources) {
  const aliases = new Map();
  for (let i = 0; i < sources.length; i++) {
    if (!sources[i].url && sources[i].host) {
      const label = sources[i].host.toLowerCase();
      if (!aliases.has(label)) aliases.set(label, i);
      continue;
    }
    try {
      const u = new URL(sources[i].url);
      if (!["http:", "https:"].includes(u.protocol)) continue;
      const host = u.hostname.replace(/^www\./, "").toLowerCase();
      if (!aliases.has(host)) aliases.set(host, i);
      if (!aliases.has("www." + host)) aliases.set("www." + host, i);
      if (host === "axiom-ai.su" && !aliases.has("axiom ai"))
        aliases.set("axiom ai", i);
    } catch {
      /* Non-web source URLs never become interactive links. */
    }
  }
  if (!aliases.size) return [{ text: String(text), sourceIndex: null }];
  const special = new Set([
    "\\",
    "^",
    "$",
    ".",
    "*",
    "+",
    "?",
    "(",
    ")",
    "[",
    "]",
    "{",
    "}",
    "|",
  ]);
  const escape = (s) =>
    Array.from(s, (c) => (special.has(c) ? "\\" + c : c)).join("");
  const pattern = new RegExp(
    "(?<![\\p{L}\\p{N}])(" +
      [...aliases.keys()]
        .sort((a, b) => b.length - a.length)
        .map(escape)
        .join("|") +
      ")(?![\\p{L}\\p{N}])",
    "giu",
  );
  const parts = [];
  let cursor = 0;
  for (const m of String(text).matchAll(pattern)) {
    if (m.index > 0 && /[a-z0-9.-]/i.test(text[m.index - 1])) continue;
    if (m.index > cursor)
      parts.push({ text: text.slice(cursor, m.index), sourceIndex: null });
    parts.push({ text: m[0], sourceIndex: aliases.get(m[0].toLowerCase()) });
    cursor = m.index + m[0].length;
  }
  if (cursor < text.length)
    parts.push({ text: text.slice(cursor), sourceIndex: null });
  return parts.length ? parts : [{ text: String(text), sourceIndex: null }];
}
