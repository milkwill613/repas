// Point d'entrée : chargement des données, onglets, service worker.
import { h, clear, toast } from './js/ui/dom.js';
import { ui, setRenderer, rerender } from './js/ui/context.js';
import { loadState } from './js/store.js';
import { renderWeek } from './js/ui/week.js';
import { renderShopping } from './js/ui/shopping.js';
import { renderCatalog } from './js/ui/catalog.js';
import { renderIdeas } from './js/ui/ideas.js';
import { renderSettings, env } from './js/ui/settings.js';

const TABS = {
  semaine: { title: 'Semaine', render: renderWeek },
  courses: { title: 'Courses', render: renderShopping },
  repas: { title: 'Repas', render: renderCatalog },
  idees: { title: 'Idées', render: renderIdeas },
  reglages: { title: 'Réglages', render: renderSettings },
};

let lastTab = null;

function render() {
  const tab = TABS[ui.tab] ? ui.tab : 'semaine';
  const view = document.getElementById('view');
  const scroll = tab === lastTab ? window.scrollY : 0;
  document.getElementById('view-title').textContent = TABS[tab].title;
  document.title = `${TABS[tab].title} · Repas`;
  for (const btn of document.querySelectorAll('.tabbar button')) {
    if (btn.dataset.tab === tab) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
  }
  if (location.hash.slice(1) !== tab) history.replaceState(null, '', `#${tab}`);
  clear(view);
  try {
    TABS[tab].render(view);
  } catch (err) {
    console.error(err);
    view.append(h('p', { class: 'card warnings' }, `Erreur d’affichage : ${err.message}`));
  }
  window.scrollTo(0, scroll);
  lastTab = tab;
}

function setupTabs() {
  for (const btn of document.querySelectorAll('.tabbar button')) {
    btn.addEventListener('click', () => { ui.tab = btn.dataset.tab; rerender(); });
  }
  window.addEventListener('hashchange', () => {
    const t = location.hash.slice(1);
    if (TABS[t] && t !== ui.tab) { ui.tab = t; rerender(); }
  });
  const t = location.hash.slice(1);
  if (TABS[t]) ui.tab = t;
}

// Service worker : cache hors ligne et proposition de recharger quand une nouvelle version est prête.
function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const banner = document.getElementById('update-banner');
  let reloading = false;
  const offer = (worker) => {
    banner.hidden = false;
    banner.querySelector('button').onclick = () => worker.postMessage({ type: 'SKIP_WAITING' });
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
  }).catch((err) => console.warn('Service worker non enregistré :', err));
}

async function start() {
  setupTabs();
  setRenderer(render);
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    env.installPrompt = e;
    if (ui.tab === 'reglages') rerender();
  });
  try {
    const info = await loadState();
    if (info.firstRun) toast('Bienvenue ! Des données d’exemple ont été chargées.');
  } catch (err) {
    console.error(err);
    document.getElementById('view').append(h('p', { class: 'card warnings' }, `Impossible d’ouvrir la base de données : ${err.message}`));
    return;
  }
  render();
  if (navigator.storage?.persist) {
    navigator.storage.persist().then((ok) => { env.persisted = ok; }).catch(() => {});
  }
  setupServiceWorker();
}

start();
