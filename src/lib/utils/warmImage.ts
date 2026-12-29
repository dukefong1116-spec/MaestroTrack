/**
 * Fetches and decodes a picture ahead of time and holds on to it, so the
 * page that shows it later draws it in its first frame instead of popping
 * it in half a second after the page has appeared (the profile banner).
 */
const held = new Map<string, HTMLImageElement>()

export function warmImage(url?: string | null): void {
  if (!url || !/^https?:/.test(url) || held.has(url)) return
  const img = new Image()
  img.src = url
  held.set(url, img)
  img.decode().catch(() => held.delete(url))
}
