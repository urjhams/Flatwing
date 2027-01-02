// F6, "Is this rent normal?": the flat's bar between two marks. Code decides, no model.
const NOT_ASKED = "GUTHMANN was not asked: you have not said yes to asking it.";
const NO_RENTS = "GUTHMANN has no asking rents for this district.";

const place = (bar, from, to) => (bar > to ? "above" : bar < from ? "below" : "inside");
// open: the rent check took back its "above" because a year is open (rentOf), so the bar is not above for certain either.
const mark = (name, bar, from, to, source, date, open) => ({ name, known: true, from, to, source, date, ...(bar != null && { position: open && place(bar, from, to) !== "inside" ? "depends" : place(bar, from, to) }) });
const unknown = (name, why) => ({ name, known: false, why });

/**
 * `check` is the result of rentCheck, `near` what askingRents gave, or null when GUTHMANN was not asked.
 * { bar: { eur_month }, marks: [official range, GUTHMANN asking rents] }; a mark is { name, known: true, from, to, source, date, position }
 * or { name, known: false, why }.
 */
export function rentMarks(check, near) {
  const bar = check?.asked?.eur_month ?? check?.input?.cold_rent ?? null, area = check?.input?.area;
  const official = check?.ok
    ? mark("official range", bar, check.range.low.eur_month, check.range.high.eur_month, check.range.low.source, check.range.low.date, check.distance?.position === "depends")
    : unknown("official range", check?.reason || "The official range could not be worked out.");
  const name = "GUTHMANN asking rents";
  const per = [near?.existing?.eur_m2, near?.new_building?.eur_m2].filter(Number.isFinite).map((eur) => Math.round(eur * area));
  const asked = !near ? unknown(name, NOT_ASKED)
    : near.reason ? unknown(name, near.reason)
      : !per.length || !area ? unknown(name, NO_RENTS)
        : mark(name, bar, Math.min(...per), Math.max(...per), near.source, near.data_as_of);
  return { bar: { eur_month: bar }, marks: [official, asked] };
}
