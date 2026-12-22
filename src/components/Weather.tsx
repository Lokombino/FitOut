import { useState } from 'react'
import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, LocateFixed, MapPin, Search, Sun,
  Umbrella, type LucideProps,
} from 'lucide-react'
import {
  ALERT_TIP, alertsFor, hasAlert, isoDate, searchCity, skyOf, type DayWeather, type Forecast, type Place,
} from '../weather'
import { Sheet } from './Sheet'

const SKY_ICON = {
  sole: Sun,
  'poco nuvoloso': CloudSun,
  nuvoloso: Cloud,
  nebbia: CloudFog,
  pioviggine: CloudDrizzle,
  pioggia: CloudRain,
  neve: CloudSnow,
  temporale: CloudLightning,
}

export function SkyIcon({ code, ...p }: { code: number } & LucideProps) {
  const I = SKY_ICON[skyOf(code)]
  return <I strokeWidth={1.75} {...p} />
}

export function WeatherChip({ forecast, onClick }: { forecast: Forecast | null; onClick: () => void }) {
  if (!forecast) {
    return (
      <button className="chip-btn" onClick={onClick} aria-label="Weather">
        <MapPin size={16} strokeWidth={1.75} />
      </button>
    )
  }
  const today = forecast.days.find((d) => d.date === isoDate())
  const alert = today && hasAlert(today)
  return (
    <button className={`chip-btn ${alert ? 'alert' : ''}`} onClick={onClick} aria-label="Weather">
      <SkyIcon code={forecast.current.code} size={18} />
      <span>{forecast.current.temp}°</span>
      {alert && <span className="alert-dot" />}
    </button>
  )
}

const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short' })

export function DayLine({ d, label }: { d: DayWeather; label?: string }) {
  return (
    <div className="day-line">
      <span className="day-name">{label ?? WEEKDAY.format(new Date(d.date + 'T12:00'))}</span>
      <SkyIcon code={d.code} size={20} />
      <span className="day-temp">
        {d.tmax}° <small>{d.tmin}°</small>
      </span>
      <span className="day-rain">
        {d.rainMm >= 0.5 && d.rainProb >= 30 && (
          <>
            <Umbrella size={13} strokeWidth={1.75} /> {d.rainProb}%
          </>
        )}
      </span>
    </div>
  )
}

export function Alerts({ d }: { d: DayWeather }) {
  const list = alertsFor(d)
  if (!list.length) return null
  return (
    <ul className="alerts">
      {list.map((a) => (
        <li key={a}>{ALERT_TIP[a]}</li>
      ))}
    </ul>
  )
}

interface SheetProps {
  forecast: Forecast | null
  error: string | null
  onClose: () => void
  onUseGps: () => void
  onPickPlace: (p: Place) => void
}

export function WeatherSheet({ forecast, error, onClose, onUseGps, onPickPlace }: SheetProps) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Place[] | null>(null)
  const today = forecast?.days.find((d) => d.date === isoDate())

  async function search(e: React.FormEvent) {
    e.preventDefault()
    if (!q.trim()) return
    try {
      setResults(await searchCity(q.trim()))
    } catch {
      setResults([])
    }
  }

  return (
    <Sheet title={forecast?.place.name ?? 'Weather'} onClose={onClose}>
      {today && (
        <>
          <div className="weather-now">
            <SkyIcon code={forecast!.current.code} size={44} strokeWidth={1.25} />
            <span className="weather-temp">{forecast!.current.temp}°</span>
          </div>
          <Alerts d={today} />
        </>
      )}
      {error && <p className="error">{error}</p>}

      {forecast && (
        <div className="days">
          {forecast.days.slice(0, 7).map((d, i) => (
            <DayLine key={d.date} d={d} label={i === 0 ? 'today' : undefined} />
          ))}
        </div>
      )}

      <form className="row" onSubmit={search}>
        <input className="input" placeholder="City…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="icon-btn" aria-label="Search">
          <Search size={18} strokeWidth={1.75} />
        </button>
        <button type="button" className="icon-btn" onClick={onUseGps} aria-label="Use my location">
          <LocateFixed size={18} strokeWidth={1.75} />
        </button>
      </form>
      {results && (
        <div className="list">
          {results.length === 0 && <p className="hint">No results</p>}
          {results.map((p) => (
            <button key={`${p.lat},${p.lon}`} className="list-item" onClick={() => { onPickPlace(p); setResults(null); setQ('') }}>
              <MapPin size={16} strokeWidth={1.75} /> {p.name}
            </button>
          ))}
        </div>
      )}
    </Sheet>
  )
}
