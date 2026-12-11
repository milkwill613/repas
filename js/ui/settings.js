// Vue Réglages : préférences, données d'exemple, export / import, version.
import { h, confirmDialog, toast } from './dom.js';
import { rerender } from './context.js';
import { state, savePrefs, replaceState, sortedByName } from '../store.js';
import { DAY_KEYS, DAY_LABELS } from '../core/dates.js';
import { MEAL_TYPES, MEAL_TYPE_LABELS, effectivePortions, parseTags } from '../core/model.js';
import { formatNumber } from '../core/units.js';
import { emptyState, exportFileName, exportState, importState } from '../core/schema.js';
import { addSampleData, removeSampleData } from '../core/sample.js';
import { APP_VERSION } from '../version.js';

const clone = (v) => JSON.parse(JSON.stringify(v));

// Informations remplies par app.js
export const env = { persisted: null, installPrompt: null };

async function updatePrefs(fn) {
  const p = clone(state.prefs);
  fn(p);
  await savePrefs(p);
}

function numberInput(value, { min, max, step = '1', label, onChange }) {
  return h('input', {
    type: 'number', min: String(min), max: String(max), step, inputmode: 'decimal', value: String(value),
    'aria-label': label,
    onChange: (e) => {
      const v = Number(String(e.target.value).replace(',', '.'));
      if (!Number.isFinite(v) || v < min || v > max) { toast(`Valeur entre ${min} et ${max}`); e.target.value = String(value); return; }
      onChange(v);
    },
  });
}

export function renderSettings(root) {
  const p = state.prefs;
  const hh = p.household;

  // Foyer
  const portionsOut = h('output', { class: 'big-number' }, formatNumber(effectivePortions(hh)));
  const refreshPortions = () => { portionsOut.textContent = formatNumber(effectivePortions(state.prefs.household)); };
  const childLabel = h('span', {}, formatNumber(hh.childPortion));
  root.append(h('section', { class: 'card form' },
    h('h2', {}, 'Foyer'),
    h('div', { class: 'grid2' },
      h('label', {}, 'Adultes', numberInput(hh.adults, { min: 0, max: 20, label: 'Nombre d’adultes', onChange: (v) => updatePrefs((x) => { x.household.adults = v; }).then(refreshPortions) })),
      h('label', {}, 'Enfants', numberInput(hh.children, { min: 0, max: 20, label: 'Nombre d’enfants', onChange: (v) => updatePrefs((x) => { x.household.children = v; }).then(refreshPortions) }))),
    h('label', { for: 'child-portion' }, 'Portion enfant : ', childLabel),
    h('input', {
      id: 'child-portion', type: 'range', min: '0.5', max: '1', step: '0.05', value: String(hh.childPortion),
      onInput: (e) => { childLabel.textContent = formatNumber(Number(e.target.value)); },
      onChange: (e) => updatePrefs((x) => { x.household.childPortion = Number(e.target.value); }).then(refreshPortions),
    }),
    h('p', {}, 'Portions effectives : ', portionsOut, h('small', { class: 'muted' }, ' (adultes + enfants × portion enfant)'))));

  // Créneaux et temps disponible
  const grid = h('table', { class: 'slot-grid' },
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Jour'), MEAL_TYPES.map((t) => h('th', { scope: 'col' }, MEAL_TYPE_LABELS[t])))),
    h('tbody', {}, DAY_KEYS.map((day, i) => h('tr', {},
      h('th', { scope: 'row' }, DAY_LABELS[i].slice(0, 3)),
      MEAL_TYPES.map((t) => {
        const on = p.enabledSlots[day].includes(t);
        return h('td', {},
          h('label', { class: 'cell' },
            h('input', {
              type: 'checkbox', checked: on, 'aria-label': `${DAY_LABELS[i]} ${MEAL_TYPE_LABELS[t]} actif`,
              onChange: (e) => updatePrefs((x) => {
                const set = new Set(x.enabledSlots[day]);
                if (e.target.checked) set.add(t); else set.delete(t);
                x.enabledSlots[day] = MEAL_TYPES.filter((m) => set.has(m));
              }),
            })),
          numberInput(p.cookingMinutesByDay[day][t], {
            min: 0, max: 600, step: '5', label: `Minutes disponibles ${DAY_LABELS[i]} ${MEAL_TYPE_LABELS[t]}`,
            onChange: (v) => updatePrefs((x) => { x.cookingMinutesByDay[day][t] = v; }),
          }));
      })))));
  root.append(h('section', { class: 'card form' },
    h('h2', {}, 'Créneaux et temps disponible'),
    h('p', { class: 'muted small' }, 'Case cochée = créneau planifié. Le nombre indique les minutes disponibles pour cuisiner.'),
    h('div', { class: 'table-wrap' }, grid)));

  // Génération
  const allTags = [...new Set(state.meals.flatMap((m) => m.tags))].sort((a, b) => a.localeCompare(b, 'fr'));
  const prefTags = h('input', {
    type: 'text', value: p.preferredTags.join(', '), autocomplete: 'off', list: 'tag-list', id: 'pref-tags',
    onChange: (e) => updatePrefs((x) => { x.preferredTags = parseTags(e.target.value); }),
  });
  root.append(h('section', { class: 'card form' },
    h('h2', {}, 'Génération'),
    h('label', { for: 'pref-tags' }, 'Tags à favoriser'), prefTags,
    h('datalist', { id: 'tag-list' }, allTags.map((t) => h('option', { value: t }))),
    h('small', { class: 'muted' }, `Séparés par des virgules. Tags existants : ${allTags.join(', ') || 'aucun'}.`),
    h('label', {}, 'Semaines sans reprendre un repas',
      numberInput(p.avoidRepeatWeeks, { min: 0, max: 8, label: 'Semaines sans reprendre un repas', onChange: (v) => updatePrefs((x) => { x.avoidRepeatWeeks = v; }) })),
    h('details', {},
      h('summary', {}, 'Plafonds par tag (par semaine)'),
      h('div', { class: 'cap-grid' }, allTags.map((t) => h('label', {}, t,
        h('input', {
          type: 'number', min: '0', max: '21', inputmode: 'numeric', placeholder: '∞',
          value: Number.isFinite(p.maxPerTag[t]) ? String(p.maxPerTag[t]) : '', 'aria-label': `Plafond pour ${t}`,
          onChange: (e) => updatePrefs((x) => {
            const v = e.target.value === '' ? null : Number(e.target.value);
            if (Number.isFinite(v) && v >= 0) x.maxPerTag[t] = v; else delete x.maxPerTag[t];
          }),
        }))))),
    h('details', {},
      h('summary', {}, `Aliments exclus (${p.excludedIngredientIds.length})`),
      h('div', { class: 'check-grid' }, sortedByName(state.ingredients).map((ing) => h('label', { class: 'check' },
        h('input', {
          type: 'checkbox', checked: p.excludedIngredientIds.includes(ing.id),
          onChange: (e) => updatePrefs((x) => {
            const set = new Set(x.excludedIngredientIds);
            if (e.target.checked) set.add(ing.id); else set.delete(ing.id);
            x.excludedIngredientIds = [...set];
          }).then(rerender),
        }), ` ${ing.name}`))))));

  // Données
  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', class: 'visually-hidden', id: 'import-file', onChange: (e) => doImport(e.target) });
  const sampleCount = state.meals.filter((m) => m.sample).length;
  root.append(h('section', { class: 'card form' },
    h('h2', {}, 'Données'),
    h('p', { class: 'muted small' }, `${state.meals.length} repas · ${state.ingredients.length} ingrédients · ${state.stores.length} magasins · ${state.ideas.length} idées · ${state.weeks.length} semaines.`),
    h('div', { class: 'toolbar wrap' },
      h('button', { type: 'button', class: 'btn', onClick: loadSamples }, sampleCount ? 'Recharger les exemples' : 'Charger les exemples'),
      h('button', { type: 'button', class: 'btn', disabled: !sampleCount && !state.stores.some((s) => s.sample), onClick: removeSamples }, 'Supprimer les exemples')),
    h('div', { class: 'toolbar wrap' },
      h('button', { type: 'button', class: 'btn primary', onClick: doExport }, '⬇ Exporter (JSON)'),
      h('label', { for: 'import-file', class: 'btn', role: 'button', tabindex: '0', onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } } }, '⬆ Importer'),
      fileInput),
    h('button', { type: 'button', class: 'btn danger-ghost', onClick: wipe }, 'Effacer toutes les données')));

  // À propos
  root.append(h('section', { class: 'card' },
    h('h2', {}, 'Application'),
    h('p', {}, `Version ${APP_VERSION}`),
    h('p', { class: 'muted small' },
      env.persisted === true ? 'Stockage persistant accordé : le navigateur ne videra pas les données.'
        : env.persisted === false ? 'Stockage non garanti persistant : pensez à exporter régulièrement.'
          : 'Stockage : statut inconnu.'),
    h('p', { class: 'muted small' }, 'Aucune donnée ne quitte cet appareil.'),
    env.installPrompt ? h('button', {
      type: 'button', class: 'btn primary', onClick: async () => {
        env.installPrompt.prompt();
        await env.installPrompt.userChoice;
        env.installPrompt = null;
        rerender();
      },
    }, 'Installer l’application') : null));
}

