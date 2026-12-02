# Bar switcher: pick a focus from the bookmark bar

*Short design, 2026-11-25. This adds to `2026-11-25-focus-bars-design.md`.*

## Intent
The user wants to change a window's focus from the bookmark bar itself, not only from the toolbar icon. Extensions can't add controls to the bar. A bookmark **folder** on the bar already opens as a native drop-down, though, so the extension keeps one special folder there as the switcher.

## Approaches
1. **A switcher folder on the bar (chosen).** It's visible and right where the user looks. Picking an entry briefly hops the current tab to an extension page and straight back. The user tried this in a throwaway test (`spike-bar-folder` branch) and found the hop acceptable.
2. **A keyboard shortcut.** No hop and no extra bookmark, but nothing visible on the bar. Not chosen, though it could be added later.
3. **The toolbar popup only (today).** Kept, and it works exactly as before.

## Design
- **The folder.** It always sits first on the bar. Its title is `⇄ <focus name>`, the focus currently on the bar. It holds one entry per focus, in the same order as the popup, with `✓` before the current one. Each entry is a link to the extension's own page, `switch.html?focus=<focusId>`.
- **Picking an entry.** The switch page finds its own window through `chrome.tabs.getCurrent()` and sends the background `{type:'assign', windowId, focusId}`, the same message the popup sends, so the bar swaps right away. It waits for the reply, then calls `history.back()`. If the entry was opened in a new tab, it closes that tab instead.
- **Swaps never move it.** Swapping and journal recovery skip the switcher folder, so it stays first on the bar and never ends up in a focus folder.
- **It stays current.** The folder is rebuilt after every swap, and after any create, rename or delete. *(My call: the extension rebuilds its contents rather than editing them in place. That's simpler, and the folder is small.)*
- **It can be turned off.** The popup gets a checkbox, "Show focus menu on bookmark bar", which is on by default. If the user deletes the folder in the bookmark manager, that counts as turning it off. Nothing recreates it until they tick the box again. *(My call.)*
- **Install, reinstall and uninstall.** On start-up, any folder first on the bar whose title starts with `⇄ ` and holds only `switch.html` links is treated as the switcher, never as the user's bookmarks, and is rebuilt. After an uninstall the folder stays on the bar with links that no longer work, and the user deletes it by hand. This is noted in the README / popup help.

## Not doing
- A keyboard shortcut. That's a separate small addition if wanted later.
- Opening the switcher's page without the hop, which Chrome doesn't allow from a bookmark click.

## Testing
- **Unit tests against the fake:**
  - swaps and journal recovery leave the switcher first on the bar and out of every focus folder;
  - the switcher is rebuilt with the right title and entries after a swap, create, rename and delete;
  - deleting the switcher turns the setting off and it isn't recreated;
  - turning the setting back on recreates it;
  - start-up recognises an existing switcher.
- **A hands-on check in the throwaway profile:** pick focuses from the bar in two windows, and confirm the folder never appears inside **Focus Bars**.

## Hands-on check (2026-11-25): passed
The user ran the check in a throwaway profile:
1. After a reinstall, the extension picked the right active focus (Dev) and created **⇄ Dev**.
2. Picking a focus from the folder switched the bar, the label, the ✓ and the badge.
3. With two windows and rapid switching, the folder stayed first and never appeared inside a focus folder.
4. Unticking the popup checkbox removed the folder, and ticking it brought the folder back.
5. Deleting the folder in the bookmark manager, then waiting for the worker to sleep: the folder stayed gone and the checkbox showed as unticked.

## Turning the menu off keeps the user's bookmarks (2026-11-29, version 1.0.2)

Up to 1.0.1, unticking "Show focus menu on bookmark bar" deleted the ⇄ folder with everything in it, including bookmarks the user had filed there. Now the menu's own links are deleted, anything else moves to the bar in the folder's place (so it joins the focus on the bar), and the folder is deleted only once it is empty. The extension no longer calls `removeTree` at all. An interrupted removal is finished on the next start.

## ⌘D defaults to the focus on the bar (2026-12-01, version 1.0.2)

Chrome's save dialog (⌘D) saves into the most recently changed ordinary folder: adding or moving a bookmark into a folder counts, while removing, renaming and the bars themselves don't. A swap fills the old focus's folder and the ⇄ menu gains links, so ⌘D used to suggest the old focus or ⇄, and saves disappeared from the bar. The user confirmed the rule in real Chrome: after a bookmark was moved into General, ⌘D defaulted to General; reordering the bar did not make the bar the default.

Now, at the end of every locked step, if any Focus Bars folder (the Focus Bars folder, ⇄ or another focus) is newer than the active focus's folder, Focus Bars adds and removes a temporary bookmark (`touch.html`) there. ⌘D then suggests the focus on the bar, and the existing rule moves what's saved there onto the bar. The user's own folders are never compared, so Chrome's default after a save into one of them is left alone. A temporary bookmark left by a crash is deleted, never moved.

Saves into ⇄ (anything but its links) and bookmarks saved straight into the Focus Bars folder also move to the end of the bar. Folders in the Focus Bars folder stay put.
