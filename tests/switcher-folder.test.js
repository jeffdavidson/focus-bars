import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from './helpers.js';
import { syncSwitcher, isSwitchLink } from '../extension/lib/switcher-folder.js';
import { readState, writeState } from '../extension/lib/store.js';
import { swapBar } from '../extension/lib/swap.js';
import { createFocus, deleteFocus } from '../extension/lib/focuses.js';

async function patch(api, fields) {
  const st = await readState(api.storage.local);
  Object.assign(st, fields);
  await writeState(api.storage.local, st);
}

async function entries(api, folderId) {
  const kids = await api.bookmarks.getChildren(folderId);
  return kids.map((k) => [k.title, k.url]);
}

const link = (id) => `chrome-extension://fakeid/switch.html?focus=${id}`;

test('creates folder first with entries and check mark', async () => {
  const { api, generalId, devId } = await seeded();
  await patch(api, { showSwitcher: true, switcherId: null });
  const state = await syncSwitcher(api);
  assert.ok(state.switcherId);
  assert.deepEqual(api._titles('1'), ['⇄ General', 'a', 'b', 'c']);
  assert.deepEqual(await entries(api, state.switcherId), [['✓ General', link(generalId)], ['    Dev', link(devId)]]);
  assert.equal((await readState(api.storage.local)).switcherId, state.switcherId);
});

test('missing showSwitcher counts as on', async () => {
  const { api } = await seeded();
  const state = await syncSwitcher(api);
  assert.ok(state.switcherId);
  assert.equal(api._titles('1')[0], '⇄ General');
});

test('updates title and check after a swap', async () => {
  const { api, generalId, devId } = await seeded();
  const { switcherId } = await syncSwitcher(api);
  await swapBar(api, devId);
  const state = await syncSwitcher(api);
  assert.equal(state.switcherId, switcherId, 'same folder, updated in place');
  assert.deepEqual(api._titles('1'), ['⇄ Dev', 'x', 'y']);
  assert.deepEqual(await entries(api, switcherId), [['    General', link(generalId)], ['✓ Dev', link(devId)]]);
});

test('adds and removes entries as focuses change', async () => {
  const { api, generalId, devId } = await seeded();
  const { switcherId } = await syncSwitcher(api);
  const music = await createFocus(api, 'Music', { copyCurrent: false });
  await syncSwitcher(api);
  assert.deepEqual((await entries(api, switcherId)).map((e) => e[0]), ['✓ General', '    Dev', '    Music']);
  await deleteFocus(api, devId, async () => {});
  await syncSwitcher(api);
  assert.deepEqual(await entries(api, switcherId), [['✓ General', link(generalId)], ['    Music', link(music)]]);
});

test('keeps user items dropped into the folder', async () => {
  const { api } = await seeded();
  const { switcherId } = await syncSwitcher(api);
  await api.bookmarks.create({ parentId: switcherId, title: 'mine', url: 'https://mine/' });
  await syncSwitcher(api);
  assert.ok(api._titles(switcherId).includes('mine'));
});

test('moves the folder back to index 0', async () => {
  const { api } = await seeded();
  const { switcherId } = await syncSwitcher(api);
  await api.bookmarks.move(switcherId, { parentId: '1', index: 3 });
  assert.notEqual(api._titles('1')[0], '⇄ General');
  await syncSwitcher(api);
  assert.equal(api._titles('1')[0], '⇄ General');
});

test('a tracked folder that vanished counts as turned off', async () => {
  const { api } = await seeded();
  const { switcherId } = await syncSwitcher(api);
  await api.bookmarks.removeTree(switcherId);
  const state = await syncSwitcher(api);
  assert.equal(state.showSwitcher, false);
  assert.equal(state.switcherId, null);
  assert.deepEqual(api._titles('1'), ['a', 'b', 'c']);
});

test('a tracked folder moved off the bar is left there and turned off', async () => {
  const { api } = await seeded();
  const { switcherId } = await syncSwitcher(api);
  await api.bookmarks.move(switcherId, { parentId: '2' });
  const state = await syncSwitcher(api);
  assert.equal(state.showSwitcher, false);
  assert.equal(state.switcherId, null);
  assert.ok(api._titles('2').includes('⇄ General'), 'not pulled back');
  assert.deepEqual(api._titles('1'), ['a', 'b', 'c']);
});

