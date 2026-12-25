// Where "Back to Flatwing and ask" leads: the public page, or the one on this machine (HANDOFF.md, "Run a
// site on this machine"). The host only chooses between these two. No address comes from the address bar.
const PUBLIC = 'https://flatwing.pages.dev/';
const LOCAL = 'http://localhost:8080/sites/flatwing/';

export const flatwingAddress = (hostname = '') =>
  (['localhost', '127.0.0.1', '[::1]'].includes(hostname) || hostname.endsWith('.localhost') ? LOCAL : PUBLIC);
