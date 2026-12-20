// Shared collections and saved entries can supply artwork independently of the catalog.
export function coverImageUrl(value?: string): string | undefined {
  if (!value) return;
  try {
    const url = new URL(value, document.baseURI);
    if (url.username || url.password) return;
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
    if (/^data:image\/(?:png|jpeg|gif|webp|avif|svg\+xml)[;,]/i.test(url.href)) return url.href;
  } catch {
    return;
  }
}
