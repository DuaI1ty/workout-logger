// Browser tests for app.js. Each "phone" is its own browser profile; hosted phones share one fake account.
// Run:  node tests/app.test.js            (all)
//       node tests/app.test.js overnight  (only tests whose name contains the word)
const path = require('path'), assert = require('assert');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('playwright-core')); }
const PAGE = 'file://' + path.resolve(__dirname, '../claude/index.html');
const clone = x => JSON.parse(JSON.stringify(x));
const BP = 'Bench Press|Flat|Barbell', ROW = 'Row|Seated|Cable', TODAY = 'w-2027-01-05';
const ex = (k, s = [], more = {}) => ({ o: k, k, x: 0, m: 'S', s, ...more });
const day = (date, session, list, more = {}) => ({ date, session, loc: 'Gym', deload: false, notes: '', tags: [], ex: list, cardio: [], t: 1, ...more });
const walk = (min = 30) => ({ type: 'Walk', min, effort: 5, zone: 2, km: 0, hr: 0 });
let browser;

// account: {id: doc}. net.up=false makes the account unreachable; net.cached=true makes reads answer from an old copy.
async function phone(account, { local, now = '2027-01-05T18:00:00+08:00', net = { up: true } } = {}) {
  const ctx = await browser.newContext({ timezoneId: 'Asia/Singapore' }), p = await ctx.newPage();
  p.setDefaultTimeout(4000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/fonts\./, r => r.abort());
  await p.clock.install({ time: new Date(now) });
  if (account) {
    const up = () => { if (!net.up) throw Error('no network'); };
    await p.exposeFunction('__list', () => { up(); return { cached: !!net.cached, docs: clone(net.cached || account) }; });
    await p.exposeFunction('__set', (id, v) => { up(); account[id] = clone(v); account.__writes = (account.__writes || 0) + 1; });
    await p.addInitScript(() => {
      const snap = (id, v, cached) => ({ id, exists: v !== undefined, data: () => v, metadata: { fromCache: cached } });
      const db = { collection: () => ({
        get: async () => { const r = await __list(); return { docs: Object.entries(r.docs).filter(([k]) => k !== '__writes').map(([k, v]) => snap(k, v, r.cached)), metadata: { fromCache: r.cached } }; },
        doc: id => ({ get: async () => { const r = await __list(); return snap(id, r.docs[id], r.cached); }, set: v => __set(id, v) }) }) };
      window.claude = { use: async n => n === 'user' ? { id: async () => 'u' } : n === 'db' ? db : null };
    });
  }
  if (local) await p.addInitScript(s => { if (!localStorage.getItem('wlog.v1')) localStorage.setItem('wlog.v1', s); }, JSON.stringify(local));
  await p.goto(PAGE); await p.waitForTimeout(80);
  p.tap = async (act, sel = '') => { await p.locator(`[data-act="${act}"]${sel}`).first().evaluate(e => e.click()); await p.waitForTimeout(60); };
  p.logSet = async (e, i) => { await p.tap('set', `[data-e="${e}"][data-i="${i}"]`); await p.tap('save'); };
  p.reopen = async () => { await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(120); };
  p.online = async () => { await p.evaluate(() => dispatchEvent(new Event('online'))); await p.waitForTimeout(120); };
  p.text = sel => p.locator(sel).first().textContent();
  p.stored = () => p.evaluate(() => JSON.parse(localStorage.getItem('wlog.v1')));
  return p;
}
const sets = (w, k) => ((w.ex.find(e => e.k === k) || {}).s || []).filter(Boolean);

