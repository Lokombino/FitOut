/** Fascia che scorre sotto la copertina: le stesse notizie dei pulsanti, solo da leggere. */
export function Ticker({ items }: { items: string[] }) {
  const row = items.flatMap((t, i) => [
    <span key={`t${i}`} className={i % 2 ? 'tk-serif' : ''}>
      {t}
    </span>,
    <i key={`s${i}`}>✱</i>,
  ])
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker-run">
        {row}
        {row.map((el, i) => (
          <span key={`d${i}`} className="tk-dup">
            {el}
          </span>
        ))}
      </div>
    </div>
  )
}
