import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from './helpers.js';
import { createFakeChrome } from './fake-chrome.js';
import { createController } from '../extension/lib/controller.js';
import { readState, writeState } from '../extension/lib/store.js';
import { isTouchLink } from '../extension/lib/save-default.js';

// Chrome's ⌘D saves into the newest ordinary folder, and the bars never count.
// Focus Bars keeps that folder the active focus's, whose saves it moves onto the bar.

const timers = { now: () => 1, uuid: () => 'k', setTimer: () => 0, clearTimer: () => {} };

async function setup({ menu = true } = {}) {
  const s = await seeded({ windows: [{ id: 1, focused: true, tabs: ['https://g/1'] }] });
  if (!menu) {
    const st = await readState(s.api.storage.local);
    st.showSwitcher = false;
    await writeState(s.api.storage.local, st);
  }
  const ctl = createController(s.api, timers);
  await ctl.boot();
  await ctl.restoreWindows();
  return { ...s, ctl };
}

const switchTo = (ctl, focusId) => ctl.handleMessage({ type: 'assign', windowId: 1, focusId });
const touches = (api) => api._events.filter((e) => e.name === 'onCreated' && isTouchLink(e.args[1].url)).length;

/** ⌘D: Chrome saves into its default folder, then tells the extension. */
async function cmdD(api, ctl, title) {
  const node = await api.bookmarks.create({ parentId: api._defaultFolder(), title, url: `https://${title}/` });
  await ctl.onBookmarkCreated(node.id, node);
  return node.id;
}

test('fake: adding or moving in bumps a folder; removing, renaming and staying put do not', async () => {
  const api = createFakeChrome({ other: [{ title: 'A', children: [] }, { title: 'B', children: [] }] });
  const [a, b] = [api._id('A'), api._id('B')];
  const x = await api.bookmarks.create({ parentId: a, title: 'x', url: 'https://x/' });
  assert.equal(api._defaultFolder(), a);
  await api.bookmarks.move(x.id, { parentId: b });
  assert.equal(api._defaultFolder(), b, 'the new parent is bumped');
  await api.bookmarks.create({ parentId: a, title: 'y', url: 'https://y/' });
  assert.equal(api._defaultFolder(), a);
  await api.bookmarks.remove(x.id);
  await api.bookmarks.update(b, { title: 'B2' });
  assert.equal(api._defaultFolder(), a, 'remove and rename leave dates alone');
  await api.bookmarks.move(api._id('y'), { parentId: a, index: 0 });
  assert.equal(api._defaultFolder(), a);
  await api.bookmarks.create({ parentId: '1', title: 'bar', url: 'https://bar/' });
  assert.equal(api._defaultFolder(), a, 'the bar is never the default');
});

test('after install the default is the active focus, with the menu on', async () => {
  const { api, generalId } = await setup();
  assert.equal(api._defaultFolder(), generalId);
});

test('after every switch the default is the focus now on the bar', async () => {
  const { api, ctl, generalId, devId } = await setup();
  await switchTo(ctl, devId);
  assert.equal(api._defaultFolder(), devId);
  await switchTo(ctl, generalId);
  assert.equal(api._defaultFolder(), generalId);
});

test('one switch adds and removes exactly one temporary bookmark, and it leaves nothing behind', async () => {
  const { api, ctl, devId, rootId } = await setup();
  const before = touches(api);
  await switchTo(ctl, devId);
  assert.equal(touches(api) - before, 1);
  const all = JSON.stringify(await api.bookmarks.getTree());
  assert.ok(!all.includes('touch.html'), 'no temporary bookmark left anywhere');
  assert.deepEqual(api._titles(devId), []);
  assert.deepEqual(api._titles(rootId), ['General', 'Dev']);
});

test('no temporary bookmark when the active focus is already the default', async () => {
  const { api, ctl } = await setup();
  const before = touches(api);
  await ctl.boot();
  await ctl.handleMessage({ type: 'setShowSwitcher', value: true });
  assert.equal(touches(api), before);
});

test('⌘D saves land on the bar, twice in a row', async () => {
  const { api, ctl, devId } = await setup({ menu: false });
  await switchTo(ctl, devId);
  await cmdD(api, ctl, 'p1');
  await cmdD(api, ctl, 'p2');
  assert.deepEqual(api._titles('1'), ['x', 'y', 'p1', 'p2']);
  assert.equal(api._defaultFolder(), devId);
});

