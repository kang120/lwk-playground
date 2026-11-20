import { itinerary } from './itinerary-data.js';
export { itinerary };

export function icelandDateKey(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: itinerary.timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function itineraryDayIndex(date, days = itinerary.days) {
  const next = days.findIndex(day => day.date >= date);
  return next < 0 ? days.length - 1 : next;
}
export function itineraryDateLabel(date) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: itinerary.timeZone, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(date + 'T12:00:00Z'));
}
export function safeItineraryLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
export function stopMapLink(stop) {
  return safeItineraryLink(stop.mapUrl) || (stop.query ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(stop.query + ', Iceland') : null);
}
export function stopReferenceLinks(stop) {
  return [...new Set(stop.links.map(safeItineraryLink).filter(url => url && url !== safeItineraryLink(stop.mapUrl)))];
}
