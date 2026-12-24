# Nightly Excel sync

A scheduled Claude task runs this every night (11 PM Singapore time by default).
It copies the app's lifts, cardio and missed days into
`Documents/Personal/Fitness/Workout_Tracker_Lite.xlsx` in OneDrive.

The switch is in the app: Export tab > Nightly Excel sync. The settings
document holds it as `xsync.on`. When it is off, the job writes "Off, skipped"
and stops.

Steps the job follows:
1. List the app's database collection `data/users/<uid>` to a file (db_list, as_file).
2. `node sync/export.js dump.jsonl rows.json`. This runs the real app (claude/index.html)
   headless, so the rows match the Export tab exactly.
3. Download the workbook from OneDrive and note its version.
4. `python3 sync/merge.py in.xlsx rows.json out.xlsx`. For every date the app has rows for,
   it replaces that date's rows in Log, Cardio and Missed (A:S, A:I and A:C only). It keeps
   date order, so running it twice changes nothing. If the Missed sheet is missing, it adds it.
5. If `changed` is true, upload with the version check, so a file that changed since step 3
   is not overwritten. A refused save waits for the next run.
6. Write `{at, result}` to the `sync` document, which the app shows under the switch.
