"use strict";

/*
 * Background page: keeps the right-click menu in step with the saved snippets
 * and does the pasting. Snippet storage helpers come from lib.js.
 *
 * Picking a snippet pastes it straight into the text field you're typing in.
 * When there's no text field to paste into, it's copied to the system
 * clipboard instead so you can paste it anywhere with Ctrl+V.
 */

/* global loadSnippets, addSnippet, menuLabel, snippetLabel, oneLine */

// Everywhere on a web page (but not the tab strip, bookmarks or tools menu).
const PAGE_CONTEXTS = ["editable", "page", "selection", "link", "image", "frame", "video", "audio"];

// Snippets after this many go into a "More snippets" submenu.
const MENU_LIMIT = 15;

// ---------------------------------------------------------------------------
// Building the menu
// ---------------------------------------------------------------------------

function createMenuItem(props) {
  browser.menus.create(props, () => {
    if (browser.runtime.lastError) console.error(`Menu item ${props.id}:`, browser.runtime.lastError.message);
  });
}

async function rebuildMenus() {
  const snippets = await loadSnippets();
  await browser.menus.removeAll();

  if (!snippets.length) {
    createMenuItem({ id: "empty", title: "No snippets saved yet", enabled: false, contexts: PAGE_CONTEXTS });
  }
  snippets.forEach((snippet, i) => {
    if (i === MENU_LIMIT) {
      createMenuItem({ id: "more", title: `More snippets (${snippets.length - MENU_LIMIT})`, contexts: PAGE_CONTEXTS });
    }
    const item = { id: `snippet:${snippet.id}`, title: menuLabel(snippet), contexts: PAGE_CONTEXTS };
    if (i >= MENU_LIMIT) item.parentId = "more";
    createMenuItem(item);
  });

  createMenuItem({ id: "separator:save", type: "separator", contexts: ["selection", "link"] });
  createMenuItem({ id: "save-selection", title: "Save selection as snippet", contexts: ["selection"] });
  createMenuItem({ id: "save-link", title: "Save link address as snippet", contexts: ["link"] });
  createMenuItem({ id: "separator:manage", type: "separator", contexts: PAGE_CONTEXTS });
  createMenuItem({ id: "manage", title: "Manage snippets…", contexts: PAGE_CONTEXTS });
}

// Snippets can change while a rebuild is running, so rebuilds run one at a time.
let rebuildQueue = Promise.resolve();
function scheduleRebuild() {
  rebuildQueue = rebuildQueue.then(rebuildMenus).catch((err) => console.error("Couldn't build the menu:", err));
  return rebuildQueue;
}

// ---------------------------------------------------------------------------
// Talking to the page
// ---------------------------------------------------------------------------

/*
 * Functions passed to scripting.executeScript run inside the web page, so
 * they must be self-contained: no references to anything outside them.
 */

/** Types text into whatever text field has focus. Returns false if nothing editable is focused. */
function insertIntoFocusedField(text) {
  let doc = document;
  let el = doc.activeElement;
  // Follow focus into shadow DOM and same-origin frames.
  for (let depth = 0; el && depth < 10; depth++) {
    if (el.shadowRoot?.activeElement) {
      el = el.shadowRoot.activeElement;
      continue;
    }
    if (el.localName === "iframe" || el.localName === "frame") {
      let inner = null;
      try {
        inner = el.contentDocument;
      } catch {
        // Cross-origin frame: not reachable from here.
      }
      if (inner?.activeElement) {
        doc = inner;
        el = inner.activeElement;
        continue;
      }
    }
    break;
  }
  if (!el) return false;

  const textTypes = ["text", "search", "url", "tel", "email", "password"];
  const isField = el.localName === "textarea" || (el.localName === "input" && textTypes.includes(el.type));
  if (isField ? el.readOnly || el.disabled : !el.isContentEditable) return false;

  // insertText behaves like typing: Ctrl+Z works and the page sees normal input events.
  if (doc.execCommand("insertText", false, text)) return true;
  if (isField && el.selectionStart != null) {
    el.setRangeText(text, el.selectionStart, el.selectionEnd, "end");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }
  return false;
}

function readPageSelection() {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  const isField = el?.localName === "textarea" || el?.localName === "input";
  if (isField && el.selectionStart != null && el.selectionStart !== el.selectionEnd) {
    return el.value.slice(el.selectionStart, el.selectionEnd);
  }
  return window.getSelection()?.toString() ?? "";
}

