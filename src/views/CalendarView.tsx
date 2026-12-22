import { useState } from 'react'
import { CalendarPlus, ChevronLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react'
import type { Category, Item, Look, Outfit, Plan } from '../db'
import { blobUrl } from '../image'
import { dayOf, hasAlert, isoDate, type Forecast } from '../weather'
import { Collage } from '../components/Collage'
import { SkyIcon, Alerts, DayLine } from '../components/Weather'
import { PageHead } from '../components/PageHead'

interface Props {
  plans: Map<string, Plan>
  outfits: Map<string, Outfit>
  categories: Category[]
  itemsById: Map<string, Item>
  forecast: Forecast | null
  onChoose: (date: string) => void
  onClear: (date: string) => void
  onOpenOutfit: (o: Outfit) => void
  /** outfit in attesa di un giorno (dal tasto "pianifica" dei preferiti) */
  pending: Outfit | null
  onAssign: (date: string) => void
  onCancelPending: () => void
  looks: Look[]
}

const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
const LONG = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export function CalendarView({ plans, outfits, categories, itemsById, forecast, onChoose, onClear, onOpenOutfit, pending, onAssign, onCancelPending, looks }: Props) {
  const today = isoDate()
  const [selected, setSelected] = useState(today)
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })

  const first = (month.getDay() + 6) % 7 // lunedì = 0
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells: (string | null)[] = [
    ...Array<null>(first).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => isoDate(new Date(month.getFullYear(), month.getMonth(), i + 1))),
  ]
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))

  const plan = plans.get(selected)
  const outfit = plan?.outfitId ? outfits.get(plan.outfitId) : plan?.picks ? { picks: plan.picks, jewels: plan.jewels } : undefined
  const weather = dayOf(forecast, selected)
  const dayLooks = looks.filter((l) => l.date === selected)
  const lookDates = new Set(looks.map((l) => l.date))

  return (
    <section className="view">
      <PageHead scene="cloud" title={MONTH.format(month)} sub="Plan a look for any day">
        <div className="page-head-actions">
          <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month">
            <ChevronLeft size={20} strokeWidth={1.75} />
          </button>
          <button className="icon-btn" onClick={() => shift(1)} aria-label="Next month">
            <ChevronRight size={20} strokeWidth={1.75} />
          </button>
        </div>
      </PageHead>

      <div className="scroll">
        {pending && (
          <div className="pending">
            <div className="pending-thumb">
              <Collage outfit={pending} categories={categories} itemsById={itemsById} />
            </div>
            <CalendarPlus size={18} strokeWidth={1.75} />
            <span>Pick a day</span>
            <button className="icon-btn sm" onClick={onCancelPending} aria-label="Cancel">
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        )}
        <div className="cal">
          {WEEK.map((w, i) => (
            <span key={i} className="cal-head">
              {w}
            </span>
          ))}
          {cells.map((date, i) => {
            if (!date) return <span key={i} />
            const p = plans.get(date)
            const w = dayOf(forecast, date)
            const alert = w && hasAlert(w)
            return (
              <button
                key={date}
                className={`cal-day ${date === selected ? 'sel' : ''} ${date === today ? 'today' : ''} ${date < today ? 'past' : ''}`}
                onClick={() => {
                  setSelected(date)
                  if (pending) onAssign(date)
                }}
              >
                <span className="cal-num">{Number(date.slice(8))}</span>
                {w ? <SkyIcon code={w.code} size={14} className={alert ? 'alert-icon' : ''} /> : <span className="cal-gap" />}
                {(p?.outfitId || p?.picks || lookDates.has(date)) && <span className="cal-dot" />}
              </button>
            )
          })}
        </div>

        <div className="day-panel">
          <h3 className="day-title">{selected === today ? 'Today' : LONG.format(new Date(selected + 'T12:00'))}</h3>
          {weather && (
            <>
              <DayLine d={weather} label="Forecast" />
              <Alerts d={weather} />
            </>
          )}

          {outfit ? (
            <div className="day-outfit">
              <button className="fav" onClick={() => onOpenOutfit({ id: '', createdAt: 0, ...outfit })}>
                <Collage outfit={outfit} categories={categories} itemsById={itemsById} />
              </button>
              <div className="day-actions">
                <button className="btn" onClick={() => onChoose(selected)}>
                  Change
                </button>
                <button className="icon-btn" onClick={() => onClear(selected)} aria-label="Remove outfit">
                  <Trash2 size={18} strokeWidth={1.75} />
                </button>
              </div>
            </div>
          ) : (
            <button className="plan-add" onClick={() => onChoose(selected)}>
              <Plus size={22} strokeWidth={1.5} />
            </button>
          )}

          {dayLooks.length > 0 && (
            <div className="thumbs">
              {dayLooks.map((l) => (
                <div key={l.id} className="look-thumb">
                  <img src={blobUrl(l.image)} alt="" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
