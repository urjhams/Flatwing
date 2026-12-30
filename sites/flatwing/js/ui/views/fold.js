/** The closed details row every panel uses. title and html are the page's own HTML: the caller escapes what comes from outside. */
export const fold = (title, html) => `<details class="fold"><summary>${title}</summary>${html}</details>`;
