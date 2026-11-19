// Receipt time is different from the GPS fix time, especially after offline travel.
export function latestReceivedAt(points) {
  return points.reduce((latest, point) => {
    const time = typeof point.receivedAt === 'string' ? Date.parse(point.receivedAt) : NaN;
    return Number.isFinite(time) && time > 0 ? Math.max(latest || 0, time) : latest;
  }, null);
}
export function describeLocationSync({ at, confirmed, error }, format = date => new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
}).format(date)) {
  if (at != null && Number.isFinite(at) && at > 0) {
    const date = new Date(at);
    return {
      text: format(date) + (confirmed && !error ? '' : ' (last known)'),
      dateTime: date.toISOString(),
      title: 'Last location received by the backend: ' + date.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'long' }),
    };
  }
  return { text: error ? 'Unavailable' : confirmed ? 'No locations received yet' : 'Checking...', dateTime: null,
    title: 'Shows when the backend last received a new location, not when this page refreshed.' };
}
