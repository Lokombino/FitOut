/**
 * Meteo da Open-Meteo (gratuito, senza chiave). Posizione dal GPS del telefono, oppure una città scelta a mano.
 * L'ultima previsione resta salvata, così si vede anche offline.
 */

export interface Place { name: string; lat: number; lon: number }

export interface DayWeather {
  date: string // AAAA-MM-GG
  code: number
  tmax: number
  tmin: number
  rainProb: number
  rainMm: number
  windMax: number
}

export interface Forecast {
  place: Place
  fetchedAt: number
  current: { temp: number; code: number }
  days: DayWeather[]
}

const PLACE_KEY = 'fitout.place'
const FORECAST_KEY = 'fitout.forecast'
const MAX_AGE = 30 * 60 * 1000 // 30 minuti

export function savedPlace(): Place | null {
  try {
    return JSON.parse(localStorage.getItem(PLACE_KEY) ?? 'null')
  } catch {
    return null
  }
}

export function setPlace(p: Place) {
  localStorage.setItem(PLACE_KEY, JSON.stringify(p))
}

export function cachedForecast(): Forecast | null {
  try {
    return JSON.parse(localStorage.getItem(FORECAST_KEY) ?? 'null')
  } catch {
    return null
  }
}

export const isStale = (f: Forecast | null) => !f || Date.now() - f.fetchedAt > MAX_AGE

/** Posizione attuale (arrotondata: basta il quartiere per il meteo). */
export function locate(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('no geolocation'))
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Math.round(pos.coords.latitude * 100) / 100
        const lon = Math.round(pos.coords.longitude * 100) / 100
        resolve({ name: 'Qui', lat, lon })
      },
      reject,
      { timeout: 10000, maximumAge: 60 * 60 * 1000 },
    )
  })
}

export async function searchCity(name: string): Promise<Place[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&name=${encodeURIComponent(name)}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(String(res.status))
  const data = await res.json()
  return (data.results ?? []).map((r: { name: string; admin1?: string; latitude: number; longitude: number }) => ({
    name: r.admin1 && r.admin1 !== r.name ? `${r.name}, ${r.admin1}` : r.name,
    lat: r.latitude,
    lon: r.longitude,
  }))
}

