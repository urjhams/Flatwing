// A tiny stand-in for the module of part B, so that the harness' own tests run without it. Never used for a real
// call: run.mjs and mine.mjs ask no model while this is what they hold.
export const STAND_IN = true;

/** The lines with a figure, and the line above each. */
export function linesToSend(text) {
  const lines = text.split("\n");
  return lines.filter((line, i) => /\d/.test(line) || /\d/.test(lines[i + 1] ?? "")).join("\n");
}
export const messagesOf = (lines) => [{ role: "system", content: "Answer with JSON: {field: {value, quote}}." }, { role: "user", content: lines }];
/** { field: { value, quote } } */
export function readAnswer(content) {
  try { return JSON.parse(content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1)); } catch { return {}; }
}
export const checkModel = (claims, text) => Object.fromEntries(Object.entries(claims).filter(([, c]) =>
  text.includes(c.quote) && c.quote.replace(/\D/g, "").includes(String(c.value).replace(/\D/g, ""))));
/** { field: { value, by } } or { values, by: "not sure" } */
export function merge(rules, unsure, checked) {
  const out = {};
  for (const name of new Set([...Object.keys(rules), ...Object.keys(unsure), ...Object.keys(checked)])) {
    const r = rules[name], m = checked[name]?.value;
    if (unsure[name]) out[name] = { values: unsure[name], by: "not sure" };
    else if (m === undefined) out[name] = { value: r, by: "rules" };
    else if (r === undefined) out[name] = { value: m, by: "model" };
    else out[name] = String(r) === String(m) ? { value: r, by: "both" } : { values: [r, m], by: "not sure" };
  }
  return out;
}
