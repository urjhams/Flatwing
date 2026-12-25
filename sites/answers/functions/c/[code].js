// The page of one card: GET /c/<code> sends the frame and looks nothing up, because the listing number stands after #
// and a browser does not send that. public/card.js then asks POST /c/<code> with the number in the body, so that it stands
// in no server log. A wrong code, a wrong number, an old card and a deleted card all get the same answer.
import { isTrial } from '../../public/questions.js';
import { NO_CARD, callText } from '../../public/card.js';
import { esc } from '../../public/share.js';
import { LISTING, MAX_BODY, isJson, overLimit, reply } from '../../shared/cards.js';

const CODE = /^FW-[2-9A-HJKMNP-Z]{4}$/; // as newCode() draws it

// _headers does not apply to Functions, so headers are set here.
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Robots-Tag': 'noindex',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

const frame = (main, status = 200) => new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Answer card</title>
  <link rel="stylesheet" href="/page.css">
</head>
<body>
${main}
</body>
</html>
`, { status, headers: { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8' } });

const cardFrame = (code) => frame(`  <main id="card" data-code="${code}">
    <noscript><p>This page needs JavaScript. The listing number stays in your browser until the script asks for the card.</p></noscript>
    <form id="ask" hidden>
      <h1>Answer card ${code}</h1>
      <p class="en" lang="de">Antwortkarte ${code}</p>
      <label class="number"><b>Listing number</b>
        <span class="en" lang="de">Inseratsnummer</span>
        <input id="listing" autocomplete="off" maxlength="30"></label>
      <button class="big" type="submit">Show the card<small lang="de">Karte zeigen</small></button>
    </form>
    <div id="result" aria-live="polite" hidden></div>
    <section id="agents" class="agents">
      <h2>For agents</h2>
      <p>This site shares one read. It needs the code and the listing number.</p>
      <pre id="call">${esc(callText(code, 'the listing number'))}</pre>
      <p><a href="/agent-manifest.json">The agent manifest of this site</a></p>
    </section>
  </main>
  <script type="module" src="/card.js"></script>`);

async function answer(request, db, code) {
  const send = (data, status) => reply(data, status, HEADERS);
  if (!isJson(request)) return send({ error: 'Please send the number as JSON.' }, 415);
  if (await overLimit(request, db, 'read')) return send({ error: 'Too many cards read from this address today. Please try again tomorrow.' }, 429);
  const text = await request.text();
  let typed;
  try { typed = text.length <= MAX_BODY && JSON.parse(text)?.ref; } catch { /* then there is no number */ }
  if (typeof typed !== 'string') return send({ known: false });
  const ref = (/^[\d\s]+$/.test(typed) ? typed.replace(/\s/g, '') : typed).toUpperCase();
  if (!CODE.test(code) || !LISTING.test(ref)) return send({ known: false });
  const card = await db.prepare('SELECT answers, consent_version, consent_time, expires FROM cards WHERE code = ? AND listing = ? AND expires > ?')
    .bind(code, ref, new Date().toISOString()).first();
  if (!card) return send({ known: false });
  return send({ known: true, ref, answers: JSON.parse(card.answers), trial: isTrial(card.consent_version), as_of: card.consent_time, expires: card.expires });
}

export async function onRequest({ request, env }) {
  const code = new URL(request.url).pathname.slice('/c/'.length).replace(/\/$/, '').toUpperCase();
  if (request.method === 'POST') return answer(request, env.DB, code);
  if (!['GET', 'HEAD'].includes(request.method)) return reply({ error: 'Not allowed.' }, 405, { ...HEADERS, Allow: 'GET, HEAD, POST' });
  return CODE.test(code) ? cardFrame(code) : frame(`  <main>${NO_CARD}</main>`, 404);
}
