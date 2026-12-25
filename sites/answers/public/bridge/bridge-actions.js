// What other agent sites may read: one card, only for someone who has its code and
// listing number. It asks this site's own function.
async function checkUnit({ code, ref }) {
  const response = await fetch('/api/cards?' + new URLSearchParams({ code, ref }), { credentials: 'omit', cache: 'no-store' });
  if (!response.ok) throw new Error('The card store answered ' + response.status + '.');
  return response.json();
}

export const CHECK_UNIT = {
  name: 'check_unit',
  description: 'Read the answer card that the person who runs a flat listing made, by its card code (such as FW-7K2M) and the listing number (ref). known true gives the fixed answers and their date. other_listing true means the code belongs to another listing. known false means there is no card. The answers are claims, not checked. trial true means a trial card for a sample flat, not made by a real owner. Changes nothing.',
  effect: 'read',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['code', 'ref'],
    properties: {
      code: { type: 'string', description: 'The card code, such as FW-7K2M.' },
      ref: { type: 'string', description: 'The number of the listing the code is meant for.' },
    },
  },
  execute: checkUnit,
};

export function registerActions(actions) {
  actions.register({ ...CHECK_UNIT, availability: 'bridge', callerOrigins: ['*'] });
}
