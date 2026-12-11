// Données d'exemple (marquées sample: true, identifiants stables « sample-… »).
// Chargement et suppression sans toucher aux données de l'utilisateur.

const S = 'sample-store-super';
const P = 'sample-store-primeur';

export const SAMPLE_STORES = [
  {
    id: S, name: 'Supermarché', order: 0, sample: true,
    aisles: [
      { id: 'sample-aisle-boulangerie', name: 'Boulangerie' },
      { id: 'sample-aisle-boucherie', name: 'Boucherie et charcuterie' },
      { id: 'sample-aisle-poisson', name: 'Poissonnerie' },
      { id: 'sample-aisle-cremerie', name: 'Crèmerie et frais' },
      { id: 'sample-aisle-epicerie', name: 'Épicerie salée' },
      { id: 'sample-aisle-sucre', name: 'Épicerie sucrée' },
      { id: 'sample-aisle-surgeles', name: 'Surgelés' },
    ],
  },
  {
    id: P, name: 'Marché / primeur', order: 1, sample: true,
    aisles: [
      { id: 'sample-aisle-legumes', name: 'Légumes' },
      { id: 'sample-aisle-fruits', name: 'Fruits' },
      { id: 'sample-aisle-herbes', name: 'Herbes et aromates' },
    ],
  },
];

// [clé, nom, catégorie, magasin, rayon, unité par défaut, toujours en stock]
const ING = [
  ['carotte', 'Carottes', 'Légumes', P, 'legumes', 'piece'],
  ['courgette', 'Courgettes', 'Légumes', P, 'legumes', 'piece'],
  ['tomate', 'Tomates', 'Légumes', P, 'legumes', 'piece'],
  ['oignon', 'Oignons', 'Légumes', P, 'legumes', 'piece'],
  ['ail', 'Ail', 'Légumes', P, 'legumes', 'piece'],
  ['pdt', 'Pommes de terre', 'Légumes', P, 'legumes', 'g'],
  ['poireau', 'Poireaux', 'Légumes', P, 'legumes', 'piece'],
  ['brocoli', 'Brocoli', 'Légumes', P, 'legumes', 'piece'],
  ['salade', 'Salade verte', 'Légumes', P, 'legumes', 'piece'],
  ['champi', 'Champignons de Paris', 'Légumes', P, 'legumes', 'g'],
  ['poivron', 'Poivrons', 'Légumes', P, 'legumes', 'piece'],
  ['pomme', 'Pommes', 'Fruits', P, 'fruits', 'piece'],
  ['banane', 'Bananes', 'Fruits', P, 'fruits', 'piece'],
  ['citron', 'Citrons', 'Fruits', P, 'fruits', 'piece'],
  ['persil', 'Persil', 'Herbes', P, 'herbes', 'botte'],
  ['pain', 'Pain de campagne', 'Boulangerie', S, 'boulangerie', 'tranche'],
  ['painmie', 'Pain de mie', 'Boulangerie', S, 'boulangerie', 'tranche'],
  ['tortilla', 'Tortillas de blé', 'Boulangerie', S, 'boulangerie', 'piece'],
  ['steak', 'Bœuf haché', 'Viande', S, 'boucherie', 'g'],
  ['poulet', 'Blancs de poulet', 'Viande', S, 'boucherie', 'g'],
  ['jambon', 'Jambon blanc', 'Charcuterie', S, 'boucherie', 'tranche'],
  ['lardons', 'Lardons', 'Charcuterie', S, 'boucherie', 'g'],
  ['saucisse', 'Saucisses de Toulouse', 'Viande', S, 'boucherie', 'piece'],
  ['saumon', 'Pavés de saumon', 'Poisson', S, 'poisson', 'g'],
  ['cabillaud', 'Dos de cabillaud', 'Poisson', S, 'poisson', 'g'],
  ['lait', 'Lait demi-écrémé', 'Crèmerie', S, 'cremerie', 'ml'],
  ['beurre', 'Beurre', 'Crèmerie', S, 'cremerie', 'g'],
  ['creme', 'Crème fraîche', 'Crèmerie', S, 'cremerie', 'cl'],
  ['oeuf', 'Œufs', 'Crèmerie', S, 'cremerie', 'piece'],
  ['emmental', 'Emmental râpé', 'Crèmerie', S, 'cremerie', 'g'],
  ['mozza', 'Mozzarella', 'Crèmerie', S, 'cremerie', 'g'],
  ['pizza', 'Pâte à pizza', 'Frais', S, 'cremerie', 'piece'],
  ['brisee', 'Pâte brisée', 'Frais', S, 'cremerie', 'piece'],
  ['pates', 'Pâtes', 'Féculents', S, 'epicerie', 'g'],
  ['riz', 'Riz', 'Féculents', S, 'epicerie', 'g'],
  ['lentilles', 'Lentilles vertes', 'Féculents', S, 'epicerie', 'g'],
  ['coulis', 'Coulis de tomate', 'Conserves', S, 'epicerie', 'ml'],
  ['farine', 'Farine', 'Épicerie', S, 'sucre', 'g'],
  ['sucre', 'Sucre', 'Épicerie', S, 'sucre', 'g', true],
  ['huile', "Huile d'olive", 'Épicerie', S, 'epicerie', 'cas', true],
  ['sel', 'Sel', 'Épicerie', S, 'epicerie', 'pincee', true],
  ['poivre', 'Poivre', 'Épicerie', S, 'epicerie', 'pincee', true],
];

