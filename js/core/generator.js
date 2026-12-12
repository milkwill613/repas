// Générateur de semaine : glouton avec score, départage pseudo-aléatoire par graine.
//
// Contraintes dures : type de repas compatible, temps de préparation ≤ temps disponible,
// aucun ingrédient exclu, repas actif, pas de doublon dans la semaine, créneaux verrouillés intacts.
//
// Ordre de relâchement documenté, quand un créneau n'a aucun candidat :
//   1. strict ;
//   2. doublon autorisé ;
//   3. temps dépassé autorisé (on prend les repas les plus courts), sans doublon ;
//   4. temps dépassé et doublon autorisés ;
//   5. sinon le créneau reste vide.
// Le type de repas, les exclusions et l'état actif ne sont jamais relâchés.

import { mulberry32 } from './rng.js';
import { addDays, dayIndex, dayKey, DAY_LABELS, weekDates } from './dates.js';
import { MEAL_TYPES, SLOT_LABELS_LOWER, emptySlot, inSeason, seasonOf } from './model.js';

// Poids des contraintes souples
export const WEIGHTS = {
  recent: -6, // repas servi dans les semaines précédentes
  preferredTag: 2, // par tag préféré
  overCap: -12, // dépassement d'un plafond maxPerTag
  offSeason: -10, // repas hors saison à la date du créneau
  variety: -1.5, // par occurrence d'un tag déjà présent dans la semaine
  jitter: 3, // amplitude du départage aléatoire
};

const slotOrder = (s) => dayIndex(s.date) * 3 + MEAL_TYPES.indexOf(s.slotType);
const slotKey = (s) => `${s.date}|${s.slotType}`;

export function slotLabel(slot) {
  return `${DAY_LABELS[dayIndex(slot.date)]} ${SLOT_LABELS_LOWER[slot.slotType]}`;
}

export function availableMinutes(prefs, date, slotType) {
  const m = prefs.cookingMinutesByDay?.[dayKey(date)]?.[slotType];
  return Number.isFinite(m) ? m : Infinity;
}

export function hasExcludedIngredient(meal, excludedIds) {
  if (!excludedIds || excludedIds.length === 0) return false;
  const ex = new Set(excludedIds);
  return meal.ingredients.some((x) => ex.has(x.ingredientId));
}

/** Repas éligibles sans tenir compte du temps ni des doublons (contraintes jamais relâchées). */
function baseEligible(meal, slotType, prefs) {
  return meal.active !== false && meal.mealTypes.includes(slotType)
    && !hasExcludedIngredient(meal, prefs.excludedIngredientIds);
}

/** Identifiants des repas servis dans les `n` semaines précédant `weekStart`. */
export function recentMealIdsFromWeeks(weeks, weekStart, n) {
  const starts = new Set();
  for (let k = 1; k <= n; k += 1) starts.add(addDays(weekStart, -7 * k));
  const ids = new Set();
  for (const w of weeks || []) {
    if (!starts.has(w.weekStart)) continue;
    for (const s of w.slots) if (s.mealId) ids.add(s.mealId);
  }
  return [...ids];
}

/** Liste des créneaux de la semaine selon les créneaux actifs. */
export function weekSlotSkeleton(weekStart, prefs) {
  const out = [];
  for (const date of weekDates(weekStart)) {
    const enabled = prefs.enabledSlots?.[dayKey(date)] || [];
    for (const type of MEAL_TYPES) if (enabled.includes(type)) out.push(emptySlot(date, type));
  }
  return out;
}

/** Score « souple » d'un repas pour un créneau, sans le départage aléatoire. */
export function scoreMeal(meal, ctx, date) {
  let score = date && !inSeason(meal, seasonOf(date)) ? WEIGHTS.offSeason : 0;
  if (ctx.recent.has(meal.id)) score += WEIGHTS.recent;
  for (const tag of meal.tags || []) {
    if (ctx.preferred.has(tag)) score += WEIGHTS.preferredTag;
    const count = ctx.tagCounts.get(tag) || 0;
    const cap = ctx.maxPerTag[tag];
    if (Number.isFinite(cap) && count >= cap) score += WEIGHTS.overCap;
    score += WEIGHTS.variety * count;
  }
  return score;
}

function makeContext(prefs, recentMealIds) {
  return {
    recent: new Set(recentMealIds || []),
    preferred: new Set(prefs.preferredTags || []),
    maxPerTag: prefs.maxPerTag || {},
    tagCounts: new Map(),
    used: new Set(),
  };
}

function useMeal(ctx, meal) {
  ctx.used.add(meal.id);
  for (const tag of meal.tags || []) ctx.tagCounts.set(tag, (ctx.tagCounts.get(tag) || 0) + 1);
}

/**
 * Génère une semaine.
 * @param {object} input
 * @param {Array} input.meals catalogue
 * @param {object} input.prefs préférences normalisées
 * @param {string} input.weekStart lundi ISO
 * @param {number} input.seed graine
 * @param {Array} [input.lockedSlots] créneaux verrouillés à conserver tels quels
 * @param {Array} [input.recentMealIds] repas des semaines précédentes
 * @returns {{slots: Array, warnings: string[]}}
 */
