import type { Scene } from './components/PosterArt'

// illustrazioni generate con scripts/illustrate.mjs; se una manca resta la scena disegnata in SVG
const files = import.meta.glob('./assets/art/*.webp', { eager: true, import: 'default' }) as Record<string, string>

export function artFor(scene: Scene): string | undefined {
  return files[`./assets/art/${scene}.webp`]
}
