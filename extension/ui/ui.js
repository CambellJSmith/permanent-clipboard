"use strict";

/*
 * The snippet list and editor. Used by both the toolbar popup
 * (body[data-mode=popup]) and the manage page (body[data-mode=page]).
 *
 * Popup: picking a snippet pastes it into the page you were on.
 * Manage page: picking a snippet copies it to the clipboard.
 */

/* global loadSnippets, addSnippet, updateSnippet, removeSnippet, restoreSnippet, moveSnippet,
   filterSnippets, snippetLabel, snippetPreview */

const MODE = document.body.dataset.mode;
const IS_POPUP = MODE === "popup";

// Static markup only — all snippet text is added later with textContent.
document.getElementById("app").innerHTML = `
  <section id="list-view">
    <div class="toolbar">
      <input id="search" type="search" placeholder="Search snippets" aria-label="Search snippets"
             autocomplete="off" role="combobox" aria-controls="list" aria-expanded="true">
      <button id="new" type="button" class="primary" title="New snippet">+ New</button>
    </div>
    <ul id="list" role="listbox" aria-label="Snippets"></ul>
    <div id="empty" class="empty" hidden></div>
    <div class="footer">
      <button id="from-clipboard" type="button" title="Save the text that's on your clipboard now">Save clipboard</button>
      <span class="spacer"></span>
      <button id="manage" type="button">Manage &amp; backup…</button>
    </div>
  </section>

  <form id="editor" hidden novalidate>
    <h2 id="editor-heading">New snippet</h2>
    <label for="ed-title">Title <span class="optional">(optional)</span></label>
    <input id="ed-title" type="text" autocomplete="off" placeholder="e.g. Work email signature">
    <label for="ed-text">Text</label>
    <textarea id="ed-text" rows="8" placeholder="The text to paste"></textarea>
    <p id="ed-error" class="error" role="alert" hidden></p>
    <div class="editor-buttons">
      <button id="ed-delete" type="button" class="danger">Delete</button>
      <span class="spacer"></span>
      <button id="ed-cancel" type="button">Cancel</button>
      <button type="submit" class="primary">Save</button>
    </div>
    <p class="keys"><kbd>Ctrl</kbd>+<kbd>Enter</kbd> save · <kbd>Esc</kbd> cancel</p>
  </form>

  <div id="toast" role="status" aria-live="polite" hidden>
    <span id="toast-text"></span>
    <button id="toast-undo" type="button" hidden>Undo</button>
  </div>
`;

const $ = (id) => document.getElementById(id);
const ui = {
  listView: $("list-view"),
  search: $("search"),
  list: $("list"),
  empty: $("empty"),
  editor: $("editor"),
  heading: $("editor-heading"),
  title: $("ed-title"),
  text: $("ed-text"),
  error: $("ed-error"),
  remove: $("ed-delete"),
  toast: $("toast"),
  toastText: $("toast-text"),
  toastUndo: $("toast-undo"),
};
if (!IS_POPUP) $("manage").hidden = true;

let snippets = [];
let active = 0; // highlighted row in the visible list
let editingId = null; // null = showing the list, "new" or a snippet id = editing
let dragId = null;

const visible = () => filterSnippets(snippets, ui.search.value);

