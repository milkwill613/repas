// Liste de courses : calcul, fusion, conversion d'unités, tri par magasin et par rayon.
import { bestDisplay, formatQuantity, round, toBase } from './units.js';
import { effectivePortions } from './model.js';

export const OTHER_STORE_ID = '__other__';
export const NO_AISLE_ID = '__no_aisle__';
export const MANUAL_AISLE_ID = '__manual__';

export function slotPortions(slot, household) {
  return Number.isFinite(slot.servingsOverride) && slot.servingsOverride > 0
    ? slot.servingsOverride
    : effectivePortions(household);
}

/** Quantités d'un repas mises à l'échelle pour un nombre de portions. */
export function scaleMealIngredients(meal, portions) {
  const factor = meal.servings > 0 ? portions / meal.servings : 1;
  return meal.ingredients.map((x) => ({ ...x, quantity: round(x.quantity * factor) }));
}

/**
 * Calcule les articles à partir de tous les créneaux remplis (verrouillés ou non).
 * Un même ingrédient est fusionné par famille d'unités ; les familles incompatibles
 * (pièce et g par exemple) restent sur des lignes séparées.
 */
export function computeShoppingItems({ slots, meals, ingredients, household }) {
  const mealById = new Map(meals.map((m) => [m.id, m]));
  const ingById = new Map(ingredients.map((i) => [i.id, i]));
  const acc = new Map();
  for (const slot of slots) {
    const meal = mealById.get(slot.mealId);
    if (!meal) continue;
    for (const line of scaleMealIngredients(meal, slotPortions(slot, household))) {
      const ing = ingById.get(line.ingredientId);
      if (!ing || !(line.quantity > 0)) continue;
      const base = toBase(line.quantity, line.unit);
      const key = `${ing.id}|${base.family}`;
      const entry = acc.get(key) || {
        key, ingredientId: ing.id, name: ing.name, family: base.family, baseUnit: base.unit,
        baseQuantity: 0, pantry: Boolean(ing.pantry), storeId: ing.storeId || null,
        aisleId: ing.aisleId || null, meals: [],
      };
      entry.baseQuantity += base.quantity;
      if (!entry.meals.includes(meal.name)) entry.meals.push(meal.name);
      acc.set(key, entry);
    }
  }
  return [...acc.values()]
    .map(({ baseQuantity, baseUnit, ...rest }) => ({ ...rest, ...bestDisplay(rest.family, baseQuantity, baseUnit) }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

/** Signature comparable d'une liste (pour détecter qu'un recalcul est nécessaire). */
export function itemsSignature(items) {
  return items.map((x) => `${x.key}:${x.quantity}${x.unit}:${x.storeId}:${x.aisleId}`).join(';');
}

/**
 * Regroupe par magasin (ordre du catalogue, « Autres » en dernier), puis par rayon
 * selon l'ordre des rayons du magasin. Les articles sans rayon et les ajouts manuels
 * viennent en fin de magasin.
 */
export function groupShoppingItems({ items, manualItems = [], stores, includePantry = false }) {
  const storeById = new Map(stores.map((s) => [s.id, s]));
  const groups = new Map();
  const groupFor = (storeId) => {
    const sid = storeById.has(storeId) ? storeId : OTHER_STORE_ID;
    if (!groups.has(sid)) {
      const store = storeById.get(sid);
      groups.set(sid, { storeId: sid, name: store ? store.name : 'Autres', sections: new Map() });
    }
    return groups.get(sid);
  };
  const sectionFor = (group, aisleId, name, order) => {
    if (!group.sections.has(aisleId)) group.sections.set(aisleId, { aisleId, name, order, items: [] });
    return group.sections.get(aisleId);
  };

  for (const item of items) {
    if (item.pantry && !includePantry) continue;
    const group = groupFor(item.storeId);
    const store = storeById.get(group.storeId);
    const idx = store ? store.aisles.findIndex((a) => a.id === item.aisleId) : -1;
    const section = idx >= 0
      ? sectionFor(group, item.aisleId, store.aisles[idx].name, idx)
      : sectionFor(group, NO_AISLE_ID, 'Sans rayon', 1e6);
    section.items.push({ ...item, label: formatQuantity(item.quantity, item.unit) });
  }
  for (const m of manualItems) {
    const group = groupFor(m.storeId);
    sectionFor(group, MANUAL_AISLE_ID, 'Ajouts', 1e7).items.push({
      key: `m:${m.id}`, manualId: m.id, name: m.name, label: m.quantity || '', manual: true, meals: [],
    });
  }

  const storeIndex = (id) => (id === OTHER_STORE_ID ? 1e6 : stores.findIndex((s) => s.id === id));
  return [...groups.values()]
    .sort((a, b) => storeIndex(a.storeId) - storeIndex(b.storeId))
    .map((g) => ({
      storeId: g.storeId,
      name: g.name,
      sections: [...g.sections.values()]
        .sort((a, b) => a.order - b.order)
        .map((s) => ({
          aisleId: s.aisleId, name: s.name,
          items: s.items.sort((a, b) => a.name.localeCompare(b.name, 'fr')),
        })),
    }));
}

/** Ne garde que les coches des articles encore présents. */
export function pruneChecks(checks, keys) {
  const keep = new Set(keys);
  const out = {};
  for (const [k, v] of Object.entries(checks || {})) if (v && keep.has(k)) out[k] = true;
  return out;
}

/** Texte brut des articles non cochés, pour l'envoyer par message. */
export function shoppingText(groups, checks = {}, title = 'Liste de courses') {
  const lines = [title];
  for (const g of groups) {
    const items = g.sections.flatMap((s) => s.items).filter((i) => !checks[i.key]);
    if (items.length === 0) continue;
    lines.push('', g.name.toUpperCase());
    for (const i of items) lines.push(`- ${i.name}${i.label ? ` : ${i.label}` : ''}`);
  }
  if (lines.length === 1) lines.push('', 'Tout est coché.');
  return lines.join('\n');
}
