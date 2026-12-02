# Focus Bars

A Chrome extension that gives each window its own **focus**: a named set of bookmarks. Chrome's bookmark bar shows the focus of whichever window you're in.

## Install (unpacked)
1. Go to `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension/` folder.
3. Whatever is on your bookmark bar right now becomes the **General** focus. Nothing is moved.

## Use
- **Choose a focus** from the toolbar icon or from the **⇄** folder at the start of the bar. You can make a new focus from the toolbar icon.
- **Edit a focus** by editing the bar as usual while you're in a window using that focus.
- **Add a bookmark to the current focus** the usual way (⌘D on Mac, Ctrl+D on Windows/Linux, or the ☆ star). The save dialog suggests the focus that's on the bar, and the bookmark goes onto the bar. Choosing **Bookmarks bar** does the same.
- **Add a bookmark to another focus without switching:** in the save dialog's folder list, choose that focus's name. It appears when you switch to that focus.
- **Saved it to ⇄ or straight into Focus Bars by mistake?** It moves to the end of the bar.
- **Signed in to Chrome?** The save dialog offers the Bookmarks bar in your Google Account and the one saved only on this device. Choose the account one: bookmarks saved only on this device stay on the bar in every focus.
- **Where bookmarks live.** Each focus's bookmarks are kept in **Other bookmarks → Focus Bars → <name>** while that focus isn't on the bar.
- **Turn off the ⇄ folder** from the toolbar menu. (Deleting the folder by hand also turns it off, but deletes what's in it.)
- **Keyboard shortcuts** (change them at `chrome://extensions/shortcuts`):
  - next focus: ⌃⇧→ on Mac, Alt+Shift+→ on Windows/Linux;
  - previous focus: ⌃⇧← on Mac, Alt+Shift+← on Windows/Linux;
  - open the menu: ⌥⇧F on Mac, Alt+Shift+F on Windows/Linux.

## Good to know
- **There is one bookmark bar in Chrome.** Switching the focus changes what every window's bar shows. Each window still remembers its own focus.
- **Chrome Sync.** With bookmark sync on, every switch is synced to your other devices. Use Focus Bars on one device, or turn off bookmark sync there.
- **One copy per Google Account.** Chrome profiles and computers signed in to the same Google Account can share one set of bookmarks. Install Focus Bars in only one of them: two copies moving the same bookmarks mix up your focuses.
- **Signed in with bookmarks saved to your Google Account?** Chrome then keeps two sets of bookmarks and shows both bars as one: your account bookmarks first, then those saved only on this device. Focus Bars switches the account part. Bookmarks saved only on this device stay on the bar in every focus; the toolbar menu tells you how many, and you can move them to your account in the Bookmark Manager. If you switch account bookmarks on or off, Focus Bars starts fresh in the set Chrome now shows and leaves the other set as it was.
- **Uninstalling:**
  - The bar keeps whichever focus was last on it.
  - Every other focus stays in **Other bookmarks → Focus Bars** as an ordinary folder.
  - Untick **Show focus menu on bookmark bar** first. That removes the **⇄** folder and moves any bookmarks you put in it to the bar.
  - If you've already uninstalled, the **⇄** folder stays with links that no longer work. Move out anything of yours, then delete it.

## Develop
`npm test` runs the unit tests (Node's built-in runner, no dependencies) against an in-memory fake of `chrome.*`. Design documents and plans are in `docs/`.
