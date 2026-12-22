/** Prova del riconoscimento su immagini locali. Uso: node scripts/try-classify.mjs <dtype> img1.png img2.png ... */
import { readFileSync } from 'node:fs'
import { AutoProcessor, RawImage, SiglipVisionModel } from '@huggingface/transformers'

const [dtype, ...files] = process.argv.slice(2)
const MODEL = 'Marqo/marqo-fashionSigLIP'
const labels = JSON.parse(readFileSync(new URL('../src/label-embeddings.json', import.meta.url), 'utf8'))
const processor = await AutoProcessor.from_pretrained(MODEL)
const model = await SiglipVisionModel.from_pretrained(MODEL, { dtype })

for (const f of files) {
  const image = await RawImage.read(f)
  const { image_embeds } = await model(await processor(image))
  const v = image_embeds.normalize().tolist()[0]
  const scores = Object.entries(labels)
    .map(([id, e]) => [id, e.reduce((s, x, i) => s + x * v[i], 0)])
    .sort((a, b) => b[1] - a[1])
  console.log(f.split('/').pop(), scores.slice(0, 3).map(([id, s]) => `${id} ${s.toFixed(3)}`).join(' | '))
}
