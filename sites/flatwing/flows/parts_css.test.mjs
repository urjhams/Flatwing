// Lane "L-folds", part "parts" (ORDER-PARTS.md B and C): "A plain check fails when a stylesheet has a border-radius or a
// control height outside the list. An exception needs a comment with its reason."
// The list. Radius: 26, 20, 16, 10 px, 0, half of the height (50%, 999px, or half of the rule's own height), inherit, or
// a parts variable less the padding for an element inside another: calc(var(--x) - 4px). Control height: 44, 48, 72 px,
// or auto, 100%, inherit. An exception is a comment inside the rule: /* exception: why this one differs */.
// RED until styles/parts.css exists and the sheets take their values from it.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const at = (path) => new URL("../" + path, import.meta.url);
const PLAN = "../../packages/plan-reader/ui/plan_step.css";
const read = (path) => (existsSync(at(path)) ? readFileSync(at(path), "utf8") : "");
const SHEETS = [...readdirSync(at("styles")).filter((n) => n.endsWith(".css")).map((n) => "styles/" + n), PLAN];

/** Every rule of a sheet: its selector, its declarations, and whether a comment inside it gives an exception's reason. */
function rules(css) {
  const comments = [];
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, (c) => "¤" + (comments.push(c) - 1) + "¤");
  return [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.replace(/¤\d+¤/g, "").split(";").at(-1).trim(),
    excused: [...body.matchAll(/¤(\d+)¤/g)].some(([, i]) => /exception:\s*\S+(\s+\S+){2,}/i.test(comments[i])),
    declarations: body.replace(/¤\d+¤/g, "").split(";").map((d) => d.split(/:(.*)/s).slice(0, 2).map((s) => s?.replace("!important", "").trim())).filter(([name, value]) => name && value),
  }));
}
const RULES = SHEETS.flatMap((file) => rules(read(file)).map((rule) => ({ ...rule, file })));
const PARTS = Object.fromEntries(rules(read("styles/parts.css")).filter((r) => /:root/.test(r.selector)).flatMap((r) => r.declarations).filter(([name]) => name.startsWith("--")));

/** A value with its variables put in. */
function resolve(value, depth = 0) {
  const next = value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (all, name, fallback) => PARTS[name] ?? fallback ?? all);
  return next === value || depth > 5 ? next : resolve(next, depth + 1);
}
const px = (value) => (/^-?[\d.]+px$/.test(value) ? parseFloat(value) : null);
const list = (found) => found.join("\n");

test("parts.css is linked first and holds the order's space, radius and height values as variables", () => {
  assert.ok(existsSync(at("styles/parts.css")), "styles/parts.css");
  assert.match(read("index.html").match(/<link rel="stylesheet"[^>]*>/)[0], /styles\/parts\.css/);
  const values = Object.values(PARTS).map((v) => resolve(v));
  for (const value of ["4px", "8px", "12px", "16px", "24px", "26px", "20px", "10px", "48px", "44px"]) assert.ok(values.includes(value), "a variable with " + value);
});

test("every border-radius is on the order's list, or says why not", () => {
  const found = [];
  for (const { file, selector, declarations, excused } of RULES) {
    if (excused) continue;
    const half = declarations.filter(([n]) => /^(min-)?height$/.test(n)).map(([, v]) => px(resolve(v)) / 2);
    for (const [name, value] of declarations.filter(([n]) => /^border(-\w+){0,2}-radius$/.test(n))) {
      const whole = resolve(value);
      if (/^calc\(\s*var\(--[\w-]+\)\s*-\s*[\d.]+px\s*\)$/.test(value) && Object.keys(PARTS).some((p) => value.includes("var(" + p + ")"))) continue;
      const bad = whole.split(/[\s/]+/).filter((v) => !["0", "26px", "20px", "16px", "10px", "50%", "999px", "inherit"].includes(v) && !half.includes(px(v)));
      if (bad.length) found.push(file + " " + selector + " { " + name + ": " + value + " }");
    }
  }
  assert.equal(found.length, 0, found.length + " radius values outside the list:\n" + list(found));
});

// A rule is a control's when the last part of one of its selectors is a control, and it stands for every rule of parts.css with a height.
const CONTROL = /^(button|input|select|textarea|summary)(?![\w-])|\.(big|go|pill|ib|round|x|lnk|back|seg|sw|show|floors|ps-big|ps-kinds)(?![\w-])/;
const isControl = (selector) => selector.split(/,(?![^(]*\))/).some((one) => {
  const last = one.trim().split(/[\s>+~]+(?![^(]*\))/).at(-1);
  return !last.includes("::") && CONTROL.test(last);
});

test("every control height is 44, 48 or 72 px, or says why not", () => {
  const found = [];
  for (const { file, selector, declarations, excused } of RULES) {
    if (excused || !isControl(selector)) continue;
    for (const [name, value] of declarations.filter(([n]) => /^(min-)?(height|block-size)$/.test(n))) {
      if (!["44px", "48px", "72px", "auto", "100%", "inherit", "0", "none"].includes(resolve(value))) found.push(file + " " + selector + " { " + name + ": " + value + " }");
    }
  }
  assert.equal(found.length, 0, found.length + " control heights outside the list:\n" + list(found));
});

// "Space: 4, 8, 12, 16, 24 px." 32 px and more is not spacing: it is room kept for something that lies over the page.
test("every padding, margin and gap is on the order's list, or says why not", () => {
  const found = [];
  for (const { file, selector, declarations, excused } of RULES) {
    if (excused) continue;
    for (const [name, value] of declarations.filter(([n]) => /^((padding|margin)(-[a-z-]+)?|(row-|column-)?gap)$/.test(n))) {
      const off = (resolve(value).match(/[\d.]+px/g) ?? []).map(parseFloat).filter((v) => v < 32 && ![0, 4, 8, 12, 16, 24].includes(v));
      if (off.length) found.push(file + " " + selector + " { " + name + ": " + value + " }");
    }
  }
  assert.equal(found.length, 0, found.length + " spaces outside the list:\n" + list(found));
});

test("plan-reader alone still works: each variable it takes has a default there, the same as in parts.css", () => {
  const css = read(PLAN);
  for (const [, name, fallback] of css.matchAll(/var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g)) {
    if (new RegExp("(^|[{;])\\s*" + name + "\\s*:", "m").test(css)) continue;
    assert.ok(fallback, name + " has no default in plan_step.css");
    if (PARTS[name]) assert.equal(fallback.trim(), PARTS[name], name);
  }
  for (const part of [".ps-big", ".ps-kinds button", ".ps-rooms button"]) {
    const rule = rules(css).find((r) => r.selector === part);
    const radius = rule.declarations.find(([n]) => n === "border-radius")?.[1] ?? "";
    assert.ok(Object.keys(PARTS).some((p) => radius.includes("var(" + p)), part + " takes its radius from the parts: " + radius);
  }
});
