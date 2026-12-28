// planner.js - the journey planner. Follows docs/planner-rules.md (R1-R10) exactly.
import { toMinutes } from './time.js';
import { activeServices, isCancelled, isJettyClosed } from './calendar.js';

/** True only for a real calendar date written YYYY-MM-DD (R1/R2). */
function isRealDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** True only for HH:MM, two digits each, 00:00-23:59 (R1/R2). */
function isValidTime(timeStr) {
  return typeof timeStr === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(timeStr);
}

/**
 * Adult fare in rupees for one leg (rule R9).
 * @param {object} fares            data/fares.json
 * @param {string} routeId          "R1" ... "R4"
 * @param {number} stopsTravelled   1 = got off at the next stop
 * @param {string} departHHMM       departure time of this leg, e.g. "22:40" or "24:00"
 */
export function legFare(fares, routeId, stopsTravelled, departHHMM) {
  const fare = fares.routes[routeId];
  let amount = fare.type === 'flat' ? fare.adult : fare.adult[stopsTravelled - 1];
  const nightFrom = fares.night_surcharge?.from ?? '22:00';
  if (toMinutes(departHHMM) >= toMinutes(nightFrom)) {
    amount += fares.night_surcharge?.adult ?? 0;
  }
  return amount;
}

/** R8 ordering: negative if journey a is better than journey b. */
function compareJourneys(a, b) {
  if (a.arriveMin !== b.arriveMin) return a.arriveMin - b.arriveMin; // earliest arrival
  if (a.legs.length !== b.legs.length) return a.legs.length - b.legs.length; // fewer changes
  if (a.departMin !== b.departMin) return b.departMin - a.departMin; // later departure
  const ka = a.legs.map((l) => l.trip).join('+');
  const kb = b.legs.map((l) => l.trip).join('+');
  return ka < kb ? -1 : ka > kb ? 1 : 0; // smaller joined trip ids
}

/**
 * Find the best journey.
 * @param {{network: object, alerts: object, fares: object}} data  the three files in data/
 * @param {{from: string, to: string, date: string, time: string}} query
 * @returns {object} see "Result format" in docs/planner-rules.md
 *
 * Pure: no DOM, no fetch, no Date.now(), and `data` is not changed.
 */
export function planJourney(data, query) {
  const { network, alerts, fares } = data;
  const q = query || {};

  // R2 checks, in order; stop at the first failure.
  if (!isRealDate(q.date) || !isValidTime(q.time)) {
    return { found: false, reason: 'bad-query' };
  }
  const jetties = new Map(network.jetties.map((j) => [j.code, j]));
  if (!jetties.has(q.from) || !jetties.has(q.to)) {
    return { found: false, reason: 'unknown-jetty' };
  }
  if (q.from === q.to) return { found: false, reason: 'same-jetty' };
  if (q.date < network.valid_from || q.date > network.valid_to) {
    return { found: false, reason: 'outside-timetable' };
  }
  if (isJettyClosed(alerts, q.from, q.date) || isJettyClosed(alerts, q.to, q.date)) {
    return { found: false, reason: 'jetty-closed' };
  }

  // R3/R4: only trips of this service date that actually run.
  const services = activeServices(network, q.date);
  const running = network.trips.filter(
    (trip) => services.has(trip.service) && !isCancelled(alerts, trip.id, q.date),
  );

  // R2.6: is there any boat you can board at `from` at any time that day?
  const canBoardAtFrom = running.some((trip) =>
    trip.stops.some((stop) => stop.jetty === q.from && stop.dep !== null));
  if (!canBoardAtFrom) return { found: false, reason: 'no-service' };

  const startMin = toMinutes(q.time);
  let best = null;

  // Exhaustive search over at most 3 boats (R7). The network is small
  // (226 trips), so checking every allowed journey and ranking with R8
  // is simple and exact - no greedy "next boat" shortcut, which would
  // miss the later-departure tie-break and cancelled connections.
  function search(currentJetty, earliestBoardMin, visited, legs) {
    if (legs.length >= 3) return;
    for (const trip of running) {
      const boardIdx = trip.stops.findIndex(
        (stop) => stop.jetty === currentJetty && stop.dep !== null,
      );
      if (boardIdx === -1) continue;
      if (legs.some((leg) => leg.trip === trip.id)) continue; // never reuse a trip
      const board = trip.stops[boardIdx];
      if (toMinutes(board.dep) < earliestBoardMin) continue; // R6 / R7 change time

      for (let i = boardIdx + 1; i < trip.stops.length; i += 1) {
        const stop = trip.stops[i];
        if (stop.arr === null) continue; // cannot get off here (R5)
        if (visited.has(stop.jetty)) continue; // never revisit a jetty (R7)
        if (isJettyClosed(alerts, stop.jetty, q.date)) continue; // R5

        const leg = {
          trip: trip.id,
          route: trip.route,
          from: currentJetty,
          to: stop.jetty,
          depart: board.dep,
          arrive: stop.arr,
          stopsTravelled: i - boardIdx,
        };
        const nextLegs = [...legs, leg];

        if (stop.jetty === q.to) {
          const candidate = {
            legs: nextLegs,
            departMin: toMinutes(nextLegs[0].depart),
            arriveMin: toMinutes(leg.arrive),
          };
          if (!best || compareJourneys(candidate, best) < 0) best = candidate;
        } else if (nextLegs.length < 3) {
          const changeMin = jetties.get(stop.jetty).min_change_min;
          search(
            stop.jetty,
            toMinutes(stop.arr) + changeMin,
            new Set([...visited, stop.jetty]),
            nextLegs,
          );
        }
      }
    }
  }

  search(q.from, startMin, new Set([q.from]), []);

  if (!best) return { found: false, reason: 'no-more-today' };

  const legs = best.legs.map(({ stopsTravelled, ...leg }) => leg);
  const fare = best.legs.reduce(
    (sum, leg) => sum + legFare(fares, leg.route, leg.stopsTravelled, leg.depart),
    0,
  );
  return {
    found: true,
    depart: legs[0].depart,
    arrive: legs[legs.length - 1].arrive,
    changes: legs.length - 1,
    fare,
    legs,
  };
}
