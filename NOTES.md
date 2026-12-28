# Notes — Torodo Web Development Task 3

## Bugs found in the starter code (and fixed)

### `js/time.js`
1. **`toMinutes` used `new Date('1970-01-01T24:10:00')`** — an invalid date
   for times at/after midnight, so `24:10` and `25:00` produced `NaN`
   instead of 1450/1500. Replaced with plain arithmetic on the two numbers.
2. **`fromMinutes` wrapped hours with `% 24`** — `1450` became `0:10`
   instead of `24:10`, breaking the service-day rule (R4).
3. **`fromMinutes` did not zero-pad** — `425` became `7:5` instead of
   `07:05`.
4. **`displayTime` was a stub** returning the raw value, so passengers would
   have seen `24:15`. Now returns `00:15 (next day)` (U4).

### `js/calendar.js`
5. **`weekdayIndex` returned Sunday = 0** (`getDay()`), but the `days`
   arrays in `network.json` are Monday-first — every service would have run
   on the wrong day. Now Monday = 0 … Sunday = 6.
6. **`weekdayIndex` used local time**, so a viewer in a time zone west of
   UTC could get the previous day. The date text is now parsed in UTC, so
   the weekday never depends on the viewer's time zone (R3).
7. **`activeServices` ignored `service_exceptions`** — 26 January would not
   have used the Sunday timetable and the 14 January Mela boats would never
   have run. Exceptions are now applied remove-first, then add (R3).
8. **`isCancelled` and `isJettyClosed` were stubs** returning `false`.
   Implemented from `alerts.json`; closure dates are inclusive at both ends
   (R5). `notice`/`delay_warning` alerts never affect the plan (R10).

### Stubs implemented
- `js/planner.js` — `planJourney` and `legFare` (R1–R10).
- `js/url-state.js` — `readQuery` / `toSearch` (U2).
- `js/main.js` — full UI (U1–U9, plus optional U10 alerts).
- `index.html` — results section is now `aria-live="polite"` from load (U6).
- `css/app.css` — 44px tap targets, one-column form under 560px so there is
  no sideways scrolling at 360px (U7), visible focus outline (U6).

`tests/` and `data/` were not edited.

## How the planner works

- Checks run in the exact R2 order and stop at the first failure:
  `bad-query` → `unknown-jetty` → `same-jetty` → `outside-timetable` →
  `jetty-closed` → `no-service` → `no-more-today`. Date validation rejects
  non-existent dates such as `2027-02-30`, and time must be two-digit
  `HH:MM` between `00:00` and `23:59`.
- Only trips whose service is active that date (weekday pattern ±
  exceptions) and that are not cancelled that date are considered (R3).
  Times past midnight stay in `24:xx` form and belong to the service date
  (R4) — a query for the next date at `00:10` does not see them.
- The search is exhaustive over journeys of up to 3 boats: board using
  `dep`, alight using `arr`, never board/alight at a closed jetty, respect
  each jetty's `min_change_min` (Bhuvanghat 8, Nayabazar 6, others 5),
  never alight at a jetty already visited, never reuse a trip (R5–R7).
  With 226 trips this is still instant, and exhaustiveness is what makes
  the R8 ranking exact — a greedy "take the next boat" approach would miss
  the later-departure tie-break and cases where a cancelled connection
  changes the whole plan.
- Ranking (R8): earliest arrival, then fewer changes, then later departure
  from the origin, then the smaller joined trip-id text.
- Fare (R9): per leg, flat or by stops travelled, plus ₹5 if the leg leaves
  its boarding jetty at or after 22:00 (`24:xx` counts).

## UI decisions (U1–U10)

- **U1** From/To options show jetty names with codes as values; Swap is
  `type="button"` and never submits; every field has a visible label.
- **U2** Submit uses `history.pushState` with `?from=…&to=…&date=…&time=…`
  (that order, colon in the time left unencoded to match the spec example).
  `popstate` restores form and results; opening a shared link fills the
  form and searches immediately. Broken parameters (e.g. `date=15-01-2027`)
  still go through `planJourney` with the raw values, so the page shows the
  `bad-query` message instead of a blank page or a JS error.
- **U3** Summary first, exactly `Depart 07:00 · Arrive 07:55 · 1 change ·
  ₹25` ("no change" / "1 change" / "2 changes"), then an ordered list of
  legs with departure/arrival times and jetties and the route name, and a
  `Change at Pipaltola: wait 15 min` line between legs. Every displayed
  time is inside a `<time>` element. All text is inserted with
  `textContent`/DOM nodes, never `innerHTML` with data values.
- **U4** Times after midnight render via `displayTime` as
  `00:15 (next day)`; `24:15` is never shown.
- **U5** Failure messages are verbatim from the table, with the From jetty
  name / query time substituted where required.
- **U6** The results `<section aria-live="polite">` is in the HTML from
  load; after a search (submit or Back/Forward) focus moves to the results
  heading (`tabindex="-1"`). On first load from a shared link focus is not
  stolen. Everything is native form controls, so keyboard use works and the
  focus outline stays visible.
- **U7** Form stacks to one column on narrow screens; fields and buttons
  are at least 44px tall; no horizontal scrolling at 360px.
- **U8** Copy link uses `navigator.clipboard.writeText` and shows
  "Link copied"; if the Clipboard API is unavailable or rejects, the link
  is shown in a read-only, pre-selected text field instead.
- **U9** Data loading checks `response.ok` and JSON parsing; any failure
  shows "The timetable could not be loaded. Please try again." with a
  **Try again** button that re-runs loading (jetty options are not
  duplicated on retry).
- **U10 (optional, done)** Alerts applying to the chosen date
  (cancellations, closures, notices, delay warnings) are listed under the
  result.

## Testing

- `node tests/run-node.mjs` — **42/42 passed** (14 unit + 28 journey cases).
- Extra manual checks beyond the suite: invalid calendar date
  (`2027-02-30`) and `24:00` as a query time return `bad-query`; a missing
  jetty returns `unknown-jetty`; the page was served locally and the HTML,
  JS modules and JSON files all load with HTTP 200.

## Assumptions / limits

- Adult fares only, as specified; the under-5 free rule in `fares.json` is
  out of scope.
- The README's first line is the placeholder GitHub Pages URL; the actual
  deployment is outside this submission folder.
- No build step and no dependencies, so the folder can be hosted as-is on
  GitHub Pages (relative paths throughout).
