// Modèle de données : constantes, valeurs par défaut et fabriques d'objets.
import { DAY_KEYS } from './dates.js';
import { round } from './units.js';

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner'];
export const MEAL_TYPE_LABELS = { breakfast: 'Petit-déjeuner', lunch: 'Midi', dinner: 'Soir' };
export const SLOT_LABELS_LOWER = { breakfast: 'petit-déjeuner', lunch: 'midi', dinner: 'soir' };

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_LABELS = { spring: 'Printemps', summer: 'Été', autumn: 'Automne', winter: 'Hiver' };

/** Saison (météorologique) d'une date ISO : printemps mars-mai, été juin-août, etc. */
export function seasonOf(iso) {
  const month = Number(iso.slice(5, 7));
  return SEASONS[Math.floor(((month + 9) % 12) / 3)];
}

/** Un repas sans saison convient toute l'année. */
export function isAllYear(meal) {
  return !meal.seasons?.length || meal.seasons.length === SEASONS.length;
}

export function inSeason(meal, season) {
  return isAllYear(meal) || meal.seasons.includes(season);
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  // Repli pour les contextes sans randomUUID
  const b = new Uint8Array(16);
  globalThis.crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function defaultPrefs() {
  const enabledSlots = {};
  const cookingMinutesByDay = {};
  for (const day of DAY_KEYS) {
    const weekend = day === 'sat' || day === 'sun';
    enabledSlots[day] = ['lunch', 'dinner'];
    cookingMinutesByDay[day] = weekend
      ? { breakfast: 20, lunch: 60, dinner: 45 }
      : { breakfast: 10, lunch: 30, dinner: 40 };
  }
  return {
    household: { adults: 2, children: 2, childPortion: 0.6 },
    enabledSlots,
    cookingMinutesByDay,
    excludedIngredientIds: [],
    preferredTags: [],
    avoidRepeatWeeks: 1,
    maxPerTag: {},
  };
}

/** Complète des préférences partielles avec les valeurs par défaut. */
export function normalizePrefs(prefs = {}) {
  const d = defaultPrefs();
  const p = prefs || {};
  const out = {
    household: { ...d.household, ...(p.household || {}) },
    enabledSlots: { ...d.enabledSlots },
    cookingMinutesByDay: {},
    excludedIngredientIds: Array.isArray(p.excludedIngredientIds) ? [...p.excludedIngredientIds] : [],
    preferredTags: Array.isArray(p.preferredTags) ? [...p.preferredTags] : [],
    avoidRepeatWeeks: Number.isFinite(p.avoidRepeatWeeks) ? p.avoidRepeatWeeks : d.avoidRepeatWeeks,
    maxPerTag: { ...(p.maxPerTag || {}) },
  };
  for (const day of DAY_KEYS) {
    if (p.enabledSlots && Array.isArray(p.enabledSlots[day])) out.enabledSlots[day] = [...p.enabledSlots[day]];
    out.cookingMinutesByDay[day] = { ...d.cookingMinutesByDay[day], ...((p.cookingMinutesByDay || {})[day] || {}) };
  }
  return out;
}

/** Portions effectives : adultes + enfants × portion enfant (3,2 par défaut). */
export function effectivePortions(household) {
  const h = household || defaultPrefs().household;
  return round((Number(h.adults) || 0) + (Number(h.children) || 0) * (Number(h.childPortion) || 0), 2);
}

export function newStore(partial = {}) {
  return { id: uid(), name: '', aisles: [], ...partial };
}

export function newIngredient(partial = {}) {
  return {
    id: uid(), name: '', category: '', storeId: null, aisleId: null,
    defaultUnit: 'g', pantry: false, ...partial,
  };
}

export function newMeal(partial = {}) {
  return {
    id: uid(), name: '', mealTypes: ['lunch', 'dinner'], servings: 4, ingredients: [],
    prepMinutes: 30, tags: [], seasons: [], notes: '', recipe: null, active: true, ...partial,
  };
}

export function newIdea(partial = {}, now = new Date()) {
  return { id: uid(), title: '', notes: '', createdAt: now.toISOString(), convertedMealId: null, ...partial };
}

export function newWeek(weekStart) {
  return {
    weekStart, seed: 0, slots: [], warnings: [], shoppingChecks: {}, manualItems: [],
    drawHistory: [], shoppingList: null,
  };
}

export function emptySlot(date, slotType) {
  return { date, slotType, mealId: null, locked: false, done: false, servingsOverride: null };
}

/** Parse « pâtes, Rapide , » → ['pâtes', 'rapide'] (minuscules, sans doublon). */
export function parseTags(text) {
  const tags = String(text || '').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
  return [...new Set(tags)];
}
