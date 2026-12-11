// Vue Idées : liste simple, transformation en repas.
import { h, openModal, confirmDialog, toast, field } from './dom.js';
import { rerender, ui } from './context.js';
import { state, save, remove, findById } from '../store.js';
import { newIdea } from '../core/model.js';
import { openMealForm } from './catalog.js';

export function renderIdeas(root) {
  const title = h('input', { type: 'text', required: true, autocomplete: 'off', placeholder: 'Ex. : tajine de poulet' });
  const notes = h('textarea', { rows: '2', placeholder: 'Lien, souvenir, ingrédients…' });
  root.append(h('form', {
    class: 'card form',
    onSubmit: async (e) => {
      e.preventDefault();
      const t = title.value.trim();
      if (!t) return;
      await save('ideas', newIdea({ title: t, notes: notes.value.trim() }));
      toast('Idée ajoutée');
      rerender();
    },
  },
  h('h2', {}, 'Nouvelle idée'),
  field('Titre', title),
  field('Notes (facultatif)', notes),
  h('button', { type: 'submit', class: 'btn primary' }, 'Ajouter')));

  const ideas = [...state.ideas].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!ideas.length) root.append(h('p', { class: 'card empty' }, 'Aucune idée pour l’instant.'));
  root.append(h('ul', { class: 'list ideas' }, ideas.map((idea) => {
    const meal = idea.convertedMealId ? findById('meals', idea.convertedMealId) : null;
    return h('li', { class: 'card idea' },
      h('h3', {}, idea.title),
      idea.notes ? h('p', { class: 'notes' }, idea.notes) : null,
      meal ? h('p', { class: 'badge ok' }, `→ Repas : ${meal.name}`) : null,
      h('div', { class: 'toolbar' },
        meal ? h('button', { type: 'button', class: 'btn small', onClick: () => { ui.tab = 'repas'; ui.catalogSection = 'meals'; rerender(); openMealForm(meal); } }, 'Voir le repas')
          : h('button', { type: 'button', class: 'btn small primary', onClick: () => convert(idea) }, 'Transformer en repas'),
        h('button', { type: 'button', class: 'btn small', onClick: () => editIdea(idea) }, 'Modifier'),
        h('button', {
          type: 'button', class: 'btn small danger-ghost', 'aria-label': `Supprimer l’idée ${idea.title}`,
          onClick: async () => {
            if (!(await confirmDialog(`Supprimer l’idée « ${idea.title} » ?`, { okLabel: 'Supprimer', danger: true }))) return;
            await remove('ideas', idea.id);
            toast('Idée supprimée');
            rerender();
          },
        }, 'Supprimer')));
  })));
}

function convert(idea) {
  openMealForm(null, {
    prefill: { name: idea.title, notes: idea.notes },
    onSaved: async (meal) => {
      await save('ideas', { ...idea, convertedMealId: meal.id });
      toast('Idée transformée en repas');
    },
  });
}

function editIdea(idea) {
  const title = h('input', { type: 'text', value: idea.title, autocomplete: 'off' });
  const notes = h('textarea', { rows: '4' });
  notes.value = idea.notes || '';
  openModal({
    title: 'Modifier l’idée',
    body: h('form', { class: 'form', onSubmit: (e) => e.preventDefault() }, field('Titre', title), field('Notes', notes)),
    actions: [{
      label: 'Enregistrer', variant: 'primary',
      onClick: async (close) => {
        const t = title.value.trim();
        if (!t) { toast('Le titre est obligatoire'); return; }
        await save('ideas', { ...idea, title: t, notes: notes.value.trim() });
        close();
        rerender();
      },
    }],
  });
}