export function generateWeek({ meals, prefs, weekStart, seed, lockedSlots = [], recentMealIds = [] }) {
  const rng = mulberry32(seed);
  const ctx = makeContext(prefs, recentMealIds);
  const catalog = [...meals].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const byId = new Map(catalog.map((m) => [m.id, m]));
  const warnings = [];

  const locked = new Map();
  for (const s of lockedSlots) if (s.locked) locked.set(slotKey(s), { ...s });
  for (const s of locked.values()) {
    const meal = byId.get(s.mealId);
    if (meal) useMeal(ctx, meal);
  }

  const result = new Map(locked);
  const open = weekSlotSkeleton(weekStart, prefs).filter((s) => !locked.has(slotKey(s)));

  // Créneaux les plus contraints d'abord (moins de candidats), puis ordre chronologique.
  const strictCount = (s) => {
    const avail = availableMinutes(prefs, s.date, s.slotType);
    return catalog.filter((m) => baseEligible(m, s.slotType, prefs) && m.prepMinutes <= avail).length;
  };
  const ordered = open
    .map((s) => ({ slot: s, count: strictCount(s) }))
    .sort((a, b) => a.count - b.count || slotOrder(a.slot) - slotOrder(b.slot))
    .map((x) => x.slot);

  const warnedCaps = new Set();

  for (const slot of ordered) {
    const label = slotLabel(slot);
    const avail = availableMinutes(prefs, slot.date, slot.slotType);
    const base = catalog.filter((m) => baseEligible(m, slot.slotType, prefs));
    const fitsTime = (m) => m.prepMinutes <= avail;
    const fresh = (m) => !ctx.used.has(m.id);

    let candidates = base.filter((m) => fitsTime(m) && fresh(m));
    let relax = null;
    if (candidates.length === 0) {
      candidates = base.filter(fitsTime);
      relax = 'duplicate';
    }
    if (candidates.length === 0) {
      const pool = base.filter(fresh).length ? base.filter(fresh) : base;
      relax = base.filter(fresh).length ? 'time' : 'time+duplicate';
      const minPrep = Math.min(...pool.map((m) => m.prepMinutes));
      candidates = pool.filter((m) => m.prepMinutes === minPrep);
    }
    if (candidates.length === 0) {
      warnings.push(`${label} : aucun repas compatible (type, exclusions ou repas inactifs), créneau laissé vide.`);
      result.set(slotKey(slot), slot);
      continue;
    }

    // Score souple + départage aléatoire déterministe
    let best = null;
    let bestScore = -Infinity;
    for (const meal of candidates) {
      const s = scoreMeal(meal, ctx, slot.date) + rng() * WEIGHTS.jitter;
      if (s > bestScore) { bestScore = s; best = meal; }
    }

    if (relax === 'duplicate' || relax === 'time+duplicate') {
      warnings.push(`${label} : plus aucun repas différent possible, « ${best.name} » est proposé une deuxième fois.`);
    }
    if (relax === 'time' || relax === 'time+duplicate') {
      const limit = Number.isFinite(avail) ? avail : 0;
      warnings.push(`${label} : aucun repas de ${limit} minutes ou moins, repas de ${best.prepMinutes} minutes proposé (« ${best.name} »).`);
    }
    for (const tag of best.tags || []) {
      const cap = ctx.maxPerTag[tag];
      if (Number.isFinite(cap) && (ctx.tagCounts.get(tag) || 0) >= cap && !warnedCaps.has(tag)) {
        warnedCaps.add(tag);
        warnings.push(`Plafond « ${tag} » (${cap} par semaine) dépassé, faute d'autre choix.`);
      }
    }

    useMeal(ctx, best);
    result.set(slotKey(slot), { ...slot, mealId: best.id });
  }

  const slots = [...result.values()].sort((a, b) => a.date.localeCompare(b.date) || slotOrder(a) - slotOrder(b));
  // Les avertissements suivent l'ordre chronologique pour la lecture.
  return { slots, warnings: sortWarnings(warnings) };
}

function sortWarnings(list) {
  const rank = (w) => {
    const i = DAY_LABELS.findIndex((d) => w.startsWith(`${d} `));
    return i < 0 ? 99 : i;
  };
  return list.map((w, i) => ({ w, i })).sort((a, b) => rank(a.w) - rank(b.w) || a.i - b.i).map((x) => x.w);
}

/**
 * Candidats pour remplacer le repas d'un créneau, triés par pertinence.
 * Chaque entrée indique les contraintes non respectées (issues) pour l'affichage.
 */
export function rankCandidates({ meals, prefs, week, slot, recentMealIds = [] }) {
  const ctx = makeContext(prefs, recentMealIds);
  const byId = new Map(meals.map((m) => [m.id, m]));
  for (const s of week.slots) {
    if (s.date === slot.date && s.slotType === slot.slotType) continue;
    const meal = byId.get(s.mealId);
    if (meal) useMeal(ctx, meal);
  }
  const avail = availableMinutes(prefs, slot.date, slot.slotType);
  return meals
    .filter((m) => baseEligible(m, slot.slotType, prefs) && m.id !== slot.mealId)
    .map((meal) => {
      // Les contraintes dures non respectées pèsent lourd ; le reste suit le score souple.
      const hard = [];
      if (meal.prepMinutes > avail) hard.push(`trop long (${meal.prepMinutes} > ${avail} min)`);
      if (ctx.used.has(meal.id)) hard.push('déjà dans la semaine');
      const issues = [...hard];
      if (ctx.recent.has(meal.id)) issues.push('servi récemment');
      if (!inSeason(meal, seasonOf(slot.date))) issues.push('hors saison');
      const score = scoreMeal(meal, ctx, slot.date) - hard.length * 20;
      return { meal, score, issues };
    })
    .sort((a, b) => b.score - a.score || a.meal.name.localeCompare(b.meal.name, 'fr'));
}
