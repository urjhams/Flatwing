// Shared by the waiting tests of pull request 84 (bh_316, bh_319, bh_323, bh_325, bh_326): parts of the HTML, and the
// running page with the lanes' real modules and stand-ins for the models and the other sites only.
import { readFileSync } from "node:fs";

export const EXPECTED = JSON.parse(readFileSync(new URL("./fixtures/expected_table.json", import.meta.url), "utf8"));
export const NOW = Date.parse("2026-12-31T12:00:00Z");

/** The whole element that starts at the first tag matching `opening`, with its nested elements; "" when there is none. */
export function element(html, opening) {
  const start = html.search(opening);
  if (start < 0) return "";
  const tag = /^<([\w-]+)/.exec(html.slice(start))[1];
  const tags = new RegExp(`<(/?)${tag}\\b[^>]*>`, "g");
  tags.lastIndex = start;
  let depth = 0;
  for (let found; (found = tags.exec(html)); ) {
    depth += found[1] ? -1 : 1;
    if (!depth) return html.slice(start, tags.lastIndex);
  }
  return html.slice(start);
}
export const byId = (html, id) => element(html, new RegExp(`<[\\w-]+\\b[^>]*\\bid="${id}"`));
export const items = (html) => html.match(/<li\b[\s\S]*?<\/li>/g) ?? [];

/** Each call of a model, by the model's place. */
export const models = () => ({ read: 0, early: 0, owner: 0 });

/**
 * The lanes' real modules for `visit` (flows/bh_26_page.mjs). Stand-ins only for the models, for Ankommen's tool and
 * for the way to another site; Lindenhof's and Spree Heat's own code stand in the place of their sites.
 */
export async function realLanes(calls, used = models()) {
  const real = (path) => import(`../js/${path}.js?real`);
  const read = await real("listing/read/read_listing");
  const check = await real("listing/check/check_claims");
  const fits = await real("listing/check/which_fits");
  const early = await real("tasks/too_early");
  const rent = await real("tasks/rent_marks");
  const claims = Object.values(EXPECTED.samples).flatMap((s) => s.F1.map(({ expect: e }) => ({ quote: e.quote, kind: e.kind, place: e.place })));
  const readModel = async function* (text) {
    used.read++;
    yield* claims.filter((c, i) => text.includes(c.quote) && claims.findIndex((o) => o.quote === c.quote) === i);
  };
  const earlyModel = async () => (used.early++, { asks: [] });
  const lindenhof = async (args) => {
    const { answerQuestion, answerClaim } = await import("../../lindenhof/owner-answer.js");
    const { HOUSE_RULES } = await import("../../lindenhof/house-rules.js");
    const { buildingStatus } = await import("../../spree-heat/heat-data.js");
    const askSpreeHeat = async (request) => (calls.push({ kind: "heat", args: request }), buildingStatus(request));
    const { domain, ...request } = args;
    if (request.claim) return answerClaim(request, { model: async () => (used.owner++, { statement: "The house was built in 1895." }), askSpreeHeat });
    const rule = HOUSE_RULES.find((r) => (/Wohnungsgeber/.test(request.question) ? /Wohnungsgeber/.test(r.text) : /heating/i.test(request.question) ? r.onward : /\bdog\b/i.test(r.text)));
    return answerQuestion(request, { model: async () => (used.owner++, { rule: rule?.text }), askSpreeHeat });
  };
  return {
    MODEL_READS: true,
    readListing: (text, options) => read.readListing(text, { ...options, model: readModel }),
    checkClaims: check.checkClaims,
    evidence: fits.evidence,
    whichFits: fits.whichFits,
    tooEarly: (text, options) => early.tooEarly(text, { ...options, ...(options?.model ? { model: earlyModel } : {}) }),
    rentMarks: rent.rentMarks,
    ...(({ papersFor, signsState }) => ({ papersFor, signsState }))(await real("tasks/register")),
    papersFor: (await real("tasks/register")).papersFor,
    askPeer: async (line, name, args) => {
      calls.push({ kind: line.kind, domain: line.domain, page: line.page, args: structuredClone(args) });
      return line.kind === "guide" ? structuredClone(EXPECTED.ankommen_tool_recorded.answer) : lindenhof({ ...args });
    },
  };
}
