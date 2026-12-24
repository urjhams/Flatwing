// The kit's assistant on the product page: the kit's templates/site.js with its named places filled in, and the
// visitor's key. The question box of the page (#q, #go) stays the one place to type: it hands a question to the
// kit's own chat, which shows the answers in #agent-app. The behaviour is in ../../flows/assistant.test.mjs.
import { page } from "../../agents/page_link.js";
import { FIXED } from "./views/all.js";
import { QUESTIONS } from "./views/owner.js";

const SITE = new URL("../../", import.meta.url).href;
// What the kit's runtime needs inside #agent-app. The page has its own key field, so the kit's panels stay hidden.
const SLOTS = `<div data-ns-slot="header" hidden></div><div data-ns-slot="chat"></div><div data-ns-slot="agents" hidden></div><div data-ns-slot="settings" hidden></div>`;
// Where the kit's runtime/byok.js keeps the setup of this tab, and the setups saved in this browser.
const TAB = { key: "nsweb-byok-tab-key", model: "nsweb-byok-model", router: "nsweb-byok-router" };
const LOOSE_KEY = "nsweb-byok-key";
const PROFILES = "nsweb-byok-profiles-v1";

/** The key the runtime would use, read as runtime/byok.js reads it, so that the runtime is not loaded for nothing. */
function storedKey() {
  try {
    if (sessionStorage.getItem(TAB.router) !== null) return sessionStorage.getItem(TAB.key) ?? "";
    const { selectedId, profiles } = JSON.parse(localStorage.getItem(PROFILES)) ?? {};
    return sessionStorage.getItem(LOOSE_KEY) || profiles?.find((p) => p.id === selectedId)?.key || "";
  } catch {
    return ""; // a browser that keeps nothing
  }
}

