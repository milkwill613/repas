import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeShoppingItems, groupShoppingItems, pruneChecks, shoppingText, OTHER_STORE_ID,
} from '../js/core/shopping.js';
import { formatQuantity, toBase, bestDisplay } from '../js/core/units.js';
import { effectivePortions } from '../js/core/model.js';

const household = { adults: 2, children: 2, childPortion: 0.6 };
const stores = [
  { id: 'super', name: 'Supermarché', aisles: [{ id: 'a1', name: 'Frais' }, { id: 'a2', name: 'Épicerie' }] },
  { id: 'prim', name: 'Primeur', aisles: [{ id: 'b1', name: 'Légumes' }] },
];
const ingredients = [
  { id: 'farine', name: 'Farine', storeId: 'super', aisleId: 'a2', pantry: false },
  { id: 'lait', name: 'Lait', storeId: 'super', aisleId: 'a1', pantry: false },
  { id: 'oignon', name: 'Oignon', storeId: 'prim', aisleId: 'b1', pantry: false },
  { id: 'huile', name: 'Huile', storeId: 'super', aisleId: 'a2', pantry: true },
  { id: 'sucre', name: 'Sucre', storeId: 'super', aisleId: 'a2', pantry: false },
  { id: 'mystere', name: 'Épice mystère', storeId: null, aisleId: null, pantry: false },
];
const m = (id, ingredientsList, servings = 4) => ({ id, name: id, mealTypes: ['lunch'], servings, ingredients: ingredientsList, prepMinutes: 10, tags: [], active: true });
const meals = [
  m('A', [
    { ingredientId: 'farine', quantity: 800, unit: 'g' },
    { ingredientId: 'lait', quantity: 50, unit: 'cl' },
    { ingredientId: 'oignon', quantity: 2, unit: 'piece' },
    { ingredientId: 'huile', quantity: 2, unit: 'cas' },
    { ingredientId: 'sucre', quantity: 2, unit: 'cac' },
  ]),
  m('B', [
    { ingredientId: 'farine', quantity: 0.2, unit: 'kg' },
    { ingredientId: 'lait', quantity: 0.5, unit: 'l' },
    { ingredientId: 'oignon', quantity: 100, unit: 'g' },
    { ingredientId: 'sucre', quantity: 1, unit: 'cas' },
    { ingredientId: 'mystere', quantity: 1, unit: 'pincee' },
  ]),
];
const slot = (mealId, servingsOverride = null) => ({ date: '2026-12-07', slotType: 'lunch', mealId, locked: false, done: false, servingsOverride });
// portions 4 = servings 4 : facteur 1 pour tester la fusion sans mise à l'échelle
const items = computeShoppingItems({ slots: [slot('A', 4), slot('B', 4)], meals, ingredients, household });
const find = (key) => items.find((i) => i.key === key);

test('portions effectives par défaut : 3,2', () => {
  assert.equal(effectivePortions(household), 3.2);
});

test('conversions de base', () => {
  assert.deepEqual(toBase(1.5, 'kg'), { family: 'mass', unit: 'g', quantity: 1500 });
  assert.deepEqual(toBase(2, 'cl'), { family: 'volume', unit: 'ml', quantity: 20 });
  assert.deepEqual(toBase(1, 'cas'), { family: 'spoon', unit: 'cac', quantity: 3 });
  assert.deepEqual(bestDisplay('volume', 1000, 'ml'), { quantity: 1, unit: 'l' });
});

test('fusion g + kg en kg', () => {
  assert.deepEqual([find('farine|mass').quantity, find('farine|mass').unit], [1, 'kg']);
});

test('fusion cl + l en l', () => {
  assert.deepEqual([find('lait|volume').quantity, find('lait|volume').unit], [1, 'l']);
});

