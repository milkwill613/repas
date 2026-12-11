// Dates stockées en ISO « YYYY-MM-DD ». Les calculs se font en UTC pour éviter
// les décalages liés aux changements d'heure.

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const DAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

export function parseISO(iso) {
  return new Date(`${iso}T00:00:00Z`);
}

export function toISO(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}

/** Index du jour, lundi = 0 … dimanche = 6. */
export function dayIndex(iso) {
  return (parseISO(iso).getUTCDay() + 6) % 7;
}

export function dayKey(iso) {
  return DAY_KEYS[dayIndex(iso)];
}

/** Lundi de la semaine contenant la date ISO donnée. */
export function mondayOf(iso) {
  return addDays(iso, -dayIndex(iso));
}

/** Date du jour (heure locale) en ISO. */
export function todayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function weekDates(weekStart) {
  return DAY_KEYS.map((_, i) => addDays(weekStart, i));
}

export function formatDay(iso) {
  return parseISO(iso).toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
  });
}

export function formatShortDate(iso) {
  return parseISO(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

export function formatWeekRange(weekStart) {
  const end = addDays(weekStart, 6);
  const opts = { day: 'numeric', month: 'long', timeZone: 'UTC' };
  const a = parseISO(weekStart).toLocaleDateString('fr-FR', opts);
  const b = parseISO(end).toLocaleDateString('fr-FR', { ...opts, year: 'numeric' });
  return `du ${a} au ${b}`;
}
