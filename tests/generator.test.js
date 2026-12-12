import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWeek, recentMealIdsFromWeeks, rankCandidates } from '../js/core/generator.js';
import { mulberry32 } from '../js/core/rng.js';
import { defaultPrefs, normalizePrefs, seasonOf } from '../js/core/model.js';
import { SAMPLE_MEALS } from '../js/core/sample.js';
import { dayKey } from '../js/core/dates.js';

const WEEK = '2026-12-07'; // un lundi
const prefs = defaultPrefs();
const run = (over = {}) => generateWeek({ meals: SAMPLE_MEALS, prefs, weekStart: WEEK, seed: 42, ...over });
const meal = (id, extra = {}) => ({
  id, name: id, mealTypes: ['lunch', 'dinner'], servings: 4, ingredients: [], prepMinutes: 20,
  tags: [], notes: '', recipe: null, active: true, ...extra,
});

test('mulberry32 est déterministe', () => {
  const a = mulberry32(7); const b = mulberry32(7);
  for (let i = 0; i < 5; i += 1) assert.equal(a(), b());
});

test('même graine, mêmes entrées : même semaine', () => {
  assert.deepEqual(run(), run());
  const other = run({ seed: 43 });
  assert.equal(other.slots.length, 14);
});

test('des graines différentes varient le tirage', () => {
  const sigs = new Set();
  for (let seed = 1; seed <= 10; seed += 1) sigs.add(run({ seed }).slots.map((s) => s.mealId).join());
  assert.ok(sigs.size > 1);
});

test('semaine valide avec les données d’exemple, en moins de 200 ms, sans avertissement', () => {
  const t0 = performance.now();
  const { slots, warnings } = run();
  assert.ok(performance.now() - t0 < 200);
  assert.equal(slots.length, 14);
  assert.ok(slots.every((s) => s.mealId));
  assert.deepEqual(warnings, []);
});

test('respecte le temps disponible', () => {
  const byId = new Map(SAMPLE_MEALS.map((m) => [m.id, m]));
  for (let seed = 0; seed < 20; seed += 1) {
    for (const s of run({ seed }).slots) {
      assert.ok(byId.get(s.mealId).prepMinutes <= prefs.cookingMinutesByDay[dayKey(s.date)][s.slotType]);
    }
  }
});

test('respecte les exclusions et ignore les repas inactifs', () => {
  const p = normalizePrefs({ ...prefs, excludedIngredientIds: ['sample-ing-jambon'] });
  const meals = SAMPLE_MEALS.map((m) => (m.id === 'sample-meal-bolo' ? { ...m, active: false } : m));
  const { slots } = generateWeek({ meals, prefs: p, weekStart: WEEK, seed: 1 });
  const byId = new Map(meals.map((m) => [m.id, m]));
  for (const s of slots.filter((x) => x.mealId)) {
    const m = byId.get(s.mealId);
    assert.ok(m.active);
    assert.ok(!m.ingredients.some((i) => i.ingredientId === 'sample-ing-jambon'));
  }
});

