// Nightly Excel sync, step 1: turn the app's database documents into the exact rows
// the Export tab shows, by running the real app (claude/index.html) in headless Chromium.
// Usage: node sync/export.js <db-dump.jsonl> <out.json>
// The dump is db_list output: one JSON object per line with id and data.
const fs = require('fs'), path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('playwright-core')); }
(async () => {
  const [dump, out] = process.argv.slice(2);
  if (!dump || !out) { console.error('usage: node sync/export.js <db-dump.jsonl> <out.json>'); process.exit(2); }
  const settings = {}, workouts = {};
  let s = null;
  for (const line of fs.readFileSync(dump, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const d = JSON.parse(line);
    if (d.id === 'settings') s = d.data;
    else if (String(d.id).startsWith('w-')) workouts[d.id] = d.data;
  }
  const page_html = path.resolve(__dirname, '../claude/index.html');
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome'].find(p => fs.existsSync(p) && fs.statSync(p).isFile());
  const browser = await chromium.launch(exe ? { executablePath: exe, args: ['--no-sandbox'] } : {});
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const state = JSON.stringify({ settings: s || settings, workouts, pending: {} });
  await page.addInitScript(st => { try { localStorage.setItem('wlog.v1', st); } catch (e) {} }, state);
  await page.goto('file://' + page_html);
  await page.waitForFunction(() => typeof window.wlogExport === 'function', null, { timeout: 15000 });
  const rows = await page.evaluate(() => window.wlogExport());
  await browser.close();
  rows.syncOn = !!(s && s.xsync && s.xsync.on);
  rows.errors = errors;
  fs.writeFileSync(out, JSON.stringify(rows));
  console.log(JSON.stringify({ syncOn: rows.syncOn, lift: rows.lift.length, cardio: rows.cardio.length, missed: rows.missed.length, errors }));
})().catch(e => { console.error(e); process.exit(1); });
