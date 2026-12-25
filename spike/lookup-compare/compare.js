// The builder's comparison page: an own index of Berlin's streets (left) beside Photon (right). Not part of the product.
import { normalise, readList, split, suggest } from "../../sites/flatwing/js/streets.js";

const LIST_FILE = "../../sites/flatwing/data/baked/streets.json";
const OWN_LIMIT = 12; // one name can belong to 11 streets
const PHOTON_LIMIT = 6;
const ENTITY = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ENTITY[c]);

export const photonUrl = (text) => `https://photon.komoot.io/api/?${new URLSearchParams({ q: text, bbox: "13.08,52.33,13.77,52.68", lang: "de", limit: PHOTON_LIMIT })}`;

export const housesUrl = (id) => `https://gdi.berlin.de/services/wfs/adressen_berlin?${new URLSearchParams({
  service: "WFS", version: "2.0.0", request: "GetFeature", typeNames: "adressen_berlin:adressen_berlin", outputFormat: "application/json",
  propertyName: "str_name,hnr,hnr_zusatz,plz,ort_name", count: 5000, cql_filter: `str_nr='${id.replaceAll("'", "''")}'`,
})}`;

/** Photon's answers as rows. The box around Berlin also holds Brandenburg, so only the city of Berlin is kept. */
export function parsePhoton({ features }) {
  const berlin = features.map((f) => f.properties).filter((p) => p.city === "Berlin");
  return {
    items: berlin.map((p) => ({ street: p.street ?? p.name ?? "", number: p.housenumber ?? "", postcode: p.postcode ?? "", district: p.district ?? p.locality ?? "", name: p.street ? p.name ?? "" : "" })),
    outside: features.length - berlin.length,
  };
}

/** The `count` houses nearest to `number`, in street order. */
export const nearNumbers = (houses, number, count = 6) =>
  [...houses].sort((a, b) => Math.abs(a.number - number) - Math.abs(b.number - number)).slice(0, count).sort((a, b) => a.number - b.number || a.suffix.localeCompare(b.suffix));

// Some squares are in the register with no house number at all: such a row is a name, not a house.
const readHouses = ({ features }) => features.filter((f) => f.properties.hnr != null).map(({ properties: p }) => ({ number: p.hnr, suffix: (p.hnr_zusatz ?? "").toUpperCase(), name: p.str_name, plz: p.plz, district: p.ort_name }));

const label = (h) => `${h.name} ${h.number}${h.suffix}, ${h.plz} ${h.district}`;
const buttons = (houses) => `<p class="numbers">${houses.map((h) => `<button type="button" data-number="${esc(`${h.number}${h.suffix}`)}">${esc(`${h.number}${h.suffix}`)}</button>`).join("")}</p>`;

/** What the register's houses say about the typed number. */
function answer(houses, typed) {
  if (!houses.length) return "<p>The register has no house number here.</p>";
  if (!typed) return `<p>${houses.length} addresses on this street. Type a house number, or pick one:</p>${buttons(nearNumbers(houses, 1))}`;
  const same = houses.filter((h) => h.number === typed.number);
  const hit = same.find((h) => h.suffix === typed.suffix);
  if (hit) return `<p class="found">${esc(label(hit))}</p>`;
  const asked = `${typed.number}${typed.suffix}`;
  if (same.length) return `<p>${asked} is not in the register. This number exists as:</p>${buttons(nearNumbers(same, typed.number, same.length))}`;
  return `<p>${esc(houses[0].name)} has no number ${asked}. Nearest numbers that exist:</p>${buttons(nearNumbers(houses, typed.number))}`;
}

const stats = (ms, sent, where) => `<dl><dt>Last answer took</dt><dd>${ms}</dd><dt>Requests sent</dt><dd>${sent}</dd><dt>Your keystrokes</dt><dd>${where}</dd></dl>`;

export async function start(doc, env) {
  const at = (id) => doc.getElementById(id);
  const box = at("q");
  const houses = new Map(); // street key -> its houses, or "asked"
  const took = new Map(); // street key -> how long the register took for it
  const own = { match: "", sent: 0, chosen: null, list: [], timer: 0, shown: null };
  const photon = { ms: "", sent: 0, last: "", timer: 0, turn: 0 };

  const reply = await env.fetch(LIST_FILE);
  const streets = readList(await reply.json());

  const ownStats = () => {
    const register = took.get(own.shown?.street.id);
    const time = own.match && `${own.match} to match, in this browser${register ? `; ${register} for the register's house numbers` : ""}`;
    at("own-stats").innerHTML = stats(time || "nothing yet", own.sent,
      `stayed in this browser${own.sent ? ". gdi.berlin.de got only the street's register key" : ""}`);
  };
  const photonStats = () => {
    at("photon-stats").innerHTML = stats(photon.ms || "nothing yet", photon.sent,
      photon.sent ? `sent to photon.komoot.io, last: "${esc(photon.last)}"` : "nothing sent yet");
  };

  const show = () => {
    const { street, typed } = own.shown;
    const known = houses.get(street.id);
    at("own-result").innerHTML = Array.isArray(known) ? answer(known, typed) : "<p>Asking the register for the house numbers.</p>";
  };
  const load = async (id) => {
    const from = env.now();
    own.sent++;
    houses.set(id, "asked");
    ownStats();
    try {
      const res = await env.fetch(housesUrl(id), { cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(res.status);
      houses.set(id, readHouses(await res.json()));
      took.set(id, `${Math.round(env.now() - from)} ms`);
      if (own.shown?.street.id === id) show();
    } catch {
      houses.delete(id);
      if (own.shown?.street.id === id) at("own-result").innerHTML = "<p>The register could not be read. Type again to retry.</p>";
    }
    ownStats();
  };

  const matchOwn = () => {
    const from = env.now();
    own.list = suggest(box.value, streets, OWN_LIMIT);
    own.match = `${Math.round(env.now() - from)} ms`;
    // A chosen street stays chosen while its name stays in the box.
    if (own.chosen && normalise(split(box.value).street) !== normalise(own.chosen.name)) own.chosen = null;
    // Only a name typed right, with a number, is taken without a click, and only when one street fits.
    const exact = own.list.filter((s) => s.how === "exact" && s.house);
    const fitting = exact.filter((s) => s.fits);
    const picked = own.list.find((s) => s.id === own.chosen?.id);
    const street = picked ?? (fitting.length === 1 ? fitting[0] : exact.length === 1 ? exact[0] : null);

    at("own-list").innerHTML = own.list.map((s, i) =>
      `<li><button type="button" data-own="${i}" aria-pressed="${s.id === street?.id}"><b>${esc(s.name)}</b><span>${esc(s.districts.join(", "))} · ${s.postcodes.join(", ")}</span></button></li>`).join("");

    env.clearTimeout(own.timer);
    own.shown = street ? { street, typed: street.house } : null;
    if (street) {
      show();
      if (!houses.has(street.id)) own.timer = env.setTimeout(() => load(street.id), 300);
    } else if (exact.length > 1) at("own-result").innerHTML = `<p>${exact.length} streets have this name. Choose one below.</p>`;
    else if (own.list.length) at("own-result").innerHTML = "<p>Choose a street below.</p>";
    else at("own-result").innerHTML = box.value.trim().length > 1 ? "<p>No street like this in the register.</p>" : "";
    ownStats();
  };

  const ask = async (text, turn) => {
    const from = env.now();
    photon.sent++;
    photon.last = text;
    photonStats();
    let html;
    try {
      const res = await env.fetch(photonUrl(text), { cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(res.status);
      const { items, outside } = parsePhoton(await res.json());
      html = items.map((p) => `<li><div><b>${esc(`${p.street} ${p.number}`.trim())}</b><span>${esc(`${p.postcode} ${p.district}`.trim())}${p.name && ` · ${esc(p.name)}`}</span></div></li>`).join("")
        || "<li><div>Nothing in Berlin.</div></li>";
      if (outside) html += `<li class="left">${outside} outside Berlin left out</li>`;
    } catch {
      html = "<li><div>Photon did not answer.</div></li>";
    }
    if (turn !== photon.turn) return; // an older answer that came late
    at("photon-list").innerHTML = html;
    photon.ms = `${Math.round(env.now() - from)} ms`;
    photonStats();
  };
  const askPhoton = () => {
    env.clearTimeout(photon.timer);
    const text = box.value.trim();
    const turn = ++photon.turn;
    if (text.length < 3) at("photon-list").innerHTML = "";
    else photon.timer = env.setTimeout(() => ask(text, turn), 250);
  };

  const both = () => {
    matchOwn();
    askPhoton();
  };
  box.addEventListener("input", both);
  doc.addEventListener("click", (event) => {
    const data = event.target.closest("[data-try],[data-own],[data-number]")?.dataset;
    if (!data) return;
    if (data.try !== undefined) {
      box.value = data.try;
      own.chosen = null;
      both();
      return;
    }
    // A choice on the left stays on the left: Photon is not told.
    if (data.own !== undefined) {
      own.chosen = own.list[+data.own];
      const house = own.chosen.house;
      box.value = own.chosen.name + (house ? ` ${house.number}${house.suffix}` : "");
    } else {
      own.chosen = own.shown.street;
      box.value = `${own.chosen.name} ${data.number}`;
    }
    matchOwn();
  });
  ownStats();
  photonStats();
  // A browser may keep the text across a reload.
  if (box.value) both();
}

/** Starts the page on a browser's window. */
export const boot = (win) => start(win.document, {
  fetch: (...args) => win.fetch(...args),
  setTimeout: (run, ms) => win.setTimeout(run, ms),
  clearTimeout: (id) => win.clearTimeout(id),
  now: () => win.performance.now(),
}).catch(() => {
  win.document.getElementById("own-result").textContent = "The street list could not be loaded.";
});

if (typeof window !== "undefined") boot(window);