test('aucun doublon dans la semaine', () => {
  for (let seed = 0; seed < 20; seed += 1) {
    const ids = run({ seed }).slots.map((s) => s.mealId);
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('les créneaux verrouillés restent intacts', () => {
  const locked = [{ date: '2026-12-09', slotType: 'dinner', mealId: 'sample-meal-hachis', locked: true, done: true, servingsOverride: 5 }];
  for (let seed = 0; seed < 10; seed += 1) {
    const { slots } = run({ seed, lockedSlots: locked });
    const kept = slots.find((s) => s.date === '2026-12-09' && s.slotType === 'dinner');
    assert.deepEqual(kept, locked[0]);
    assert.equal(slots.filter((s) => s.mealId === 'sample-meal-hachis').length, 1);
  }
});

test('évite les repas des semaines précédentes', () => {
  const prev = run({ weekStart: '2026-11-30', seed: 5 });
  const weeks = [{ weekStart: '2026-11-30', slots: prev.slots }];
  const recent = recentMealIdsFromWeeks(weeks, WEEK, 1);
  assert.equal(recent.length, 14);
  // 16 repas midi/soir pour 14 créneaux : au plus 12 reprises inévitables, souvent bien moins
  const { slots } = run({ recentMealIds: recent, seed: 9 });
  const repeats = slots.filter((s) => recent.includes(s.mealId)).length;
  assert.ok(repeats <= 12);
});

test('relâche d’abord le doublon, avec avertissement', () => {
  const meals = [meal('a'), meal('b')];
  const { slots, warnings } = generateWeek({ meals, prefs, weekStart: WEEK, seed: 3 });
  assert.equal(slots.length, 14);
  assert.ok(slots.every((s) => s.mealId));
  assert.ok(warnings.some((w) => w.includes('deuxième fois')));
});

test('relâche ensuite le temps, avec un avertissement explicite', () => {
  const p = normalizePrefs({ ...prefs, enabledSlots: { mon: ['dinner'], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] } });
  p.cookingMinutesByDay.tue.dinner = 20;
  p.enabledSlots = { mon: [], tue: ['dinner'], wed: [], thu: [], fri: [], sat: [], sun: [] };
  const meals = [meal('long', { prepMinutes: 35, name: 'Lasagnes' }), meal('longer', { prepMinutes: 60 })];
  const { slots, warnings } = generateWeek({ meals, prefs: p, weekStart: WEEK, seed: 1 });
  assert.equal(slots[0].mealId, 'long');
  assert.deepEqual(warnings, ['Mardi soir : aucun repas de 20 minutes ou moins, repas de 35 minutes proposé (« Lasagnes »).']);
});

test('créneau vide si aucun repas du bon type', () => {
  const p = normalizePrefs({ ...prefs, enabledSlots: { mon: ['breakfast'] } });
  for (const d of ['tue', 'wed', 'thu', 'fri', 'sat', 'sun']) p.enabledSlots[d] = [];
  const { slots, warnings } = generateWeek({ meals: [meal('x')], prefs: p, weekStart: WEEK, seed: 1 });
  assert.equal(slots[0].mealId, null);
  assert.match(warnings[0], /^Lundi petit-déjeuner : aucun repas compatible/);
});

test('maxPerTag est respecté quand c’est possible', () => {
  const p = normalizePrefs({ ...prefs, maxPerTag: { 'pâtes': 1 } });
  for (let seed = 0; seed < 10; seed += 1) {
    const { slots } = generateWeek({ meals: SAMPLE_MEALS, prefs: p, weekStart: WEEK, seed });
    const pasta = slots.filter((s) => SAMPLE_MEALS.find((m) => m.id === s.mealId).tags.includes('pâtes'));
    assert.ok(pasta.length <= 1);
  }
});

test('rankCandidates trie les candidats valides en premier', () => {
  const { slots } = run();
  const week = { slots };
  const slot = slots.find((s) => s.date === WEEK && s.slotType === 'lunch');
  const ranked = rankCandidates({ meals: SAMPLE_MEALS, prefs, week, slot });
  assert.ok(ranked.length > 0);
  assert.equal(ranked[0].issues.length, 0);
  assert.ok(!ranked.some((r) => r.meal.id === slot.mealId));
});

test('saisons : découpage des mois', () => {
  assert.deepEqual(
    ['2026-01-10', '2026-03-01', '2026-05-31', '2026-06-01', '2026-09-01', '2026-11-30', '2026-12-01'].map(seasonOf),
    ['winter', 'spring', 'spring', 'summer', 'autumn', 'autumn', 'winter'],
  );
});

test('un repas hors saison n’est pris qu’à défaut, et signalé au remplacement', () => {
  const meals = [
    ...Array.from({ length: 14 }, (_, i) => meal(`a${String(i).padStart(2, '0')}`)),
    meal('ete', { seasons: ['summer'] }), meal('hiver', { seasons: ['winter'] }),
  ];
  for (let seed = 0; seed < 30; seed += 1) {
    const { slots } = run({ meals, seed });
    assert.ok(!slots.some((s) => s.mealId === 'ete'));
  }
  const { slots } = run({ meals: [meal('ete', { seasons: ['summer'] })] });
  assert.ok(slots.every((s) => s.mealId === 'ete'));
  const week = { slots: [] };
  const ranked = rankCandidates({ meals, prefs, week, slot: { date: WEEK, slotType: 'dinner', mealId: null } });
  assert.ok(ranked.find((r) => r.meal.id === 'ete').issues.includes('hors saison'));
  assert.deepEqual(ranked.find((r) => r.meal.id === 'hiver').issues, []);
});
