// Shared, cached reference data (clients, projects, orders, categories, product types)
// for pickers and autocomplete; refreshed after every save.
import { api } from './api.js';

let cache = null;
let loading = null;
export const store = {
  async lookups(force = false) {
    if (cache && !force) return cache;
    loading ||= api.rpc('lookups').then((d) => { cache = d; return d; }).finally(() => { loading = null; });
    return loading;
  },
  peek: () => cache,
  invalidate() { cache = null; },
  // Called after any save: refresh lookups and re-render the current page.
  async changed() {
    cache = null;
    await Promise.all([store.lookups(true).catch(() => {}), store.rerender?.()]);   // page and pickers load together
  },
  rerender: null,
};

export const categoriesFor = (lk, dir) => (lk?.categories || []).filter((c) => c.kind === (dir === 'out' ? 'expense' : 'income'));
