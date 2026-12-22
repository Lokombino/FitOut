import type { CSSProperties, ReactNode } from 'react'

/** Intestazione delle schede, da rivista: comandi in alto, titolo enorme in maiuscolo, una riga in corsivo. */
export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div className="page-head-top">{children}</div>
      <div className="page-head-text">
        {/* la parola più lunga deve stare in una riga: il corpo si adatta */}
        <h1 className="page-title" style={{ '--len': Math.max(5, ...title.split(' ').map((w) => w.length)) } as CSSProperties}>
          {title}
        </h1>
        {sub && <p>{sub}</p>}
      </div>
    </header>
  )
}