async function loadSamples() {
  await replaceState(addSampleData(state));
  toast('Données d’exemple chargées');
  rerender();
}

async function removeSamples() {
  if (!(await confirmDialog('Supprimer les données d’exemple ? Vos propres repas, idées et semaines sont conservés.', { okLabel: 'Supprimer', danger: true }))) return;
  const { state: next, kept } = removeSampleData(state);
  await replaceState(next);
  toast(kept ? `Exemples supprimés (${kept} élément(s) conservé(s) car utilisés)` : 'Exemples supprimés');
  rerender();
}

function doExport() {
  const now = new Date();
  const blob = new Blob([JSON.stringify(exportState(state, now), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: exportFileName(now) });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Export téléchargé');
}

async function doImport(input) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  let next;
  try {
    next = importState(await file.text());
  } catch (err) {
    toast(err.message);
    return;
  }
  const ok = await confirmDialog(
    `Importer « ${file.name} » ? Toutes les données actuelles seront remplacées (fichier : ${next.meals.length} repas, ${next.weeks.length} semaine${next.weeks.length > 1 ? 's' : ''}).`,
    { okLabel: 'Remplacer', danger: true },
  );
  if (!ok) return;
  await replaceState(next);
  toast('Import terminé');
  rerender();
}

async function wipe() {
  if (!(await confirmDialog('Effacer toutes les données (repas, ingrédients, magasins, idées, semaines, réglages) ? Exportez d’abord si besoin.', { okLabel: 'Tout effacer', danger: true }))) return;
  await replaceState(emptyState());
  toast('Données effacées');
  rerender();
}
