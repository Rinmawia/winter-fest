import { SPEAKER, SPEAKER_WHERE, type Speaker, plantedId, plantedKind, soundOf, speakerOk } from '@winter-fest/shared'
import { filmNow, unlockFilm } from '../scene/projectorPlayer.ts'
import { blip, ears, setMaster } from './audio.ts'
import { saveLocal } from './cookies.ts'
import { me } from './runtime.ts'
import { hearing, myTag, openPlanted, openSpeaker, speakerAt, speakersOff, tell, useSpeakers } from './speakers.ts'
import { isIOS, songNow, unlockSpeaker } from './stallMusic.ts'
import { get, set } from './store.ts'

/**
 * Why somebody does not hear a Bluetooth speaker (Rin, 2026-12-28): goes along the way the sound takes, from their own
 * settings to the browser, and stops at the first thing in its way. `wait` is for what sorts itself out in a moment.
 */
export interface Check { name: string; how: 'ok' | 'bad' | 'wait'; say: string; fix?: { label: string; run: () => void } }

/** What a YouTube player does right now. `since` is when it got its video, `error` YouTube's number for what is wrong with that one. */
export interface PlayerNow { state: number; muted: boolean; since: number; error: number }

/** Below this the volume may as well be off, in percent. */
const FAINT = 10
/** A video that has not begun this long after it was asked for is stuck. */
const SLOW_MS = 8000

const metres = (s: Speaker) => { const [x, y, z] = speakerAt(s, me.pos.x); return Math.hypot(x - me.pos.x, y - me.pos.y, z - me.pos.z) }

