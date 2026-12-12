// Vue Repas : catalogue des repas, ingrédients et magasins (création, modification, suppression).
import { h, openModal, confirmDialog, toast, field, clear } from './dom.js';
import { ui, rerender } from './context.js';
import { state, save, remove, findById, sortedByName, replaceState } from '../store.js';
import {
  MEAL_TYPES, MEAL_TYPE_LABELS, SEASONS, SEASON_LABELS, inSeason, isAllYear,
  newMeal, newIngredient, newStore, parseTags, uid,
} from '../core/model.js';
import { UNIT_CODES, UNITS } from '../core/units.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const SECTIONS = [['meals', 'Repas'], ['ingredients', 'Ingrédients'], ['stores', 'Magasins']];

export function renderCatalog(root) {
  root.append(h('div', { class: 'segmented', role: 'group', 'aria-label': 'Section du catalogue' },
    SECTIONS.map(([key, label]) => h('button', {
      type: 'button', class: ui.catalogSection === key ? 'active' : '',
      'aria-pressed': ui.catalogSection === key ? 'true' : 'false',
      onClick: () => { ui.catalogSection = key; rerender(); },
    }, label))));
  if (ui.catalogSection === 'meals') renderMeals(root);
  else if (ui.catalogSection === 'ingredients') renderIngredients(root);
  else renderStores(root);
}

/* ---------- Repas ---------- */

function renderMeals(root) {
  root.append(h('button', { type: 'button', class: 'btn primary block', onClick: () => openMealForm(null) }, '+ Nouveau repas'));
  const list = sortedByName(state.meals);
  if (!list.length) root.append(h('p', { class: 'card empty' }, 'Aucun repas. Créez-en un ou chargez les données d’exemple dans Réglages.'));
  if (list.length) {
    const filter = h('select', { onChange: (e) => { ui.mealSeason = e.target.value; rerender(); } },
      h('option', { value: '' }, 'Toutes les saisons'),
      SEASONS.map((s) => h('option', { value: s, selected: s === ui.mealSeason }, SEASON_LABELS[s])));
    root.append(field('Saison', filter));
  }
  if (!ui.mealSeason) { root.append(mealList(list)); return; }
  const groups = [
    [`De saison : ${SEASON_LABELS[ui.mealSeason].toLowerCase()}`, list.filter((m) => !isAllYear(m) && inSeason(m, ui.mealSeason))],
    ['Toute l’année', list.filter(isAllYear)],
  ];
  for (const [title, meals] of groups) {
    if (meals.length) root.append(h('h2', { class: 'list-heading' }, `${title} (${meals.length})`), mealList(meals));
  }
}

function seasonText(m) {
  return isAllYear(m) ? 'toute l’année' : SEASONS.filter((s) => m.seasons.includes(s)).map((s) => SEASON_LABELS[s].toLowerCase()).join(', ');
}

function mealList(meals) {
  return h('ul', { class: 'list' }, meals.map((m) => h('li', {},
    h('button', { type: 'button', class: `list-item ${m.active ? '' : 'inactive'}`, onClick: () => openMealForm(m) },
      h('span', { class: 'list-title' }, m.name, m.active ? '' : ' (inactif)'),
      h('span', { class: 'muted small' },
        `${m.mealTypes.map((t) => MEAL_TYPE_LABELS[t]).join(', ')} · ${m.prepMinutes} min · ${m.ingredients.length} ingr. · ${seasonText(m)}`,
        m.sample ? ' · exemple' : '')))));
}

/**
 * Formulaire de repas. `prefill` sert à « Transformer en repas » ; `onSaved(meal)` est appelé après enregistrement.
 */
