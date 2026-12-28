https://arnwdeep.github.io/torodo-task3-journey-planner/

# Nadipaar Ferry Journey Planner

A journey planner for the Nadipaar Ferry Co-operative (**fictional** — all
timetable data is synthetic and created for Torodo). It finds the best ferry
journey between two jetties on a chosen date, with changes, waiting times,
fares and alerts for the day. The timetable covers 1 January to 31 March
2027, in Indian Standard Time.

The live link above is a placeholder for the GitHub Pages deployment of this
folder.

## Run it locally

`fetch()` does not work from a `file://` address, so serve the folder:

```sh
python -m http.server 8000
# then open http://localhost:8000/
```

(or use the Live Server extension in VS Code).

A search can be shared as a link, for example:

```
index.html?from=BHG&to=KTG&date=2027-01-15&time=07:00
```

Opening that link fills the form and shows the result at once. The **Copy
link** button copies the current search address.

## Run the tests

```sh
node tests/run-node.mjs
# or: npm test
```

No `npm install` is needed (Node 18 or newer). The tests also run in the
browser at `http://localhost:8000/tests/`.

Current result: **42/42 passed** (14 unit tests + 28 journey cases).

## How it is built

Plain HTML, CSS and JavaScript modules — no build step, no dependencies.

| File | What it does |
| --- | --- |
| `index.html` | The page: search form and the `aria-live` results region. |
| `css/app.css` | Styles; stacks to one column on small screens, 44px tap targets. |
| `js/planner.js` | `planJourney(data, query)` and `legFare(...)` — rules R1–R10 in `docs/planner-rules.md`. Pure, no DOM. |
| `js/calendar.js` | Weekday, active services (with exceptions), cancellations, jetty closures. |
| `js/time.js` | `HH:MM` helpers that keep times past midnight (`24:15`) intact, plus `displayTime` for passengers (`00:15 (next day)`). |
| `js/url-state.js` | `readQuery` / `toSearch` — the search in the address bar, always `from,to,date,time` order. |
| `js/main.js` | Page wiring: form, swap, `pushState`/`popstate`, rendering, copy link, load-error retry, alerts for the day. |
| `data/` | `network.json`, `alerts.json`, `fares.json` (unchanged from the starter). |
| `docs/` | Data guide, planner rules (R1–R10), UI requirements (U1–U10). |
| `tests/` | The reviewer's tests (unchanged). |

See `NOTES.md` for the bugs found in the starter code, the design decisions,
and how the planner search works.