/** Mounts the browser runtime, confirms each irreversible action in the visitor's words and hands questions over. */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "Ask me about your flats: which one comes first and why, what the city knows, or what to write to an owner.";

  /**
   * The confirmation dialog's words for each irreversible action. None sends anything by itself: where a company can
   * be asked, the page then shows its own consent card. note_reply is here because an agent supplies the reply, and
   * only the visitor knows whether an owner wrote it.
   */
  static DIALOGS = {
    ask_owner: {
      title: "Ask about this flat?",
      sentence: "The page opens this question. If a company can be asked, you see what would be sent and decide there.",
      confirm: "Open the question",
      decline: "Don't ask",
    },
    ask_all: {
      title: "Ask about all your flats?",
      sentence: "The page opens this question for every flat. If a company can be asked, you see what would be sent and decide there.",
      confirm: "Open the questions",
      decline: "Don't ask",
    },
    note_reply: {
      title: "Is this the owner's reply?",
      sentence: "Confirm only if the owner wrote these words to you. A clear answer changes your ranking.",
      confirm: "Note the reply",
      decline: "Don't note it",
    },
  };

  /** What the visitor reads when the details of a confirmation cannot be built. Nothing is confirmed then. */
  static UNCHECKED = "This could not be checked, so nothing was sent.";

  /** The page puts its own function here: it gets the free relay's sentence when the relay refuses a model call. */
  static onRefused = null;

  /**
   * Watch the runtime's trace for a refused call of the free relay. runtime/llm.js shows a plain-text refusal as
   * written and keeps no reply text for it; a 429 is a refusal whatever its text.
   */
  static watch(engine) {
    engine.trace?.addEventListener("event", ({ detail }) => {
      const { kind, phase, httpStatus, responseText, error } = detail;
      if (!engine.publisherFundedLLM || kind !== "model_call" || phase !== "end" || !httpStatus) return;
      if (httpStatus !== 429 && responseText !== undefined) return;
      AssistantMount.onRefused?.(error);
      AssistantMount.dropBubble(error);
    });
  }

  /**
   * The page shows a refusal at the box, so the chat's own reply with the same sentence goes. The runtime writes that
   * reply only after its trace told the page, so the chat is watched until it is there.
   */
  static dropBubble(sentence) {
    const chat = document.querySelector("#ns-msgs");
    if (!chat || !globalThis.MutationObserver) return; // no chat yet, or no browser
    const watch = new MutationObserver(() => {
      for (const bubble of chat.querySelectorAll(".ns-msg.bot")) {
        if (bubble.textContent !== `⚠️ ${sentence}`) continue;
        bubble.remove();
        watch.disconnect();
      }
    });
    watch.observe(chat, { childList: true });
  }

  /** The boot that runs or is done: a promise of the engine, or of null when it failed. null before the first one. */
  static booting = null;

  /** Load the runtime for a visitor who opens the key line. It is loaded once. */
  static load() {
    return (AssistantMount.booting ??= AssistantMount.start());
  }

  /** True once the visitor has a key: their questions go to the assistant at once. Without one, see dom.js. */
  static keyed = false;

  /** On a visit with a stored key the runtime loads by itself. */
  static resume() {
    AssistantMount.keyed = Boolean(storedKey());
    if (AssistantMount.keyed) AssistantMount.load();
  }

  /**
   * Boot the runtime in #agent-app.
   *
   * :param setup: A key with its router and model, or nothing for what is stored.
   * :return: The runtime's engine, or null when boot failed. The page works without it.
   */
  static async start(setup = {}) {
    try {
      const { boot } = await import(new URL("runtime/index.js", SITE).href);
      document.querySelector("#agent-app").innerHTML = SLOTS;
      const { engine } = await boot("#agent-app", {
        originUrl: SITE,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", SITE).href,
        ...setup,
      });
      AssistantMount.watch(engine);
      AssistantMount.defaultReview = engine.onActionConfirm;
      engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = engine.onConsent;
      engine.onConsent = AssistantMount.consent;
      if (!AssistantMount.needsKey(engine)) AssistantMount.greet();
      return engine;
    } catch (error) {
      console.error("Assistant startup failed", error);
      AssistantMount.booting = null; // the next try loads it again
      return null;
    }
  }

  /**
   * Use the visitor's key in this tab, with the model they named or else the provider's default. The runtime starts
   * again with it, so the page and its flats stay as they are.
   *
   * :return: What to tell the visitor.
   */
  static async useKey(key, model = "") {
    if (!key) return "Paste your key first.";
    await AssistantMount.booting;
    // The kit knows each provider by the start of its key. A key goes to its own provider only, so without the
    // kit's list nothing is kept: the runtime would send a key with no router to its default one.
    const kit = await import(new URL("runtime/ui.js", SITE).href).catch(() => null);
    if (!kit) return "The assistant could not load, so your key was not saved.";
    const provider = kit.providerForApiKey(key);
    if (!provider) return "I can't tell which provider this key is from. Nothing was saved.";
    const setup = { key, model: model || provider.model, router: provider.router };
    try {
      for (const [name, item] of Object.entries(TAB)) sessionStorage.setItem(item, setup[name]);
    } catch {
      // A browser that keeps nothing: the key works until the page is closed.
    }
    AssistantMount.booting = AssistantMount.start({ byokKey: key, model: setup.model, router: setup.router });
    AssistantMount.keyed = Boolean(await AssistantMount.booting);
    return AssistantMount.keyed ? "Your key is ready. Ask in the box." : AssistantMount.FAILED;
  }

  static FAILED = "The assistant could not load. The rest of the page works.";

  /**
   * Hand a question to the kit's chat and show the answers.
   *
   * :return: False when the assistant could not load.
   */
  static async ask(question) {
    if (!(await AssistantMount.load())) return false;
    document.querySelector("#assistant").hidden = false;
    document.querySelector("#ns-input").value = question;
    document.querySelector("#ns-send").click();
    return true;
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. This is the same
   * test as the runtime's "API key required" badge in runtime/ui.js.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions listed
   * in DIALOGS gets this page's dialog. Anything else, such as a partner site's action,
   * gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason, when its own check refuses the action, or when a
   *   chat form bundles one of this page's DIALOGS actions with other actions.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    // This page's dialog shows one action with its details and runs the site's own check.
    // A chat form that bundles such an action with others would skip both, so nothing
    // runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    // A partner's action can have the same name as one of this page's. It gets the
    // runtime's dialog, which names the partner's origin, and this page's check never runs.
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal === AssistantMount.UNCHECKED) {
        // The other reasons are for the agent. This one is for the visitor too: it is on the page's status line.
        const status = document.querySelector("#isle");
        if (status) {
          status.textContent = content.refusal;
          status.classList.add("on");
        }
      }
      if (content.refusal) {
        // A dialog would offer a button that cannot work. The runtime runs nothing
        // and gives the agent this reason as an "Error from tool" message.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline". The runtime
   *   declines the call when this returns anything else.
   */
  static async consent(info) {
    // defaultConsent() adds the card at once. The card has no role, and the stylesheet
    // hides the status line while it waits, so name the card and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    // Answering the card removes its buttons, so focus may fall to the page body.
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    // tabIndex -1 lets the title take focus. Enter cannot activate a title, so a stray
    // Enter answers nothing.
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action: its words from DIALOGS, the readable
   * details and the exact call. This is plain data, so tests can check it.
   *
   * :param item: An action waiting for confirmation, with action, origin, effect and
   *   arguments.
   * :return: The title, sentence, button labels, details, exact call text and the
   *   site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      // Without its details and the site's own check, the action is refused.
      console.error("Could not add details to the confirmation dialog", error);
      details = { refusal: AssistantMount.UNCHECKED };
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the readable details of one irreversible action, such as items, total, name,
   * email and what undoing it would cost, from the page's own read-only operations, so
   * no rule is copied here. When the operation's own check refuses the call, return
   * {refusal: reason}, and review() opens no dialog.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: Details by label, {refusal: reason}, or {} when the action has none.
   */
  static reviewDetails(action, args) {
    const { flats } = page.get();
    const question = [...FIXED, ...QUESTIONS].find(([fact]) => fact === args.fact)?.[1] ?? args.fact;
    if (action === "ask_all") {
      return { Question: question, Flats: flats.map((flat) => flat.name).join(", ") };
    }
    const flat = flats.find((one) => one.id === args.flat);
    if (!flat) return { refusal: "There is no such flat on the page. Read the flats with get_comparison." };
    const details = { Question: question, Flat: flat.name };
    if (action !== "note_reply") return details;
    return typeof args.reply === "string" ? { ...details, Reply: args.reply } : { refusal: "Give the reply, word for word." };
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    // Start on the heading, which Enter cannot activate, so a stray Enter confirms nothing.
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      // Without readable details, open the exact call, so the visitor still sees it.
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.className = "big a";
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "big q";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    // Escape also closes the dialog, without "confirm".
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog that just closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body. A chat form disables its controls when it is sent, so focus can fall to
   * the body, and the next Tab would start at the top of the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#q")?.focus(); // the one box, on every screen
    }
  }
}