export async function fetchForecast(place: Place): Promise<Forecast> {
  const params = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lon),
    current: 'temperature_2m,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max',
    hourly: 'weather_code,precipitation',
    timezone: 'auto',
    forecast_days: '16',
  })
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`)
  if (!res.ok) throw new Error(String(res.status))
  const d = await res.json()
  // Il codice giornaliero di Open-Meteo è il fenomeno PEGGIORE del giorno (basta un'ora di pioviggine).
  // Per l'icona uso invece il cielo prevalente nelle ore di giorno, dai dati orari.
  const hourly = new Map<string, { codes: number[]; rain: number }>()
  ;(d.hourly?.time ?? []).forEach((t: string, i: number) => {
    const hour = Number(t.slice(11, 13))
    if (hour < 9 || hour > 20) return
    const day = t.slice(0, 10)
    const h = hourly.get(day) ?? { codes: [], rain: 0 }
    h.codes.push(d.hourly.weather_code[i])
    h.rain += d.hourly.precipitation[i] ?? 0
    hourly.set(day, h)
  })
  const days: DayWeather[] = d.daily.time.map((date: string, i: number) => {
    const h = hourly.get(date)
    return {
      date,
      code: h ? prevailingCode(h.codes, h.rain) : d.daily.weather_code[i],
      tmax: Math.round(d.daily.temperature_2m_max[i]),
      tmin: Math.round(d.daily.temperature_2m_min[i]),
      rainProb: d.daily.precipitation_probability_max[i] ?? 0,
      rainMm: h ? Math.round(h.rain * 10) / 10 : d.daily.precipitation_sum[i] ?? 0,
      windMax: Math.round(d.daily.wind_speed_10m_max[i] ?? 0),
    }
  })
  const f: Forecast = {
    place,
    fetchedAt: Date.now(),
    current: { temp: Math.round(d.current.temperature_2m), code: d.current.weather_code },
    days,
  }
  localStorage.setItem(FORECAST_KEY, JSON.stringify(f))
  return f
}

const WET: Sky[] = ['pioviggine', 'pioggia', 'neve', 'temporale']

/**
 * Il cielo prevalente fra le ore di giorno. Un fenomeno bagnato vince solo se piove davvero
 * (almeno 1 mm nelle ore di giorno) oppure se occupa almeno un terzo delle ore.
 */
function prevailingCode(codes: number[], rainMm: number) {
  const count = new Map<Sky, { n: number; code: number }>()
  for (const c of codes) {
    const k = skyOf(c)
    const e = count.get(k) ?? { n: 0, code: c }
    e.n++
    e.code = Math.max(e.code, c)
    count.set(k, e)
  }
  const ranked = [...count.entries()].sort((a, b) => b[1].n - a[1].n)
  const wet = ranked.find(([k, e]) => WET.includes(k) && (rainMm >= 1 || e.n >= codes.length / 3))
  if (wet && (rainMm >= 1 || wet[1].n >= codes.length / 3)) return wet[1].code
  const dry = ranked.find(([k]) => !WET.includes(k))
  return (dry ?? ranked[0])[1].code
}

export type Sky = 'sole' | 'poco nuvoloso' | 'nuvoloso' | 'nebbia' | 'pioviggine' | 'pioggia' | 'neve' | 'temporale'

/** Codici meteo WMO → tipo di cielo. */
export function skyOf(code: number): Sky {
  if (code === 0) return 'sole'
  if (code <= 2) return 'poco nuvoloso'
  if (code === 3) return 'nuvoloso'
  if (code === 45 || code === 48) return 'nebbia'
  if (code >= 51 && code <= 57) return 'pioviggine'
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'pioggia'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'neve'
  if (code >= 95) return 'temporale'
  return 'nuvoloso'
}

export type AlertKind = 'pioggia' | 'temporale' | 'neve' | 'caldo' | 'freddo' | 'vento' | 'sbalzo'

/** Avvisi utili per vestirsi, ricavati dalla previsione del giorno. */
export function alertsFor(d: DayWeather): AlertKind[] {
  const a: AlertKind[] = []
  const sky = skyOf(d.code)
  if (sky === 'temporale') a.push('temporale')
  else if (WET.includes(sky) && d.rainProb >= 50 && d.rainMm >= 1) a.push('pioggia')
  if (sky === 'neve') a.push('neve')
  if (d.tmax >= 30) a.push('caldo')
  if (d.tmin <= 3) a.push('freddo')
  if (d.windMax >= 40) a.push('vento')
  if (d.tmax - d.tmin >= 11) a.push('sbalzo')
  return a
}

const STRONG: AlertKind[] = ['pioggia', 'temporale', 'neve', 'caldo', 'vento']

/** Vero se il giorno merita il segnale rosso (non per freddo o sbalzi, normali d'inverno). */
export const hasAlert = (d: DayWeather) => alertsFor(d).some((a) => STRONG.includes(a))

export const ALERT_TIP: Record<AlertKind, string> = {
  pioggia: 'Rain: closed shoes and an umbrella',
  temporale: 'Storms: raincoat and closed shoes',
  neve: 'Snow: boots and warm layers',
  caldo: 'Hot: linen, cotton, light colors',
  freddo: 'Cold: coat, scarf and layers',
  vento: 'Windy: trousers over floaty skirts',
  sbalzo: 'Big temperature swing: dress in layers',
}

export const dayOf = (f: Forecast | null, date: string) => f?.days.find((d) => d.date === date)

/** Data di oggi in ora locale, AAAA-MM-GG. */
export function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
