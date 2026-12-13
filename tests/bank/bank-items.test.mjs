// ace-bank-items: private-bank items by id for the portal, behind a shared server key.
// Runs on a small fixture bank (no private item is needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handleItems, itemsFor, keyCheck, MAX_IDS, KEY_HEADER } from '../../netlify/functions/ace-bank-items.mjs';

const KEY = 'server-key-0123456789-abcdefghijklmnopq';
const ENV = { ACE_BANK_SERVER_KEY: KEY };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acebank-items-'));
const mk = (id, section, extra = {}) => ({ id, bankId: id.split(':')[1], section, topic: 't', topicName: 'T', skill: 's', skillName: 'S', canon: null, difficulty: 2,
  stem: 'Stem of ' + id, choices: ['a', 'b', 'c', 'd', 'e'], answer: 1, why: 'Because.', traps: ['x', null, 'x', 'x', 'x'], hash: 'h-' + id, trick: 'Habit.', ...extra });
const banks = { bio: [mk('bio:bio-mtr-001', 'bio')], gchem: [mk('gc:gc-0001', 'gchem'), mk('gc:gc-0916', 'gchem')], ochem: [mk('oc:oc-0001', 'ochem', { img: 'data:image/svg+xml;base64,PHN2Zy8+', imgAlt: 'A ring.' })], qr: [], rc: [mk('rc:rc-001', 'rc')] };
for (const [b, items] of Object.entries(banks)) fs.writeFileSync(path.join(dir, b + '.json'), JSON.stringify({ items }));
const opts = { dir, exclusions: { gchem: { 'gc-0916': 'defective' } } };
const req = (body, headers = {}, method = 'POST') => new Request('https://acelabs.netlify.app/.netlify/functions/ace-bank-items', {
  method, headers: { 'content-type': 'application/json', ...headers }, body: method === 'POST' ? JSON.stringify(body) : undefined });

test('key: off with no key or a short one, denied without the exact key', () => {
  assert.equal(keyCheck(req({}), {}), 'not_configured');
  assert.equal(keyCheck(req({}), { ACE_BANK_SERVER_KEY: 'short' }), 'not_configured');
  assert.equal(keyCheck(req({}), ENV), 'denied');
  assert.equal(keyCheck(req({}, { [KEY_HEADER]: KEY + 'x' }), ENV), 'denied');
  assert.equal(keyCheck(req({}, { [KEY_HEADER]: KEY }), ENV), 'ok');
});

test('items: in the order asked, student shape, drawings kept', async () => {
  const res = await handleItems(req({ ids: ['oc:oc-0001', 'bio:bio-mtr-001'] }, { [KEY_HEADER]: KEY }), { env: ENV, opts });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Cache-Control'), 'private, no-store');
  const body = await res.json();
  assert.deepEqual(body.items.map((i) => i.id), ['oc:oc-0001', 'bio:bio-mtr-001']);
  assert.equal(body.items[0].img, 'data:image/svg+xml;base64,PHN2Zy8+');
  assert.equal(body.items[1].answer, 1);
  assert.equal(body.items[1].hash, undefined);
});

test('items: refuses unknown, excluded, Reading, too many, empty', () => {
  assert.equal(itemsFor(['gc:gc-9999'], opts).error, 'unknown item');
  assert.equal(itemsFor(['gc:gc-0916'], opts).error, 'unknown item');
  assert.equal(itemsFor(['rc:rc-001'], opts).error, 'unknown item');
  assert.equal(itemsFor(['gc-0001'], opts).error, 'unknown item');
  assert.equal(itemsFor(['bio:gc-0001'], opts).error, 'unknown item');
  assert.ok(itemsFor(Array(MAX_IDS + 1).fill('gc:gc-0001'), opts).error);
  assert.ok(itemsFor([], opts).error);
});

test('handler: 503 unconfigured, 401 without key, 405 on GET, 400 on a bad id', async () => {
  assert.equal((await handleItems(req({ ids: ['gc:gc-0001'] }), { env: {}, opts })).status, 503);
  assert.equal((await handleItems(req({ ids: ['gc:gc-0001'] }), { env: ENV, opts })).status, 401);
  assert.equal((await handleItems(req(null, { [KEY_HEADER]: KEY }, 'GET'), { env: ENV, opts })).status, 405);
  assert.equal((await handleItems(req({ ids: ['nope'] }, { [KEY_HEADER]: KEY }), { env: ENV, opts })).status, 400);
});