async function reload() {
  snippets = await loadSnippets();
  if (!editingId) renderList();
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

function renderList() {
  const items = visible();
  active = Math.max(0, Math.min(active, items.length - 1));
  const reorderable = !ui.search.value.trim();

  ui.list.replaceChildren(...items.map((snippet, i) => buildRow(snippet, i, reorderable)));
  ui.list.hidden = !items.length;
  ui.empty.hidden = Boolean(items.length);
  if (!snippets.length) {
    ui.empty.textContent = IS_POPUP
      ? "Nothing saved yet. Click + New to add text you paste often, or select text on a page, right-click it and choose “Save selection as snippet”."
      : "Nothing saved yet. Click + New to add your first snippet.";
  } else if (!items.length) {
    ui.empty.textContent = `No snippets match “${ui.search.value.trim()}”.`;
  }
  highlight(active, false);
}

function buildRow(snippet, index, reorderable) {
  const row = document.createElement("li");
  row.id = `snippet-${index}`;
  row.setAttribute("role", "option");
  row.dataset.id = snippet.id;
  row.title = IS_POPUP ? "Click to paste" : "Click to copy";

  const body = document.createElement("div");
  body.className = "snippet-body";
  const label = document.createElement("div");
  label.className = "snippet-label";
  label.textContent = snippetLabel(snippet, IS_POPUP ? 60 : 100);
  const preview = document.createElement("div");
  preview.className = "snippet-preview";
  preview.textContent = snippetPreview(snippet, IS_POPUP ? 120 : 260);
  body.append(label, preview);

  const edit = iconButton("edit", "Edit", "✎", () => openEditor(snippet));
  const del = iconButton("delete", "Delete", "✕", () => deleteSnippet(snippet));
  const actions = document.createElement("div");
  actions.className = "snippet-actions";
  actions.append(edit, del);

  row.append(body, actions);
  row.addEventListener("click", (event) => {
    if (!event.target.closest("button")) useSnippet(snippet);
  });
  row.addEventListener("mousemove", () => {
    if (active !== index) highlight(index, false);
  });

  if (reorderable) {
    row.draggable = true;
    row.addEventListener("dragstart", (event) => {
      dragId = snippet.id;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", snippet.text);
      row.classList.add("dragging");
    });
    row.addEventListener("dragend", () => {
      dragId = null;
      row.classList.remove("dragging");
      clearDropMarkers();
    });
    row.addEventListener("dragover", (event) => {
      if (!dragId) return;
      event.preventDefault();
      clearDropMarkers();
      row.classList.add(event.offsetY > row.offsetHeight / 2 ? "drop-after" : "drop-before");
    });
    row.addEventListener("drop", (event) => {
      if (!dragId) return;
      event.preventDefault();
      const after = row.classList.contains("drop-after");
      const from = snippets.findIndex((s) => s.id === dragId);
      let to = snippets.findIndex((s) => s.id === snippet.id) + (after ? 1 : 0);
      if (from < to) to -= 1;
      clearDropMarkers();
      if (from !== to) reorder(dragId, to);
    });
  }
  return row;
}

function iconButton(className, label, glyph, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `icon ${className}`;
  button.title = label;
  button.setAttribute("aria-label", label);
  button.textContent = glyph;
  button.addEventListener("click", onClick);
  return button;
}

function clearDropMarkers() {
  for (const row of ui.list.querySelectorAll(".drop-before, .drop-after")) row.classList.remove("drop-before", "drop-after");
}

function highlight(index, scroll = true) {
  const rows = ui.list.children;
  if (!rows.length) {
    ui.search.removeAttribute("aria-activedescendant");
    return;
  }
  active = Math.max(0, Math.min(index, rows.length - 1));
  for (const row of rows) row.setAttribute("aria-selected", "false");
  const row = rows[active];
  row.setAttribute("aria-selected", "true");
  ui.search.setAttribute("aria-activedescendant", row.id);
  if (scroll) row.scrollIntoView({ block: "nearest" });
}

async function reorder(id, toIndex) {
  await moveSnippet(id, toIndex);
  snippets = await loadSnippets();
  active = snippets.findIndex((s) => s.id === id);
  renderList();
}

// ---------------------------------------------------------------------------
// Using, deleting, saving
// ---------------------------------------------------------------------------

async function useSnippet(snippet) {
  if (IS_POPUP) {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    await browser.runtime.sendMessage({ cmd: "paste", id: snippet.id, tabId: tab?.id });
    window.close();
    return;
  }
  try {
    await navigator.clipboard.writeText(snippet.text);
    showToast(`Copied “${snippetLabel(snippet, 40)}”`);
  } catch (err) {
    showToast(`Couldn't copy: ${err.message}`);
  }
}

async function deleteSnippet(snippet) {
  const removed = await removeSnippet(snippet.id);
  snippets = await loadSnippets();
  if (editingId) closeEditor();
  else renderList();
  if (!removed) return;
  showToast(`Deleted “${snippetLabel(snippet, 40)}”`, async () => {
    await restoreSnippet(removed.snippet, removed.index);
    snippets = await loadSnippets();
    active = removed.index;
    renderList();
  });
}

async function saveFromClipboard() {
  let text = "";
  try {
    text = await navigator.clipboard.readText();
  } catch (err) {
    showToast(`Firefox didn't allow reading the clipboard (${err.message}).`);
    return;
  }
  if (!text.trim()) {
    showToast("There's no text on the clipboard.");
    return;
  }
  openEditor(null, text);
}

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------

function openEditor(snippet, prefill = "") {
  editingId = snippet?.id ?? "new";
  ui.heading.textContent = snippet ? "Edit snippet" : "New snippet";
  ui.title.value = snippet?.title ?? "";
  ui.text.value = snippet?.text ?? prefill;
  ui.remove.hidden = !snippet;
  ui.error.hidden = true;
  ui.listView.hidden = true;
  ui.editor.hidden = false;
  hideToast();
  // With text already filled in, the next thing to do is name it.
  (prefill ? ui.title : ui.text).focus();
}

function closeEditor() {
  editingId = null;
  ui.editor.hidden = true;
  ui.listView.hidden = false;
  renderList();
  ui.search.focus();
}

async function submitEditor(event) {
  event.preventDefault();
  const text = ui.text.value;
  if (!text.trim()) {
    ui.error.textContent = "Type or paste the text you want to save.";
    ui.error.hidden = false;
    ui.text.focus();
    return;
  }
  const isNew = editingId === "new";
  try {
    if (isNew) await addSnippet({ title: ui.title.value, text });
    else await updateSnippet(editingId, { title: ui.title.value, text });
  } catch (err) {
    ui.error.textContent = err.message;
    ui.error.hidden = false;
    return;
  }
  snippets = await loadSnippets();
  const savedId = isNew ? snippets[0]?.id : editingId;
  ui.search.value = "";
  active = Math.max(0, snippets.findIndex((s) => s.id === savedId));
  closeEditor();
  showToast(isNew ? "Snippet saved" : "Changes saved");
}

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------

let toastTimer;
let toastUndo = null;

function showToast(message, undo = null) {
  clearTimeout(toastTimer);
  ui.toastText.textContent = message;
  toastUndo = undo;
  ui.toastUndo.hidden = !undo;
  ui.toast.hidden = false;
  toastTimer = setTimeout(hideToast, undo ? 7000 : 3000);
}

function hideToast() {
  clearTimeout(toastTimer);
  ui.toast.hidden = true;
  toastUndo = null;
}

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

function onListKey(event) {
  // On the manage page, only take over the keys while you're in the snippet list.
  if (!IS_POPUP && !ui.listView.contains(event.target)) return;
  const items = visible();
  const current = items[active];
  const reorderable = !ui.search.value.trim();

  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const step = event.key === "ArrowDown" ? 1 : -1;
    if (event.altKey && current && reorderable) {
      const index = snippets.findIndex((s) => s.id === current.id);
      if (index + step >= 0 && index + step < snippets.length) reorder(current.id, index + step);
    } else {
      highlight(active + step);
    }
  } else if (event.key === "Enter" && current && !event.target.closest("button")) {
    event.preventDefault();
    useSnippet(current);
  } else if (event.key === "F2" && current) {
    event.preventDefault();
    openEditor(current);
  } else if (event.key === "Escape") {
    if (ui.search.value) {
      event.preventDefault();
      ui.search.value = "";
      active = 0;
      renderList();
    } else if (IS_POPUP) {
      window.close();
    }
  }
}

function onEditorKey(event) {
  if (event.key === "Escape") {
    event.preventDefault();
    closeEditor();
  } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    ui.editor.requestSubmit();
  }
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

ui.search.addEventListener("input", () => {
  active = 0;
  renderList();
});
$("new").addEventListener("click", () => openEditor(null));
$("from-clipboard").addEventListener("click", saveFromClipboard);
$("manage").addEventListener("click", () => {
  browser.runtime.openOptionsPage();
  window.close();
});
ui.editor.addEventListener("submit", submitEditor);
$("ed-cancel").addEventListener("click", closeEditor);
ui.remove.addEventListener("click", () => {
  const snippet = snippets.find((s) => s.id === editingId);
  if (snippet) deleteSnippet(snippet);
});
ui.toastUndo.addEventListener("click", () => {
  const undo = toastUndo;
  hideToast();
  undo?.();
});
document.addEventListener("keydown", (event) => (editingId ? onEditorKey(event) : onListKey(event)));
browser.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.snippets) reload();
});

reload()
  .then(() => ui.search.focus())
  .catch((err) => {
    console.error(err);
    ui.empty.hidden = false;
    ui.empty.textContent = `Couldn't load snippets: ${err.message}`;
  });