export function openMealForm(meal, { prefill = {}, onSaved = null } = {}) {
  const isNew = !meal;
  const draft = clone(meal || newMeal(prefill));
  const ingredients = sortedByName(state.ingredients);

  const name = h('input', { type: 'text', required: true, value: draft.name, autocomplete: 'off' });
  const servings = h('input', { type: 'number', min: '1', max: '50', step: '1', inputmode: 'numeric', value: String(draft.servings) });
  const prep = h('input', { type: 'number', min: '0', max: '600', step: '5', inputmode: 'numeric', value: String(draft.prepMinutes) });
  const tags = h('input', { type: 'text', value: draft.tags.join(', '), autocomplete: 'off', placeholder: 'pâtes, rapide' });
  const notes = h('textarea', { rows: '3' });
  notes.value = draft.notes || '';
  const active = h('input', { type: 'checkbox', checked: draft.active });
  const typeBoxes = MEAL_TYPES.map((t) => {
    const cb = h('input', { type: 'checkbox', value: t, checked: draft.mealTypes.includes(t) });
    return { t, cb, el: h('label', { class: 'check' }, cb, ` ${MEAL_TYPE_LABELS[t]}`) };
  });

  const seasonBoxes = SEASONS.map((s) => {
    const cb = h('input', { type: 'checkbox', value: s, checked: Boolean(draft.seasons?.includes(s)) });
    return { s, cb, el: h('label', { class: 'check' }, cb, ` ${SEASON_LABELS[s]}`) };
  });

  const rowsBox = h('div', { class: 'ing-rows' });
  const rows = draft.ingredients.map((x) => ({ ...x }));
  const drawRows = () => {
    clear(rowsBox);
    if (!rows.length) rowsBox.append(h('p', { class: 'muted small' }, 'Aucun ingrédient.'));
    rows.forEach((row, idx) => {
      const sel = h('select', { 'aria-label': `Ingrédient ${idx + 1}` },
        h('option', { value: '' }, '— Choisir —'),
        ingredients.map((i) => h('option', { value: i.id, selected: i.id === row.ingredientId }, i.name)));
      const qty = h('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: String(row.quantity ?? ''), 'aria-label': `Quantité ${idx + 1}` });
      const unit = h('select', { 'aria-label': `Unité ${idx + 1}` }, UNIT_CODES.map((u) => h('option', { value: u, selected: u === row.unit }, UNITS[u].label)));
      sel.addEventListener('change', () => {
        row.ingredientId = sel.value;
        const ing = findById('ingredients', sel.value);
        if (ing) { row.unit = ing.defaultUnit; unit.value = ing.defaultUnit; }
      });
      qty.addEventListener('input', () => { row.quantity = Number(String(qty.value).replace(',', '.')); });
      unit.addEventListener('change', () => { row.unit = unit.value; });
      rowsBox.append(h('div', { class: 'ing-row' }, sel, qty, unit,
        h('button', { type: 'button', class: 'icon-btn small', 'aria-label': `Retirer l’ingrédient ${idx + 1}`, onClick: () => { rows.splice(idx, 1); drawRows(); } }, '✕')));
    });
  };
  drawRows();

  const submit = async (close) => {
    const n = name.value.trim();
    const types = typeBoxes.filter((x) => x.cb.checked).map((x) => x.t);
    if (!n) { toast('Le nom est obligatoire'); name.focus(); return; }
    if (!types.length) { toast('Choisissez au moins un type de repas'); return; }
    const saved = {
      ...draft,
      name: n,
      mealTypes: types,
      servings: Math.max(1, Number(servings.value) || 4),
      prepMinutes: Math.max(0, Number(prep.value) || 0),
      tags: parseTags(tags.value),
      seasons: seasonBoxes.filter((x) => x.cb.checked).map((x) => x.s),
      notes: notes.value.trim(),
      active: active.checked,
      ingredients: rows.filter((r) => r.ingredientId && r.quantity > 0)
        .map((r) => ({ ingredientId: r.ingredientId, quantity: r.quantity, unit: r.unit })),
    };
    await save('meals', saved);
    close();
    toast(isNew ? 'Repas créé' : 'Repas enregistré');
    if (onSaved) await onSaved(saved);
    rerender();
  };

  const actions = [{ label: 'Enregistrer', variant: 'primary', onClick: submit }];
  if (!isNew) {
    actions.push({
      label: 'Supprimer', variant: 'danger-ghost',
      onClick: async (close) => {
        if (!(await confirmDialog(`Supprimer « ${draft.name} » ? Les créneaux qui l’utilisent seront affichés vides.`, { okLabel: 'Supprimer', danger: true }))) return;
        await remove('meals', draft.id);
        close();
        toast('Repas supprimé');
        rerender();
      },
    });
  }

  openModal({
    title: isNew ? 'Nouveau repas' : 'Modifier le repas',
    body: h('form', { class: 'form', onSubmit: (e) => e.preventDefault() },
      field('Nom', name),
      h('fieldset', {}, h('legend', {}, 'Moments'), typeBoxes.map((x) => x.el)),
      h('div', { class: 'grid2' }, field('Portions de référence', servings), field('Préparation (min)', prep)),
      field('Tags', tags, 'Séparés par des virgules'),
      h('fieldset', {}, h('legend', {}, 'Saisons (aucune = toute l’année)'), seasonBoxes.map((x) => x.el)),
      h('fieldset', {}, h('legend', {}, 'Ingrédients'), rowsBox,
        h('button', { type: 'button', class: 'btn small', onClick: () => { rows.push({ ingredientId: '', quantity: 1, unit: 'g' }); drawRows(); } }, '+ Ajouter un ingrédient'),
        ingredients.length ? null : h('p', { class: 'muted small' }, 'Créez d’abord des ingrédients (section Ingrédients).')),
      field('Notes', notes),
      h('label', { class: 'check' }, active, ' Actif (proposé par le générateur)')),
    actions,
  });
}

/* ---------- Ingrédients ---------- */

function renderIngredients(root) {
  root.append(h('button', { type: 'button', class: 'btn primary block', onClick: () => openIngredientForm(null) }, '+ Nouvel ingrédient'));
  const storeName = (id) => findById('stores', id)?.name || 'Autres';
  const list = sortedByName(state.ingredients);
  if (!list.length) root.append(h('p', { class: 'card empty' }, 'Aucun ingrédient.'));
  root.append(h('ul', { class: 'list' }, list.map((i) => h('li', {},
    h('button', { type: 'button', class: 'list-item', onClick: () => openIngredientForm(i) },
      h('span', { class: 'list-title' }, i.name, i.pantry ? ' · toujours en stock' : ''),
      h('span', { class: 'muted small' }, [i.category, storeName(i.storeId), aisleName(i)].filter(Boolean).join(' · ')))))));
}

function aisleName(ing) {
  const store = findById('stores', ing.storeId);
  return store?.aisles.find((a) => a.id === ing.aisleId)?.name || '';
}

function openIngredientForm(ing) {
  const isNew = !ing;
  const draft = clone(ing || newIngredient());
  const name = h('input', { type: 'text', required: true, value: draft.name, autocomplete: 'off' });
  const categories = [...new Set(state.ingredients.map((i) => i.category).filter(Boolean))].sort();
  const category = h('input', { type: 'text', value: draft.category, list: 'cat-list', autocomplete: 'off' });
  const store = h('select', {},
    h('option', { value: '' }, '— Aucun (Autres) —'),
    sortedByName(state.stores).map((s) => h('option', { value: s.id, selected: s.id === draft.storeId }, s.name)));
  const aisle = h('select', {});
  const fillAisles = () => {
    clear(aisle);
    aisle.append(h('option', { value: '' }, '— Sans rayon —'));
    const s = findById('stores', store.value);
    for (const a of s?.aisles || []) aisle.append(h('option', { value: a.id, selected: a.id === draft.aisleId }, a.name));
  };
  store.addEventListener('change', fillAisles);
  fillAisles();
  const unit = h('select', {}, UNIT_CODES.map((u) => h('option', { value: u, selected: u === draft.defaultUnit }, UNITS[u].label)));
  const pantry = h('input', { type: 'checkbox', checked: draft.pantry });

  const actions = [{
    label: 'Enregistrer', variant: 'primary',
    onClick: async (close) => {
      const n = name.value.trim();
      if (!n) { toast('Le nom est obligatoire'); name.focus(); return; }
      await save('ingredients', {
        ...draft, name: n, category: category.value.trim(), storeId: store.value || null,
        aisleId: aisle.value || null, defaultUnit: unit.value, pantry: pantry.checked,
      });
      close();
      toast(isNew ? 'Ingrédient créé' : 'Ingrédient enregistré');
      rerender();
    },
  }];
  if (!isNew) actions.push({ label: 'Supprimer', variant: 'danger-ghost', onClick: (close) => deleteIngredient(draft, close) });

  openModal({
    title: isNew ? 'Nouvel ingrédient' : 'Modifier l’ingrédient',
    body: h('form', { class: 'form', onSubmit: (e) => e.preventDefault() },
      field('Nom', name),
      field('Catégorie', category),
      h('datalist', { id: 'cat-list' }, categories.map((c) => h('option', { value: c }))),
      field('Magasin', store),
      field('Rayon', aisle),
      field('Unité par défaut', unit),
      h('label', { class: 'check' }, pantry, ' Toujours en stock (masqué de la liste par défaut)')),
    actions,
  });
}

async function deleteIngredient(ing, close) {
  const usedIn = state.meals.filter((m) => m.ingredients.some((x) => x.ingredientId === ing.id));
  const ok = await confirmDialog(
    usedIn.length
      ? `« ${ing.name} » est utilisé dans ${usedIn.length} repas. Il en sera retiré. Supprimer quand même ?`
      : `Supprimer « ${ing.name} » ?`,
    {
      okLabel: 'Supprimer', danger: true,
      details: usedIn.length ? h('ul', { class: 'confirm-list' }, usedIn.map((m) => h('li', {}, m.name))) : null,
    },
  );
  if (!ok) return;
  for (const m of usedIn) {
    await save('meals', { ...clone(m), ingredients: m.ingredients.filter((x) => x.ingredientId !== ing.id) });
  }
  await remove('ingredients', ing.id);
  close();
  toast('Ingrédient supprimé');
  rerender();
}

/* ---------- Magasins ---------- */

function renderStores(root) {
  root.append(h('button', { type: 'button', class: 'btn primary block', onClick: () => openStoreForm(null) }, '+ Nouveau magasin'));
  root.append(h('p', { class: 'muted small' }, 'La liste de courses suit l’ordre des magasins ci-dessous, puis l’ordre de leurs rayons.'));
  if (!state.stores.length) root.append(h('p', { class: 'card empty' }, 'Aucun magasin.'));
  root.append(h('ul', { class: 'list' }, state.stores.map((s, idx) => h('li', { class: 'row-with-actions' },
    h('button', { type: 'button', class: 'list-item', onClick: () => openStoreForm(s) },
      h('span', { class: 'list-title' }, s.name),
      h('span', { class: 'muted small' }, `${s.aisles.length} rayon${s.aisles.length > 1 ? 's' : ''}`)),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Monter ${s.name}`, disabled: idx === 0, onClick: () => moveStore(idx, -1) }, '▲'),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Descendre ${s.name}`, disabled: idx === state.stores.length - 1, onClick: () => moveStore(idx, 1) }, '▼')))));
}

