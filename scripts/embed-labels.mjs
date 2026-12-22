/**
 * Calcola una volta sola le "impronte" (embedding) delle frasi dei tipi di capo con Marqo-FashionSigLIP,
 * così l'app deve scaricare solo il modello visivo.
 * Uso: node scripts/embed-labels.mjs   (rigenera src/label-embeddings.json)
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { AutoTokenizer, SiglipTextModel } from '@huggingface/transformers'

const MODEL = 'Marqo/marqo-fashionSigLIP'
const src = readFileSync(new URL('../src/taxonomy.ts', import.meta.url), 'utf8')
const types = [...src.matchAll(/T\('([^']+)', '[^']+', '([^']+)'/g)].map(([, id, prompt]) => ({ id, prompt }))

const tokenizer = await AutoTokenizer.from_pretrained(MODEL)
const model = await SiglipTextModel.from_pretrained(MODEL, { dtype: 'fp32' })
const inputs = tokenizer(types.map((t) => t.prompt), { padding: 'max_length', truncation: true })
const { text_embeds } = await model(inputs)
const vectors = text_embeds.normalize().tolist()

const out = Object.fromEntries(types.map((t, i) => [t.id, vectors[i].map((v) => Math.round(v * 1e5) / 1e5)]))
writeFileSync(new URL('../src/label-embeddings.json', import.meta.url), JSON.stringify(out))
console.log(`ok: ${types.length} tipi, dimensione ${vectors[0].length}`)
