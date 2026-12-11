// État de l'app en mémoire, synchronisé avec IndexedDB.
import * as db from './db.js';
import { COLLECTIONS, SCHEMA_VERSION, canonicalize, emptyState, migrate } from './core/schema.js';
import { normalizePrefs } from './core/model.js';
import { addSampleData } from './core/sample.js';

export const state = emptyState();

const keyOf = (kind) => (kind === 'weeks' ? 'weekStart' : 'id');

// L'état en mémoire suit toujours l'ordre canonique : il est ainsi identique après rechargement.
function assign(next) {
  const c = canonicalize(next);
  for (const k of COLLECTIONS) state[k] = c[k];
  state.prefs = normalizePrefs(next.prefs);
}

/** Charge l'état ; migre si la base est d'une version antérieure ; données d'exemple au premier lancement. */
export async function loadState() {
  const [initialized, version, prefs, ...lists] = await Promise.all([
    db.getMeta('initialized'), db.getMeta('schemaVersion'), db.getMeta('prefs'),
    ...COLLECTIONS.map((k) => db.getAll(k)),
  ]);
  const raw = { schemaVersion: version ?? (initialized ? 0 : SCHEMA_VERSION), prefs };
  COLLECTIONS.forEach((k, i) => { raw[k] = lists[i]; });

  if (!initialized) {
    assign(addSampleData(emptyState()));
    await persistAll();
    return { firstRun: true };
  }
  if (raw.schemaVersion < SCHEMA_VERSION) {
    assign(migrate(raw));
    await persistAll();
    return { migrated: true };
  }
  assign({ ...raw, prefs: normalizePrefs(prefs) });
  return {};
}

export function persistAll() {
  return db.replaceAll(state, { prefs: state.prefs, schemaVersion: SCHEMA_VERSION, initialized: true });
}

/** Remplace tout l'état (import, vidage, données d'exemple). */
export async function replaceState(next) {
  assign(next);
  await persistAll();
}

export async function save(kind, obj) {
  const key = keyOf(kind);
  const list = state[kind];
  const i = list.findIndex((x) => x[key] === obj[key]);
  if (i >= 0) list[i] = obj; else list.push(obj);
  state[kind] = canonicalize(state)[kind];
  await db.put(kind, obj);
  return obj;
}

export async function remove(kind, id) {
  const key = keyOf(kind);
  state[kind] = state[kind].filter((x) => x[key] !== id);
  await db.remove(kind, id);
}

export async function savePrefs(prefs) {
  state.prefs = normalizePrefs(prefs);
  await db.setMeta('prefs', state.prefs);
}

export const findById = (kind, id) => state[kind].find((x) => x.id === id) || null;
export const getWeek = (weekStart) => state.weeks.find((w) => w.weekStart === weekStart) || null;
export const sortedByName = (list) => [...list].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