const T = {
  // ---- out-of-date phones
  async 'stale phone keeps a program and exercise added elsewhere'() {
    const acc = { settings: { split: 'ul', bw: [{ d: '2026-07-14', kg: 72 }] } }, a = await phone(acc);
    Object.assign(acc.settings, { prog: { from: '2027-01-01', sess: { 'Upper A': { [BP]: { s: [[30, 5, 8]] } } } }, custom: { 'New|X|Cable': { g: 'Chest', r: '8-12' } } });
    await a.tap('tab', '[data-v="history"]'); await a.tap('bw+'); await a.tap('bwsave'); await a.waitForTimeout(100);
    assert(acc.settings.prog.sess['Upper A'][BP]); assert(acc.settings.custom['New|X|Cable']); assert.equal(acc.settings.bw.length, 2);
  },
  async 'reopening shows changes made elsewhere'() {
    const acc = { settings: { split: 'ul' } }, a = await phone(acc);
    acc[TODAY] = day('2027-01-05', 'Upper A', [ex(BP, [[41, 5]])]); await a.reopen();
    assert.match(await a.text('#main'), /41 × 5/);
  },
  async 'launch with no signal, then save: both workouts and the program survive'() {
    const net = { up: false }, acc = { settings: { split: 'ul', prog: { from: '2027-01-01', sess: {} } }, [TODAY]: day('2027-01-05', 'Lower A', [ex(ROW, [[30, 5], [30, 6]])]) };
    const a = await phone(acc, { net }); await a.logSet(0, 0); await a.tap('tab', '[data-v="plan"]'); await a.tap('dpw-');
    assert.match(await a.text('#sync'), /Offline/);
    net.up = true; await a.online();
    assert.deepEqual(sets(acc[TODAY], ROW), [[30, 5], [30, 6]]); assert.equal(acc[TODAY].ex.reduce((n, e) => n + e.s.filter(Boolean).length, 0), 3);
    assert(acc.settings.prog); assert.equal(acc.settings.days.filter(Boolean).length, 3); assert.equal(await a.text('#sync'), 'Synced');
  },
  async 'an old saved copy is not treated as the account'() {
    const net = { up: true, cached: { settings: { split: 'ul' } } }, acc = { settings: { split: 'ul', prog: { from: '2027-01-01', sess: {} } }, [TODAY]: day('2027-01-05', 'Upper A', [ex(BP, [[30, 5], [30, 5]])]) };
    const a = await phone(acc, { net }); await a.logSet(0, 0); assert.equal(acc.__writes, undefined);
    net.cached = null; await a.clock.fastForward(21000); await a.waitForTimeout(200);
    assert.equal(sets(acc[TODAY], BP).length, 2); assert(acc.settings.prog); assert.deepEqual(a.errs, []);
  },
  async 'two phones, same day, different exercises'() {
    const acc = { settings: { split: 'ul' } }, a = await phone(acc), b = await phone(acc);
    await a.logSet(0, 0); await b.logSet(1, 0); await a.logSet(0, 1); await a.reopen(); await b.reopen();
    assert.deepEqual(acc['w-2027-01-05'].ex.slice(0, 2).map(e => e.s.filter(Boolean).length), [2, 1]);
    const w = clone(acc['w-2027-01-05']); for (const p of [a, b]) assert.deepEqual((await p.stored()).workouts['w-2027-01-05'].ex.map(e => e.s), w.ex.map(e => e.s));
  },
  async 'a change arriving while a set is open is merged when you save'() {
    const acc = { settings: { split: 'ul' } }, a = await phone(acc); await a.tap('set', '[data-e="0"][data-i="0"]');
    const other = await phone(acc); await other.logSet(2, 0); await a.reopen();
    assert.equal(await a.locator('#wt').count(), 1, 'editor stays open'); await a.tap('save'); await a.waitForTimeout(80);
    assert.deepEqual(acc['w-2027-01-05'].ex.map(e => e.s.length).slice(0, 3), [1, 0, 1]);
  },
  async 'text being typed survives a sync'() {
    const acc = { settings: { split: 'ul' } }, a = await phone(acc); await a.locator('#notes').focus(); await a.keyboard.type('half a no');
    acc[TODAY] = day('2027-01-05', 'Upper A', [ex(BP, [[30, 5]])]); await a.reopen(); await a.keyboard.type('te');
    await a.locator('#notes').evaluate(e => e.blur()); await a.waitForTimeout(100);
    assert.equal(acc[TODAY].notes, 'half a note'); assert.equal(sets(acc[TODAY], BP).length, 1);
  },
  async 'deleting here still deletes in the account, and nothing is rewritten when unchanged'() {
    const acc = { settings: { split: 'ul' }, [TODAY]: day('2027-01-05', 'Upper A', [ex(BP, [[30, 5]]), ex(ROW, [[50, 8]])]) }, a = await phone(acc);
    assert.equal(acc.__writes, undefined); await a.tap('drop', '[data-e="0"]'); await a.tap('askYes'); await a.reopen();
    assert.deepEqual(acc[TODAY].ex.map(e => e.k), [ROW]); assert.equal(acc.__writes, 1);
  },
  async 'phone updating from the previous version'() {
    const old = { split: 'ul', inc: {}, days: [true, true, false, true, true, false, false] }, net = { up: false }, acc = { settings: { ...old, prog: { from: '2027-01-01', sess: {} } } };
    const a = await phone(acc, { net, local: { settings: old, workouts: {}, pending: {} } }); await a.tap('tab', '[data-v="plan"]'); await a.tap('split', '[data-v="ppl"]');
    net.up = true; await a.online(); assert(acc.settings.prog); assert.equal(acc.settings.split, 'ppl');
  },
  async 'merge rules'() {
    const a = await phone(null), m = (b, l, r) => a.evaluate(x => wlogMerge.workout(...x), [b, l, r]), D = '2027-01-05';
    const base = day(D, 'Upper A', [ex(BP, [[30, 5]])]);
    let r = await m(base, day(D, 'Upper A', [{ ...ex(ROW, [[50, 8]]), o: BP }], { t: 3 }), day(D, 'Upper A', [ex(BP, [[30, 5], [30, 6]])], { t: 2 }));
    assert.deepEqual([sets(r, ROW), sets(r, BP)], [[[50, 8]], [[30, 5], [30, 6]]], 'swap on one phone, sets on the other');
    r = await m(base, day(D, 'Missed', [], { missed: 'Sick', t: 3 }), day(D, 'Upper A', [ex(BP, [[30, 5], [30, 6]])], { t: 2 }));
    assert.equal(r.session, 'Upper A'); assert.equal(r.missed, undefined); assert.equal(sets(r, BP).length, 2);
    r = await m(null, day(D, 'Cardio', [], { cardio: [walk(30)], t: 3 }), day(D, 'Cardio', [], { cardio: [walk(30), walk(45)], t: 2 })); assert.equal(r.cardio.length, 2);
    r = await m(base, { ...base, notes: 'mine', t: 2 }, { ...base, notes: 'theirs', t: 3 }); assert.equal(r.notes, 'theirs\nmine');
    r = await m(base, day(D, 'Upper A', [ex(BP, [[35, 5]])], { t: 2 }), day(D, 'Upper A', [ex(BP, [[40, 5]])], { t: 3 })); assert.deepEqual(sets(r, BP), [[40, 5]], 'same set edited twice: newer wins');
  },
  // ---- left open overnight
  async 'left open overnight: the next set goes on the new day'() {
    const acc = { settings: { split: 'ul' } }, a = await phone(acc, { now: '2027-01-04T20:00:00+08:00' }); await a.logSet(0, 0);
    await a.clock.fastForward('15:00:00'); await a.reopen(); assert.match(await a.text('#top'), /Today · Tuesday/); await a.logSet(0, 0);
    assert(acc['w-2027-01-04'] && acc['w-2027-01-05']); assert.equal(acc['w-2027-01-04'].ex.flatMap(e => e.s).length, 1);
  },
  async 'overnight with the screen on, notes half typed: saved on the old day'() {
    const acc = { settings: { split: 'ul' } }, a = await phone(acc, { now: '2027-01-04T20:00:00+08:00' }); await a.locator('#notes').focus(); await a.keyboard.type('late');
    await a.clock.fastForward('15:00:00'); await a.waitForTimeout(150);
    assert.equal(acc['w-2027-01-04'].notes, 'late'); assert.equal(acc['w-2027-01-05'], undefined); assert.match(await a.text('#top'), /Tuesday/);
  },
  async 'a workout that runs past midnight stays on its day'() {
    const acc = { settings: { split: 'ul' } }, a = await phone(acc, { now: '2027-01-04T23:50:00+08:00' }); await a.logSet(0, 0);
    await a.clock.fastForward('00:20:00'); await a.reopen(); await a.logSet(0, 1);
    assert.equal(acc['w-2027-01-04'].ex[0].s.length, 2); assert.equal(acc['w-2027-01-05'], undefined); await a.tap('today'); assert.match(await a.text('#top'), /Today · Tuesday/);
  },
  // ---- asking before deleting
  async 'swap, remove, remove set, cardio and Missed ask first'() {
    const start = () => ({ settings: { split: 'ul' }, [TODAY]: day('2027-01-05', 'Upper A', [ex(BP, [[30, 5], [30, 5], [30, 5]]), ex(ROW)], { cardio: [walk()] }) });
    const cases = [
      ['remove', async a => a.tap('drop', '[data-e="0"]'), 'askNo', 'askYes', w => !w.ex.some(e => e.k === BP)],
      ['swap', async a => { if (!await a.locator('[data-act="swapTo"]').count()) await a.tap('swap', '[data-e="0"]'); await a.tap('swapTo', '[data-e="0"]'); }, 'askNo', 'askYes', w => !sets(w, BP).length],
      ['remove set', async a => a.tap('rem', '[data-e="0"]'), 'askNo', 'askYes', w => sets(w, BP).length === 2],
      ['cardio', async a => a.tap('cdel'), 'askNo', 'askYes', w => !w.cardio.length],
      ['missed', async a => a.tap('sess', '[data-v="Missed"]'), 'sessNo', 'sessYes', w => w.session === 'Missed' && !w.cardio.length && !w.ex.length]];
    for (const [n, go, no, yes, gone] of cases) {
      const acc = start(), before = clone(acc[TODAY]), a = await phone(acc);
      await go(a); assert.deepEqual(acc[TODAY], before, n + ': nothing deleted yet'); await a.tap(no); assert.deepEqual(acc[TODAY], before, n + ': kept');
      await go(a); await a.tap(yes); await a.waitForTimeout(80); assert(gone(acc[TODAY]), n + ': done after yes'); assert.deepEqual(a.errs, [], n); await a.context().close();
    }
  },
  async 'Missed over a cardio-only day asks; tapping another session does not count as yes'() {
    const acc = { settings: { split: 'ul' }, [TODAY]: day('2027-01-05', 'Cardio', [], { cardio: [walk()] }) }, a = await phone(acc);
    await a.tap('sess', '[data-v="Missed"]'); assert.match(await a.text('#top'), /deletes 1 cardio entry/); await a.tap('sess', '[data-v="Missed"]'); assert.equal(acc[TODAY].cardio.length, 1);
  },
  async 'nothing logged: no question'() {
    const acc = { settings: { split: 'ul' }, [TODAY]: day('2027-01-05', 'Upper A', [ex(BP), ex(ROW)]) }, a = await phone(acc); await a.tap('drop', '[data-e="0"]'); await a.waitForTimeout(60); assert.equal(acc[TODAY].ex.length, 1);
  },
  async 'standalone version still saves'() {
    const a = await phone(null); await a.logSet(0, 0); assert.equal((await a.stored()).workouts[TODAY].ex[0].s.length, 1); assert.equal(await a.text('#sync'), 'Saved on this phone'); assert.deepEqual(a.errs, []);
  },
};
(async () => {
  browser = await chromium.launch();
  const names = Object.keys(T).filter(n => !process.argv[2] || n.includes(process.argv[2])); let failed = 0;
  for (let i = 0; i < names.length; i += 4) await Promise.all(names.slice(i, i + 4).map(async n => {
    try { await T[n](); console.log('ok   ' + n); } catch (e) { failed++; console.log('FAIL ' + n + '\n     ' + String(e.stack || e).split('\n').slice(0, 14).join('\n     ')); } }));
  await browser.close(); console.log(`${names.length - failed}/${names.length} passed`); process.exit(failed ? 1 : 0);
})();
