// Versionnage du schéma, migration, validation, export et import.
import { defaultPrefs, normalizePrefs } from './model.js';

export const SCHEMA_VERSION = 1;
export const EXPORT_APP_ID = 'repas-semaine';
export const COLLECTIONS = ['stores', 'ingredients', 'meals', 'ideas', 'weeks'];

export function emptyState() {
  return { stores: [], ingredients: [], meals: [], ideas: [], weeks: [], prefs: defaultPrefs() };
}

const clone = (v) => JSON.parse(JSON.stringify(v));

// Chaque migration fait passer les données de la version N à N + 1.
// Pour ajouter les recettes détaillées : écrire migrations[1] (v1 → v2), puis SCHEMA_VERSION = 2.
const migrations = {
  // v0 : données sans numéro de version (premiers brouillons). On complète les champs manquants.
  0(data) {
    for (const k of COLLECTIONS) if (!Array.isArray(data[k])) data[k] = [];
    data.meals = data.meals.map((m) => ({
      mealTypes: ['lunch', 'dinner'], servings: 4, ingredients: [], prepMinutes: 30, tags: [],
      notes: '', active: true, ...m, recipe: m.recipe ?? null,
    }));
    data.ingredients = data.ingredients.map((i) => ({
      category: '', storeId: null, aisleId: null, defaultUnit: 'g', pantry: false, ...i,
    }));
    data.stores = data.stores.map((s, i) => ({ aisles: [], order: i, ...s }));
    data.ideas = data.ideas.map((i) => ({ notes: '', convertedMealId: null, ...i }));
    data.weeks = data.weeks.map((w) => ({
      seed: 0, slots: [], warnings: [], shoppingChecks: {}, manualItems: [], drawHistory: [],
      shoppingList: null, ...w,
    }));
    data.prefs = normalizePrefs(data.prefs);
    data.schemaVersion = 1;
    return data;
  },
};

/** Fait passer des données de n'importe quelle version connue à la version courante. */
export function migrate(input) {
  const data = clone(input);
  let v = Number.isInteger(data.schemaVersion) ? data.schemaVersion : 0;
  if (v > SCHEMA_VERSION) {
    throw new Error(`Ces données viennent d'une version plus récente de l'app (schéma ${v}).`);
  }
  while (v < SCHEMA_VERSION) {
    const step = migrations[v];
    if (!step) throw new Error(`Migration manquante depuis la version ${v}.`);
    step(data);
    v = data.schemaVersion;
  }
  return data;
}

const isStr = (v) => typeof v === 'string';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

const byKey = (key) => (a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0);

/**
 * Ordre canonique des collections, identique en mémoire et après relecture d'IndexedDB
 * (qui rend les enregistrements triés par clé). Les magasins suivent leur champ `order`.
 */
export function canonicalize(state) {
  const out = { ...state };
  out.stores = [...state.stores]
    .map((s, i) => (Number.isFinite(s.order) ? s : { ...s, order: i }))
    .sort((a, b) => a.order - b.order || byKey('id')(a, b));
  out.ingredients = [...state.ingredients].sort(byKey('id'));
  out.meals = [...state.meals].sort(byKey('id'));
  out.ideas = [...state.ideas].sort(byKey('id'));
  out.weeks = [...state.weeks].sort(byKey('weekStart'));
  return out;
}

/** Validation structurelle. Renvoie la liste des erreurs (vide si tout va bien). */
export function validateState(s) {
  const errors = [];
  if (!s || typeof s !== 'object') return ['Format invalide.'];
  for (const k of COLLECTIONS) if (!Array.isArray(s[k])) errors.push(`« ${k} » doit être une liste.`);
  if (errors.length) return errors;
  if (!s.prefs || typeof s.prefs !== 'object') errors.push('Préférences manquantes.');
  s.stores.forEach((x, i) => {
    if (!isStr(x.id) || !isStr(x.name) || !Array.isArray(x.aisles)) errors.push(`Magasin n° ${i + 1} invalide.`);
  });
  s.ingredients.forEach((x, i) => {
    if (!isStr(x.id) || !isStr(x.name)) errors.push(`Ingrédient n° ${i + 1} invalide.`);
  });
  s.meals.forEach((x, i) => {
    if (!isStr(x.id) || !isStr(x.name) || !Array.isArray(x.mealTypes) || !Array.isArray(x.ingredients)
      || !isNum(x.servings) || !isNum(x.prepMinutes)) errors.push(`Repas n° ${i + 1} invalide.`);
  });
  s.ideas.forEach((x, i) => {
    if (!isStr(x.id) || !isStr(x.title)) errors.push(`Idée n° ${i + 1} invalide.`);
  });
  s.weeks.forEach((x, i) => {
    if (!isStr(x.weekStart) || !/^\d{4}-\d{2}-\d{2}$/.test(x.weekStart) || !Array.isArray(x.slots)) {
      errors.push(`Semaine n° ${i + 1} invalide.`);
    }
  });
  return errors;
}

export function exportState(state, now = new Date()) {
  const data = {};
  for (const k of COLLECTIONS) data[k] = clone(state[k] || []);
  data.prefs = clone(state.prefs);
  return { app: EXPORT_APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), data };
}

/** Lit un export (texte ou objet), le migre et le valide. Lève une erreur lisible sinon. */
export function importState(input) {
  let obj = input;
  if (typeof input === 'string') {
    try { obj = JSON.parse(input); } catch { throw new Error('Le fichier n’est pas un JSON valide.'); }
  }
  if (!obj || obj.app !== EXPORT_APP_ID || !obj.data) {
    throw new Error('Ce fichier n’est pas un export de l’app Repas.');
  }
  const migrated = migrate({ ...obj.data, schemaVersion: obj.schemaVersion });
  const errors = validateState(migrated);
  if (errors.length) throw new Error(`Import refusé : ${errors.slice(0, 3).join(' ')}`);
  const state = {};
  for (const k of COLLECTIONS) state[k] = migrated[k];
  state.prefs = normalizePrefs(migrated.prefs);
  return canonicalize(state);
}

export function exportFileName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `repas-export-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}
