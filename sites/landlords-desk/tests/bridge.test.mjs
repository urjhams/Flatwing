// What other sites may call over the bridge: the two reads and nothing else.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { checkContact, getLandlordFacts } from "../desk.js";
import { registerActions } from "../bridge/bridge-actions.js";
import { registerActions as registerPage } from "../site-actions.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const registered = register => {
  const actions = [];
  register({ register: action => actions.push(action) });
  return actions;
};
const SUPPORTED = ["type", "properties", "required", "additionalProperties", "items", "enum", "minLength", "maxLength", "description", "title", "default"];
const keywords = schema => [...Object.keys(schema), ...Object.values(schema.properties ?? {}).flatMap(keywords)];

// BH-054
test("the bridge offers exactly the two reads, to every origin", () => {
  const actions = registered(registerActions);
  assert.deepEqual(actions.map(action => action.name), ["get_landlord_facts", "check_contact"]);
  for (const { effect, availability, callerOrigins, inputSchema } of actions) {
    assert.deepEqual({ effect, availability, callerOrigins }, { effect: "read", availability: "bridge", callerOrigins: ["*"] });
    assert.equal(inputSchema.additionalProperties, false);
    assert.deepEqual(keywords(inputSchema).filter(word => !SUPPORTED.includes(word)), []);
    for (const property of Object.values(inputSchema.properties)) assert.ok(property.maxLength <= 300);
  }
});

// BH-054
test("the bridge and the page's assistant give the same answers", async () => {
  for (const register of [registerActions, registerPage]) {
    const [facts, contact] = registered(register);
    assert.deepEqual(await facts.execute({ company: "wbm" }), getLandlordFacts({ company: "wbm" }));
    const request = { company: "degewo", value: "https://degewo.de@evil.example" };
    assert.deepEqual(await contact.execute(structuredClone(request)), checkContact(request));
  }
  for (const action of registered(registerPage)) assert.equal(action.effect, "read");
});

// BH-054
test("the bridge page is the kit's and its manifest names the shared module", () => {
  assert.ok(read("bridge/action-bridge.html").includes('src="../runtime/action-bridge.js"'));
  const manifest = JSON.parse(read("bridge/agent-manifest.json"));
  assert.deepEqual(manifest.networks.map(network => network.name), ["landlords_desk"]);
  assert.equal(manifest.actions.module, "./bridge-actions.js");
  assert.ok(existsSync(new URL("../bridge/bridge-actions.js", import.meta.url)));
});
