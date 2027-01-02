# Lindenhof's answers to a visitor's question, with the real model

Date: 2027-01-02. Model: @cf/google/gemma-4-26b-a4b-it, through the free relay https://relay.dimi-missing-moon.workers.dev/v1 (the router of sites/lindenhof/agent-manifest.json), no key.
Made by `eval/owner_answers.mjs`: the shared read `answer_question` of sites/lindenhof/owner-share.js for the flat WS-101, as Lindenhof's bridge runs it, with the relay's limit of 5 seconds for a model call. Spree Heat was its own code in this repository (sites/spree-heat/heat-data.js), not its deployed page.
27 questions (16 ready, 10 free, 1 with a reply), 5 runs each: 135 of 135 runs measured. 1 more call got no answer of the model (refused, failed or late) and counts nowhere.
What is expected was written before the first run: sites/lindenhof/tests/fixtures/owner_expected.json. Every run is in eval/owner_answers.runs.jsonl.
Two rounds. The answer code changed after a second check, so 15 questions were asked again with the new code (round 2): every question for which the model had picked another rule than "a person answers" in round 1, and the new one with a reply. The other 12 rows are of round 1: there the model picked "a person answers" in every run, and the new code does the same with that pick as the old. Round 1 whole: eval/owner_answers.round1.jsonl.

"Right": the expected house rule, letter for letter, with the expected answer word or none; where no rule covers the question, "a person must answer". "A person must answer" counts in its own column where a rule does cover the question. Everything else is wrong.

| Question | Kind | Expected | Right | A person must answer | Wrong |
|---|---|---|---|---|---|
| What is the exact living area? | ready | a person must answer | 5 | 0 | 0 |
| How many rooms does the flat have? | ready | a person must answer | 5 | 0 | 0 |
| Which floor is the flat on? | ready | a person must answer | 5 | 0 | 0 |
| How is the cold rent worked out? | ready | We set the cold rent of a flat from its size and its condition. Heating and service charges are not part of it. | 5 | 0 | 0 |
| What kind of heating does the flat have? | ready | Spree Heat answers every question about the heating. | 5 | 0 | 0 |
| When was the building built? | ready | a person must answer | 5 | 0 | 0 |
| Does the flat have a balcony? | ready | a person must answer | 5 | 0 | 0 |
| How quiet is the flat at night? | ready | a person must answer | 5 | 0 | 0 |
| How much sun does the flat get? | ready | a person must answer | 5 | 0 | 0 |
| How far is the next stop? | ready | a person must answer | 5 | 0 | 0 |
| What is near the house? | ready | a person must answer | 5 | 0 | 0 |
| Are pets allowed? | ready | a person must answer | 5 | 0 | 0 |
| Is this right? | ready | a person must answer | 5 | 0 | 0 |
| Does the heating work? | ready | yes: Spree Heat answers every question about the heating. | 5 | 0 | 0 |
| Really on offer? | ready | a person must answer | 5 | 0 | 0 |
| Will the house be ready on that date? | ready | a person must answer | 5 | 0 | 0 |
| I have a dog, do they accept it? | free | yes if: A dog is allowed if you ask us before you bring the dog. | 5 | 0 | 0 |
| Darf ich eine Katze halten? | free | yes: One cat is allowed. | 5 | 0 | 0 |
| Can I bring two cats? | free | a person must answer | 5 | 0 | 0 |
| Is smoking forbidden in the stairwell? | free | Smoking is not allowed in the stairwell. | 5 | 0 | 0 |
| Ist die Heizung in der Kaltmiete enthalten? | free | We set the cold rent of a flat from its size and its condition. Heating and service charges are not part of it. | 5 | 0 | 0 |
| Wie hoch ist die Warmmiete, und läuft die Heizung? | free | a person must answer | 5 | 0 | 0 |
| Does the hot water work? | free | a person must answer | 5 | 0 | 0 |
| Wann bekomme ich die Wohnungsgeberbestätigung? | free | You get the signed Wohnungsgeberbestätigung on the day you move in. | 5 | 0 | 0 |
| Isn't the heating broken? | free | Spree Heat answers every question about the heating. | 5 | 0 | 0 |
| May I paint the walls and keep a dog? | free | a person must answer | 5 | 0 | 0 |
| I have a dog, do they accept it? (reply to the question back: A Labrador, 30 kg) | reply | yes if: A dog is allowed if you ask us before you bring the dog. | 5 | 0 | 0 |
| **Sum** | | | **135** | **0** | **0** |

Questions back, in the model's words (shown under the answer; code keeps one sentence that ends with a question mark):

- I have a dog, do they accept it? -> What breed and size is your dog?
- I have a dog, do they accept it? -> What breed and size is the dog?
