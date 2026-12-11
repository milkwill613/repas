// Vue Semaine : planning, dé, tirage précédent, navigation entre semaines.
import { h, toast } from './dom.js';
import { ui, rerender } from './context.js';
import { state, save, getWeek, findById } from '../store.js';
import { addDays, formatDay, formatWeekRange, mondayOf, todayISO, weekDates, dayKey } from '../core/dates.js';
import { generateWeek, recentMealIdsFromWeeks } from '../core/generator.js';
import { MEAL_TYPES, MEAL_TYPE_LABELS, emptySlot, newWeek } from '../core/model.js';
import { randomSeed } from '../core/rng.js';
import { openSlotDetail } from './slot.js';

const HISTORY_MAX = 10;
const clone = (v) => JSON.parse(JSON.stringify(v));

export async function generate(weekStart) {
  const existing = getWeek(weekStart);
  const week = existing ? clone(existing) : newWeek(weekStart);
  const seed = randomSeed();
  const t0 = performance.now();
  const { slots, warnings } = generateWeek({
    meals: state.meals,
    prefs: state.prefs,
    weekStart,
    seed,
    lockedSlots: week.slots.filter((s) => s.locked),
    recentMealIds: recentMealIdsFromWeeks(state.weeks, weekStart, state.prefs.avoidRepeatWeeks),
  });
  const ms = performance.now() - t0;
  if (existing && week.slots.length) {
    week.drawHistory = [...(week.drawHistory || []), { seed: week.seed, slots: week.slots, warnings: week.warnings || [] }]
      .slice(-HISTORY_MAX);
  }
  Object.assign(week, { seed, slots, warnings });
  await save('weeks', week);
  console.info(`Semaine générée en ${ms.toFixed(1)} ms (graine ${seed})`);
  rerender();
}

export async function previousDraw(weekStart) {
  const week = clone(getWeek(weekStart));
  const prev = week.drawHistory.pop();
  if (!prev) return;
  Object.assign(week, { seed: prev.seed, slots: prev.slots, warnings: prev.warnings || [] });
  await save('weeks', week);
  toast('Tirage précédent rétabli');
  rerender();
}

/** Modifie un créneau (le crée s'il n'existe pas encore). */
export async function updateSlot(weekStart, date, slotType, patch) {
  const week = clone(getWeek(weekStart));
  let slot = week.slots.find((s) => s.date === date && s.slotType === slotType);
  if (!slot) {
    slot = emptySlot(date, slotType);
    week.slots.push(slot);
    week.slots.sort((a, b) => a.date.localeCompare(b.date)
      || MEAL_TYPES.indexOf(a.slotType) - MEAL_TYPES.indexOf(b.slotType));
  }
  Object.assign(slot, patch);
  await save('weeks', week);
  rerender();
  return slot;
}

function slotsForDay(week, date) {
  const enabled = state.prefs.enabledSlots[dayKey(date)] || [];
  return MEAL_TYPES
    .filter((t) => enabled.includes(t) || week.slots.some((s) => s.date === date && s.slotType === t))
    .map((t) => week.slots.find((s) => s.date === date && s.slotType === t) || emptySlot(date, t));
}

