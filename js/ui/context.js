// État d'interface partagé entre les vues (non persisté).
import { mondayOf, todayISO } from '../core/dates.js';

export const ui = {
  tab: 'semaine',
  weekStart: mondayOf(todayISO()),
  catalogSection: 'meals',
  showPantry: false,
};

let renderFn = () => {};
export function setRenderer(fn) { renderFn = fn; }
export function rerender() { renderFn(); }
