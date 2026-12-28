// main.js - wires the page to the planner (docs/ui-requirements.md U1-U10).
import { planJourney } from './planner.js';
import { readQuery, toSearch } from './url-state.js';
import { displayTime, minutesBetween } from './time.js';

const form = document.querySelector('#search');
const results = document.querySelector('#results');
const swapButton = document.querySelector('#swap');
let data = null;
let jettiesFilled = false;

async function loadData() {
  const names = ['network', 'alerts', 'fares'];
  const [network, alerts, fares] = await Promise.all(
    names.map(async (name) => {
      const response = await fetch(`data/${name}.json`);
      if (!response.ok) throw new Error(`data/${name}.json: HTTP ${response.status}`);
      return response.json(); // throws on broken JSON -> U9 message
    }),
  );
  return { network, alerts, fares };
}

function fillJetties(network) {
  if (jettiesFilled) return;
  jettiesFilled = true;
  for (const select of [form.elements.from, form.elements.to]) {
    for (const jetty of network.jetties) {
      const option = document.createElement('option');
      option.value = jetty.code; // U1: code as value, name as label
      option.textContent = jetty.name;
      select.append(option);
    }
  }
}

function currentQuery() {
  const f = form.elements;
  return { from: f.from.value, to: f.to.value, date: f.date.value, time: f.time.value };
}

function fillForm(query) {
  const f = form.elements;
  // Setting a select/date/time to a value it cannot hold leaves it blank,
  // which is fine: planJourney still receives the raw query and reports
  // bad-query / unknown-jetty instead of the page breaking (U2).
  f.from.value = query.from;
  f.to.value = query.to;
  f.date.value = query.date;
  f.time.value = query.time;
}

function jettyName(code) {
  return data?.network.jetties.find((j) => j.code === code)?.name ?? code;
}

function routeName(routeId) {
  return data?.network.routes.find((r) => r.id === routeId)?.name ?? routeId;
}

function timeEl(hhmm) {
  const el = document.createElement('time');
  el.textContent = displayTime(hhmm); // U4: never show 24:15
  return el;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** U5 messages, verbatim. */
function failureMessage(result, query) {
  switch (result.reason) {
    case 'bad-query': return 'Please choose a date and a time.';
    case 'unknown-jetty': return 'Please choose both jetties from the list.';
    case 'same-jetty': return 'From and To are the same jetty.';
    case 'outside-timetable': return 'This timetable covers 1 January to 31 March 2027 only.';
    case 'jetty-closed': return 'One of these jetties is closed on this date. See the alerts at the jetty.';
    case 'no-service': return `No boats leave ${jettyName(query.from)} on this date.`;
    case 'no-more-today':
      return `No more boats after ${query.time} on this date. Try an earlier time or the next day.`;
    default: return 'No journey found. Please try another time.';
  }
}

/** U10 (optional): alerts that apply to the chosen date. */
function alertsForDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return [];
  return (data.alerts.alerts || []).filter((a) => {
    if (a.type === 'cancellation' || a.type === 'delay_warning') {
      return (a.dates || []).includes(dateStr);
    }
    if (a.type === 'jetty_closed' || a.type === 'notice') {
      return a.from <= dateStr && dateStr <= a.to;
    }
    return false;
  });
}

function renderAlerts(query) {
  const alerts = alertsForDate(query.date);
  if (!alerts.length) return;
  const box = el('div', 'alerts');
  box.append(el('h3', null, 'Alerts for this date'));
  const list = el('ul');
  for (const alert of alerts) list.append(el('li', null, alert.text));
  box.append(list);
  results.append(box);
}

