"""Nightly Excel sync, step 2: write the app's rows into Workout_Tracker_Lite.xlsx.

Usage: python3 sync/merge.py <in.xlsx> <rows.json> <out.xlsx> [year]

With a year, only the workouts that belong in that year's workbook are written
(2026 -> Workout_Tracker_Lite.xlsx, 2027 -> Workout_Tracker_2027.xlsx). A
workbook starts on 1 January unless BOOK_STARTS gives another day.

For each sheet (Log, Cardio, Missed), every date the app has rows for is replaced
by the app's rows, so running it twice never doubles anything up. Dates the app
has no rows for are left alone (history, rows typed by hand). A date marked
Missed in the app also clears that date from Log and Cardio.
Only columns A:S (Log), A:I (Cardio) and A:C (Missed) are written, so the grey
helper formulas in Log T:X and everything to the right stay as they are.
Rows are kept in date order, which Log's "New day" column depends on.
Prints a JSON summary; "changed": false means the file needs no upload.
"""
import copy, datetime as dt, json, sys
import openpyxl
from openpyxl.worksheet.datavalidation import DataValidation

# First day that goes into a year's workbook, where it isn't 1 January.
# Eric's choice: the week of 28 Dec 2026 stays whole in the 2026 workbook.
BOOK_STARTS = {2027: '2027-01-04'}

SHEETS = {'Log': 19, 'Cardio': 9, 'Missed': 3}


def book_year(date):
    """The year of the workbook that an ISO date string belongs to."""
    year = int(date[:4])
    return year - 1 if date[:10] < BOOK_STARTS.get(year, '') else year


def as_date(v):
    if isinstance(v, dt.datetime):
        return v.date()
    if isinstance(v, dt.date):
        return v
    if isinstance(v, str) and len(v) >= 10:
        try:
            return dt.date.fromisoformat(v[:10])
        except ValueError:
            return None
    return None


def cell_value(v, col):
    if col == 0:
        return dt.datetime.combine(as_date(v), dt.time())
    if v == '' or v is None:
        return None
    return v


def ensure_missed(wb):
    if 'Missed' in wb.sheetnames:
        return wb['Missed']
    ws = wb.create_sheet('Missed')
    head = wb['Cardio'].cell(1, 1)
    for i, h in enumerate(['Date', 'Reason', 'Notes'], 1):
        c = ws.cell(1, i, h)
        c.font, c.fill = copy.copy(head.font), copy.copy(head.fill)
        c.alignment, c.border = copy.copy(head.alignment), copy.copy(head.border)
    ws.freeze_panes = 'A2'
    for col, w in zip('ABC', (12, 12, 40)):
        ws.column_dimensions[col].width = w
    dv = DataValidation(type='list', formula1='"Sick,Work,Travel,Other"', allow_blank=True)
    ws.add_data_validation(dv)
    dv.add('B2:B1000')
    ws.cell(1, 5, "Filled by the app's nightly sync, or paste the app's Missed days rows here. "
                  "Missed days never count toward lifting days on Summary.").font = \
        openpyxl.styles.Font(name='Arial', italic=True, color='808080', size=9)
    return ws


def merge_sheet(ws, ncols, app_rows, extra_clear):
    # existing data rows: column A holds a date
    last = 1
    existing = []
    for r in range(2, ws.max_row + 1):
        vals = [ws.cell(r, c).value for c in range(1, ncols + 1)]
        if all(v is None for v in vals):
            continue
        last = r
        existing.append(vals)
    new = [[cell_value(v, i) for i, v in enumerate(row[:ncols])] + [None] * (ncols - len(row)) for row in app_rows]
    app_dates = {as_date(r[0]) for r in app_rows} | extra_clear
    kept = [v for v in existing if as_date(v[0]) not in app_dates]
    removed = len(existing) - len(kept)
    merged = kept + new
    merged.sort(key=lambda v: as_date(v[0]) or dt.date.min)  # stable: keeps order within a date
    if merged == existing:
        return False, 0, 0
    fmt = ws.cell(2, 1).number_format if ws.cell(2, 1).number_format != 'General' else 'yyyy-mm-dd'
    for i, vals in enumerate(merged):
        for c, v in enumerate(vals, 1):
            cell = ws.cell(i + 2, c)
            cell.value = v
            if c == 1:
                cell.number_format = fmt
    for r in range(len(merged) + 2, last + 1):
        for c in range(1, ncols + 1):
            ws.cell(r, c).value = None
    return True, len(new), removed


def main(src, rows_path, out, year=None):
    rows = json.load(open(rows_path))
    if year:
        for k in ('lift', 'cardio', 'missed', 'sessions'):
            rows[k] = [r for r in rows.get(k, []) if book_year(str(r[0])) == int(year)]
    wb = openpyxl.load_workbook(src)
    ensure = 'Missed' not in wb.sheetnames and bool(rows['missed'])
    if ensure:
        ensure_missed(wb)
    missed_dates = {as_date(d) for d, sess in rows.get('sessions', []) if sess == 'Missed'}
    summary, changed = {}, ensure
    for name, ncols in SHEETS.items():
        if name not in wb.sheetnames:
            continue
        app_rows = {'Log': rows['lift'], 'Cardio': rows['cardio'], 'Missed': rows['missed']}[name]
        extra = missed_dates if name in ('Log', 'Cardio') else set()
        ch, written, removed = merge_sheet(wb[name], ncols, app_rows, extra)
        changed |= ch
        summary[name] = {'appRows': len(app_rows), 'changed': ch}
    if changed:
        wb.calculation.fullCalcOnLoad = True  # Excel recalculates Summary when the file opens
        wb.save(out)
    print(json.dumps({'changed': changed, 'year': year, 'sheets': summary}))


if __name__ == '__main__':
    main(*sys.argv[1:5])
