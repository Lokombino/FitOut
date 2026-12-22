/**
 * Bozze della wishlist: dopo 14 giorni un promemoria, dopo 30 giorni vengono eliminate se non salvate.
 *
 * Nell'app Android (Capacitor) la notifica è programmata al momento della bozza e arriva anche con l'app chiusa.
 * Nella webapp invece il controllo avviene a ogni apertura (e quando torna in primo piano).
 */
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { WishItem } from './db'

const native = Capacitor.isNativePlatform()

/** id numerico stabile per la notifica di una bozza */
const notifId = (wishId: string) => {
  let h = 0
  for (const ch of wishId) h = (h * 31 + ch.charCodeAt(0)) | 0
  return Math.abs(h) % 2_000_000_000
}

/** Programma il promemoria dei 14 giorni (solo app). */
export async function scheduleDraftReminder(w: WishItem) {
  if (!native) return
  try {
    const at = new Date(w.createdAt + REMIND_DAYS * DAY)
    at.setHours(18, 0, 0, 0)
    await LocalNotifications.schedule({
      notifications: [{ id: notifId(w.id), title: REMINDER_TEXT, body: w.name || 'A draft is waiting in FitOut', schedule: { at, allowWhileIdle: true } }],
    })
  } catch (e) {
    console.error(e)
  }
}

/** Annulla il promemoria (bozza salvata in wishlist, comprata o eliminata). */
export async function cancelDraftReminder(wishId: string) {
  if (!native) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: notifId(wishId) }] })
  } catch {
    /* già arrivata o mai programmata */
  }
}

export const DRAFT_DAYS = 30
export const REMIND_DAYS = 14
const DAY = 24 * 60 * 60 * 1000

export const daysLeft = (w: WishItem) => Math.max(0, DRAFT_DAYS - Math.floor((Date.now() - w.createdAt) / DAY))

export const REMINDER_TEXT = 'Ready to update your wardrobe?'

export function checkDrafts(wishes: WishItem[], now = Date.now()) {
  const drafts = wishes.filter((w) => w.status === 'bozza')
  return {
    expired: drafts.filter((w) => now - w.createdAt >= DRAFT_DAYS * DAY),
    toRemind: drafts.filter((w) => !w.remindedAt && now - w.createdAt >= REMIND_DAYS * DAY && now - w.createdAt < DRAFT_DAYS * DAY),
  }
}

/** Chiede il permesso per le notifiche (va chiamato da un tocco dell'utente). */
export async function askNotifications() {
  if (native) {
    try {
      const p = await LocalNotifications.checkPermissions()
      if (p.display === 'prompt' || p.display === 'prompt-with-rationale') await LocalNotifications.requestPermissions()
    } catch {
      /* niente */
    }
    return
  }
  if (!('Notification' in window) || Notification.permission !== 'default') return
  try {
    await Notification.requestPermission()
  } catch {
    /* alcuni browser non lo permettono */
  }
}

export async function sendReminder(count: number) {
  if (native) return true // già programmata
  if (!('Notification' in window) || Notification.permission !== 'granted') return false
  const options: NotificationOptions = {
    body: count > 1 ? `${count} drafts are waiting in FitOut` : 'A draft is waiting in FitOut',
    icon: '/icon-192.png',
    tag: 'fitout-drafts',
  }
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) await reg.showNotification(REMINDER_TEXT, options)
  else new Notification(REMINDER_TEXT, options)
  return true
}