test('a save into ⇄ moves to the end of the bar, and the default goes back to the focus', async () => {
  const { api, ctl, generalId } = await setup();
  const menu = (await readState(api.storage.local)).switcherId;
  const node = await api.bookmarks.create({ parentId: menu, title: 'saved', url: 'https://saved/' });
  await ctl.onBookmarkCreated(node.id, node);
  assert.deepEqual(api._titles('1').slice(1), ['a', 'b', 'c', 'saved']);
  assert.ok(api._titles(menu).every((t) => t !== 'saved'));
  assert.equal(api._defaultFolder(), generalId);
});

test('a bookmark dragged into ⇄ moves to the bar too', async () => {
  const { api, ctl } = await setup();
  const menu = (await readState(api.storage.local)).switcherId;
  await api.bookmarks.move(api._id('b'), { parentId: menu });
  await ctl.onBookmarkEvent('moved', api._id('b'), { parentId: menu });
  assert.deepEqual(api._titles('1').slice(1), ['a', 'c', 'b']);
});

test('a bookmark saved straight into Focus Bars moves to the bar; its folders stay', async () => {
  const { api, ctl, rootId, generalId } = await setup({ menu: false });
  await api.bookmarks.create({ parentId: rootId, title: 'Removed – Old' });
  await api.bookmarks.create({ parentId: rootId, title: 'My folder' });
  const node = await api.bookmarks.create({ parentId: rootId, title: 'saved', url: 'https://saved/' });
  await ctl.onBookmarkCreated(node.id, node);
  assert.deepEqual(api._titles('1'), ['a', 'b', 'c', 'saved']);
  assert.deepEqual(api._titles(rootId), ['General', 'Dev', 'Removed – Old', 'My folder']);
  assert.equal(api._defaultFolder(), generalId);
});

test('a save into another focus stays there, and the next ⌘D defaults to the bar focus again', async () => {
  const { api, ctl, generalId, devId } = await setup({ menu: false });
  const node = await api.bookmarks.create({ parentId: devId, title: 'later', url: 'https://later/' });
  await ctl.onBookmarkCreated(node.id, node);
  assert.deepEqual(api._titles(devId), ['x', 'y', 'later']);
  assert.equal(api._defaultFolder(), generalId);
});

test("a save into the user's own folder keeps Chrome's own default", async () => {
  const { api, ctl } = await setup({ menu: false });
  const mine = await api.bookmarks.create({ parentId: '2', title: 'Sailing' });
  const node = await api.bookmarks.create({ parentId: mine.id, title: 'boat', url: 'https://boat/' });
  await ctl.onBookmarkCreated(node.id, node);
  assert.equal(api._defaultFolder(), mine.id);
});

test('a temporary bookmark left by a crash is deleted, never moved to the bar', async () => {
  const { api, ctl, generalId } = await setup({ menu: false });
  await api.bookmarks.create({ parentId: generalId, title: 'Focus Bars', url: api.runtime.getURL('touch.html') });
  await ctl.boot();
  assert.deepEqual(api._titles('1'), ['a', 'b', 'c']);
  assert.deepEqual(api._titles(generalId), []);
});

test('creating a focus makes it the default once it is on the bar', async () => {
  const { api, ctl } = await setup();
  const { id } = await ctl.handleMessage({ type: 'create', windowId: 1, name: 'Music' });
  assert.equal(api._defaultFolder(), id);
});

test("the temporary bookmark's own events start nothing more", async () => {
  const { api, ctl, devId } = await setup();
  const from = api._events.length;
  await switchTo(ctl, devId);
  const before = touches(api);
  for (const e of api._events.slice(from)) {
    if (e.name === 'onCreated') await ctl.onBookmarkCreated(...e.args);
    if (e.name === 'onRemoved') await ctl.onBookmarkEvent('removed', ...e.args);
    if (e.name === 'onMoved') await ctl.onBookmarkEvent('moved', ...e.args);
  }
  assert.equal(touches(api), before);
});

test("another copy's temporary bookmark (through sync) doesn't make this copy add one", async () => {
  const { api, ctl, devId } = await setup({ menu: false });
  const before = touches(api);
  const theirs = await api.bookmarks.create({ parentId: devId, title: 'Focus Bars', url: 'chrome-extension://other/touch.html' });
  await api.bookmarks.remove(theirs.id);
  const created = api._events.findLast((e) => e.name === 'onCreated');
  const removed = api._events.findLast((e) => e.name === 'onRemoved');
  await ctl.onBookmarkCreated(...created.args);
  await ctl.onBookmarkEvent('removed', ...removed.args);
  assert.equal(touches(api), before + 1, 'only the other copy\'s one');
});