/** U8: Copy link button, with selectable-text fallback. */
function renderCopyLink() {
  const wrap = el('div', 'copy-link');
  const button = el('button', null, 'Copy link');
  button.type = 'button';
  const status = el('span', 'copy-status');
  status.setAttribute('aria-live', 'polite');
  button.addEventListener('click', async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = 'Link copied';
    } catch {
      // Clipboard unavailable/blocked: show the link as selectable text.
      status.textContent = '';
      const input = document.createElement('input');
      input.type = 'text';
      input.readOnly = true;
      input.value = url;
      input.setAttribute('aria-label', 'Link to this search');
      input.addEventListener('focus', () => input.select());
      status.append(input);
      input.focus();
      input.select();
    }
  });
  wrap.append(button, status);
  results.append(wrap);
}

function render(result, query, { focus = true } = {}) {
  results.replaceChildren();

  const heading = el('h2', 'results-heading', result.found ? 'Your journey' : 'No journey found');
  heading.tabIndex = -1; // U6
  results.append(heading);

  if (!result.found) {
    results.append(el('p', 'message', failureMessage(result, query)));
  } else {
    // U3 summary, exactly: Depart 07:00 · Arrive 07:55 · 1 change · ₹25
    const changesText = result.changes === 0
      ? 'no change'
      : result.changes === 1 ? '1 change' : `${result.changes} changes`;
    const summary = el('p', 'summary');
    summary.append(
      'Depart ', timeEl(result.depart),
      ' · Arrive ', timeEl(result.arrive),
      ` · ${changesText} · ₹${result.fare}`,
    );
    results.append(summary);

    const list = el('ol', 'legs');
    result.legs.forEach((leg, i) => {
      const item = el('li', 'leg');
      const line = el('p', 'leg-line');
      line.append(
        timeEl(leg.depart), ` ${jettyName(leg.from)} → `,
        timeEl(leg.arrive), ` ${jettyName(leg.to)}`,
      );
      item.append(line, el('p', 'route-name', routeName(leg.route)));

      const next = result.legs[i + 1];
      if (next) {
        const wait = minutesBetween(leg.arrive, next.depart);
        item.append(el('p', 'change', `Change at ${jettyName(leg.to)}: wait ${wait} min`));
      }
      list.append(item);
    });
    results.append(list);
  }

  renderAlerts(query);
  renderCopyLink();
  if (focus) heading.focus(); // U6: focus to results heading after a search
}

function search(query, options) {
  if (!data) return;
  render(planJourney(data, query), query, options);
}

/** U9: data failed to load - message plus Try again, never an empty page. */
function renderLoadError() {
  results.replaceChildren();
  const heading = el('h2', 'results-heading', 'Timetable unavailable');
  heading.tabIndex = -1;
  const retry = el('button', 'primary', 'Try again');
  retry.type = 'button';
  retry.addEventListener('click', () => init({ focusResults: true }));
  results.append(
    heading,
    el('p', 'message', 'The timetable could not be loaded. Please try again.'),
    retry,
  );
}

form.addEventListener('submit', (event) => {
  event.preventDefault(); // U2: no reload
  const query = currentQuery();
  window.history.pushState(null, '', toSearch(query));
  search(query);
});

// U1: Swap must not submit (type="button" in the HTML, plus this handler).
swapButton.addEventListener('click', () => {
  const f = form.elements;
  [f.from.value, f.to.value] = [f.to.value, f.from.value];
});

// U2: Back / Forward restore form values and results.
window.addEventListener('popstate', () => {
  const query = readQuery(window.location.search);
  if (!query) {
    form.reset();
    results.replaceChildren();
    return;
  }
  fillForm(query);
  search(query);
});

async function init({ focusResults = false } = {}) {
  try {
    data = await loadData();
  } catch {
    data = null;
    renderLoadError();
    return;
  }
  fillJetties(data.network);
  // U2: shared link - fill the form and show the result at once.
  // Broken parameters still go through planJourney, which returns
  // bad-query / unknown-jetty, so the page always explains itself.
  const query = readQuery(window.location.search);
  if (query) {
    fillForm(query);
    search(query, { focus: focusResults });
  } else if (focusResults) {
    results.replaceChildren();
  }
}

init();
