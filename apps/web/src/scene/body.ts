import { JOINT } from './wardrobe.ts'

/** How much bigger than usual the height slider makes someone. */
export const sizeOf = (tall: number | undefined) => 0.88 + (tall ?? 10) * 0.012
/** The proportions from the character sheet: a big head, long legs, slim arms. */
export const BODY = { head: 1.16, leg: 1.09, limb: 0.9, arm: 1.04 }
/** The legs are longer than the clothes were drawn for, so the rest of the body sits higher. */
export const RAISE = JOINT.hip * (BODY.leg - 1)
