"use strict";

/* Extra parts of the manage page: backup files and the keyboard shortcut hint. */

/* global loadSnippets, replaceAllSnippets, exportJson, parseImport, mergeSnippets, showToast */

document.getElementById("export").addEventListener("click", async () => {
  const list = await loadSnippets();
  if (!list.length) {
    showToast("There are no snippets to export yet.");
    return;
  }
  const blob = new Blob([exportJson(list)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `snippets-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  showToast(`Exported ${list.length} ${list.length === 1 ? "snippet" : "snippets"}`);
});

const fileInput = document.getElementById("import-file");
document.getElementById("import").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", async () => {
  const [file] = fileInput.files;
  fileInput.value = "";
  if (!file) return;
  try {
    const incoming = parseImport(await file.text());
    const { list, added, skipped } = mergeSnippets(await loadSnippets(), incoming);
    await replaceAllSnippets(list);
    const parts = [`Imported ${added} ${added === 1 ? "snippet" : "snippets"}`];
    if (skipped) parts.push(`skipped ${skipped} you already had`);
    showToast(parts.join(", "));
  } catch (err) {
    showToast(err.message);
  }
});

// Show the real shortcut, in case it was changed in about:addons.
browser.commands.getAll().then((commands) => {
  const shortcut = commands.find((c) => c.name === "_execute_action")?.shortcut;
  const kbd = document.getElementById("shortcut");
  if (shortcut) kbd.textContent = shortcut;
  else kbd.replaceWith("a shortcut you set in about:addons");
});
