// Vue Courses : liste figée (instantané), coches persistées, recalcul, ajouts manuels, copie.
import { h, toast, field } from './dom.js';
import { ui, rerender } from './context.js';
import { state, save, getWeek, sortedByName } from '../store.js';
import { formatWeekRange } from '../core/dates.js';
import { uid } from '../core/model.js';
import {
  computeShoppingItems, groupShoppingItems, itemsSignature, pruneChecks, shoppingText,
} from '../core/shopping.js';

const clone = (v) => JSON.parse(JSON.stringify(v));

function freshItems(week) {
  return computeShoppingItems({
    slots: week.slots, meals: state.meals, ingredients: state.ingredients, household: state.prefs.household,
  });
}

/** Reconstruit la liste sans toucher au planning ; conserve les coches des articles toujours présents. */
export async function recalculate(weekStart, { silent = false } = {}) {
  const week = clone(getWeek(weekStart));
  const items = freshItems(week);
  week.shoppingList = { items, builtAt: new Date().toISOString() };
  week.shoppingChecks = pruneChecks(week.shoppingChecks, [
    ...items.map((i) => i.key), ...week.manualItems.map((m) => `m:${m.id}`),
  ]);
  await save('weeks', week);
  if (!silent) toast('Liste recalculée');
  rerender();
}

async function mutateWeek(weekStart, fn) {
  const week = clone(getWeek(weekStart));
  fn(week);
  await save('weeks', week);
  rerender();
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Repli : sélection d'une zone de texte temporaire
    const ta = h('textarea', { class: 'visually-hidden' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast('Liste copiée dans le presse-papiers');
}

export function renderShopping(root) {
  const ws = ui.weekStart;
  const week = getWeek(ws);
  root.append(h('p', { class: 'subtitle' }, `Semaine ${formatWeekRange(ws)}`));
  if (!week) {
    root.append(h('div', { class: 'card empty' },
      h('p', {}, 'Aucun planning pour cette semaine.'),
      h('button', { type: 'button', class: 'btn primary', onClick: () => { ui.tab = 'semaine'; rerender(); } }, 'Aller au planning')));
    return;
  }
  if (!week.shoppingList) {
    // Premier affichage : on fige la liste.
    recalculate(ws, { silent: true });
    root.append(h('p', {}, 'Calcul de la liste…'));
    return;
  }

  const items = week.shoppingList.items;
  const stale = itemsSignature(items) !== itemsSignature(freshItems(week));
  const checks = week.shoppingChecks || {};
  const groups = groupShoppingItems({ items, manualItems: week.manualItems, stores: state.stores, includePantry: ui.showPantry });
  const all = groups.flatMap((g) => g.sections.flatMap((s) => s.items));
  const checkedCount = all.filter((i) => checks[i.key]).length;
  const pantryCount = items.filter((i) => i.pantry).length;

  root.append(h('div', { class: 'toolbar' },
    h('button', { type: 'button', class: `btn ${stale ? 'primary' : ''}`, onClick: () => recalculate(ws) }, '↻ Recalculer'),
    h('button', {
      type: 'button', class: 'btn',
      onClick: () => copyText(shoppingText(groups, checks, `Courses – semaine ${formatWeekRange(ws)}`)),
    }, '📋 Copier la liste')));

  if (stale) {
    root.append(h('div', { class: 'warnings info', role: 'status' },
      'Le planning ou le catalogue a changé depuis le dernier calcul. Touchez « Recalculer » pour mettre la liste à jour (les coches sont conservées).'));
  }

  root.append(h('div', { class: 'shop-summary' },
    h('span', {}, `Cochés : ${checkedCount} / ${all.length}`),
    pantryCount ? h('label', { class: 'switch' },
      h('input', { type: 'checkbox', checked: ui.showPantry, onChange: (e) => { ui.showPantry = e.target.checked; rerender(); } }),
      ` Afficher « toujours en stock » (${pantryCount})`) : null));

  if (all.length === 0) root.append(h('p', { class: 'card empty' }, 'La liste est vide.'));

  for (const g of groups) {
    root.append(h('section', { class: 'card shop-store' },
      h('h2', {}, g.name),
      g.sections.map((s) => h('div', { class: 'shop-aisle' },
        h('h3', {}, s.name),
        h('ul', { class: 'shop-items' }, s.items.map((item) => {
          const id = `chk-${item.key.replace(/[^a-z0-9]/gi, '_')}`;
          return h('li', { class: checks[item.key] ? 'checked' : '' },
            h('input', {
              type: 'checkbox', id, checked: Boolean(checks[item.key]),
              onChange: (e) => mutateWeek(ws, (w) => {
                if (e.target.checked) w.shoppingChecks[item.key] = true; else delete w.shoppingChecks[item.key];
              }),
            }),
            h('label', { for: id, title: item.meals.join(', ') },
              h('span', { class: 'item-name' }, item.name, item.pantry ? h('small', {}, ' (en stock)') : null),
              item.label ? h('span', { class: 'qty' }, item.label) : null),
            item.manual ? h('button', {
              type: 'button', class: 'icon-btn small', 'aria-label': `Supprimer ${item.name}`,
              onClick: () => mutateWeek(ws, (w) => {
                w.manualItems = w.manualItems.filter((m) => m.id !== item.manualId);
                delete w.shoppingChecks[item.key];
              }),
            }, '✕') : null);
        }))))));
  }

  // Ajout manuel
  const name = h('input', { type: 'text', required: true, autocomplete: 'off', placeholder: 'Ex. : piles, éponges' });
  const qty = h('input', { type: 'text', autocomplete: 'off', placeholder: 'Ex. : 2 paquets' });
  const store = h('select', {},
    h('option', { value: '' }, '— Aucun (Autres) —'),
    sortedByName(state.stores).map((s) => h('option', { value: s.id }, s.name)));
  root.append(h('form', {
    class: 'card form',
    onSubmit: (e) => {
      e.preventDefault();
      const n = name.value.trim();
      if (!n) return;
      mutateWeek(ws, (w) => w.manualItems.push({ id: uid(), name: n, quantity: qty.value.trim(), storeId: store.value || null }));
      toast(`« ${n} » ajouté`);
    },
  },
  h('h2', {}, 'Ajouter un article'),
  field('Article', name),
  field('Quantité (facultatif)', qty),
  field('Magasin (facultatif)', store),
  h('button', { type: 'submit', class: 'btn primary' }, 'Ajouter')));
}
