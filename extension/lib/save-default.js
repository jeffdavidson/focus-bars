import { readState } from './store.js';
import { getExisting } from './roots.js';

export const TOUCH_PATH = 'touch.html';

/** Whether a bookmark is Focus Bars' temporary one (any extension origin). */
export const isTouchLink = (url) =>
  typeof url === 'string' && url.startsWith('chrome-extension://') && url.endsWith(`/${TOUCH_PATH}`);

/**
 * Chrome's ⌘D saves into the most recently changed ordinary folder (adding or
 * moving a bookmark in counts; removing, renaming and the bars don't). Focus
 * Bars' own work changes its folders — a swap fills the old focus's folder, the
 * ⇄ menu gains links — which would make ⌘D save out of sight. So when any of
 * Focus Bars' folders is newer than the active focus's, add and remove a
 * temporary bookmark there: ⌘D then defaults to the focus on the bar, and
 * drainActiveFolder moves what's saved there onto the bar. The user's own
 * folders are never compared, so Chrome's default after a save to one stays.
 * Call only inside the controller's lock, after everything else that step does.
 * @returns {Promise<boolean>} whether the temporary bookmark was needed
 */
export async function keepActiveNewest(api) {
  const state = await readState(api.storage.local);
  if (!state || state.journal || state.needsRecovery) return false;
  const ids = [...new Set([state.rootId, state.switcherId, ...state.focusIds].filter(Boolean))];
  const nodes = await getExisting(api.bookmarks, ids);
  const active = nodes.find((n) => n.id === state.activeId);
  if (!active) return false;
  const date = (n) => n.dateGroupModified ?? 0;
  if (nodes.every((n) => n.id === active.id || date(n) < date(active))) return false;
  const temp = await api.bookmarks.create({ parentId: active.id, title: 'Focus Bars', url: api.runtime.getURL(TOUCH_PATH) });
  await api.bookmarks.remove(temp.id);
  return true;
}
