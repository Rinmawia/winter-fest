import { OTB_SECONDS } from '../scene/otbDance.ts'

/**
 * The OTB boy band's show: on the stage every five minutes, three runs of their dance, at the same moment
 * for everyone because it runs on the server's clock. Nothing is sent: every player works it out.
 */
export const OTB_EVERY = 5 * 60_000
/** Half way between the hour marks, so it never starts with the page. */
const OTB_OFFSET = 150_000
export const OTB_LENGTH = Math.round(OTB_SECONDS * 3 * 1000)
/** Announced this many seconds ahead. */
export const OTB_WARN = [60, 30, 10]

/** When the current or next show starts, and whether it is on now. */
export function otbShow(now: number): { start: number; live: boolean } {
  const start = Math.floor((now - OTB_OFFSET) / OTB_EVERY) * OTB_EVERY + OTB_OFFSET
  return now - start < OTB_LENGTH ? { start, live: true } : { start: start + OTB_EVERY, live: false }
}