test('adopts an untracked switcher instead of creating a second', async () => {
  const { api } = await seeded();
  const { switcherId } = await syncSwitcher(api);
  await patch(api, { switcherId: null }); // crash between create and save
  const state = await syncSwitcher(api);
  assert.equal(state.switcherId, switcherId);
  assert.deepEqual(api._titles('1').filter((t) => t.startsWith('⇄')), ['⇄ General']);
});

test('showSwitcher false removes the folder', async () => {
  const { api } = await seeded();
  const { switcherId } = await syncSwitcher(api);
  await patch(api, { showSwitcher: false });
  const state = await syncSwitcher(api);
  assert.equal(state.switcherId, null);
  assert.equal(api._exists(switcherId), false);
  assert.deepEqual(api._titles('1'), ['a', 'b', 'c']);
});

test('does nothing while recovery is needed', async () => {
  const { api } = await seeded();
  await patch(api, { needsRecovery: true });
  await syncSwitcher(api);
  assert.deepEqual(api._titles('1'), ['a', 'b', 'c']);
});

test('isSwitchLink matches any extension origin', () => {
  assert.equal(isSwitchLink('chrome-extension://abc/switch.html?focus=12'), true);
  assert.equal(isSwitchLink('https://example.com/'), false);
  assert.equal(isSwitchLink(undefined), false);
});

test('a focus folder that vanished before its event is skipped, not fatal', async () => {
  const { api, generalId, devId } = await seeded();
  const { switcherId } = await syncSwitcher(api);
  await api.bookmarks.removeTree(devId);
  await syncSwitcher(api);
  assert.deepEqual(await entries(api, switcherId), [['✓ General', link(generalId)]]);
});

/** A menu on the bar that also holds the user's own bookmark and folder. */
async function menuWithUserItems() {
  const s = await seeded();
  await patch(s.api, { showSwitcher: true, switcherId: null });
  const { switcherId } = await syncSwitcher(s.api);
  const mine = await s.api.bookmarks.create({ parentId: switcherId, title: 'mine', url: 'https://mine/' });
  const folder = await s.api.bookmarks.create({ parentId: switcherId, title: 'My folder' });
  const inner = await s.api.bookmarks.create({ parentId: folder.id, title: 'inner', url: 'https://inner/' });
  return { ...s, switcherId, mine, folder, inner };
}

test('turning the menu off keeps bookmarks the user put in it, in order, at the start of the bar', async () => {
  const { api, switcherId, mine, folder, inner } = await menuWithUserItems();
  await patch(api, { showSwitcher: false });
  const state = await syncSwitcher(api);
  assert.deepEqual(api._titles('1'), ['mine', 'My folder', 'a', 'b', 'c']);
  assert.ok(api._exists(mine.id), 'the same bookmark, moved rather than copied');
  assert.deepEqual(api._titles(folder.id), ['inner']);
  assert.ok(api._exists(inner.id));
  assert.ok(!api._exists(switcherId));
  assert.equal(state.switcherId, null);
});

test('turning the menu off is finished after a crash part-way, losing nothing', async () => {
  const { api, switcherId } = await menuWithUserItems();
  await patch(api, { showSwitcher: false });
  api._failAfterMoves(1);
  await assert.rejects(syncSwitcher(api));
  const state = await syncSwitcher(api);
  assert.deepEqual([...api._titles('1')].sort(), ['My folder', 'a', 'b', 'c', 'mine'].sort());
  assert.ok(!api._exists(switcherId));
  assert.equal(state.switcherId, null);
});

test('a bookmark added while the menu is being removed is never deleted with it', async () => {
  const { api, switcherId } = await menuWithUserItems();
  await patch(api, { showSwitcher: false });
  let late = null;
  api.bookmarks.onRemoved.addListener((id, info) => {
    if (late || info.parentId !== switcherId) return;
    late = 'pending';
    api.bookmarks.create({ parentId: switcherId, title: 'late', url: 'https://late/' });
  });
  await syncSwitcher(api).catch(() => {}); // may stop; the next run finishes the job
  await syncSwitcher(api);
  assert.ok(late, 'the test added a bookmark part-way');
  assert.ok(api._id('late'), 'the late bookmark survives');
  assert.ok(!api._exists(switcherId));
});

test('turning the menu off and on again leaves exactly one menu', async () => {
  const { api } = await menuWithUserItems();
  await patch(api, { showSwitcher: false });
  await syncSwitcher(api);
  await patch(api, { showSwitcher: true });
  await syncSwitcher(api);
  assert.deepEqual(api._titles('1'), ['⇄ General', 'mine', 'My folder', 'a', 'b', 'c']);
});
