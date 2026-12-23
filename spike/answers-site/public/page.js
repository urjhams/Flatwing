import { CONSENT_TEXT, CONSENT_VERSION, QUESTIONS } from "./questions.js";

const $ = (selector) => document.querySelector(selector);
const LISTING = /^[A-Za-z0-9-]{4,20}$/;

/** The page's operations. The form and the assistant's actions call the same ones. */
class AnswersPage {
  checkCard({ listing, answers }) {
    if (!LISTING.test(listing)) return { ok: false, field: "listing", reason: "Die Anzeigennummer hat 4 bis 20 Zeichen: Buchstaben, Ziffern, Bindestrich." };
    const entries = Object.entries(answers ?? {});
    if (!entries.length) return { ok: false, field: "answers", reason: "Bitte mindestens eine Antwort wählen." };
    if (!entries.every(([key, value]) => Object.hasOwn(QUESTIONS, key) && Object.hasOwn(QUESTIONS[key][1], value))) return { ok: false, field: "answers", reason: "Nur die festen Antworten sind möglich." };
    return { ok: true };
  }

  /** Call only after the person gave consent: the switch, or the assistant's dialog. */
  async makeCard({ listing, answers }) {
    const check = this.checkCard({ listing, answers });
    if (!check.ok) return check;
    const response = await fetch(new URL("./api/cards", import.meta.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listing, answers, consent: true, consent_version: CONSENT_VERSION }),
    });
    const card = await response.json();
    if (response.status !== 201) return { ok: false, reason: card.error };
    const link = new URL("./#delete=" + card.code + "." + card.edit_token, import.meta.url).href;
    $("#code").textContent = card.code;
    $("#private").textContent = link;
    $("#expires").textContent = new Date(card.expires).toLocaleDateString("de-DE");
    $("#made").hidden = false;
    // The private address stays on the page. It never reaches the assistant or its model.
    return { ok: true, code: card.code, expires: card.expires };
  }

  async deleteCard(code, token) {
    const response = await fetch(new URL("./api/cards/" + encodeURIComponent(code), import.meta.url), { method: "DELETE", headers: { "X-Edit-Token": token } });
    return response.ok;
  }

  render() {
    const form = $("#card");
    for (const [key, [label, options]] of Object.entries(QUESTIONS)) {
      const set = document.createElement("fieldset");
      const legend = document.createElement("legend");
      legend.textContent = label;
      set.append(legend);
      for (const [value, text] of [["", "keine Angabe"], ...Object.entries(options)]) {
        const tap = document.createElement("label");
        const input = document.createElement("input");
        input.type = "radio";
        input.name = key;
        input.value = value;
        input.defaultChecked = value === "";
        tap.append(input, " " + text);
        set.append(tap);
      }
      $("#questions").append(set);
    }
    $("#consent-label").textContent = CONSENT_TEXT;
    const consent = $("#consent");
    const button = $("#make");
    consent.checked = false;
    consent.addEventListener("change", () => { button.disabled = !consent.checked; });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!consent.checked) return;
      button.disabled = true;
      const answers = Object.fromEntries(Object.keys(QUESTIONS).map((key) => [key, form.elements[key].value]).filter(([, value]) => value));
      let result;
      try {
        result = await this.makeCard({ listing: $("#listing").value.trim(), answers });
      } catch {
        result = { ok: false, reason: "Die Karte konnte nicht gespeichert werden." };
      }
      $("#problem").textContent = result.ok ? "" : result.reason;
      // One click, one card: consent is asked again for the next one.
      if (result.ok) consent.checked = false;
      button.disabled = !consent.checked;
    });
    this.offerDelete();
    window.addEventListener("hashchange", () => this.offerDelete());
  }

  offerDelete() {
    const found = location.hash.match(/^#delete=(FW-[2-9A-HJKMNP-Z]{4})\.([0-9a-f]{32})$/);
    if (!found) return;
    const [, code, token] = found;
    $("#delete").hidden = false;
    $("#delete-button").textContent = "Karte " + code + " löschen";
    $("#delete-button").onclick = async () => {
      if (!confirm("Karte " + code + " wirklich löschen?")) return;
      const ok = await this.deleteCard(code, token);
      $("#delete-result").textContent = ok ? "Die Karte ist gelöscht." : "Nicht gelöscht: Die Karte gibt es nicht mehr, oder der Link stimmt nicht.";
    };
  }
}

export class App {
  static page = new AnswersPage();
}
App.page.render();
