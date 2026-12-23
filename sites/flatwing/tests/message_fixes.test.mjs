// Review findings on the message to an owner (slice CO-03).
import test from "node:test";
import assert from "node:assert/strict";
import { write_message } from "../js/message.js";

const ask = (question) => write_message({ ref: "WS-103" }, question);

// BH-010
test("a question that is not yes or no does not ask for 1 = ja, 2 = nein", () => {
  for (const question of [
    "Wie hoch ist die Kaution?", "Wann ist der Einzug?", "Wie viel kostet der Strom?", "Welche Etage ist es?",
    "Ab wann ist die Wohnung frei?", "Und wo ist der Fahrradkeller?", "How high is the deposit?", "When can I move in?",
  ]) {
    const { german, meaning } = ask(question);
    assert.ok(german.includes(question), german);
    assert.doesNotMatch(german, /1 = ja/, question);
    assert.doesNotMatch(meaning, /1 = yes/, question);
    assert.match(german, /Bitte antworten Sie .+\. Viele Grüße$/, question);
    assert.match(meaning, /Please answer .+\. Kind regards$/, question);
  }
});

// BH-010
test("a yes or no question still asks for a number", () => {
  for (const question of ["Ist eine Einbauküche dabei?", "Wohnt schon jemand dort?", "Is there a lift?", "Gibt es einen Balkon?"]) {
    assert.match(ask(question).german, /1 = ja, 2 = nein/, question);
  }
});

// BH-037, BH-010
test("an ordinary word with a dot inside stays in the question", () => {
  for (const question of [
    "Ist die Wohnung im 3.OG rechts?", "Liegt sie im 1.Stock?", "Ist es das 2.Obergeschoss?",
    "Ist der Strom inkl.Heizung?", "Kommt zzgl.Nebenkosten noch etwas dazu?",
  ]) assert.ok(ask(question).german.includes(question), ask(question).german);
});

// BH-037
test("an address that looks a little like such a word still goes", () => {
  for (const address of ["3.og.example", "1.stock-wohnen.de", "inkl.de", "3.OG.de/x"]) {
    assert.doesNotMatch(ask(`Ist eine Einbauküche dabei? ${address}`).german, new RegExp(address.replaceAll(".", "\\."), "i"), address);
  }
});
