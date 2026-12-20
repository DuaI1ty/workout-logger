# Workout logger

A phone-first gym log: sets with "last time" next to each, cardio, session notes, deload weeks,
exercise swaps, training methods (dropset, superset…), split planning and CSV export for Excel.

It is a plain static site (HTML + JavaScript, no build step, no server, no accounts).
Everything you log is stored in the browser on your phone, and it works offline once installed.

## Files

| File | What it is |
|---|---|
| `index.html` | The page and its styles |
| `app.js` | All the app logic |
| `exercises.js` | Default sessions, swap options and muscle groups. Edit to change defaults |
| `sw.js` | Offline support. **Bump `VERSION` whenever you change a file** so phones update |
| `manifest.webmanifest`, `icon-*.png` | Lets you add it to the home screen as an app |

Your training history is **not** in this repo. It lives in a backup file you restore on the phone
(see "Moving your data"), so the repo can be public without exposing your log.

## Host it on GitHub Pages (free)

1. Create a new repository on github.com (public, because free Pages needs a public repo).
2. Upload all files in this folder (Add file > Upload files), commit.
3. Settings > Pages > Source: "Deploy from a branch", Branch: `main`, folder `/ (root)`, Save.
4. After a minute your app is at `https://<your-username>.github.io/<repo-name>/`.

Want the repo private? Use Netlify or Cloudflare Pages instead: connect the private repo,
leave the build command empty, publish directory `/`. Both are free for this.

## Install on your phones

Open the site URL, then
- **iPhone (Safari):** Share > Add to Home Screen.
- **Galaxy (Chrome):** menu > Add to Home screen / Install app.

Open it once from the home screen while online; after that it works with no signal.

## Moving your data

1. In the Claude-hosted version: Export > **Download backup**. This has everything you logged
   in the app plus your plan, step sizes and exercise orders.
2. In the new version on each phone: Export > **Restore backup**, pick that file.
3. Also restore `workout-history-from-excel.json` (your last 10 sessions per exercise from Excel)
   so "last time" and History have data. Restoring never overwrites a workout you already have.

## Things to know

- **No sync between phones.** Each phone/browser keeps its own log. Log on one phone, or move data with backup/restore.
- **Back up every week or two** (Export > Download backup). Clearing site data or uninstalling deletes the log.
  On iPhone, keep it on the Home Screen: Safari may clear storage for sites you don't open for a while, but not for Home Screen apps.
- Export > Copy rows copies tab-separated rows: click the first empty cell in column A of the Log sheet and paste.
- Rep ranges are set in `app.js` (`range` function); step sizes are set per exercise in the app.

## Updating

Edit the files, bump `VERSION` in `sw.js`, commit. Phones get the update the next time the app is opened online.
