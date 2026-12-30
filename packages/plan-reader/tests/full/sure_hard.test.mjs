// sure.test.mjs, full set: the hard finds.
import test from "node:test";
import { SHEETS } from "../sheets/list.mjs";
import { HARD } from "../sheets/hard_find.mjs";
import { wrong, read } from "../sure_shared.mjs";

// The finder's open cases (pull request 62): the two chimneys, the soft copies, the refused sharp one.
for (const c of HARD) {
  test(`hard find, ${c.name}: not sure and wrong`, async () => {
    const { image, truth, size } = await c.picture();
    const sheet = SHEETS.find((s) => c.name.startsWith(`${s.id.split("-")[0]} `) || c.name.startsWith(`${s.id.split("-")[0]},`));
    await read(image, { facts: sheet?.expected.facts ?? {}, level: sheet?.expected.level ?? "a", rooms: truth.rooms, sheet }, { listedSize: size });
  });
}
