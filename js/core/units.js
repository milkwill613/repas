// Unités et conversions simples au sein d'une même famille.
// Familles convertibles : masse (g, kg), volume (ml, cl, l), cuillères (c. à café, c. à soupe).
// Les autres unités (pièce, tranche…) forment chacune leur propre famille : jamais de conversion inventée.

export const UNITS = {
  g: { label: 'g', family: 'mass', factor: 1 },
  kg: { label: 'kg', family: 'mass', factor: 1000 },
  ml: { label: 'ml', family: 'volume', factor: 1 },
  cl: { label: 'cl', family: 'volume', factor: 10 },
  l: { label: 'l', family: 'volume', factor: 1000 },
  cac: { label: 'c. à café', family: 'spoon', factor: 1 },
  cas: { label: 'c. à soupe', family: 'spoon', factor: 3 },
  piece: { label: 'pièce', plural: 'pièces', countable: 'half' },
  tranche: { label: 'tranche', plural: 'tranches', countable: 'whole' },
  botte: { label: 'botte', plural: 'bottes', countable: 'whole' },
  sachet: { label: 'sachet', plural: 'sachets', countable: 'whole' },
  boite: { label: 'boîte', plural: 'boîtes', countable: 'whole' },
  pincee: { label: 'pincée', plural: 'pincées', countable: 'whole' },
};

export const UNIT_CODES = Object.keys(UNITS);

const BASE_UNIT = { mass: 'g', volume: 'ml', spoon: 'cac' };

export function familyOf(unit) {
  return UNITS[unit]?.family ?? unit;
}

/** Convertit vers l'unité de base de la famille. */
export function toBase(quantity, unit) {
  const def = UNITS[unit];
  const family = familyOf(unit);
  const factor = def?.factor ?? 1;
  return { family, unit: BASE_UNIT[family] ?? unit, quantity: quantity * factor };
}

export function round(n, decimals = 3) {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/** Choisit l'unité la plus lisible pour une quantité exprimée en unité de base. */
export function bestDisplay(family, baseQuantity, baseUnit) {
  const q = round(baseQuantity);
  if (family === 'mass' && q >= 1000) return { quantity: round(q / 1000), unit: 'kg' };
  if (family === 'volume' && q >= 1000) return { quantity: round(q / 1000), unit: 'l' };
  if (family === 'spoon' && q >= 3) return { quantity: round(q / 3), unit: 'cas' };
  return { quantity: q, unit: BASE_UNIT[family] ?? baseUnit };
}

const roundTo = (n, step) => Math.round(n / step) * step;
const ceilTo = (n, step) => Math.ceil(round(n / step, 6)) * step;

/** Arrondi d'affichage, adapté à l'achat (on n'achète pas 3,2 œufs). */
export function roundForDisplay(quantity, unit) {
  const def = UNITS[unit];
  if (unit === 'g' || unit === 'ml') return quantity < 10 ? Math.max(1, Math.round(quantity)) : roundTo(quantity, 5);
  if (unit === 'cl') return Math.max(1, Math.round(quantity));
  if (unit === 'kg' || unit === 'l') return roundTo(quantity, 0.05);
  if (unit === 'cac' || unit === 'cas') return Math.max(0.5, roundTo(quantity, 0.5));
  if (def?.countable === 'half') return Math.max(0.5, ceilTo(quantity, 0.5));
  if (def?.countable === 'whole') return Math.max(1, Math.ceil(round(quantity, 6)));
  return round(quantity, 2);
}

const numberFmt = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

export function unitLabel(unit, quantity = 1) {
  const def = UNITS[unit];
  if (!def) return unit;
  return quantity > 1 && def.plural ? def.plural : def.label;
}

export function formatQuantity(quantity, unit) {
  const q = roundForDisplay(quantity, unit);
  return `${numberFmt.format(q)} ${unitLabel(unit, q)}`;
}

export function formatNumber(n) {
  return numberFmt.format(n);
}
