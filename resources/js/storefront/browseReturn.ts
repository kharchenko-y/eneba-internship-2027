import { catalogSorts, genres, platforms, regions, stockLabels, type CatalogReturn } from './api';

const slugPattern = /^[a-z0-9-]+$/;
const inRange = (value: string, min: number, max: number) => /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max;
const validators = new Map<string, (value: string) => boolean>([
  ['q', (value) => [...value].length <= 100],
  ['platform', (value) => Object.hasOwn(platforms, value)],
  ['region', (value) => Object.hasOwn(regions, value)],
  ['genre', (value) => Object.hasOwn(genres, value)],
  ['stock', (value) => Object.hasOwn(stockLabels, value)],
  ['min_price', (value) => inRange(value, 0, 1000000)],
  ['max_price', (value) => inRange(value, 0, 1000000)],
  ['sort', (value) => Object.hasOwn(catalogSorts, value)],
  ['page', (value) => inRange(value, 1, 200)],
  ['per_page', (value) => inRange(value, 1, 48)],
]);

export function productCatalogReturn(state: unknown, slug: string): CatalogReturn | undefined {
  if (!state || typeof state !== 'object' || !('catalogReturn' in state)) return;
  const value = state.catalogReturn;
  if (!value || typeof value !== 'object' || !('search' in value) || !('anchor' in value)) return;
  const { search, anchor } = value;
  if (anchor !== slug || !slugPattern.test(slug) || typeof search !== 'string'
      || (search !== '' && !search.startsWith('?')) || search.length > 2048 || search.includes('#')) return;

  const parameters = new URLSearchParams(search);
  for (const [key, parameter] of parameters) {
    if (!validators.get(key)?.(parameter) || parameters.getAll(key).length !== 1) return;
  }
  if (parameters.has('min_price') && parameters.has('max_price')
      && Number(parameters.get('min_price')) > Number(parameters.get('max_price'))) return;

  return { search: parameters.size ? '?' + parameters.toString() : '', anchor: slug };
}

export function catalogFocusSlug(state: unknown): string | undefined {
  if (state && typeof state === 'object' && 'catalogFocus' in state
      && typeof state.catalogFocus === 'string' && slugPattern.test(state.catalogFocus)) return state.catalogFocus;
}