export function checkSpeaker(): Check[] {
  const done: Check[] = []
  const ok = (name: string, say: string) => void done.push({ name, how: 'ok', say })
  const stop = (name: string, say: string, fix?: Check['fix'], how: Check['how'] = 'bad') => [...done, { name, how, say, fix }]
  const { volume, conn, owned } = get()
  const { list, hear, off, blocked } = useSpeakers.getState()

  if (conn !== 'online') return stop('Connection', 'You are not connected to the fest right now. It connects again by itself.', undefined, 'wait')

  const louder = { label: 'Turn it up', run: () => { set({ volume: 80 }); setMaster(80); saveLocal('volume', 80) } }
  if (volume < FAINT) return stop('Your volume', volume ? `Your volume is only at ${volume}%.` : 'Your volume is off.', louder)
  if (ears.k < 0.5) return stop('Your volume', 'A spell keeps everything quiet around you. It wears off in a moment.', undefined, 'wait')
  ok('Your volume', `${volume}%`)

  if (off) return stop('Speakers', 'You muted all speakers for yourself.', { label: 'Unmute speakers', run: () => speakersOff(false) })
  ok('Speakers', 'Not muted')

  if (!speakerOk(me.pos.x, me.pos.z)) return stop('Place', `Speakers are not heard where you stand. Go to ${SPEAKER_WHERE}.`)
  const film = (s: Speaker) => list.find((p) => p.id === plantedId('projector', s.id) && p.song && p.held === undefined && soundOf(p, [s]))
  const plays = (s: Speaker) => !!film(s) || (!!s.song && s.held === undefined)
  const all = list.filter((s) => plantedKind(s.id) === 'speaker').map((s) => ({ s, d: metres(s) })).sort((a, b) => a.d - b.d)
  const near = all.filter((x) => x.d < SPEAKER.far)
  if (!near.length) {
    const own = owned.includes(SPEAKER.item) && !list.some((s) => s.id === myTag())
    const fix = own ? { label: 'Open the Speaker app', run: () => openPlanted('speaker', 'mine') } : undefined
    if (!all.length) return stop('Distance', `Nobody has planted a speaker right now.${own ? ' Plant yours to play music.' : ''}`, fix)
    return stop('Distance', `The closest one is ${nameOf(all[0].s)}, ${Math.round(all[0].d)} m away. Walk to within ${SPEAKER.far} m of it, and up to ${SPEAKER.near} m for full sound.`)
  }
  // The one I hear, or else the closest one that plays
  const { s, d } = near.find((x) => x.s.id === hear || (hear && film(x.s)?.id === hear)) ?? near.find((x) => plays(x.s)) ?? near[0]
  const movie = film(s)
  const mine = s.id === myTag()
  const app = { label: 'Open the Speaker app', run: () => openSpeaker(s.id) }
  ok('Distance', `${mine ? 'Your' : `${s.name}'s`} speaker is ${Math.max(1, Math.round(d))} m away`)

  if (!movie && !s.song) return stop('Music', mine ? 'Your speaker has nothing to play. Add a song.' : `No song is on. ${s.name} or a guest has to add one.`, mine ? app : undefined)
  if (!movie && s.held !== undefined) return stop('Music', mine ? 'Your speaker is paused.' : `${s.name} paused the music.`, mine ? { label: 'Play', run: () => tell({ do: 'pause', on: false }) } : undefined)
  if (s.vol < FAINT) return stop('Music', `${mine ? 'Your speaker' : `${s.name}'s speaker`} is turned ${s.vol ? `down to ${s.vol}%` : 'all the way down'}.${mine ? '' : ` Ask ${s.name} to turn it up.`}`, mine ? { label: 'Turn it up', run: () => tell({ do: 'volume', vol: SPEAKER.volume }) } : undefined)
  // On an iPhone it is either on or off, and on only up close: see stepStallMusic
  if (isIOS && hearing(s) * volume * ears.k <= 8.5) return stop('Distance', 'On an iPhone or iPad a speaker is only heard close by. Walk closer.')
  const title = (movie ?? s).song!.title || 'A song'
  ok('Music', movie ? `${title}, from the projector` : title)

  if (!(window as { YT?: { Player?: unknown } }).YT?.Player) return stop('YouTube', 'YouTube does not load here. Turn off an ad blocker for this site or try another network, then load the page again.', { label: 'Load the page again', run: () => location.reload() })
  const id = movie?.id ?? s.id
  if (hear !== id) return stop('YouTube', hear ? 'It is about to start.' : 'Music from a stall beside you is louder here. Move closer to the speaker.', undefined, 'wait')
  const now = movie ? filmNow() : songNow()
  if (!now) return stop('YouTube', 'The song is loading.', undefined, 'wait')
  if (now.error) return stop('YouTube', `YouTube does not play this ${movie ? 'video' : 'song'} here. ${mine ? 'Skip it, or pick another one.' : `Ask ${s.name} to play another one.`}`, mine ? { label: 'Open the app', run: () => openSpeaker(id) } : undefined)
  const late = Date.now() - now.since > SLOW_MS
  if (now.state === 3) return stop('YouTube', late ? 'The song is still loading. Your internet connection may be slow.' : 'The song is loading.', undefined, 'wait')
  if (blocked) return stop('Browser', 'Your browser holds the sound back until you tap.', { label: 'Turn the sound on', run: () => letThrough(id) })
  if (now.state === 0) return stop('YouTube', 'The song just ended. The next one starts in a moment.', undefined, 'wait')
  if (now.state !== 1 || now.muted) return stop('Browser', late ? 'The song does not start by itself in your browser.' : 'The song is about to start.', late ? { label: 'Turn the sound on', run: () => letThrough(id) } : undefined, late ? 'bad' : 'wait')
  ok('YouTube', 'Playing with sound')
  return done
}
const nameOf = (s: Speaker) => (s.id === myTag() ? 'your speaker' : `${s.name}'s speaker`)

/** Inside a tap. Safari wants that tap on YouTube's own video: the app of the speaker shows it. */
function letThrough(id: string) {
  if (plantedKind(id) === 'projector') return unlockFilm()
  unlockSpeaker()
  setTimeout(() => { const now = songNow(); if (useSpeakers.getState().hear === id && (!now || now.muted || (now.state !== 1 && now.state !== 3))) openSpeaker(id) }, 1500)
}
/** A sound of the game's own, to tell the device from the speaker. */
export const testSound = () => { blip('good'); setTimeout(() => blip('ping'), 350) }
