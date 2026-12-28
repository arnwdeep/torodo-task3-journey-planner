// calendar.js - which services and trips run on a date.
// Rules R3 and R5 in docs/planner-rules.md.

/**
 * Monday = 0, Tuesday = 1 ... Sunday = 6, for a "YYYY-MM-DD" date.
 * Parsed from the text in UTC so the viewer's time zone can never
 * shift the weekday. (The starter returned Sunday = 0 from getDay(),
 * which mismatched the Monday-first `days` arrays, and local time
 * could shift the day for viewers west of UTC.)
 */
export function weekdayIndex(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const sundayFirst = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // Sun=0..Sat=6
  return (sundayFirst + 6) % 7; // Mon=0..Sun=6
}

/** The ids of the services that run on dateStr, as a Set. */
export function activeServices(network, dateStr) {
  const i = weekdayIndex(dateStr);
  const active = new Set();
  for (const service of network.services) {
    if (service.days[i] === 1) active.add(service.id);
  }
  // Service exceptions for this exact date: remove first, then add (R3).
  for (const exception of network.service_exceptions || []) {
    if (exception.date !== dateStr) continue;
    for (const id of exception.remove || []) active.delete(id);
    for (const id of exception.add || []) active.add(id);
  }
  return active;
}

function alertList(alerts) {
  return (alerts && alerts.alerts) || [];
}

/** true if an alert of type "cancellation" cancels this trip on this date. */
export function isCancelled(alerts, tripId, dateStr) {
  return alertList(alerts).some(
    (a) => a.type === 'cancellation'
      && (a.trip_ids || []).includes(tripId)
      && (a.dates || []).includes(dateStr),
  );
}

/** true if the jetty is closed on this date ("from" and "to" are both inclusive). */
export function isJettyClosed(alerts, jettyCode, dateStr) {
  // ISO dates compare correctly as strings.
  return alertList(alerts).some(
    (a) => a.type === 'jetty_closed'
      && a.jetty === jettyCode
      && a.from <= dateStr
      && dateStr <= a.to,
  );
}
