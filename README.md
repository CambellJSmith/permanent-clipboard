# Permanent Clipboard

A Firefox extension that keeps text you paste often (signatures, addresses, links, templates, replies) and pastes it for you from the right-click menu or the toolbar.

<p>
  <img src="docs/popup.png" width="340" alt="The toolbar popup: a search box and a list of saved snippets">
  <img src="docs/editor.png" width="340" alt="Editing a snippet: an optional title and the text to paste">
</p>

## Using it

**Paste a snippet**

- **Right-click** in any text field › **Permanent Clipboard** › pick a snippet. It's typed in at the cursor, and Ctrl+Z undoes it.
- Or click the toolbar button, or press **Alt+Shift+V**, type a few letters to find the snippet and press **Enter** (or click it). The popup closes and the text goes into the field you were typing in.
- If you're not in a text field, the snippet is copied to the system clipboard instead, with a notification, so you can paste it anywhere (including other apps) with Ctrl+V.

**Add snippets**

- **+ New** in the popup or on the manage page.
- **Save clipboard** saves whatever text is on your clipboard right now (you get a chance to name it first).
- Select text on any page, right-click › **Save selection as snippet**. Line breaks are kept.
- Right-click a link › **Save link address as snippet**. The link text becomes the title.

**Edit, delete, reorder**

- Hover a snippet and use ✎ to edit or ✕ to delete. Deleting shows an **Undo** button for a few seconds.
- Drag snippets to reorder them, or highlight one and press Alt+↑ / Alt+↓. The right-click menu follows the same order. After 15 snippets, the rest go into a *More snippets* submenu.
- Titles are optional. Without one, the first line of the text is shown.

**Keyboard, in the popup:** type to search, ↑/↓ to move, Enter to paste, F2 to edit, Esc to clear the search or close. In the editor, Ctrl+Enter saves and Esc cancels.

<img src="docs/manage.png" width="680" alt="The manage page, with the same snippet list in a full browser tab">

**Manage page:** right-click › Permanent Clipboard › **Manage snippets…**, or **Manage & backup…** in the popup. There you can also **export** all snippets to a JSON file and **import** them again (on another computer, or after reinstalling). Importing adds to what you have and skips snippets whose text you already have.

To change the shortcut, open `about:addons`, click the gear menu › **Manage Extension Shortcuts**.

## Install

First get the code: clone this repository, or use **Code › Download ZIP** on GitHub and unzip it.

### Try it (temporary, removed when Firefox restarts)

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. Click **Load Temporary Add-on…** and pick `extension/manifest.json`.

Or, with Node.js installed, run `npm start` to open a separate Firefox window with a fresh profile and the extension loaded.

A temporary add-on is removed when Firefox closes, so use **Export** on the manage page first if you want to be sure to keep your snippets.

### Keep it installed

Regular Firefox only installs add-ons permanently if Mozilla has signed them. Signing is free and can be private ("unlisted"):

1. Create API keys at <https://addons.mozilla.org/developers/addon/api/key/>.
2. Run:
   ```bash
   npx web-ext sign --source-dir extension --channel unlisted --api-key "$AMO_JWT_ISSUER" --api-secret "$AMO_JWT_SECRET"
   ```
3. Open the `.xpi` it downloads into `web-ext-artifacts/` with Firefox.

Alternatively, **Firefox Developer Edition**, **Nightly** or **ESR** can install unsigned add-ons: set `xpinstall.signatures.required` to `false` in `about:config`, run `npm run build`, then in `about:addons` use the gear menu › **Install Add-on From File…** and choose the zip it made in `dist/`.

The toolbar button is added to the toolbar automatically. If it's missing, find it in the puzzle-piece (Extensions) menu and pin it. To use the extension in private windows, open `about:addons`, choose Permanent Clipboard and set **Run in Private Windows** to *Allow*.

## Where snippets are stored

In this Firefox profile only (`storage.local`), on your computer. Nothing is sent anywhere. They aren't synced between computers, so use Export/Import to move them. Snippets are stored unencrypted, so don't keep passwords in them.

## Permissions

| Permission | Why |
| --- | --- |
| `menus` | The right-click menu |
| `activeTab`, `scripting` | Type a snippet into the text field you're using, and read a selection you save. Only in the current tab, only when you pick something. |
| `clipboardWrite` | Copy a snippet when there's no text field to paste into |
| `clipboardRead` | The **Save clipboard** button |
| `notifications` | "Copied" and "Saved" confirmations |
| `storage` | Keep your snippets |

## Limitations

- Firefox doesn't let extensions type into some pages: `about:` pages, `addons.mozilla.org`, Reader View and PDFs. There the snippet is copied instead, so press Ctrl+V.
- Text fields inside frames embedded from another site (some comment boxes and payment forms) may not be reachable. When that happens, the snippet is copied instead, so press Ctrl+V.
- Editors that draw their own text, like Google Docs, don't accept typed-in text from extensions. The snippet is copied, so press Ctrl+V.
- A single-line field turns a multi-line snippet into one line, as it would with a normal paste.

## Development

```bash
npm test        # unit tests for lib.js
npm run lint    # Mozilla's add-on linter
npm run build   # zip for installing, in dist/
npm start       # run in a temporary Firefox profile (reloads when you edit files)
```

- `extension/lib.js`: snippet data and storage, shared by everything else
- `extension/background.js`: right-click menu, pasting, copying, notifications
- `extension/ui/ui.js` + `ui.css`: the snippet list and editor, used by both the popup and the manage page
- `extension/ui/manage.js`: export/import and the shortcut hint on the manage page

## License

[MIT](LICENSE)
