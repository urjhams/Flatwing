// While Lindenhof waits for Flatwing, the line says what is asked and for how long at most (26 December, task D).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mountCity } from "../city-part.js";

const LIMIT = { timeout: 5000 };

class Element {
  constructor(tag) { Object.assign(this, { tag, children: [], textContent: "", className: "" }); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute() {}
  addEventListener(name, handler) { this[name] = handler; }
  getBoundingClientRect() { return { height: 100 }; }
  scrollIntoView() {}
  focus() {}
  querySelector(selector) { return this.all().find(one => "." + one.className === selector || one.tag === selector) ?? null; }
  all() { return this.children.flatMap(child => [child, ...child.all()]); }
}

test("after the yes the line names what Flatwing is asked and the longest wait", LIMIT, t => {
  globalThis.document = { createElement: tag => new Element(tag) };
  globalThis.innerHeight = 800;
  const before = globalThis.fetch;
  globalThis.fetch = () => Promise.reject(new TypeError("no network in a test"));
  t.after(() => { globalThis.fetch = before; delete globalThis.document; });
  const section = new Element("section"), form = new Element("form");
  form.append(Object.assign(new Element("input"), { value: "Karl-Marx-Allee 90" }));
  section.append(form, Object.assign(new Element("p"), { className: "city-status" }), Object.assign(new Element("div"), { className: "city-place" }));
  mountCity(section);
  form.submit({ preventDefault() {} });
  section.querySelector(".city-send").click();
  const line = section.querySelector(".city-status").textContent;
  for (const words of ["Asking Flatwing", "night noise", "school", "Kitas", "the way to the centre", "street robbery", "at most 40 seconds"]) assert.ok(line.includes(words), words);
});
