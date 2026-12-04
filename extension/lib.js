"use strict";

/*
 * Shared code for Permanent Clipboard: the snippet data model and storage.
 * Loaded by the background page, the popup, the manage page and the Node tests.
 *
 * A snippet is { id, title, text, created, updated }. The title is optional;
 * without one, the first line of the text is shown instead.
 */

const STORAGE_KEY = "snippets";

function randomId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function normalizeSnippet(raw) {
  if (typeof raw === "string") raw = { text: raw };
  if (!raw || typeof raw !== "object" || typeof raw.text !== "string" || !raw.text.trim()) return null;
  const now = Date.now();
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : randomId(),
    title: typeof raw.title === "string" ? raw.title.trim() : "",
    text: raw.text,
    created: Number.isFinite(raw.created) ? raw.created : now,
    updated: Number.isFinite(raw.updated) ? raw.updated : now,
  };
}

function normalizeSnippets(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const list = [];
  for (const item of raw) {
    const snippet = normalizeSnippet(item);
    if (!snippet) continue;
    if (seen.has(snippet.id)) snippet.id = randomId();
    seen.add(snippet.id);
    list.push(snippet);
  }
  return list;
}

function oneLine(text) {
  return String(text).replace(/\s+/g, " ").trim();
}

function truncate(text, max) {
  const chars = [...text];
  return chars.length > max ? `${chars.slice(0, max - 1).join("").trimEnd()}…` : text;
}

/** Short name for a snippet: its title, or else its first non-blank line. */
function snippetLabel(snippet, max = 48) {
  const firstLine = snippet.text.split("\n").find((line) => line.trim()) ?? "";
  return truncate(oneLine(snippet.title || firstLine), max);
}

/** The text shown under the label: the text, minus the line already used as the label. */
function snippetPreview(snippet, max = 140) {
  let rest = snippet.text;
  if (!snippet.title) {
    const lines = snippet.text.split("\n");
    const first = lines.findIndex((line) => line.trim());
    rest = lines.slice(first + 1).join("\n");
  }
  return truncate(oneLine(rest), max);
}

/** Menu titles treat "&" as an access-key marker, so double it. */
function menuLabel(snippet, max = 48) {
  return snippetLabel(snippet, max).replace(/&/g, "&&");
}

/** Snippets whose title or text contains every word of the query (any order, any case). */
function filterSnippets(list, query) {
  const terms = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return list;
  return list.filter((s) => {
    const haystack = `${s.title}\n${s.text}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

// ---------------------------------------------------------------------------
// Backup files
// ---------------------------------------------------------------------------

function exportJson(list) {
  const snippets = list.map(({ title, text, created, updated }) => ({ title, text, created, updated }));
  return JSON.stringify({ app: "permanent-clipboard", version: 1, exported: new Date().toISOString(), snippets }, null, 2);
}

/** Accepts this extension's export file, or a plain JSON array of strings / {title, text} objects. */
function parseImport(fileText) {
  let data;
  try {
    data = JSON.parse(fileText);
  } catch {
    throw new Error("That file isn't a snippets backup (it isn't valid JSON).");
  }
  const items = Array.isArray(data) ? data : Array.isArray(data?.snippets) ? data.snippets : null;
  if (!items) throw new Error("That file isn't a snippets backup (no list of snippets found).");
  return items.map(normalizeSnippet).filter(Boolean);
}

/** Add imported snippets to the end of the list, skipping ones whose text is already saved. */
function mergeSnippets(existing, incoming) {
  const texts = new Set(existing.map((s) => s.text));
  const ids = new Set(existing.map((s) => s.id));
  const added = [];
  for (const snippet of incoming) {
    if (texts.has(snippet.text)) continue;
    texts.add(snippet.text);
    const copy = { ...snippet, id: ids.has(snippet.id) ? randomId() : snippet.id };
    ids.add(copy.id);
    added.push(copy);
  }
  return { list: [...existing, ...added], added: added.length, skipped: incoming.length - added.length };
}

// ---------------------------------------------------------------------------
// Storage (browser only). Every change re-reads the stored list first, so the
// popup, the manage page and the menu can't overwrite each other's edits.
// ---------------------------------------------------------------------------

async function loadSnippets() {
  const stored = await browser.storage.local.get(STORAGE_KEY);
  return normalizeSnippets(stored[STORAGE_KEY]);
}

async function changeSnippets(change) {
  const list = await loadSnippets();
  const result = change(list);
  await browser.storage.local.set({ [STORAGE_KEY]: list });
  return result;
}

/** Adds a snippet (at the top unless an index is given) and returns it. */
function addSnippet({ title = "", text }, index = 0) {
  const snippet = normalizeSnippet({ title, text, id: randomId() });
  if (!snippet) return Promise.reject(new Error("A snippet needs some text."));
  return changeSnippets((list) => {
    list.splice(Math.max(0, Math.min(index, list.length)), 0, snippet);
    return snippet;
  });
}

/** Puts back a snippet exactly as it was (used by Undo after deleting). */
function restoreSnippet(snippet, index) {
  return changeSnippets((list) => {
    if (!list.some((s) => s.id === snippet.id)) list.splice(Math.min(index, list.length), 0, snippet);
  });
}

function updateSnippet(id, { title, text }) {
  if (!String(text ?? "").trim()) return Promise.reject(new Error("A snippet needs some text."));
  return changeSnippets((list) => {
    const snippet = list.find((s) => s.id === id);
    if (!snippet) throw new Error("That snippet no longer exists.");
    Object.assign(snippet, { title: String(title ?? "").trim(), text, updated: Date.now() });
    return snippet;
  });
}

/** Removes a snippet and returns { snippet, index } so it can be restored. */
function removeSnippet(id) {
  return changeSnippets((list) => {
    const index = list.findIndex((s) => s.id === id);
    if (index < 0) return null;
    const [snippet] = list.splice(index, 1);
    return { snippet, index };
  });
}

function moveSnippet(id, toIndex) {
  return changeSnippets((list) => {
    const from = list.findIndex((s) => s.id === id);
    if (from < 0) return;
    const [snippet] = list.splice(from, 1);
    list.splice(Math.max(0, Math.min(toIndex, list.length)), 0, snippet);
  });
}

function replaceAllSnippets(list) {
  return browser.storage.local.set({ [STORAGE_KEY]: list });
}

// Node (unit tests) — ignored in the browser.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    normalizeSnippet,
    normalizeSnippets,
    snippetLabel,
    snippetPreview,
    menuLabel,
    filterSnippets,
    exportJson,
    parseImport,
    mergeSnippets,
  };
}
