import * as THREE from 'three'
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

/**
 * In Ramhlun North, for as long as it is a No Vehicle Zone, they dance in the street: three runs of the
 * dance, then a short rest, four times between two shows on the stage. The first of the four falls
 * together with the show, so both are always at the same step.
 */
const SET = OTB_EVERY / 4
export function otbStreet(now: number): { start: number; live: boolean } {
  const start = Math.floor((now - OTB_OFFSET) / SET) * SET + OTB_OFFSET
  return { start, live: now - start < OTB_LENGTH }
}
/** Where their music comes from in the street, kept up to date by whoever draws them. `since` is 0 while there is none. */
export const streetOtb = { pos: new THREE.Vector3(), since: 0 }
/** How loud it is next to them, where a player who does the dance is 0.8. Soft enough to talk over. */
export const STREET_LOUD = 0.26
