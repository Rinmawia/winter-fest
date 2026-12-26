import type { AppId } from '@winter-fest/shared'
import { send } from './net.ts'
import { type Modal, get, useStore } from './store.ts'

/** Apps that open in a big window instead of on the phone's own screen. */
const WINDOWS: Partial<Record<Modal['k'], AppId>> = { super: 'super', coins: 'coins', store: 'store', account: 'account', biz: 'shop', admin: 'admin' }

/** The app somebody is in. A new app on the phone needs a name in APPS, or this does not compile. */
function appNow(): AppId | null {
  const { phone, modal, editing, drone } = get()
  if (editing) return 'avatar'
  if (drone) return 'drone'
  if (modal) return WINDOWS[modal.k] ?? null
  // The photobooth uses the phone's camera, but it is a place and not an app
  if (phone === 'booth') return null
  return phone === 'edit' ? 'camera' : phone
}

let told: AppId | null = null
let soon: ReturnType<typeof setTimeout> | undefined
/** Tells the server which app is open, for the times in Settings, Wellbeing. `fresh` is for a new connection, where it knows of none. */
export function tellApp(fresh = false) {
  if (fresh) told = null
  if (get().conn !== 'online') return
  const app = appNow()
  if (app === told) return
  told = app
  send({ t: 'app', app })
}
/** Waits a moment, so passing the home screen on the way to an app does not count. */
export function watchApps() {
  useStore.subscribe((s, was) => {
    if (s.phone === was.phone && s.modal === was.modal && s.editing === was.editing && s.drone === was.drone) return
    clearTimeout(soon)
    soon = setTimeout(() => tellApp(), 500)
  })
}
