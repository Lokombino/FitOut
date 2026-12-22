import type { Item } from '../db'
import type { YearColor } from '../pantone'
import { closeItems, inkOn } from '../color'
import { Sheet } from './Sheet'
import { ColorAdvice, Thumbs } from './ColorAdvice'

interface Props {
  color: YearColor
  history: YearColor[]
  wardrobe: Item[]
  jewelry: Item[]
  onClose: () => void
  onOpenItem: (i: Item) => void
}

export function PantoneSheet({ color, history, wardrobe, jewelry, onClose, onOpenItem }: Props) {
  const mine = closeItems(wardrobe, [color.hex], 12, 0.11)
  return (
    <Sheet title={String(color.year)} onClose={onClose}>
      <div className="pantone-hero" style={{ background: color.hex, color: inkOn(color.hex) }}>
        <span className="pantone-name">{color.name}</span>
        <span className="pantone-code">{color.code}</span>
      </div>
      {mine.length > 0 && (
        <div className="advice-block">
          <h4>In your wardrobe</h4>
          <Thumbs items={mine} onOpen={onOpenItem} />
        </div>
      )}

      <ColorAdvice hex={color.hex} wardrobe={wardrobe} jewelry={jewelry} onOpenItem={onOpenItem} />

      <div className="advice-block">
        <h4>Past years</h4>
        <div className="history">
          {history
            .filter((h) => h.year !== color.year)
            .map((h) => (
              <div key={h.year} className="history-item">
                <span className="history-chip" style={{ background: h.hex }} />
                <small>{h.year}</small>
                <span>{h.name}</span>
              </div>
            ))}
        </div>
      </div>
    </Sheet>
  )
}
