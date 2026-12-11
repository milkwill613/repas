import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { canonicalize, emptyState, exportState, importState, migrate, SCHEMA_VERSION, validateState } from '../js/core/schema.js';
import { addSampleData, removeSampleData, SAMPLE_INGREDIENTS, SAMPLE_MEALS } from '../js/core/sample.js';
import { generateWeek } from '../js/core/generator.js';
import { newIdea, newMeal } from '../js/core/model.js';
import { APP_VERSION } from '../js/version.js';

function fullState() {
  const s = addSampleData(emptyState());
  const { slots, warnings } = generateWeek({ meals: s.meals, prefs: s.prefs, weekStart: '2026-12-07', seed: 1 });
  s.weeks.push({
    weekStart: '2026-12-07', seed: 1, slots, warnings, shoppingChecks: { 'sample-ing-pates|mass': true },
    manualItems: [{ id: 'm1', name: 'Piles', quantity: '4', storeId: null }], drawHistory: [{ seed: 0, slots: [], warnings: [] }],
    shoppingList: null,
  });
  s.ideas.push(newIdea({ title: 'Tajine' }));
  s.meals.push(newMeal({ name: 'Mon plat', tags: ['maison'] }));
  s.prefs.household.childPortion = 0.7;
  s.prefs.maxPerTag = { 'pâtes': 2 };
  return s;
}

test('données d’exemple : ~15 repas, ~40 ingrédients, toutes les références valides', () => {
  assert.ok(SAMPLE_MEALS.length >= 15);
  assert.ok(SAMPLE_INGREDIENTS.length >= 40);
  const ids = new Set(SAMPLE_INGREDIENTS.map((i) => i.id));
  for (const m of SAMPLE_MEALS) for (const x of m.ingredients) assert.ok(ids.has(x.ingredientId), x.ingredientId);
});

test('aller-retour export → import : même état', () => {
  const s = canonicalize(fullState());
  const text = JSON.stringify(exportState(s));
  assert.deepEqual(importState(text), s);
  // Un second aller-retour donne exactement le même fichier (hors date d'export)
  const now = new Date('2026-12-11T10:00:00Z');
  assert.equal(JSON.stringify(exportState(importState(text), now)), JSON.stringify(exportState(s, now)));
});

test('ordre des magasins choisi par l’utilisateur conservé (champ order)', () => {
  const s = fullState();
  s.stores = [...s.stores].reverse().map((x, i) => ({ ...x, order: i }));
  const back = importState(JSON.stringify(exportState(s)));
  assert.deepEqual(back.stores.map((x) => x.id), s.stores.map((x) => x.id));
  // Même si la base relit les magasins triés par identifiant
  const shuffled = { ...s, stores: [...s.stores].sort((a, b) => a.id.localeCompare(b.id)) };
  assert.deepEqual(canonicalize(shuffled).stores.map((x) => x.id), s.stores.map((x) => x.id));
});

test('migration d’un export v0 (sans schemaVersion)', () => {
  const v0 = {
    app: 'repas-semaine',
    data: {
      meals: [{ id: 'a', name: 'Soupe', mealTypes: ['dinner'], servings: 2, prepMinutes: 10, ingredients: [] }],
      ideas: [{ id: 'i', title: 'Idée' }],
      prefs: { household: { adults: 1 } },
    },
  };
  const s = importState(v0);
  assert.equal(s.meals[0].recipe, null);
  assert.equal(s.meals[0].active, true);
  assert.equal(s.ideas[0].convertedMealId, null);
  assert.deepEqual(s.stores, []);
  assert.equal(s.prefs.household.adults, 1);
  assert.equal(s.prefs.household.childPortion, 0.6);
  assert.equal(migrate({}).schemaVersion, SCHEMA_VERSION);
  // Migrer des données déjà à jour ne change rien
  const cur = { ...fullState(), schemaVersion: SCHEMA_VERSION };
  assert.deepEqual(migrate(cur), cur);
});

test('import refusé : fichier étranger, version future, structure invalide', () => {
  assert.throws(() => importState('pas du json'), /JSON valide/);
  assert.throws(() => importState({ app: 'autre', data: {} }), /export/);
  assert.throws(() => importState({ app: 'repas-semaine', schemaVersion: 99, data: {} }), /plus récente/);
  assert.throws(() => importState({ app: 'repas-semaine', schemaVersion: 1, data: { ...emptyState(), meals: [{ id: 1 }] } }), /Import refusé/);
  assert.deepEqual(validateState(emptyState()), []);
});

test('suppression des données d’exemple sans toucher aux données de l’utilisateur', () => {
  const s = fullState();
  s.meals.push(newMeal({ name: 'Perso', ingredients: [{ ingredientId: 'sample-ing-riz', quantity: 100, unit: 'g' }] }));
  const { state: out, kept } = removeSampleData(s);
  assert.ok(out.meals.every((m) => !m.sample));
  assert.equal(out.meals.length, 2);
  assert.deepEqual(out.ingredients.map((i) => i.id), ['sample-ing-riz']);
  assert.equal(out.stores.length, 1); // le supermarché, qui porte encore le riz
  assert.equal(kept, 2);
  assert.equal(out.ideas.length, 1);
  assert.ok(out.weeks[0].slots.every((x) => x.mealId === null));
  // Recharger ne duplique rien
  const again = addSampleData(addSampleData(out));
  assert.equal(again.meals.filter((m) => m.sample).length, SAMPLE_MEALS.length);
});

test('version de l’app identique dans js/version.js et sw.js', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, new RegExp(`CACHE_VERSION = '${APP_VERSION.replace(/\./g, '\\.')}'`));
});

test('le service worker met en cache tous les fichiers de l’app, et pas le brief', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const listed = [...sw.matchAll(/'\.\/([^']*)'/g)].map((x) => x[1]);
  const root = new URL('../', import.meta.url);
  for (const f of listed) if (f) assert.ok(existsSync(new URL(f, root)), `manquant : ${f}`);
  const walk = (dir) => readdirSync(new URL(dir, root), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(`${dir}${e.name}/`) : [`${dir}${e.name}`]));
  for (const f of [...walk('js/'), ...walk('icons/'), 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest']) {
    assert.ok(listed.includes(f), `absent du cache : ${f}`);
  }
  assert.ok(!sw.includes('PROMPT'));
});
