// The link of a card's own page, shown with its QR code: on the done screen and on the card page.
import { qrSvg } from './qr.js';

export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The listing number stands after #, so that it never reaches a server log. */
export const cardLink = (origin, code, listing) => `${origin}/c/${code}#${listing.toUpperCase()}`;

/** Two languages for one button: the first one large, the other one small. */
export const both = (en, de, german) => (german
  ? `${de}<small lang="en">${en}</small>`
  : `<span lang="en">${en}</span><small lang="de">${de}</small>`);

/** Two languages for one paragraph. */
export const lines = (en, de, german) => (german
  ? `<p>${de}</p><p class="en" lang="en">${en}</p>`
  : `<p lang="en">${en}</p><p class="en" lang="de">${de}</p>`);

/** On a done screen the link and its QR code are folded under "More"; the portal rule stays in sight. */
export function shareHtml(link, german, folded) {
  let picture = '';
  try { picture = qrSvg(link); } catch { /* too long for the code: the link alone is enough */ }
  const share = `${picture}
    <p class="address">${esc(link)}</p>
    <button class="big quiet" type="button" data-copy="${esc(link)}">${both('Copy the link', 'Link kopieren', german)}</button>`;
  return `${folded ? `<details class="more"><summary>${both('More', 'Mehr', german)}</summary>${share}</details>` : share}
    ${lines('Put the code, the link or the QR code into a listing only where the portal clearly allows it.',
    'Code, Link und QR-Code gehören nur dann ins Inserat, wenn das Portal das klar erlaubt.', german)}`;
}

/** Makes every copy button inside the element work. */
export function wireCopy(element, copy, german) {
  element.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-copy]');
    if (!button) return;
    try {
      await copy(button.dataset.copy);
      button.innerHTML = both('Copied', 'Kopiert', german);
    } catch {
      button.innerHTML = both('Not copied. Please select the link above.', 'Nicht kopiert. Bitte markieren Sie den Link oben.', german);
    }
  });
}

export const toClipboard = (text) => globalThis.navigator.clipboard.writeText(text);
