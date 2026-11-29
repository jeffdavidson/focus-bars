import { readState, writeState } from './store.js';
import { getExisting } from './roots.js';

export const SWITCHER_PREFIX = '⇄ ';
export const SWITCH_MARK = '/switch.html?focus=';

/** Whether a bookmark URL is one of the switcher's own entries (any extension origin). */
export const isSwitchLink = (url) => typeof url === 'string' && url.startsWith('chrome-extension://') && url.includes(SWITCH_MARK);

async function getOrNull(bookmarks, id) {
  if (!id) return null;
  try {
    return (await bookmarks.get(id))[0];
  } catch {
    return null;
  }
}

/**
 * A switcher folder nobody is tracking — left by an earlier install, or by a
 * crash between creating it and saving its id: first on the bar, a "⇄ " title,
 * and at least one switch link (the user may have dropped their own items in).
 * @returns {Promise<string|null>}
 */
export async function findStaleSwitcher(bookmarks, barId) {
  const [first] = await bookmarks.getChildren(barId);
  if (!first || first.url !== undefined || !first.title.startsWith(SWITCHER_PREFIX)) return null;
  const kids = await bookmarks.getChildren(first.id);
  return kids.some((k) => isSwitchLink(k.url)) ? first.id : null;
}

/**
 * Keep the "⇄ <focus>" folder first on the bookmark bar, with one entry per
 * focus. Decides from the bookmark tree as it is now, never from the order
 * events arrived in (a sleeping service worker sees them late):
 * - the tracked folder is gone, or no longer on the bar → the user removed it:
 *   turn the setting off and leave whatever they did alone;
 * - nothing tracked and the setting is on → adopt a leftover switcher, else create one.
 * Reconciled in place: the folder keeps its id, entries are updated, added or
 * removed, and anything else the user dropped in is left alone.
 * @returns {Promise<import('./store.js').State>}
 */
export async function syncSwitcher(api) {
  const { bookmarks, storage } = api;
  const state = await readState(storage.local);
  if (!state || state.needsRecovery) return state;

  let folder = await getOrNull(bookmarks, state.switcherId);

  if (state.switcherId && (!folder || folder.parentId !== state.barId)) {
    state.switcherId = null;
    state.showSwitcher = false;
    await writeState(storage.local, state);
    return state;
  }

  if (state.showSwitcher === false) {
    if (folder) {
      // Remove first, then forget it: a crash in between leaves a tracked id
      // with no folder, which the next sync reads as "off" — the right answer.
      await removeMenu(bookmarks, folder);
      state.switcherId = null;
      await writeState(storage.local, state);
    }
    return state;
  }

  // A focus folder deleted moments ago is skipped until its onRemoved is handled.
  const names = new Map((await getExisting(bookmarks, state.focusIds)).map((n) => [n.id, n.title]));
  const focusIds = state.focusIds.filter((id) => names.has(id));
  const title = SWITCHER_PREFIX + (names.get(state.activeId) ?? '');

  if (!folder) {
    const staleId = await findStaleSwitcher(bookmarks, state.barId);
    folder = staleId
      ? (await bookmarks.get(staleId))[0]
      : await bookmarks.create({ parentId: state.barId, index: 0, title });
    state.switcherId = folder.id;
    await writeState(storage.local, state);
  }
  if (folder.index !== 0) await bookmarks.move(folder.id, { parentId: state.barId, index: 0 });
  if (folder.title !== title) await bookmarks.update(folder.id, { title });

  const links = (await bookmarks.getChildren(folder.id)).filter((n) => isSwitchLink(n.url));
  for (const [i, id] of focusIds.entries()) {
    const want = {
      title: (id === state.activeId ? '✓ ' : '    ') + (names.get(id) ?? ''),
      url: api.runtime.getURL(`switch.html?focus=${encodeURIComponent(id)}`),
    };
    const have = links[i];
    if (!have) await bookmarks.create({ parentId: folder.id, ...want });
    else if (have.title !== want.title || have.url !== want.url) await bookmarks.update(have.id, want);
  }
  for (const extra of links.slice(focusIds.length)) await bookmarks.remove(extra.id);

  await writeState(storage.local, state);
  return state;
}

/**
 * Take the menu off the bar. Anything the user filed in it moves to the bar, in
 * the folder's place; only our own links and the then-empty folder are deleted
 * (`remove`, never `removeTree`, so a bookmark added meanwhile can't go with it).
 * Safe to run again after a crash part-way.
 */
async function removeMenu(bookmarks, folder) {
  for (const k of await bookmarks.getChildren(folder.id)) {
    if (isSwitchLink(k.url)) await bookmarks.remove(k.id);
  }
  let index = folder.index + 1;
  for (const k of await bookmarks.getChildren(folder.id)) {
    await bookmarks.move(k.id, { parentId: folder.parentId, index });
    index += 1;
  }
  await bookmarks.remove(folder.id);
}

/**
 * Chrome shows the account bar and the device-only bar as one strip. Count the
 * user's items on bars other than `barId` (they stay on in every focus), not
 * counting Focus Bars' own leftover ⇄ folders. Folders count as one item.
 */
export async function countOtherBarItems(bookmarks, barId) {
  const [root] = await bookmarks.getTree();
  let count = 0;
  for (const bar of root.children ?? []) {
    if (bar.folderType !== 'bookmarks-bar' || bar.id === barId) continue;
    for (const n of bar.children ?? []) {
      const ours = n.url === undefined && n.title.startsWith(SWITCHER_PREFIX) && (n.children ?? []).some((k) => isSwitchLink(k.url));
      if (!ours) count += 1;
    }
  }
  return count;
}
