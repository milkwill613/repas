// Détail d'un créneau : ingrédients mis à l'échelle, actions, remplacement.
import { h, openModal, closeModal, toast } from './dom.js';
import { state, getWeek, findById } from '../store.js';
import { formatDay } from '../core/dates.js';
import { MEAL_TYPE_LABELS, effectivePortions } from '../core/model.js';
import { rankCandidates, recentMealIdsFromWeeks, availableMinutes } from '../core/generator.js';
import { scaleMealIngredients, slotPortions } from '../core/shopping.js';
import { formatQuantity, formatNumber } from '../core/units.js';
import { updateSlot } from './week.js';

function currentSlot(weekStart, date, slotType) {
  const week = getWeek(weekStart);
  return week.slots.find((s) => s.date === date && s.slotType === slotType)
    || { date, slotType, mealId: null, locked: false, done: false, servingsOverride: null };
}

export function openSlotDetail(weekStart, date, slotType) {
  const slot = currentSlot(weekStart, date, slotType);
  const title = `${formatDay(date)} · ${MEAL_TYPE_LABELS[slotType]}`;
  if (!slot.mealId || !findById('meals', slot.mealId)) {
    openReplace(weekStart, date, slotType);
    return;
  }
  const meal = findById('meals', slot.mealId);
  const portions = slotPortions(slot, state.prefs.household);
  const householdPortions = effectivePortions(state.prefs.household);
  const ingById = new Map(state.ingredients.map((i) => [i.id, i]));
  const refresh = () => openSlotDetail(weekStart, date, slotType);
  const patch = async (p, msg) => { await updateSlot(weekStart, date, slotType, p); if (msg) toast(msg); refresh(); };

  const portionInput = h('input', {
    type: 'number', inputmode: 'decimal', min: '0.5', max: '20', step: '0.1', value: String(portions),
    'aria-label': 'Portions pour ce créneau', class: 'portion-input',
  });
  const avail = availableMinutes(state.prefs, date, slotType);

  const body = h('div', {},
    h('h3', { class: 'meal-name' }, meal.name),
    h('p', { class: 'muted' },
      `${meal.prepMinutes} min de préparation`,
      Number.isFinite(avail) ? ` · ${avail} min disponibles` : '',
      meal.tags.length ? ` · ${meal.tags.join(', ')}` : ''),
    h('div', { class: 'status-line' },
      slot.locked ? h('span', { class: 'badge' }, '🔒 Verrouillé') : null,
      slot.done ? h('span', { class: 'badge ok' }, '✅ Fait') : null),
    h('div', { class: 'portion-row' },
      h('label', { for: 'portion-input' }, 'Portions'),
      Object.assign(portionInput, { id: 'portion-input' }),
      h('button', {
        type: 'button', class: 'btn small',
        onClick: () => {
          const v = Number(String(portionInput.value).replace(',', '.'));
          if (!(v > 0)) { toast('Nombre de portions invalide'); return; }
          patch({ servingsOverride: v === householdPortions ? null : v }, 'Portions mises à jour');
        },
      }, 'Appliquer'),
      slot.servingsOverride ? h('button', {
        type: 'button', class: 'btn small link', onClick: () => patch({ servingsOverride: null }, 'Portions du foyer rétablies'),
      }, `Foyer (${formatNumber(householdPortions)})`) : null),
    h('p', { class: 'muted small' }, `Recette prévue pour ${meal.servings} portions, quantités calculées pour ${formatNumber(portions)}.`),
    h('ul', { class: 'ing-list' }, scaleMealIngredients(meal, portions).map((x) => {
      const ing = ingById.get(x.ingredientId);
      return h('li', {}, h('span', {}, ing ? ing.name : 'Ingrédient supprimé'), h('span', { class: 'qty' }, formatQuantity(x.quantity, x.unit)));
    })),
    meal.notes ? h('p', { class: 'notes' }, meal.notes) : null);

  openModal({
    title,
    body,
    actions: [
      { label: '🔁 Remplacer', onClick: () => openReplace(weekStart, date, slotType) },
      { label: slot.locked ? '🔓 Déverrouiller' : '🔒 Verrouiller', onClick: () => patch({ locked: !slot.locked }, slot.locked ? 'Créneau déverrouillé' : 'Créneau verrouillé') },
      { label: slot.done ? 'Marquer non fait' : '✅ Marquer fait', onClick: () => patch({ done: !slot.done }) },
      { label: '🗑 Vider', variant: 'danger-ghost', onClick: async (close) => { await updateSlot(weekStart, date, slotType, { mealId: null, locked: false, done: false }); close(); toast('Créneau vidé'); } },
    ],
  });
}

function openReplace(weekStart, date, slotType) {
  const week = getWeek(weekStart);
  const slot = currentSlot(weekStart, date, slotType);
  const ranked = rankCandidates({
    meals: state.meals, prefs: state.prefs, week, slot,
    recentMealIds: recentMealIdsFromWeeks(state.weeks, weekStart, state.prefs.avoidRepeatWeeks),
  });
  const choose = async (meal) => {
    await updateSlot(weekStart, date, slotType, { mealId: meal.id, done: false });
    toast(`« ${meal.name} » choisi`);
    openSlotDetail(weekStart, date, slotType);
  };
  openModal({
    title: `${slot.mealId ? 'Remplacer' : 'Choisir'} · ${formatDay(date)} ${MEAL_TYPE_LABELS[slotType].toLowerCase()}`,
    body: ranked.length
      ? h('ul', { class: 'choice-list' }, ranked.map(({ meal, issues }) => h('li', {},
        h('button', { type: 'button', class: 'choice', onClick: () => choose(meal) },
          h('span', { class: 'choice-name' }, meal.name),
          h('span', { class: 'muted small' }, `${meal.prepMinutes} min${meal.tags.length ? ` · ${meal.tags.join(', ')}` : ''}`),
          issues.length ? h('span', { class: 'issues' }, issues.join(' · ')) : null))))
      : h('p', {}, 'Aucun repas compatible avec ce créneau. Ajoutez-en dans l’onglet Repas.'),
    actions: slot.mealId ? [{ label: '← Retour', onClick: () => openSlotDetail(weekStart, date, slotType) }] : [],
  });
}

export { closeModal };
