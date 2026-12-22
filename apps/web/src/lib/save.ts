import { set, toast } from './store.ts'

/**
 * Getting a photo or video out of the page and onto the device. Browsers have no permission to ask for:
 * a page can only offer a download or open the phone's share menu, and which one works differs.
 * - Computers and Android browsers: a download, which lands in Downloads.
 * - iPhone and iPad: the share menu, which has Save Image. Downloads there go to Files at best,
 *   and may do nothing in the app on the home screen.
 * - Browsers inside other Android apps (Instagram, Facebook): usually neither, without any error.
 * Nothing reports whether a download arrived, so phones also get a sheet with the photo and another way.
 */
const ua = navigator.userAgent
export const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isAndroid = /Android/.test(ua)
/** "wv" is Android's own mark for a page inside another app; the rest name themselves. */
const inApp = /; wv\)|Instagram|FBAN|FBAV|FB_IAB|Snapchat|musical_ly|BytedanceWebview|\bLine\//.test(ua)

/** Why the sheet is up: a download was started, the share menu closed or refused, or this app's browser blocks saving. */
export interface Saving { file: File; how: 'download' | 'share' | 'inapp' }

export function canShareFile(file: File) {
  try {
    return !!navigator.share && !!navigator.canShare?.({ files: [file] })
  } catch { return false }
}

export function download(file: File) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.rel = 'noopener'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}

/** Opens the share menu with only the file: a title or text next to it can turn it into something other than a photo to save. */
export async function shareFile(file: File) {
  try {
    await navigator.share({ files: [file] })
    return true
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'AbortError')) console.warn('share failed', e)
    return false
  }
}

/** Saves a file the way this device allows. */
export async function saveFile(file: File) {
  if (isIOS) {
    // Closed without saving, or refused because the tap was too long ago: the sheet has a fresh button
    if (!canShareFile(file) || !(await shareFile(file))) set({ saving: { file, how: 'share' } })
  } else if (isAndroid && inApp) set({ saving: { file, how: 'inapp' } })
  else {
    download(file)
    if (isAndroid) set({ saving: { file, how: 'download' } })
    else toast(file.type.startsWith('video') ? 'Video downloaded' : 'Photo downloaded')
  }
}
