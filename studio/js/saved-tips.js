// Tips Parul hearts on Today, kept in the database so they show under Me → Tips on any device.
import { api } from './api.js';

let cache = null;   // Set of hearted tip texts
export async function hearted() {
  if (!cache) {
    try { cache = new Set((await api.rpc('saved_tip_list')).map((t) => t.text)); } catch { cache = new Set(); }
  }
  return cache;
}
export async function setHeart(tip, on) {
  await api.rpc('tip_heart', { tip: tip.text, subj: tip.subject || null, hearted: on });
  (await hearted())[on ? 'add' : 'delete'](tip.text);
}
export const list = () => api.rpc('saved_tip_list');
export function forget() { cache = null; }
