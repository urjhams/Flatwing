// The words a visitor sees in a panel's HTML with every row closed (D-040: at most 50). A word is a run without white
// space that holds a letter or a digit. Not seen: svg, .vh, aria-hidden, attributes, and what stands behind a closed row.
// ponytail: reads the page's own well-formed HTML, not any HTML, and every tag parts two words.
const TOKEN = /<!--[\s\S]*?-->|<\/?[a-z][a-z0-9-]*(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</gi;
const VOID = /^(area|br|col|embed|hr|img|input|link|meta|source|wbr)$/;
const unseen = (tag, attrs) => tag === "svg" || /\saria-hidden\s*=\s*["']true["']/.test(attrs) || /\sclass\s*=\s*"(?:[^"]*\s)?vh(?:\s[^"]*)?"/.test(attrs);

export function countWords(html) {
  const open = [{ tag: "", hidden: false }];
  let seen = "";
  for (const [token] of String(html).matchAll(TOKEN)) {
    const [, end, name, attrs] = /^<(\/?)([a-z][a-z0-9-]*)([\s\S]*)>$/i.exec(token) ?? [];
    const top = open.at(-1);
    if (!name) {
      // text: hidden where its element is, or loose in a <details> outside its summary
      if (!token.startsWith("<!--") && !top.hidden && top.tag !== "details") seen += token;
      continue;
    }
    seen += " ";
    const tag = name.toLowerCase();
    if (end) {
      const at = open.findLastIndex((one) => one.tag === tag);
      if (at > 0) open.length = at;
    } else if (!VOID.test(tag) && !attrs.endsWith("/")) {
      open.push({ tag, hidden: top.hidden || (top.tag === "details" && tag !== "summary") || unseen(tag, attrs) });
    }
  }
  // an apostrophe stays in its word; every other entity is a sign or a space
  return seen.replace(/&(?:#39|#x27|apos|rsquo);/gi, "'").replace(/&#?\w+;/g, " ").split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}
