/**
 * Tipi di capo riconosciuti dall'AI.
 * `prompt` è la frase (in inglese) che il modello confronta con la foto.
 * `group` è la categoria in cui il capo finisce: se non esiste viene creata.
 */
import type { Section } from './db'

export interface ClothingType {
  id: string
  /** nome al plurale, usato per filtrare nell'armadio */
  label: string
  prompt: string
  group: string
  section: Section
  /** id della categoria predefinita, se ce n'è una */
  categoryId?: string
}

const T = (id: string, label: string, prompt: string, group: string, section: Section = 'armadio', categoryId?: string): ClothingType =>
  ({ id, label, prompt, group, section, categoryId })

export const TYPES: ClothingType[] = [
  T('tshirt', 'T-shirt', 'a t-shirt', 'Tops', 'armadio', 'sopra'),
  T('top', 'Top', 'a tank top or crop top', 'Tops', 'armadio', 'sopra'),
  T('camicia', 'Shirts', 'a button-up shirt or blouse', 'Tops', 'armadio', 'sopra'),
  T('maglione', 'Sweaters', 'a knitted sweater', 'Tops', 'armadio', 'sopra'),
  T('felpa', 'Sweatshirts', 'a sweatshirt or hoodie', 'Tops', 'armadio', 'sopra'),
  T('cardigan', 'Cardigan', 'a cardigan', 'Tops', 'armadio', 'sopra'),
  T('jeans', 'Jeans', 'a pair of jeans', 'Bottoms', 'armadio', 'sotto'),
  T('pantaloni', 'Trousers', 'a pair of trousers', 'Bottoms', 'armadio', 'sotto'),
  T('gonna', 'Skirts', 'a skirt', 'Bottoms', 'armadio', 'sotto'),
  T('shorts', 'Shorts', 'a pair of shorts', 'Bottoms', 'armadio', 'sotto'),
  T('leggings', 'Leggings', 'a pair of leggings', 'Bottoms', 'armadio', 'sotto'),
  T('vestito', 'Dresses', 'a dress', 'Dresses'),
  T('tuta', 'Jumpsuits', 'a jumpsuit', 'Dresses'),
  T('giacca', 'Jackets', 'a jacket', 'Outerwear'),
  T('cappotto', 'Coats', 'a long coat', 'Outerwear'),
  T('piumino', 'Puffers', 'a puffer jacket', 'Outerwear'),
  T('blazer', 'Blazer', 'a blazer', 'Outerwear'),
  T('sneakers', 'Sneakers', 'a pair of sneakers', 'Shoes', 'armadio', 'scarpe'),
  T('stivali', 'Boots', 'a pair of boots', 'Shoes', 'armadio', 'scarpe'),
  T('tacchi', 'Heels', 'a pair of high heels', 'Shoes', 'armadio', 'scarpe'),
  T('sandali', 'Sandals', 'a pair of sandals', 'Shoes', 'armadio', 'scarpe'),
  T('ballerine', 'Ballet flats', 'a pair of ballet flats', 'Shoes', 'armadio', 'scarpe'),
  T('mocassini', 'Loafers', 'a pair of loafers', 'Shoes', 'armadio', 'scarpe'),
  T('borsa', 'Bags', 'a handbag', 'Bags'),
  T('zaino', 'Backpacks', 'a backpack', 'Bags'),
  T('cappello', 'Hats', 'a hat', 'Accessories'),
  T('sciarpa', 'Scarves', 'a scarf', 'Accessories'),
  T('cintura', 'Belts', 'a belt', 'Accessories'),
  T('occhiali', 'Sunglasses', 'a pair of sunglasses', 'Accessories'),
  T('collana', 'Necklaces', 'a necklace', 'Necklaces', 'portagioie', 'collane'),
  T('orecchini', 'Earrings', 'a pair of earrings', 'Earrings', 'portagioie', 'orecchini'),
  T('anello', 'Rings', 'a ring', 'Rings', 'portagioie', 'anelli'),
  T('bracciale', 'Bracelets', 'a bracelet', 'Bracelets', 'portagioie', 'bracciali'),
  T('orologio', 'Watches', 'a wristwatch', 'Watches', 'portagioie'),
]

export const typeById = new Map(TYPES.map((t) => [t.id, t]))
