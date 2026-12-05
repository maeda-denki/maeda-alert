'use strict';
// 配布ページ（index.html）の「伝言の受け口」のテスト（点検 2026-12-05）。外へは一切つながない。
// index.html の中の <script> を、偽の window・document・Firebase を置いた箱（vm）で動かし、
// 受け口（message の listener）へ偽の伝言を渡して、返事が「誰に・どの origin 宛てに」出るかを見る。
// 回し方：node --test test/*.test.cjs   （npm は使わない）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
// src の無い <script>…</script>（ページの本体のコード）を取り出す
const CODE = HTML.match(/<script>([\s\S]*?)<\/script>/)[1];

const GAS_FRAME = 'https://n-abc123def456-0lu-script.googleusercontent.com';   // 本体の画面が動く枠の origin の形（値は作り物）

// 偽の窓。parent を言わなければ、いちばん外側の窓（parent が自分）
function win(parent) {
  const w = { posted: [], postMessage(msg, origin) { w.posted.push({ msg: JSON.parse(JSON.stringify(msg)), origin: origin }); } };
  w.parent = parent || w;
  return w;
}

// ページを箱の中で開く。o.framed＝ほかのページの枠の中で開かれた形／o.permission＝通知の許可
function page(o) {
  o = o || {};
  const c = { console: { warn() {}, log() {}, error() {} } };
  let listener = null, tokens = 0;
  const els = {};
  const el = (id) => (els[id] = els[id] || { classList: { add() {}, remove() {} }, onclick: null });
  c.window = c; c.self = c; c.parent = c;
  c.top = o.framed ? win() : c;
  c.location = { search: '' };
  c.localStorage = { getItem: () => '', setItem() {} };
  c.navigator = { userAgent: 'test', serviceWorker: { register: () => Promise.resolve({}) } };
  c.matchMedia = () => ({ matches: false });
  c.Notification = { permission: o.permission || 'granted', requestPermission: () => Promise.resolve('granted') };
  c.firebase = { initializeApp() {}, messaging: () => ({ getToken: () => { tokens++; return Promise.resolve('TOKEN-1'); } }) };
  c.setTimeout = () => 1; c.clearTimeout = () => {};
  c.addEventListener = (type, fn) => { if (type === 'message') listener = fn; };
  c.document = { hidden: false, addEventListener() {}, getElementById: el };
  // 本体の枠（#app）＝ script.google.com の枠。その中に Google の枠が2枚あり、いちばん内側で本体の画面が動く
  const appWin = win(c);
  el('app').contentWindow = appWin;
  const sandbox = win(appWin), inner = win(sandbox);
  vm.createContext(c);
  vm.runInContext(CODE, c, { filename: 'index.html' });
  assert.equal(typeof listener, 'function', 'message の受け口が有る');
  const tick = () => new Promise((r) => setImmediate(r));
  return {
    c, appWin, sandbox, inner, els,
    tokens: () => tokens,
    // 伝言を1つ渡し、約束（Promise）の続きが済むまで待つ
    async say(data, source, origin) { listener({ data: data, source: source, origin: origin }); await tick(); await tick(); },
  };
}

test('本体の枠の中（いちばん内側の枠）から、本体の origin で来た伝言には返事をする。宛先は、その origin だけ', async () => {
  const p = page();
  await p.say({ maedaPush: 'query' }, p.inner, GAS_FRAME);
  assert.equal(p.inner.posted.length, 1);
  assert.equal(p.inner.posted[0].msg.maedaPush, 'status');
  assert.equal(p.inner.posted[0].msg.permission, 'granted');
  assert.equal(p.inner.posted[0].origin, GAS_FRAME, "'*' でなく、確かめた origin へ");
  await p.say({ maedaPush: 'subscribe' }, p.inner, GAS_FRAME);
  assert.deepEqual(p.inner.posted[1], { msg: { maedaPush: 'token', token: 'TOKEN-1' }, origin: GAS_FRAME });
  assert.equal(p.tokens(), 1);
  // 本体の枠そのもの（script.google.com）・間の枠からでも同じ
  await p.say({ maedaPush: 'query' }, p.appWin, 'https://script.google.com');
  assert.equal(p.appWin.posted[0].origin, 'https://script.google.com');
  await p.say({ maedaPush: 'query' }, p.sandbox, GAS_FRAME);
  assert.equal(p.sandbox.posted.length, 1);
});

