import { useId } from 'react'
import type { Forecast } from '../weather'

/** Scene in stile poster (sole, luna, pioggia, nuvole, orbite, colline): disegnate qui, nessuna immagine esterna. */
export type Scene = 'sun' | 'moon' | 'rain' | 'cloud' | 'orbit' | 'hills' | 'rail'

const C = {
  petrol: '#6b4462', // prugna
  deep: '#4a2f45',
  night: '#2b2130', // melanzana
  sun: '#c8a574', // champagne
  red: '#a94b57', // palissandro
  sage: '#8c9a87',
  paper: '#f3f1ee', // porcellana
  blush: '#ebd9d2',
}

/** Colore di fondo di ogni scena: l'intestazione lo continua sotto l'illustrazione. */
export const SCENE_BG: Record<Scene, string> = {
  sun: C.petrol,
  moon: C.night,
  rain: C.petrol,
  cloud: C.deep,
  orbit: C.night,
  hills: C.night,
  rail: C.petrol,
}

// quando lo schermo taglia la scena, resta in vista il soggetto (il sole a destra, le orbite a sinistra)
const ALIGN: Record<Scene, string> = { sun: 'xMax', moon: 'xMax', rain: 'xMax', cloud: 'xMax', orbit: 'xMin', hills: 'xMid', rail: 'xMax' }

/** La scena di oggi: notte, pioggia, nuvole o sole. */
export function sceneFor(forecast: Forecast | null, d = new Date()): Scene {
  const h = d.getHours()
  if (h < 6 || h >= 20) return 'moon'
  const code = forecast?.current.code ?? 0
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rain'
  if (code === 3 || code === 45 || code === 48) return 'cloud'
  return 'sun'
}

// capi appesi all'asta: maglia, vestito, giacca… (x, tipo, colore)
const RAIL: { x: number; kind: 'tee' | 'dress' | 'coat'; fill: string }[] = [
  { x: 244, kind: 'coat', fill: C.sage },
  { x: 288, kind: 'tee', fill: C.paper },
  { x: 330, kind: 'dress', fill: C.sun },
  { x: 372, kind: 'tee', fill: C.red },
  { x: 412, kind: 'coat', fill: C.night },
]

function Garment({ x, kind, fill }: (typeof RAIL)[number]) {
  const hook = `M${x} 40 q0 -8 6 -8 q6 0 6 6 q0 5 -6 8 v6`
  const hanger = `M${x - 22} 72 L${x} 54 L${x + 22} 72 Z`
  const body =
    kind === 'tee'
      ? `M${x - 22} 72 L${x - 34} 92 L${x - 26} 98 L${x - 18} 90 L${x - 18} 160 L${x + 18} 160 L${x + 18} 90 L${x + 26} 98 L${x + 34} 92 L${x + 22} 72 Z`
      : kind === 'dress'
        ? `M${x - 14} 72 L${x - 18} 104 L${x - 32} 176 L${x + 32} 176 L${x + 18} 104 L${x + 14} 72 Z`
        : `M${x - 24} 72 L${x - 28} 180 L${x + 28} 180 L${x + 24} 72 Z M${x} 74 L${x} 180`
  return (
    <g>
      <path d={hook} fill="none" stroke={C.paper} strokeWidth="2" opacity="0.8" />
      <path d={body} fill={fill} stroke={kind === 'coat' ? C.deep : 'none'} strokeWidth="1.5" />
      <path d={hanger} fill="none" stroke={C.paper} strokeWidth="2" strokeLinejoin="round" opacity="0.8" />
    </g>
  )
}

// stelle sempre nello stesso posto
const STARS = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 97 + 31) % 400,
  y: (i * 53 + 17) % 190,
  r: i % 5 === 0 ? 1.8 : 1.1,
}))