async function runInFrame(tabId, frameId, func, args = []) {
  const [result] = await browser.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, func, args });
  if (result?.error) throw result.error;
  return result?.result;
}

async function tryInsert(tabId, frameId, text) {
  try {
    return (await runInFrame(tabId, frameId, insertIntoFocusedField, [text])) === true;
  } catch {
    return false; // Pages extensions can't touch (about:, addons.mozilla.org, PDFs…)
  }
}

/** The full selection, with line breaks (Firefox's info.selectionText flattens them). */
async function getSelectedText(info, tab) {
  try {
    const text = await runInFrame(tab.id, info.frameId ?? 0, readPageSelection);
    if (text) return text;
  } catch {
    // Fall back to the text Firefox gives us.
  }
  return info.selectionText || "";
}

// ---------------------------------------------------------------------------
// Clipboard and notifications
// ---------------------------------------------------------------------------

async function writeClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch (err) {
    console.warn("navigator.clipboard failed, falling back to execCommand:", err);
  }
  const area = document.createElement("textarea");
  area.value = text;
  document.body.append(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  if (!ok) throw new Error("Couldn't write to the clipboard.");
}

const NOTIFICATION_ID = "permanent-clipboard";
let notificationTimer;

async function notify(title, message, timeout = 4000) {
  await browser.notifications.create(NOTIFICATION_ID, {
    type: "basic",
    iconUrl: browser.runtime.getURL("icons/icon-96.png"),
    title,
    message,
  });
  clearTimeout(notificationTimer);
  notificationTimer = setTimeout(() => browser.notifications.clear(NOTIFICATION_ID), timeout);
}

let pasteKey;
async function pasteShortcut() {
  pasteKey ??= (await browser.runtime.getPlatformInfo()).os === "mac" ? "⌘V" : "Ctrl+V";
  return pasteKey;
}

async function copySnippet(snippet) {
  await writeClipboard(snippet.text);
  await notify(`Copied “${snippetLabel(snippet, 40)}”`, `Press ${await pasteShortcut()} to paste it.`);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

async function findSnippet(id) {
  return (await loadSnippets()).find((s) => s.id === id) ?? null;
}

/** Right-click › snippet: paste into the field that was right-clicked, or copy. */
async function useSnippetFromMenu(id, info, tab) {
  const snippet = await findSnippet(id);
  if (!snippet) return;
  if (info.editable && tab && (await tryInsert(tab.id, info.frameId ?? 0, snippet.text))) return;
  await copySnippet(snippet);
}

/** Toolbar popup › snippet: the popup closes first, then the text goes into the focused field. */
async function pasteFromPopup(id, tabId) {
  const snippet = await findSnippet(id);
  if (!snippet) return;
  await new Promise((resolve) => setTimeout(resolve, 150)); // let focus return to the page
  if (tabId != null && (await tryInsert(tabId, 0, snippet.text))) return;
  await copySnippet(snippet);
}

async function saveAsSnippet(text, title = "") {
  if (!text?.trim()) {
    await notify("Nothing to save", "Select some text first, then try again.");
    return;
  }
  const snippet = await addSnippet({ title, text });
  await notify("Saved to Permanent Clipboard", snippetLabel(snippet, 80));
}

async function handleClick(info, tab) {
  const id = String(info.menuItemId);
  if (id === "manage") return browser.runtime.openOptionsPage();
  if (id === "save-selection") return saveAsSnippet(await getSelectedText(info, tab));
  if (id === "save-link") {
    const label = oneLine(info.linkText || "");
    return saveAsSnippet(info.linkUrl, label === info.linkUrl ? "" : label);
  }
  if (id.startsWith("snippet:")) return useSnippetFromMenu(id.slice("snippet:".length), info, tab);
}

function reportError(err) {
  console.error(err);
  notify("Permanent Clipboard", err?.message || String(err));
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

browser.menus.onClicked.addListener((info, tab) => {
  handleClick(info, tab).catch(reportError);
});

browser.runtime.onMessage.addListener((message) => {
  if (message?.cmd === "paste") {
    pasteFromPopup(message.id, message.tabId).catch(reportError);
    return Promise.resolve(true); // answer now so the popup can close
  }
  return undefined;
});

browser.runtime.onInstalled.addListener(() => scheduleRebuild());
browser.runtime.onStartup.addListener(() => scheduleRebuild());
browser.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.snippets) scheduleRebuild();
});
