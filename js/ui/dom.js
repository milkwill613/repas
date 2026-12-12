// Aides DOM : création d'éléments, modale, confirmation, message bref.

/**
 * h('button', { class: 'btn', onClick: fn, 'aria-label': '…' }, 'Texte', enfant…)
 * Les attributs « on… » deviennent des écouteurs ; null/false sont ignorés.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'selected' || k === 'disabled') el[k] = Boolean(v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el) {
  while (el.firstChild) el.firstChild.remove();
  return el;
}

const modal = () => document.getElementById('modal');

/** Ouvre la modale principale. `body` peut être un nœud ou une fonction (rerender interne). */
export function openModal({ title, body, actions = [] }) {
  const dlg = modal();
  clear(dlg);
  const close = () => { if (dlg.open) dlg.close(); };
  const actionBar = actions.length
    ? h('div', { class: 'modal-actions' }, actions.map((a) => h('button', {
      type: 'button', class: `btn ${a.variant || ''}`, onClick: () => a.onClick(close),
    }, a.label)))
    : null;
  dlg.append(
    h('div', { class: 'modal-head' },
      h('h2', { id: 'modal-title' }, title),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Fermer', onClick: close }, '✕')),
    h('div', { class: 'modal-body' }, body),
    actionBar,
  );
  dlg.setAttribute('aria-labelledby', 'modal-title');
  if (!dlg.open) dlg.showModal();
  return close;
}

export function closeModal() {
  if (modal().open) modal().close();
}

/** Confirmation non bloquante (remplace window.confirm). */
export function confirmDialog(message, { okLabel = 'Confirmer', danger = false, details = null } = {}) {
  const dlg = document.getElementById('confirm');
  clear(dlg);
  return new Promise((resolve) => {
    const finish = (value) => { dlg.close(); resolve(value); };
    dlg.append(
      h('p', { class: 'confirm-msg' }, message),
      details || '',
      h('div', { class: 'modal-actions' },
        h('button', { type: 'button', class: 'btn', onClick: () => finish(false) }, 'Annuler'),
        h('button', { type: 'button', class: `btn ${danger ? 'danger' : 'primary'}`, onClick: () => finish(true) }, okLabel)),
    );
    dlg.oncancel = (e) => { e.preventDefault(); finish(false); };
    dlg.showModal();
  });
}

let toastTimer = null;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

/** Champ de formulaire étiqueté. */
export function field(label, input, hint = null) {
  const id = input.id || `f-${Math.random().toString(36).slice(2, 9)}`;
  input.id = id;
  return h('div', { class: 'field' }, h('label', { for: id }, label), input, hint ? h('small', {}, hint) : null);
}