test('このページを window.open で開いた窓・関係の無い窓からの伝言には、状態も宛先も返さない（origin を本体の形にまねても）', async () => {
  const p = page();
  const opener = win();
  for (const origin of ['https://evil.example', GAS_FRAME, 'https://script.google.com']) {
    await p.say({ maedaPush: 'query' }, opener, origin);
    await p.say({ maedaPush: 'subscribe' }, opener, origin);
  }
  // よその窓の中の枠（外側へたどっても、本体の枠に着かない）
  const far = win(win(opener));
  await p.say({ maedaPush: 'subscribe' }, far, GAS_FRAME);
  assert.deepEqual([opener.posted, far.posted, p.appWin.posted, p.inner.posted], [[], [], [], []]);
  assert.equal(p.tokens(), 0, '宛先の発行も始めない');
});

test('送り元の窓が分からない伝言には返事をしない（前は、本体の枠へ代わりに返していた）', async () => {
  const p = page();
  await p.say({ maedaPush: 'subscribe' }, null, GAS_FRAME);
  await p.say({ maedaPush: 'query' }, undefined, GAS_FRAME);
  assert.deepEqual([p.appWin.posted, p.inner.posted], [[], []]);
  assert.equal(p.tokens(), 0);
});

test('本体の枠の中からでも、origin が本体（Google Apps Script）の物でなければ返事をしない', async () => {
  const p = page();
  const bad = ['https://evil.example', 'null', '', 'http://n-abc-0lu-script.googleusercontent.com',
    'https://n-abc-0lu-script.googleusercontent.com.evil.example', 'https://googleusercontent.com.evil.example',
    'https://evil.example/?https://script.google.com', 'https://script.google.com.evil.example', 'https://a.b.googleusercontent.com'];
  for (const origin of bad) {
    await p.say({ maedaPush: 'query' }, p.inner, origin);
    await p.say({ maedaPush: 'subscribe' }, p.inner, origin);
  }
  assert.deepEqual(p.inner.posted, []);
  assert.equal(p.tokens(), 0);
});

test('このページが、ほかのページの枠の中で開かれた時は、本体の枠からの伝言にも返事をしない', async () => {
  const p = page({ framed: true });
  await p.say({ maedaPush: 'query' }, p.inner, GAS_FRAME);
  await p.say({ maedaPush: 'subscribe' }, p.inner, GAS_FRAME);
  assert.deepEqual(p.inner.posted, []);
  assert.equal(p.tokens(), 0);
});

test('許可の画面（かぶせ画面）を通る道でも、返事は確かめた相手の origin だけへ', async () => {
  const p = page({ permission: 'default' });
  await p.say({ maedaPush: 'subscribe' }, p.inner, GAS_FRAME);
  assert.deepEqual(p.inner.posted, [], 'ボタンを押すまでは何も返さない');
  p.els.pushOvQuit.onclick();
  assert.deepEqual(p.inner.posted[0], { msg: { maedaPush: 'error', reason: 'cancel' }, origin: GAS_FRAME });
  await p.say({ maedaPush: 'subscribe' }, p.inner, GAS_FRAME);
  p.els.pushOvGo.onclick();
  for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
  assert.deepEqual(p.inner.posted[1], { msg: { maedaPush: 'token', token: 'TOKEN-1' }, origin: GAS_FRAME });
});

test('maedaPush と書いていない伝言は、前のとおり何もしない', async () => {
  const p = page();
  await p.say({ other: 1 }, p.inner, GAS_FRAME);
  await p.say(null, p.inner, GAS_FRAME);
  await p.say('maedaPush', p.inner, GAS_FRAME);
  assert.deepEqual(p.inner.posted, []);
});

test("ページのコードに、相手を選ばない宛先（postMessage(…, '*')）が残っていない", () => {
  const noComment = CODE.split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');
  assert.ok(!/postMessage\([^)]*'\*'/.test(noComment));
  assert.equal((noComment.match(/\.postMessage\(/g) || []).length, 1, 'postMessage を呼ぶのは、確かめた相手へ返す1か所だけ');
});