function slotRow(week, slot) {
  const meal = slot.mealId ? findById('meals', slot.mealId) : null;
  const label = `${formatDay(slot.date)} ${MEAL_TYPE_LABELS[slot.slotType].toLowerCase()}`;
  const state = [slot.locked ? 'verrouillé' : '', slot.done ? 'fait' : ''].filter(Boolean).join(', ');
  return h('li', { class: `slot ${slot.done ? 'is-done' : ''} ${meal ? '' : 'is-empty'}` },
    h('button', {
      type: 'button', class: 'slot-main',
      'aria-label': `${label} : ${meal ? meal.name : 'vide'}${state ? ` (${state})` : ''}. Ouvrir le détail`,
      onClick: () => openSlotDetail(week.weekStart, slot.date, slot.slotType),
    },
    h('span', { class: 'slot-type' }, MEAL_TYPE_LABELS[slot.slotType]),
    h('span', { class: 'slot-name' }, meal ? meal.name : (slot.mealId ? 'Repas supprimé' : 'Choisir un repas')),
    meal ? h('span', { class: 'slot-meta' }, `${meal.prepMinutes} min${slot.servingsOverride ? ` · ${String(slot.servingsOverride).replace('.', ',')} portions` : ''}`) : null,
    h('span', { class: 'slot-icons', 'aria-hidden': 'true' }, slot.locked ? '🔒' : '', slot.done ? '✅' : '')),
    meal ? h('button', {
      type: 'button', class: `icon-btn lock-btn ${slot.locked ? 'on' : ''}`,
      'aria-pressed': slot.locked ? 'true' : 'false',
      'aria-label': slot.locked ? `Déverrouiller ${label}` : `Verrouiller ${label}`,
      onClick: () => updateSlot(week.weekStart, slot.date, slot.slotType, { locked: !slot.locked }),
    }, slot.locked ? '🔒' : '🔓') : null);
}

export function renderWeek(root) {
  const ws = ui.weekStart;
  const week = getWeek(ws);
  const current = mondayOf(todayISO());
  const go = (n) => { ui.weekStart = addDays(ws, 7 * n); rerender(); };

  root.append(h('div', { class: 'week-nav' },
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Semaine précédente', onClick: () => go(-1) }, '◀'),
    h('div', { class: 'week-title' },
      h('strong', {}, ws === current ? 'Cette semaine' : 'Semaine'),
      h('span', {}, formatWeekRange(ws))),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Semaine suivante', onClick: () => go(1) }, '▶')));

  if (ws !== current) {
    root.append(h('p', { class: 'center' }, h('button', {
      type: 'button', class: 'btn link', onClick: () => { ui.weekStart = current; rerender(); },
    }, 'Revenir à cette semaine')));
  }

  if (!week) {
    root.append(h('div', { class: 'card empty' },
      h('p', {}, 'Cette semaine n’a pas encore été planifiée.'),
      state.meals.length === 0
        ? h('p', {}, 'Ajoutez d’abord des repas (onglet Repas) ou chargez les données d’exemple (Réglages).')
        : h('button', { type: 'button', class: 'btn primary big', onClick: () => generate(ws) }, 'Générer cette semaine')));
    return;
  }

  const historyCount = week.drawHistory?.length || 0;
  root.append(h('div', { class: 'toolbar' },
    h('button', { type: 'button', class: 'btn primary', onClick: () => generate(ws), 'aria-label': 'Relancer le dé : nouveau tirage, verrouillages respectés' }, '🎲 Relancer'),
    h('button', {
      type: 'button', class: 'btn', disabled: historyCount === 0, onClick: () => previousDraw(ws),
      'aria-label': `Revenir au tirage précédent (${historyCount} en mémoire)`,
    }, `↶ Tirage précédent${historyCount ? ` (${historyCount})` : ''}`)));

  if (week.warnings?.length) {
    root.append(h('div', { class: 'warnings', role: 'status' },
      h('strong', {}, '⚠ À noter'),
      h('ul', {}, week.warnings.map((w) => h('li', {}, w)))));
  }

  const days = h('div', { class: 'days' });
  for (const date of weekDates(ws)) {
    const slots = slotsForDay(week, date);
    days.append(h('section', { class: `day card ${date === todayISO() ? 'today' : ''}` },
      h('h2', { class: 'day-title' }, formatDay(date)),
      slots.length ? h('ul', { class: 'slots' }, slots.map((s) => slotRow(week, s)))
        : h('p', { class: 'muted' }, 'Aucun créneau actif')));
  }
  root.append(days);
  root.append(h('p', { class: 'muted small center' }, `Graine du tirage : ${week.seed}`));
}
