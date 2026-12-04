# Firefox Add-ons listing

Everything needed to publish Permanent Clipboard on [addons.mozilla.org](https://addons.mozilla.org) (AMO). The text in the boxes below is ready to paste into the submission form.

## Submitting

1. Sign in at <https://addons.mozilla.org/developers/> with a Mozilla account. The first time, you'll be asked to accept the Firefox Add-on Distribution Agreement.
2. Click **Submit a New Add-on**, then choose **On this site**.
3. Upload the zip: run `npm run build` and pick `dist/permanent-clipboard-<version>.zip`, or download it from the GitHub release.
4. When asked which apps it's compatible with, choose **Firefox** only. Leave Firefox for Android unticked, because Android has no right-click menu for extensions.
5. When asked whether the add-on uses minified, concatenated or machine-generated code, choose **No**. The files in the zip are the source.
6. Fill in the details below, add the three images from `store/screenshots/` with their captions, and submit.

Automated checks run straight away. Once they pass, the add-on is signed and usually listed soon after. Mozilla reviewers may also look at it later.

### Publishing an update

Raise `version` in `extension/manifest.json` (and `package.json`), run `npm run build`, then go to the add-on in the Developer Hub and choose **Upload New Version**. Firefox updates everyone automatically.

The add-on ID `permanent-clipboard@cambelljsmith` must never change, or Firefox will treat it as a different add-on.

## Listing details

**Name**

```
Permanent Clipboard
```

**Add-on URL** (slug)

```
permanent-clipboard
```

**Summary** (250 characters max; this one is 192)

```
Save text you paste often, like signatures, addresses, links and templates, and paste it anywhere from the right-click menu or a quick search popup (Alt+Shift+V). Stored only on your computer.
```

**Description**

```
Permanent Clipboard keeps the text you paste over and over, like email signatures, addresses, meeting links, canned replies and code snippets, and pastes it for you.

PASTE
• Right-click any text field, choose Permanent Clipboard and pick a snippet. It's typed in at your cursor, and Ctrl+Z undoes it.
• Or press Alt+Shift+V (or click the toolbar button), type a few letters to find a snippet and press Enter.
• Not in a text field? The snippet is copied instead, ready to paste anywhere with Ctrl+V, even in other apps.

SAVE
• Click + New and type or paste the text. Titles are optional.
• "Save clipboard" saves whatever you just copied.
• Select text on any page, right-click and choose "Save selection as snippet". Line breaks are kept.
• Right-click a link to save its address.

ORGANIZE
• Search as you type, edit, delete (with undo), and drag to reorder. The right-click menu follows your order.
• Export all your snippets to a file and import them on another computer.

PRIVATE
• Snippets are stored only in your Firefox profile. Nothing is collected or sent anywhere. No accounts, ads or tracking.
• Snippets aren't encrypted, so don't use them for passwords.
• Open source (MIT): https://github.com/CambellJSmith/permanent-clipboard

To change the keyboard shortcut, open about:addons, click the gear menu and choose Manage Extension Shortcuts.
```

**Categories:** Other. There's no Productivity category. If the form lets you pick a second one, Social & Communication fits signatures and canned replies.

**Tags** (if the form offers a list): productivity.

**Support website**

```
https://github.com/CambellJSmith/permanent-clipboard/issues
```

**Homepage**

```
https://github.com/CambellJSmith/permanent-clipboard
```

**Support email:** optional. Leave it blank to keep your email off the listing; people can use GitHub issues instead.

**License:** MIT License.

**Privacy policy:** not needed. The add-on collects no data, and its manifest declares `data_collection_permissions: none`.

## Screenshots

Upload in this order, with these captions:

| File | Caption |
| --- | --- |
| `screenshots/1-paste-anywhere.png` | Press Alt+Shift+V, find a snippet and press Enter. It's typed right where your cursor is. |
| `screenshots/2-save-snippets.png` | Add and edit snippets. Titles are optional. |
| `screenshots/3-manage.png` | The manage page: search, reorder and back up your snippets. |

The add-on's icon is taken from the uploaded zip.

## Notes to Reviewer

```
Plain JavaScript, no build step, no minified or remote code. The files in the zip are the source, also at https://github.com/CambellJSmith/permanent-clipboard

The add-on stores text snippets in storage.local and pastes them on request. It makes no network requests and collects no data.

Permissions:
- menus: lists the saved snippets in the right-click menu.
- activeTab + scripting: only after the user picks a snippet (menu or toolbar popup), a small self-contained function is injected into the current tab to type the text into the focused field with document.execCommand("insertText"). "Save selection as snippet" uses the same route to read the selection with its line breaks. No host permissions are requested.
- clipboardWrite: copies a snippet when no text field is focused.
- clipboardRead: used only by the "Save clipboard" button in the popup and manage page (navigator.clipboard.readText on click).
- notifications: short "Copied" / "Saved" confirmations.
- storage: keeps the snippets.

The one innerHTML assignment (ui/ui.js) is a static template literal for the page skeleton. All user text is set with textContent.

To test: click the toolbar button, click + New, save some text. Then click into any text field on a web page, press Alt+Shift+V and press Enter, or right-click the field and pick the snippet from the Permanent Clipboard submenu.
```

## After it's approved

Add the store link to the top of the README's Install section:

```markdown
**[Get Permanent Clipboard from Firefox Add-ons](https://addons.mozilla.org/firefox/addon/permanent-clipboard/)**
```

Use the slug the listing actually got if it differs.