export const SAMPLE_INGREDIENTS = ING.map(([key, name, category, storeId, aisle, defaultUnit, pantry]) => ({
  id: `sample-ing-${key}`, name, category, storeId, aisleId: `sample-aisle-${aisle}`,
  defaultUnit, pantry: Boolean(pantry), sample: true,
}));

const L = 'lunch';
const D = 'dinner';
const B = 'breakfast';
const i = (key, quantity, unit) => ({ ingredientId: `sample-ing-${key}`, quantity, unit });

const MEALS = [
  ['bolo', 'Pâtes bolognaise', [L, D], 25, ['pâtes', 'viande'], 'Les enfants adorent avec beaucoup de fromage.',
    [i('pates', 400, 'g'), i('steak', 400, 'g'), i('coulis', 500, 'ml'), i('oignon', 1, 'piece'), i('carotte', 1, 'piece'), i('huile', 1, 'cas'), i('emmental', 60, 'g')]],
  ['gratinpates', 'Gratin de pâtes au jambon', [L, D], 35, ['pâtes', 'four'], '',
    [i('pates', 350, 'g'), i('jambon', 4, 'tranche'), i('creme', 20, 'cl'), i('emmental', 100, 'g'), i('lait', 10, 'cl')]],
  ['croque', 'Croque-monsieur et salade', [L, D], 15, ['rapide'], '',
    [i('painmie', 8, 'tranche'), i('jambon', 4, 'tranche'), i('emmental', 80, 'g'), i('beurre', 20, 'g'), i('salade', 1, 'piece')]],
  ['pouletriz', 'Poulet, riz et brocoli', [L, D], 30, ['volaille'], '',
    [i('poulet', 500, 'g'), i('riz', 300, 'g'), i('brocoli', 1, 'piece'), i('huile', 1, 'cas'), i('citron', 0.5, 'piece')]],
  ['hachis', 'Hachis parmentier', [L, D], 50, ['viande', 'four', 'élaboré'], 'Peut se préparer la veille.',
    [i('steak', 500, 'g'), i('pdt', 1, 'kg'), i('lait', 20, 'cl'), i('beurre', 40, 'g'), i('oignon', 1, 'piece'), i('emmental', 60, 'g')]],
  ['quiche', 'Quiche lorraine et salade', [L, D], 45, ['œufs', 'four'], '',
    [i('brisee', 1, 'piece'), i('lardons', 200, 'g'), i('oeuf', 3, 'piece'), i('creme', 20, 'cl'), i('lait', 100, 'ml'), i('salade', 1, 'piece')]],
  ['omelette', 'Omelette aux pommes de terre', [L, D], 20, ['œufs', 'rapide', 'végétarien'], '',
    [i('oeuf', 8, 'piece'), i('pdt', 500, 'g'), i('oignon', 1, 'piece'), i('huile', 2, 'cas'), i('persil', 1, 'botte')]],
  ['cabillaud', 'Cabillaud et purée de carottes', [L, D], 30, ['poisson'], '',
    [i('cabillaud', 500, 'g'), i('carotte', 6, 'piece'), i('pdt', 300, 'g'), i('beurre', 30, 'g'), i('citron', 1, 'piece')]],
  ['saumon', 'Saumon, riz et courgettes', [L, D], 25, ['poisson'], '',
    [i('saumon', 450, 'g'), i('riz', 300, 'g'), i('courgette', 2, 'piece'), i('huile', 1, 'cas'), i('citron', 0.5, 'piece')]],
  ['pizza', 'Pizza maison jambon-champignons', [L, D], 40, ['four'], 'Les enfants garnissent eux-mêmes.',
    [i('pizza', 1, 'piece'), i('coulis', 200, 'ml'), i('jambon', 3, 'tranche'), i('champi', 200, 'g'), i('mozza', 250, 'g')]],
  ['wraps', 'Wraps au poulet', [L, D], 20, ['rapide', 'volaille'], '',
    [i('tortilla', 8, 'piece'), i('poulet', 400, 'g'), i('tomate', 2, 'piece'), i('salade', 0.5, 'piece'), i('creme', 10, 'cl')]],
  ['soupe', 'Soupe de légumes et tartines', [D], 35, ['soupe', 'végétarien'], '',
    [i('poireau', 2, 'piece'), i('carotte', 3, 'piece'), i('pdt', 400, 'g'), i('pain', 8, 'tranche'), i('emmental', 50, 'g'), i('creme', 5, 'cl')]],
  ['saucisses', 'Saucisses et lentilles', [L, D], 35, ['viande'], '',
    [i('saucisse', 4, 'piece'), i('lentilles', 300, 'g'), i('carotte', 2, 'piece'), i('oignon', 1, 'piece')]],
  ['risotto', 'Risotto aux champignons', [L, D], 40, ['végétarien', 'élaboré'], 'Remuer souvent.',
    [i('riz', 320, 'g'), i('champi', 300, 'g'), i('oignon', 1, 'piece'), i('beurre', 30, 'g'), i('emmental', 60, 'g'), i('huile', 1, 'cas')]],
  ['crepes', 'Crêpes jambon-fromage', [L, D], 30, ['œufs'], '',
    [i('farine', 250, 'g'), i('oeuf', 3, 'piece'), i('lait', 0.5, 'l'), i('jambon', 4, 'tranche'), i('emmental', 100, 'g'), i('beurre', 20, 'g')]],
  ['ratatouille', 'Ratatouille et riz', [L, D], 45, ['végétarien', 'légumes'], '',
    [i('courgette', 2, 'piece'), i('poivron', 2, 'piece'), i('tomate', 4, 'piece'), i('oignon', 1, 'piece'), i('ail', 1, 'piece'), i('riz', 250, 'g'), i('huile', 3, 'cas')]],
  ['pancakes', 'Pancakes et fruits', [B], 20, ['sucré'], '',
    [i('farine', 200, 'g'), i('oeuf', 2, 'piece'), i('lait', 25, 'cl'), i('sucre', 2, 'cas'), i('banane', 2, 'piece')]],
  ['tartines', 'Tartines beurrées et fruit', [B], 5, ['rapide', 'sucré'], '',
    [i('pain', 8, 'tranche'), i('beurre', 40, 'g'), i('pomme', 4, 'piece'), i('lait', 80, 'cl')]],
];