test('fusion c. à café + c. à soupe', () => {
  const s = find('sucre|spoon');
  assert.equal(s.unit, 'cas');
  assert.ok(Math.abs(s.quantity - 5 / 3) < 0.001);
  assert.equal(formatQuantity(s.quantity, s.unit), '1,5 c. à soupe');
});

test('unités incompatibles : lignes séparées, sans conversion', () => {
  assert.equal(find('oignon|piece').quantity, 2);
  assert.equal(find('oignon|mass').quantity, 100);
  assert.equal(items.filter((i) => i.ingredientId === 'oignon').length, 2);
});

test('mise à l’échelle selon les portions du foyer et du créneau', () => {
  const r = computeShoppingItems({ slots: [slot('A')], meals, ingredients, household });
  assert.equal(r.find((i) => i.key === 'farine|mass').quantity, 640); // 800 × 3,2 / 4
  const r2 = computeShoppingItems({ slots: [slot('A', 2)], meals, ingredients, household });
  assert.equal(r2.find((i) => i.key === 'farine|mass').quantity, 400);
});

test('créneaux vides ignorés, verrouillés inclus', () => {
  const r = computeShoppingItems({ slots: [slot(null), { ...slot('B', 4), locked: true }], meals, ingredients, household });
  assert.ok(r.length > 0 && r.every((i) => i.meals.includes('B')));
});

test('arrondis d’affichage adaptés à l’achat', () => {
  assert.equal(formatQuantity(3.2, 'piece'), '3,5 pièces');
  assert.equal(formatQuantity(0.8, 'piece'), '1 pièce');
  assert.equal(formatQuantity(6.4, 'tranche'), '7 tranches');
  assert.equal(formatQuantity(1283, 'g'), '1 285 g'.replace(' ', ' '));
});

test('regroupement par magasin, tri par rayon, « Autres » en dernier, pantry masqué', () => {
  const manualItems = [{ id: 'x', name: 'Piles', quantity: '4', storeId: null }, { id: 'y', name: 'Pain', quantity: '', storeId: 'super' }];
  const groups = groupShoppingItems({ items, manualItems, stores });
  assert.deepEqual(groups.map((g) => g.name), ['Supermarché', 'Primeur', 'Autres']);
  assert.deepEqual(groups[0].sections.map((s) => s.name), ['Frais', 'Épicerie', 'Ajouts']);
  assert.ok(!groups[0].sections[1].items.some((i) => i.name === 'Huile'));
  assert.equal(groups[2].storeId, OTHER_STORE_ID);
  assert.deepEqual(groups[2].sections[0].items.map((i) => i.name), ['Épice mystère']);
  assert.deepEqual(groups[2].sections[1].items.map((i) => i.key), ['m:x']);

  const withPantry = groupShoppingItems({ items, stores, includePantry: true });
  assert.ok(withPantry[0].sections[1].items.some((i) => i.name === 'Huile'));
});

test('ordre des rayons modifié : le tri suit', () => {
  const reordered = [{ ...stores[0], aisles: [stores[0].aisles[1], stores[0].aisles[0]] }, stores[1]];
  const groups = groupShoppingItems({ items, stores: reordered });
  assert.deepEqual(groups[0].sections.map((s) => s.name), ['Épicerie', 'Frais']);
});

test('recalcul : les coches des articles toujours présents sont conservées', () => {
  const checks = { 'farine|mass': true, 'disparu|mass': true, 'm:x': true };
  assert.deepEqual(pruneChecks(checks, [...items.map((i) => i.key), 'm:x']), { 'farine|mass': true, 'm:x': true });
});

test('texte brut sans les articles cochés', () => {
  const groups = groupShoppingItems({ items, stores });
  const txt = shoppingText(groups, { 'farine|mass': true }, 'Courses');
  assert.ok(txt.startsWith('Courses\n\nSUPERMARCHÉ\n- Lait : 1 l'));
  assert.ok(!txt.includes('Farine'));
  assert.ok(txt.includes('PRIMEUR'));
});