async function moveStore(idx, dir) {
  const next = clone(state);
  const [s] = next.stores.splice(idx, 1);
  next.stores.splice(idx + dir, 0, s);
  next.stores.forEach((x, i) => { x.order = i; });
  await replaceState(next);
  rerender();
}

function openStoreForm(store) {
  const isNew = !store;
  const draft = clone(store || newStore({ order: Math.max(-1, ...state.stores.map((s) => s.order ?? 0)) + 1 }));
  const name = h('input', { type: 'text', required: true, value: draft.name, autocomplete: 'off' });
  const aislesBox = h('ol', { class: 'aisle-list' });
  const drawAisles = () => {
    clear(aislesBox);
    draft.aisles.forEach((a, idx) => {
      const input = h('input', { type: 'text', value: a.name, 'aria-label': `Nom du rayon ${idx + 1}` });
      input.addEventListener('input', () => { a.name = input.value; });
      const move = (dir) => { const [x] = draft.aisles.splice(idx, 1); draft.aisles.splice(idx + dir, 0, x); drawAisles(); };
      aislesBox.append(h('li', { class: 'aisle-row' }, input,
        h('button', { type: 'button', class: 'icon-btn small', 'aria-label': `Monter ${a.name}`, disabled: idx === 0, onClick: () => move(-1) }, '▲'),
        h('button', { type: 'button', class: 'icon-btn small', 'aria-label': `Descendre ${a.name}`, disabled: idx === draft.aisles.length - 1, onClick: () => move(1) }, '▼'),
        h('button', { type: 'button', class: 'icon-btn small', 'aria-label': `Supprimer le rayon ${a.name}`, onClick: () => { draft.aisles.splice(idx, 1); drawAisles(); } }, '✕')));
    });
  };
  drawAisles();
  const newAisle = h('input', { type: 'text', placeholder: 'Nouveau rayon', autocomplete: 'off', 'aria-label': 'Nom du nouveau rayon' });
  const addAisle = () => {
    const n = newAisle.value.trim();
    if (!n) return;
    draft.aisles.push({ id: uid(), name: n });
    newAisle.value = '';
    drawAisles();
    newAisle.focus();
  };
  newAisle.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addAisle(); } });

  const actions = [{
    label: 'Enregistrer', variant: 'primary',
    onClick: async (close) => {
      const n = name.value.trim();
      if (!n) { toast('Le nom est obligatoire'); return; }
      draft.name = n;
      draft.aisles = draft.aisles.map((a) => ({ ...a, name: a.name.trim() || 'Rayon' }));
      // Les ingrédients d'un rayon supprimé passent « sans rayon ».
      const aisleIds = new Set(draft.aisles.map((a) => a.id));
      for (const ing of state.ingredients.filter((i) => i.storeId === draft.id && i.aisleId && !aisleIds.has(i.aisleId))) {
        await save('ingredients', { ...ing, aisleId: null });
      }
      await save('stores', draft);
      close();
      toast(isNew ? 'Magasin créé' : 'Magasin enregistré');
      rerender();
    },
  }];
  if (!isNew) {
    actions.push({
      label: 'Supprimer', variant: 'danger-ghost',
      onClick: async (close) => {
        const used = state.ingredients.filter((i) => i.storeId === draft.id);
        const ok = await confirmDialog(
          `Supprimer « ${draft.name} » ?${used.length ? ` Ses ${used.length} ingrédients iront dans « Autres ».` : ''}`,
          { okLabel: 'Supprimer', danger: true },
        );
        if (!ok) return;
        for (const ing of used) await save('ingredients', { ...ing, storeId: null, aisleId: null });
        await remove('stores', draft.id);
        close();
        toast('Magasin supprimé');
        rerender();
      },
    });
  }

  openModal({
    title: isNew ? 'Nouveau magasin' : 'Modifier le magasin',
    body: h('form', { class: 'form', onSubmit: (e) => e.preventDefault() },
      field('Nom', name),
      h('fieldset', {}, h('legend', {}, 'Rayons, dans l’ordre du parcours'), aislesBox,
        h('div', { class: 'inline' }, newAisle, h('button', { type: 'button', class: 'btn small', onClick: addAisle }, 'Ajouter')))),
    actions,
  });
}
