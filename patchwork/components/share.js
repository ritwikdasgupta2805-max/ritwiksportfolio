// Share a score summary via the native share sheet, falling back to the clipboard.
export async function shareText(app, text) {
  const url = location.origin + location.pathname;
  const full = `${text}\nA tiny puzzle. A growing masterpiece.\n${url}`;
  try {
    if (navigator.share) { await navigator.share({ title: 'PATCHWORK', text: full }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try {
    await navigator.clipboard.writeText(full);
    app.toast('Score copied to clipboard');
  } catch {
    app.toast('Sharing is not available here');
  }
}
