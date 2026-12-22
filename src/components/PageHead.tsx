import type { ReactNode } from 'react'
import { artFor } from '../art'
import { PosterArt, SCENE_BG, type Scene } from './PosterArt'

/** Intestazione poster delle schede: scena, titolo grande, una riga, comandi in alto. */
export function PageHead({ scene, title, sub, children }: { scene: Scene; title: string; sub?: string; children?: ReactNode }) {
  return (
    <header className="page-head" style={{ background: SCENE_BG[scene] }}>
      {artFor(scene) ? <img className="poster-art poster-img" src={artFor(scene)} alt="" /> : <PosterArt scene={scene} />}
      <div className="page-head-top">{children}</div>
      <div className="page-head-text">
        <h1 className="page-title">{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
    </header>
  )
}
