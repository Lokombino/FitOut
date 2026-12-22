// Genera le illustrazioni delle intestazioni con Nano Banana (Gemini API).
// Uso: node scripts/illustrate.mjs [scena ...]   (senza argomenti: tutte)
// La chiave si legge da ~/.fitout-keys/gemini.txt (fuori dal repository). Nessuna foto viene inviata: solo i testi qui sotto.
import { readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

const MODEL = process.env.FITOUT_IMAGE_MODEL || 'gemini-3.1-flash-image'
const OUT = new URL('../design/nano-banana/', import.meta.url)

const STYLE = `Editorial fashion illustration for a luxury wardrobe app header, gouache and paper-cut texture, soft directional light,
gentle depth and soft shadows, quiet and elegant, no text, no letters, no logos, no people's faces.
Strict palette: deep aubergine #2B2130, plum #6B4462, champagne gold #C8A574, blush #EBD9D2, sage #8C9A87, porcelain #F3F1EE, rosewood #A94B57.
Composition: 4:3, one continuous scene and one continuous background across the whole image (no panels, no split, no borders).
The subject sits in the right half; the left half is the same background left as quiet negative space, slightly darker, so white headline text stays readable.`

const SCENES = {
  sun: 'A champagne sun setting behind a folding dressing screen, a silk slip dress draped over it, warm late-afternoon light on a plum wall.',
  moon: 'Night in a quiet atelier: a crescent moon through an arched window, a velvet coat on a dress form, tiny stars, deep aubergine.',
  rain: 'Rainy evening: an umbrella and a trench coat on a brass coat stand by a window streaked with rain, plum and sage tones.',
  cloud: 'Soft clouds drifting past a tall wardrobe with open doors, folded knitwear stacked on shelves, calm plum sky.',
  orbit: 'Rings and earrings orbiting a pearl like planets on a velvet jewelry tray, champagne gold glints, dark plum ground.',
  hills: 'Rolling blush and sage hills seen through an atelier window, a wishlist of shopping bags tied with ribbon on the sill.',
  rail: 'A brass clothing rail with five garments on wooden hangers (a sage shirt, a porcelain blouse, a champagne dress, a rosewood coat), soft shadows on a plum wall.',
}

const key = (process.env.GEMINI_API_KEY || (await readFile(join(homedir(), '.fitout-keys', 'gemini.txt'), 'utf8').catch(() => ''))).trim()
if (!key) {
  console.error('Manca la chiave: salvala in ~/.fitout-keys/gemini.txt (chmod 600).')
  process.exit(1)
}

const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES)
for (const scene of wanted) {
  const prompt = `${STYLE}\n\nScene: ${SCENES[scene]}`
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '4:3' } },
    }),
  })
  if (!res.ok) {
    console.error(scene, res.status, (await res.text()).slice(0, 3000))
    continue
  }
  const json = await res.json()
  const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)
  if (!part) {
    console.error(scene, 'nessuna immagine nella risposta')
    continue
  }
  const file = new URL(`${scene}.webp`, OUT)
  await writeFile(file, await sharp(Buffer.from(part.inlineData.data, 'base64')).resize({ width: 1200 }).webp({ quality: 80 }).toBuffer())
  console.log(scene, '→', file.pathname)
}
