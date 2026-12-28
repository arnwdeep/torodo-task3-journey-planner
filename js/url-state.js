// url-state.js - keep the search in the address bar (rule U2 in docs/ui-requirements.md).
// Both functions are pure, so the tests can call them without a browser.

const KEYS = ['from', 'to', 'date', 'time'];

/**
 * Read from, to, date and time from a search string such as
 * "?from=BHG&to=KTG&date=2027-01-15&time=07:00".
 * Return an object with exactly those four keys (a missing one becomes ""),
 * or null if none of the four is present.
 */
export function readQuery(search) {
  const params = new URLSearchParams(search || '');
  if (!KEYS.some((key) => params.has(key))) return null;
  const query = {};
  for (const key of KEYS) query[key] = params.get(key) ?? '';
  return query;
}

/**
 * Build the search string, always in the order from, to, date, time:
 * {from:"BHG", to:"KTG", date:"2027-01-15", time:"07:00"} -> "?from=BHG&to=KTG&date=2027-01-15&time=07:00"
 * The colon in the time is left unencoded, matching U2's example.
 */
export function toSearch(query) {
  const parts = KEYS.map(
    (key) => `${key}=${encodeURIComponent(query?.[key] ?? '').replace(/%3A/gi, ':')}`,
  );
  return `?${parts.join('&')}`;
}
