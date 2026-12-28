# Approved screens

Taken from `prototype/index.html` on 22 December 2026. Each one at 390 by 844 (`_phone`) and 1280 by 800 (`_desktop`). The prototype runs by opening the file, so look at movement there.

| File | Screen |
|---|---|
| 01_open | Night flight, the box for a link, an address or text |
| 02_flat | A flat with its grid of buttons |
| 03_night | Night noise on the wall, both sides to listen to |
| 04_work | The trip with its stops |
| 05_food | Groceries |
| 06_kids | Kitas and school |
| 07_safety | Safety by situation, with the police area |
| 08_rooms | The floor plan in 3D, street side switch |
| 09_ask | The ladder: looked up, their site, or a message |
| 10_message | The German message and the reply |
| 11_list | All flats: the deciding question on top, what matters, the ranking |
| 12_ask_all | One question for all flats, and what stays here |
| 13_answers | Three doors, three answers |
| 14_answer_card | The page for owners: answers and consent |
| 15_code | The code for the listing |
| 16_card_answers | The card answers, no message needed |
| 17_does_it_fit | A listing that does not fit its house |

Differences that are wanted:

- 14 and 15 are a page of their own in the product, under "For owners". The prototype shows them on top.
- The product must read the code from the pasted listing. The prototype only pretends.
- The prototype's note about invented data moves to a place that is always reachable.
- The question box really understands the question.
- No view switch (D-040): 03_night and 11_list still show the old one.
- Night for Night noise and All flats (D-040), also where a picture shows day.

# Approved screens of the built sites

These pictures come from the built sites, not from the prototype. The screens below were approved by Quân on 27 December 2026 (D-028). Each one at 390 px wide (`-phone`) and 1280 px wide (`-desktop`), the whole page as it scrolls. They were taken in headless Chrome after `copy-runtime.mjs`, served on this machine from the repository, with the cards in the tests' stand-in database (`sites/answers/tests/fake_d1.mjs`). Nothing was sent to a live site or a model. Codes, addresses and times in the pictures are from that run.

| File | Screen |
|---|---|
| 18_trial_form | The trial form for a sample flat, `/#trial=WS-103` |
| 19_trial_done | The done screen of the trial: the QR code and the public link under a closed "More" part |
| 20_card_page | The card page `/c/<code>` |
| 21_landlords_desk | The landlords desk |
| 22_landlords_404 | The 404 page of the landlords desk |

Differences that are wanted:

- The trial form is English first on purpose, because visitors of Flatwing read it.
- The normal owner form stays German first, and so does its done screen ("Mehr" in place of "More").
