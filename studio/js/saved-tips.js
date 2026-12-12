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

// Inspiration pieces hearted on Today, kept the same way and shown under Me → Saved.
let pcache = null;   // Set of hearted V&A object numbers
export async function heartedPieces() {
  if (!pcache) {
    try { pcache = new Set((await api.rpc('saved_piece_list')).map((p) => p.id)); } catch { pcache = new Set(); }
  }
  return pcache;
}
export async function setPieceHeart(p, on) {
  await api.rpc('piece_heart', { piece: { id: p.id, title: p.title, artist: p.artist, year: p.year, image: p.image, url: p.url }, hearted: on });
  (await heartedPieces())[on ? 'add' : 'delete'](p.id);
}
export const pieceList = () => api.rpc('saved_piece_list');