export function PosterArt({ scene, className = '' }: { scene: Scene; className?: string }) {
  // ombre morbide sotto i soggetti: danno profondità alla scena
  const id = `pa${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const lift = `url(#${id})`
  return (
    <svg className={`poster-art ${className}`} viewBox="0 0 400 300" preserveAspectRatio={`${ALIGN[scene]}YMid slice`} aria-hidden="true">
      <defs>
        <filter id={id} x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0" dy="10" stdDeviation="9" floodColor="#140c16" floodOpacity="0.38" />
        </filter>
      </defs>
      {scene === 'sun' && (
        <>
          <rect width="400" height="300" fill={C.petrol} />
          {/* il sole che affonda nell'acqua: righe sempre più spesse, tagliate con una maschera così l'ombra segue le fessure */}
          <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="300">
            <rect width="400" height="300" fill="#fff" />
            {Array.from({ length: 9 }, (_, i) => (
              <rect key={i} x="0" y={140 + i * 15} width="400" height={2 + i * 1.5} fill="#000" />
            ))}
          </mask>
          <g className="pa-l2" filter={lift}>
            <g mask={`url(#${id}m)`}><circle className="pa-rise" cx="318" cy="128" r="70" fill={C.sun} /></g>
          </g>
        </>
      )}
      {scene === 'moon' && (
        <>
          <rect width="400" height="300" fill={C.night} />
          {STARS.map((s, i) => (
            <circle key={i} className="pa-twinkle" style={{ animationDelay: `${(i % 7) * 0.3}s` }} cx={s.x} cy={s.y} r={s.r} fill={C.sage} />
          ))}
          <g className="pa-l2">
            <g className="pa-rise">
              <circle cx="318" cy="112" r="48" fill={C.paper} filter={lift} />
              <circle cx="338" cy="96" r="46" fill={C.night} />
            </g>
          </g>
          <path className="pa-l3" d="M0 250 Q100 214 200 246 T400 236 V300 H0 Z" fill={C.petrol} filter={lift} />
        </>
      )}
      {scene === 'rain' && (
        <>
          <rect width="400" height="300" fill={C.petrol} />
          <g className="pa-l2"><circle className="pa-rise" cx="318" cy="118" r="62" fill={C.sage} opacity="0.7" filter={lift} /></g>
          <g className="pa-rain" stroke={C.paper} strokeWidth="1.6" opacity="0.4" strokeLinecap="round">
            {Array.from({ length: 34 }, (_, i) => {
              const x = (i * 41) % 440 - 20
              const y = (i * 67) % 260
              return <line key={i} x1={x} y1={y} x2={x - 10} y2={y + 26} />
            })}
          </g>
        </>
      )}
      {scene === 'cloud' && (
        <>
          <rect width="400" height="300" fill={C.petrol} />
          <g className="pa-l2"><circle className="pa-rise" cx="318" cy="112" r="56" fill={C.sun} filter={lift} /></g>
          {/* fila di mezzelune, come nuvole basse */}
          <g className="pa-l3" filter={lift}>
          {Array.from({ length: 7 }, (_, i) => (
            <g key={i} className="pa-drift" style={{ animationDelay: `${i * 0.08}s` }}>
              <circle cx={i * 66} cy="214" r="40" fill={i % 2 ? C.sage : C.blush} />
              <rect x={i * 66 - 41} y="214" width="82" height="42" fill={C.petrol} />
            </g>
          ))}
          </g>
          <rect x="0" y="252" width="400" height="48" fill={C.deep} />
        </>
      )}
      {scene === 'orbit' && (
        <>
          <rect width="400" height="300" fill={C.night} />
          <g className="pa-spin" style={{ transformOrigin: '120px 250px' }}>
            {[70, 120, 170, 220, 270, 320].map((r, i) => (
              <g key={r}>
                <ellipse cx="120" cy="250" rx={r} ry={r * 0.62} fill="none" stroke={C.sage} strokeWidth="1.2" opacity="0.55" />
                <circle cx={120 + r * Math.cos(i * 1.1)} cy={250 + r * 0.62 * Math.sin(i * 1.1 - 1.4)} r={i === 2 ? 9 : 4} fill={i === 2 ? C.sun : C.paper} />
              </g>
            ))}
          </g>
          <g className="pa-l2"><circle className="pa-rise" cx="120" cy="250" r="34" fill={C.red} filter={lift} /></g>
        </>
      )}
      {scene === 'rail' && (
        <>
          <rect width="400" height="300" fill={C.petrol} />
          <circle cx="330" cy="250" r="120" fill={C.deep} />
          <g transform="translate(0 30)">
            <rect x="210" y="38" width="190" height="4" rx="2" fill={C.paper} />
            <g className="pa-l2">
              <g className="pa-swing" filter={lift}>
                {RAIL.map((g) => (
                  <Garment key={g.x} {...g} />
                ))}
              </g>
            </g>
          </g>
        </>
      )}
      {scene === 'hills' && (
        <>
          <rect width="400" height="300" fill={C.paper} />
          <g className="pa-l2"><circle className="pa-rise" cx="270" cy="120" r="70" fill={C.red} filter={lift} /></g>
          <path className="pa-hill1" filter={lift} d="M0 190 Q90 130 190 182 T400 168 V300 H0 Z" fill={C.sun} />
          <path className="pa-hill2" filter={lift} d="M0 226 Q120 176 230 222 T400 214 V300 H0 Z" fill={C.petrol} />
          <path className="pa-hill3" filter={lift} d="M0 262 Q140 230 260 258 T400 252 V300 H0 Z" fill={C.night} />
        </>
      )}
    </svg>
  )
}