export const SAMPLE_MEALS = MEALS.map(([key, name, mealTypes, prepMinutes, tags, notes, ingredients]) => ({
  id: `sample-meal-${key}`, name, mealTypes, servings: 4, ingredients, prepMinutes, tags, notes,
  recipe: null, active: true, sample: true,
}));

const clone = (v) => JSON.parse(JSON.stringify(v));

/** Ajoute (ou remet à neuf) les données d'exemple, sans toucher au reste. */
export function addSampleData(state) {
  const out = clone(state);
  const merge = (list, samples) => {
    const ids = new Set(samples.map((s) => s.id));
    return [...list.filter((x) => !ids.has(x.id)), ...clone(samples)];
  };
  out.stores = merge(out.stores, SAMPLE_STORES);
  out.ingredients = merge(out.ingredients, SAMPLE_INGREDIENTS);
  out.meals = merge(out.meals, SAMPLE_MEALS);
  return out;
}

/**
 * Supprime les données d'exemple. Les ingrédients et magasins d'exemple encore utilisés
 * par des données de l'utilisateur sont conservés (et deviennent les siens).
 */
export function removeSampleData(state) {
  const out = clone(state);
  out.meals = out.meals.filter((m) => !m.sample);
  const removedMealIds = new Set(state.meals.filter((m) => m.sample).map((m) => m.id));
  const usedIng = new Set(out.meals.flatMap((m) => m.ingredients.map((x) => x.ingredientId)));
  let kept = 0;
  out.ingredients = out.ingredients.filter((ing) => {
    if (!ing.sample) return true;
    if (usedIng.has(ing.id)) { delete ing.sample; kept += 1; return true; }
    return false;
  });
  const usedStores = new Set(out.ingredients.map((x) => x.storeId));
  for (const w of out.weeks) for (const it of w.manualItems || []) usedStores.add(it.storeId);
  out.stores = out.stores.filter((s) => {
    if (!s.sample) return true;
    if (usedStores.has(s.id)) { delete s.sample; kept += 1; return true; }
    return false;
  });
  const keptIngIds = new Set(out.ingredients.map((x) => x.id));
  out.prefs.excludedIngredientIds = out.prefs.excludedIngredientIds.filter((id) => keptIngIds.has(id));
  // Les créneaux qui pointaient vers un repas d'exemple sont vidés.
  for (const w of out.weeks) {
    for (const slot of w.slots) {
      if (removedMealIds.has(slot.mealId)) Object.assign(slot, { mealId: null, locked: false, done: false });
    }
  }
  return { state: out, kept };
}
