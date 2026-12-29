import { type ItemId, FOODS, FOOD_ITEMS, type FoodItem, type FoodKind } from '@winter-fest/shared'
import { kiteSeed } from '@winter-fest/shared'
import { FLOWER_ICONS } from './flowerIcons.tsx'
import { kitePicture } from '../lib/kiteArt.ts'
import { useStore } from '../lib/store.ts'

const dot = (x: number, y: number) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.15" fill="currentColor" stroke="none" />
const P = {
  chat: <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />,
  phone: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.8" /><path d="M10.5 18.5h3" /></>,
  // A rucksack: top loop, rounded body, flap and a front pocket
  bag: <><path d="M10 4.5V3.8a2 2 0 0 1 4 0v.7" /><path d="M6 20V10a5.5 5.5 0 0 1 12 0v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z" /><path d="M6.3 10.5c3.6 1.4 7.8 1.4 11.4 0" /><path d="M8.5 21v-4.5a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5V21" /><path d="M12 12.2v1.6" /></>,
  smile: <><circle cx="12" cy="12" r="9" /><path d="M8 14.2c1.6 2.4 6.4 2.4 8 0" />{dot(9, 10)}{dot(15, 10)}</>,
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />,
  sky: <path d="M12 3l2.5 5.7 6.2.6-4.7 4.1 1.4 6.1L12 16.3l-5.4 3.2L8 13.4 3.3 9.3l6.2-.6z" />,
  coin: <><circle cx="12" cy="12" r="9.2" fill="#f2bf2f" stroke="none" /><circle cx="12" cy="12" r="6.8" fill="none" stroke="#b97a12" strokeWidth="1.3" /><path d="M12 7.8v8.4M8.4 9.9l7.2 4.2M15.6 9.9l-7.2 4.2" stroke="#fffbe8" strokeWidth="1.7" /></>,
  turn: <><path d="M20 9.5C18.5 7.5 15.5 6.5 12 6.500c-5 0-9 2.3-9 5.500s4 5.5 9 5.5" /><path d="M9 14l3.5 3.500L9 21" /></>,
  chevron: <path d="M6 9.500l6 6 6-6" />,
  expand: <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />,
  shrink: <><rect x="3" y="4.5" width="18" height="15" rx="2.5" /><rect x="12" y="11.5" width="6.5" height="5.5" rx="1" fill="currentColor" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  // A bell, with a strike through it for off (bellOff)
  bell: <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></>,
  bellOff: <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /><path d="M4 4l16 16" /></>,
  // A computer mouse, with a strike through it for off (mouseOff)
  mouse: <><rect x="6.5" y="3" width="11" height="18" rx="5.5" /><path d="M12 7v3.5" /></>,
  mouseOff: <><rect x="6.5" y="3" width="11" height="18" rx="5.5" /><path d="M12 7v3.5M4 4l16 16" /></>,
  reply: <path d="M10 5L3.5 11.5 10 18v-4c5 0 8.5 1.5 10.5 5.5C20 13 16.5 9 10 9z" />,
  more: <><circle cx="5.5" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="18.5" cy="12" r="1.2" fill="currentColor" /></>,
  copy: <><rect x="8.5" y="8.5" width="12" height="12" rx="2.5" /><path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5" /></>,
  ticks: <path d="M2 12.5l4.5 4.5L15 8M11.5 16l1 1L22 8" />,
  // A push pin
  /** A motor scooter from the side. */
  taxi: <><circle cx="6" cy="17.5" r="2.6" /><circle cx="18" cy="17.5" r="2.6" /><path d="M8.6 17.5h5.2c.3-3 1.4-4.6 3-5.2L14.8 5.5h-2.6M3.4 14.6c.3-2.2 1.7-3.4 3.8-3.4h4.3c.6 0 1 .4 1 1v5M4.5 8.5h6.5v2.7" /></>,
  /** A quadcopter from above. */
  drone: <><circle cx="5.5" cy="5.5" r="2.8" /><circle cx="18.5" cy="5.5" r="2.8" /><circle cx="5.5" cy="18.5" r="2.8" /><circle cx="18.5" cy="18.5" r="2.8" /><path d="M7.5 7.5l2.2 2.2M16.5 7.5l-2.2 2.2M7.5 16.5l2.2-2.2M16.5 16.5l-2.2-2.2" /><rect x="9.2" y="9.2" width="5.6" height="5.6" rx="1.8" /></>,
  helmet: <><path d="M3.5 15.5a8.5 8.5 0 0 1 17 0v1.5H3.5z" /><path d="M20.5 15.5l1.5 1.5v1.5h-9M12 7v5M8.5 7.8l.8 4M15.5 7.8l-.8 4" /></>,
  food: <><path d="M4 11h16a8 8 0 0 1-5 7.4V20H9v-1.6A8 8 0 0 1 4 11z" /><path d="M9 7.5c-1-1.2 1-2.2 0-3.7M13 7.5c-1-1.2 1-2.2 0-3.7" /></>,
  star: <path d="M12 3l2.7 5.7 6.2.8-4.5 4.3 1.1 6.2L12 17l-5.5 3 1.1-6.2L3.1 9.5l6.2-.8z" />,
  /** Points straight up; the pill turns it. */
  needle: <path d="M12 3l6.5 17L12 16.2 5.5 20z" fill="currentColor" />,
  pin: <path d="M8.5 3h7M10 3v6l-3.5 4.5h11L14 9V3M12 13.5V21" />,
  trash: <><path d="M4.5 7h15M9.5 7V4.5h5V7" /><path d="M6.5 7l1 13h9l1-13" /><path d="M10.5 11v5.5M13.5 11v5.5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  back: <path d="M15 4.5L7.5 12l7.5 7.5" />,
  camera: <><path d="M4 7.5h3.5L9 5h6l1.5 2.5H20A1.5 1.5 0 0 1 21.5 9v9a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5z" /><circle cx="12" cy="13" r="3.6" /></>,
  flip: <path d="M4 10a8 8 0 0 1 14-4l2 2M20 3v5h-5M20 14a8 8 0 0 1-14 4l-2-2M4 21v-5h5" />,
  // Somebody inside the corners of a viewfinder
  portrait: <><path d="M3.5 8V5.5a2 2 0 0 1 2-2H8M16 3.5h2.5a2 2 0 0 1 2 2V8M20.5 16v2.5a2 2 0 0 1-2 2H16M8 20.5H5.5a2 2 0 0 1-2-2V16" /><circle cx="12" cy="9.6" r="2.5" /><path d="M7.4 17a4.6 4.6 0 0 1 9.2 0" /></>,
  bolt: <path d="M13 2.5L5 13.5h6l-1 8 9-12h-6z" />,
  torch: <><path d="M7 3h10v3.5l-2.5 4V21h-5V10.5L7 6.5z" /><path d="M7 6.5h10M12 13v2.5" /></>,
  save: <path d="M12 3.5v12M7 10.5l5 5 5-5M4.5 20.5h15" />,
  share: <><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="M8.2 10.8l7.6-4.5M8.2 13.2l7.6 4.5" /></>,
  heart: <path d="M12 20.5S3.5 15.3 3.5 9.2A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8.5 2.2c0 6.1-8.5 11.3-8.5 11.3z" />,
  target: <><circle cx="12" cy="12" r="3" /><path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5" /></>,
  eyeOff: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /><path d="M4 4l16 16" /></>,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  text: <path d="M5 6V4h14v2M12 4v16M9 20h6" />,
  snaps: <><path d="M8 5.5V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-.5" /><rect x="3" y="6" width="13" height="15.5" rx="2" /></>,
  give: <><rect x="4" y="9" width="16" height="12" rx="1.5" /><path d="M12 9v12M4 14h16M12 9C7 9 6 3 9.5 3S12 9 12 9s-1-6 2.5-6S17 9 12 9" /></>,
  map: <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15" />,
  gear: <><circle cx="12" cy="12" r="3.2" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" /><circle cx="12" cy="12" r="6.5" /></>,
  wing: <path d="M3 5c5 .2 9 2 11.5 5.5L21 10l-5 3.5c.2 3-1.8 5.5-5.5 6 1-1.2 1.5-2.4 1.4-3.6C8.500 15.800 6.200 14.500 5.600 12.400c1 .4 2 .5 3 .3C5.500 11.200 3.500 8.600 3 5z" />,
  wand: <><path d="M4 20L14 10M12.500 8.500l3 3" /><path d="M17.500 3v4M15.500 5h4M20 11v3M18.500 12.500h3M9 3.500v3M7.500 5h3" /></>,
  jump: <path d="M12 4.5l6.5 7.5H15v7H9v-7H5.5z" />,
  shield: <path d="M12 2.5l8 3v6c0 5.5-3.5 8.5-8 10.5-4.5-2-8-5-8-10.5v-6z" />,
  scope: <><circle cx="12" cy="12" r="7" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" />{dot(12, 12)}</>,
  shop: <path d="M4 10v10.5h16V10M3 4h18l1 5a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0zM9.5 20.5V14h5v6.5" />,
  send: <path d="M3.5 4.5l17 7.5-17 7.5 2.5-7.5zM6 12h8" />,
  dice: <><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />{[[8.3, 8.3], [15.7, 15.7], [12, 12], [15.7, 8.3], [8.3, 15.7]].map(([x, y]) => dot(x, y))}</>,
  pencil: <path d="M16.9 4.5l1.6-1.7a1.9 1.9 0 0 1 2.7 2.7L6.8 19.8a4.5 4.5 0 0 1-1.9 1.1l-2.7.8.8-2.7a4.5 4.5 0 0 1 1.1-1.9zM16.9 4.5l2.6 2.6" />,
  users: <><circle cx="9" cy="8.5" r="3.6" /><path d="M2.5 20c.5-3.8 3.2-5.6 6.5-5.6s6 1.8 6.5 5.6" /><path d="M15.5 5.2a3.4 3.4 0 0 1 0 6.6M17.5 14.6c2.3.6 3.7 2.4 4 5.4" /></>,
  user: <><circle cx="12" cy="8" r="4.2" /><path d="M4 21c.6-4.5 3.8-6.5 8-6.5s7.4 2 8 6.5" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  lock: <><rect x="5" y="10.5" width="14" height="10.5" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></>,
  hanger: <path d="M9.5 6.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2.9-1.2 1.8v.5L2.8 17.5c-.9.7-.5 2 .7 2h17c1.2 0 1.6-1.3.7-2L12 11" />,
  contacts: <><rect x="4" y="2.5" width="15" height="19" rx="2.5" /><circle cx="11.5" cy="10" r="3" /><path d="M7 17.5c.6-2.4 2.4-3.5 4.5-3.5s3.9 1.1 4.5 3.5M19 7h2M19 12h2M19 17h2" /></>,
  paw: <><ellipse cx="12" cy="16" rx="4.6" ry="3.8" /><circle cx="6" cy="10.5" r="1.9" /><circle cx="9.5" cy="6.5" r="1.9" /><circle cx="14.5" cy="6.5" r="1.9" /><circle cx="18" cy="10.5" r="1.9" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  tap: <><path d="M9.5 11V5.5a1.75 1.75 0 0 1 3.5 0V10l4.6 1.1a2 2 0 0 1 1.5 2.3l-.9 5.1a2.5 2.5 0 0 1-2.5 2H11a2.5 2.5 0 0 1-2-1l-3.4-4.6a1.6 1.6 0 0 1 2.4-2.1l1.5 1.4" /><path d="M6.5 6a4.6 4.6 0 0 1 9 0" /></>,
  wheel: <><circle cx="12" cy="12" r="9" /><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" /><circle cx="12" cy="12" r="1.8" /></>,
  run: <><circle cx="15" cy="4.5" r="2" /><path d="M5 20l4-5 3 2 1-5-3-2-3 3M13 12l3 3h4M10 7.5l4-1 3 3" /></>,
  gallery: <><rect x="3" y="4.5" width="18" height="15" rx="2.5" /><circle cx="8.5" cy="9.5" r="1.8" /><path d="M3.5 17l5-4.5 3.5 3 3-2.5 5.5 4.5" /></>,
  booth: <><rect x="4" y="3" width="16" height="18" rx="1.5" /><rect x="7" y="6" width="10" height="8" rx="1" /><path d="M7 17.5h10" /></>,
  vote: <><path d="M4 11h16v9.5H4z" /><path d="M8.5 11l2-6.5h3l2 6.5M9 7.5h6" /></>,
  pistol: <path d="M3 8h17v4h-8l-1 2h-3l-1 5H4l1-7H3z" />,
  rifle: <path d="M2 10h15l2-2h3v4h-6l-2 2v5h-3l-1-5H2z" />,
  sniper: <><path d="M2 12h17l3-1v3h-6l-2 1v4h-3l-1-4H2z" /><rect x="8" y="7.5" width="6" height="3" rx="1" /></>,
  weather: <><path d="M8 19a4 4 0 0 1-.5-8 5.500 5.500 0 0 1 10.400-.6A4.300 4.300 0 0 1 17.500 19z" /><path d="M4 8.500a4.500 4.500 0 0 1 6.500-3M7.500 1.500v1.300M1.800 6.200l1.200.6M12.500 2.800l-.8 1.100" /></>,
  music: <><path d="M9 17V5l11-2v12" /><circle cx="6.5" cy="17" r="2.5" /><circle cx="17.5" cy="15" r="2.5" /></>,
  projector: <><path d="M4 3h16v8H4z" /><path d="M12 14.5 6 11M12 14.5 18 11" /><rect x="5" y="14.5" width="14" height="6" rx="2" /><circle cx="9" cy="17.5" r="1.4" /></>,
  speaker: <><rect x="2.5" y="8" width="19" height="11" rx="4" /><circle cx="8" cy="13.5" r="2.6" /><circle cx="16" cy="13.5" r="2.6" /><path d="M7 8V5.500h10V8" /></>,
  ticket: <path d="M3 8a1.5 1.5 0 0 1 1.5-1.5h15A1.5 1.5 0 0 1 21 8v2.2a1.9 1.9 0 0 0 0 3.6V16a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16v-2.2a1.9 1.9 0 0 0 0-3.6zM14.5 7v2M14.5 11v2M14.5 15v2" />,
} as const
export type IconName = keyof typeof P
export function Icon({ n, size = 22 }: { n: IconName; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{P[n]}</svg>
}

/** Thingpui Dawr food: the dish from the side, with the food showing. */
export const foodIcon = ({ kind, c, d }: { kind: FoodKind; c: string; d: string }): React.ReactNode => {
  switch (kind) {
    case 'cup': return <><path d="M5 9h11v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" fill={d} /><path d="M16 11h2.5a2 2 0 0 1 0 4H16" fill="none" stroke={d} strokeWidth="1.8" /><ellipse cx="10.5" cy="9.5" rx="5" ry="1.3" fill={c} /><path d="M8 6c0-1.5 1.5-1.5 1.5-3M12 6c0-1.5 1.5-1.5 1.5-3" stroke="#cfd8e0" strokeWidth="1.2" fill="none" /></>
    case 'paper': return <><path d="M6 5h12l-1.600 15.500H7.600z" fill={d} /><path d="M6.500 9.500h11l-.6 5.500H7.100z" fill="#c8442e" /><ellipse cx="12" cy="5" rx="6.200" ry="1.700" fill={c} stroke={d} strokeWidth=".9" /></>
    case 'glass': return <><path d="M7 4h10l-1 16H8z" fill={d} /><path d="M7.3 8h9.4M7.8 16h8.4" stroke="#6b4426" strokeWidth="1.4" /><ellipse cx="12" cy="4.6" rx="4.8" ry="1.2" fill={c} /></>
    case 'bowl': return <><ellipse cx="12" cy="11" rx="8.5" ry="3" fill={c} /><path d="M3.5 11h17a8.5 8 0 0 1-17 0z" fill={d} /><rect x="9" y="18" width="6" height="2" rx="1" fill={d} /></>
    case 'plate': return <><ellipse cx="12" cy="15" rx="10" ry="4" fill={d} /><ellipse cx="12" cy="12.5" rx="6.5" ry="3.5" fill={c} /></>
    case 'smoke': return <><rect x="3" y="13" width="15" height="3.2" rx="1.2" fill={c} /><rect x="17" y="13" width="3.5" height="3.2" rx="1" fill={d} /><path d="M19 11c0-2 2-2 2-4.5M16.5 10.5c0-1.5 1.5-1.5 1.5-3.5" stroke="#cfd8e0" strokeWidth="1.2" fill="none" /></>
    case 'chew': return <><path d="M4 14c2-6 14-6 16 0-3 5-13 5-16 0z" fill={d} /><path d="M12 9v9" stroke="#2a5e1f" strokeWidth="1" /><circle cx="12" cy="12.5" r="2.6" fill={c} /></>
    case 'cone': return <><path d="M7 11h10l-5 11z" fill={d} /><path d="M8.6 14.5h6.8M10.2 18h3.6" stroke="#5f9a1c" strokeWidth="1.1" /><circle cx="12" cy="9" r="4.6" fill={c} /><circle cx="12.3" cy="5" r="3.5" fill="#ffb3c9" /></>
    case 'roast': return <><ellipse cx="12" cy="17" rx="10" ry="3.5" fill={d} /><ellipse cx="11" cy="12" rx="6.5" ry="4.8" fill={c} /><ellipse cx="17" cy="11" rx="2.6" ry="2" fill={c} /><circle cx="19.5" cy="10" r="1.2" fill="#f4efe0" /><path d="M7 11c2-2 6-2 8 0" stroke="#e8b45a" strokeWidth="1" fill="none" /></>
    case 'leg': return <><ellipse cx="9.5" cy="10" rx="6" ry="5.5" fill={c} /><path d="M13 14l6 6" stroke={d} strokeWidth="2.6" strokeLinecap="round" /><circle cx="19.5" cy="20.5" r="1.8" fill={d} /><circle cx="20.8" cy="19" r="1.5" fill={d} /></>
    case 'fish': return <><path d="M2 20.5L22 6" stroke={d} strokeWidth="1.4" strokeLinecap="round" /><path d="M4.5 17.5C6 10.5 12 6.5 18.5 7.5 17 14 11.5 18.8 4.5 17.5z" fill={c} /><path d="M6 16.8L1.8 14.6 3.4 21.4 7.6 18z" fill="#8a4f1c" /><path d="M9.4 11.6l2.6 4M12 10l2.4 3.6" stroke="#7a4216" strokeWidth="1" strokeLinecap="round" /><circle cx="15.8" cy="9.9" r=".9" fill="#2a1a10" /></>
    case 'skewer': return <><path d="M4 21L20 3" stroke={d} strokeWidth="1.4" strokeLinecap="round" />{[0, 1, 2, 3].map((k) => <rect key={k} x={6.2 + k * 3.4} y={14.2 - k * 3.8} width="4" height="4" rx="1" fill={k % 2 ? c : '#b5602a'} transform={`rotate(-48 ${8.2 + k * 3.4} ${16.2 - k * 3.8})`} />)}</>
    case 'leaf': return <><path d="M3 14l9-7 9 7-9 6z" fill={d} /><path d="M7 11.5h10" stroke="#c9a46a" strokeWidth="1.6" /><path d="M12 7v13" stroke="#3a6b2a" strokeWidth="1" /></>
  }
}
/** A clay pot of rice beer with a bamboo straw. */
const ZupuiIcon = () => <><path d="M13 5.500L17.500 1" stroke="#d9b45a" strokeWidth="1.500" strokeLinecap="round" /><path d="M8 6c0 2-4.500 3.300-4.500 8.700 0 4 3 6.800 8.500 6.800s8.500-2.800 8.500-6.800C20.500 9.300 16 8 16 6z" fill="#8f4d2e" /><path d="M4 12.300q8 3.400 16 0M3.500 14.800q8.500 3.600 17 0" stroke="#dca468" strokeWidth="1" fill="none" /><ellipse cx="12" cy="5.900" rx="4.600" ry="1.600" fill="#efe6c8" stroke="#6b3520" strokeWidth="1.200" /></>
/** Your own kite, as nobody else has it. */
function KiteIcon() {
  const tag = useStore((s) => s.players[s.myId]?.tag ?? '')
  const no = useStore((s) => s.kiteNo)
  return <><path d="M12 20c-1.500 1.500 2 2 0 3.500" stroke="#f4f2ec" strokeWidth="1" fill="none" /><image href={kitePicture(kiteSeed(tag, no))} x="0" y="-1" width="24" height="24" /></>
}
const I: Record<ItemId, React.ReactNode> = {
  glowstick: <rect x="10" y="3" width="4" height="18" rx="2" fill="#5ff0b0" transform="rotate(30 12 12)" />,
  snowball: <circle cx="12" cy="12" r="8" fill="#f4fbff" />,
  cocoa: <><rect x="5" y="8" width="11" height="12" rx="2" fill="#e5383b" /><path d="M16 11h3v5h-3" fill="none" stroke="#e5383b" strokeWidth="2" /><rect x="6.5" y="6" width="8" height="4" rx="2" fill="#f4fbff" /></>,
  sparkler: <><path d="M6 21L14 10" stroke="#9aa6b2" strokeWidth="2" /><path d="M15 2v12M9 8h12M11 4l8 8M19 4l-8 8" stroke="#ffe9a8" strokeWidth="1.8" /></>,
  foamHand: <><rect x="6" y="10" width="12" height="11" rx="2" fill="#ffb84d" /><rect x="12" y="2" width="4" height="11" rx="2" fill="#ffb84d" /></>,
  candyCane: <path d="M9 21V8a4 4 0 0 1 8 0v1" fill="none" stroke="#e5383b" strokeWidth="4" strokeDasharray="4 2.5" />,
  ruai: <><ellipse cx="12" cy="14" rx="10.5" ry="6" fill="#f4f2ec" /><ellipse cx="12" cy="12" rx="4.2" ry="3" fill="#fffdf6" stroke="#d8d2c4" strokeWidth=".6" /><circle cx="6.5" cy="14" r="2.2" fill="#7fae5a" /><circle cx="17.5" cy="14" r="2.2" fill="#c8862f" /><circle cx="9.5" cy="17" r="1.8" fill="#c8321e" /><circle cx="14.5" cy="17" r="1.8" fill="#6a3420" /></>,
  tent: <><path d="M12 4L1.5 20h21z" fill="#e0692e" /><path d="M12 4l-3 16h6z" fill="#5a2a18" /><path d="M12 4l-3 16 5.5-4z" fill="#f6b26a" /><path d="M12 4V2M1.5 20h21" stroke="#f6d9a8" strokeWidth="1.3" strokeLinecap="round" /></>,
  tent2: <><path d="M12 4L1.5 20h21z" fill="#2f7f86" /><path d="M12 4l-3 16h6z" fill="#173f44" /><path d="M12 4l-3 16 5.5-4z" fill="#7cc0bd" /><path d="M12 4V2M1.5 20h21" stroke="#f6d9a8" strokeWidth="1.3" strokeLinecap="round" /></>,
  tent4: <><path d="M12 4L1.5 11v9h21v-9z" fill="#d9a62e" /><path d="M12 4L1.5 11h21z" fill="#f4d37c" /><path d="M8.5 20v-7L12 9.500l3.5 3.5v7z" fill="#5a4312" /><path d="M8.5 20v-7L12 9.500 10.5 20z" fill="#f6e2a8" /><path d="M12 4V2M1.5 20h21" stroke="#fff3cf" strokeWidth="1.3" strokeLinecap="round" /></>,
  fireStarter: <><path d="M12 2c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.5 1 2 1.5 2C10.5 7 10.5 4.5 12 2z" fill="#ff7a2a" /><path d="M12 9c.5 2 2.2 2.5 2.2 4.500a2.2 2.2 0 0 1-4.4 0C9.8 12 11.5 11 12 9z" fill="#ffe27a" /><path d="M4 21.500l16-4M4 17.500l16 4" stroke="#8a5f3c" strokeWidth="2.6" strokeLinecap="round" /></>,
  rawChicken: foodIcon({ kind: 'roast', c: '#f0b9a4', d: '#dfe7ee' }),
  rod: <><path d="M4 21L19 4" stroke="#d1ab5e" strokeWidth="1.8" strokeLinecap="round" /><path d="M4 21l3.500-4" stroke="#8a5f3c" strokeWidth="3" strokeLinecap="round" /><path d="M19 4v11" stroke="#e8edf2" strokeWidth=".8" /><circle cx="19" cy="16" r="1.800" fill="#e5383b" /></>,
  rod2: <><path d="M4 21L19 4" stroke="#2f7f96" strokeWidth="1.8" strokeLinecap="round" /><path d="M4 21l3.500-4" stroke="#aab4be" strokeWidth="3" strokeLinecap="round" /><circle cx="9.500" cy="17.500" r="2.300" fill="#c9d2da" /><path d="M19 4v11" stroke="#e8edf2" strokeWidth=".8" /><circle cx="19" cy="16" r="1.800" fill="#e5383b" /></>,
  rod3: <><path d="M4 21L19 4" stroke="#f2c14e" strokeWidth="1.8" strokeLinecap="round" /><path d="M4 21l3.500-4" stroke="#a5322d" strokeWidth="3" strokeLinecap="round" /><circle cx="9.500" cy="17.500" r="2.500" fill="#f2c14e" /><circle cx="9.500" cy="17.500" r="1" fill="#7a2320" /><path d="M19 4v11" stroke="#e8edf2" strokeWidth=".8" /><circle cx="19" cy="16" r="1.800" fill="#e5383b" /></>,
  scoopNet: <><path d="M4 21l7.500-8" stroke="#c9a25a" strokeWidth="2.400" strokeLinecap="round" /><path d="M10.500 11c-1 6 5 11 9.500 9 2-1 2-5 .5-10z" fill="#cfe6e2" opacity=".85" /><path d="M12 13l8 6M15.500 11.500l4 8M19 10.500l.5 9M11.500 16l9-2M14 19l7-2" stroke="#7fa8a4" strokeWidth=".7" /><ellipse cx="15.500" cy="9.500" rx="5.800" ry="3.400" transform="rotate(-14 15.500 9.500)" fill="none" stroke="#3a4048" strokeWidth="1.600" /></>,
  bigBucket: <><path d="M9 8c0-4 2-6 4.500-7 .5 2.500 0 5-1 7z" fill="#e0a04a" /><path d="M5.500 8c-1-3 0-4.500 1.500-5.500 1 2 1.500 3.500 1 5.500zM15 8c0-3 1-4.500 3-5 .5 2 0 3.500-.5 5z" fill="#c8674a" /><path d="M2 8h20l-2 14H4z" fill="#3a8f6a" /><path d="M1.500 8h21l-.4 3H1.900z" fill="#e8edf2" /><path d="M8.500 15h7" stroke="#e8edf2" strokeWidth="1.600" strokeLinecap="round" /></>,
  bucket: <><path d="M5 9a7 6.500 0 0 1 14 0" stroke="#c9d2da" strokeWidth="1.400" fill="none" /><path d="M9 9c0-4 2-6 4.500-7 .5 2.500 0 5-1 7z" fill="#e0a04a" /><path d="M4 9h16l-2 13H6z" fill="#3f82b8" /><path d="M4 9h16l-.4 2.600H4.400z" fill="#e8edf2" /></>,
  lifeJacket: <><path d="M7 3h3l2 4 2-4h3l2 5-1 14H6L5 8z" fill="#ff6a1f" /><path d="M12 7v15" stroke="#7a2c10" strokeWidth="1.200" /><path d="M5.600 12h12.800M5.900 17.500h12.200" stroke="#fff3d0" strokeWidth="1.800" /><path d="M10.500 12h3M10.500 17.500h3" stroke="#22262e" strokeWidth="2.200" /></>,
  snorkel: <><path d="M18.500 2.500v13a4 4 0 0 1-6 3.500" stroke="#ff7a1f" strokeWidth="2.400" fill="none" strokeLinecap="round" /><path d="M18.500 2.500v3" stroke="#fff3d0" strokeWidth="2.600" strokeLinecap="round" /><path d="M2.500 7.500h13v5c0 2-1.500 3-3 3-1.800 0-2-2-3.500-2s-1.700 2-3.500 2c-1.500 0-3-1-3-3z" fill="#1d2330" /><path d="M4 9h10v3.300c0 1-.7 1.700-1.600 1.700-1.300 0-1.600-2-3.400-2s-2.100 2-3.400 2C4.700 14 4 13.300 4 12.300z" fill="#7fd6e8" /></>,
  divingGear: <><rect x="8" y="3.500" width="8" height="15" rx="4" fill="#f2b632" /><path d="M8 9h8M8 14h8" stroke="#1d2330" strokeWidth="1.600" /><rect x="10.300" y="1" width="3.400" height="3" rx="1" fill="#9aa6b2" /><path d="M13.500 2.500c5 0 7 2.500 7 7v3" stroke="#1d2330" strokeWidth="1.600" fill="none" /><circle cx="20.500" cy="13.500" r="2" fill="#5a6572" /><path d="M2 21.500l2.500-8h2l.5 8zM8 21.500" fill="#1f8fa8" /></>,
  gasTank: <><rect x="7" y="5" width="10" height="17" rx="4.5" fill="#f2b632" /><path d="M7 11h10M7 17h10" stroke="#1d2330" strokeWidth="1.600" /><path d="M9.500 8.500v11" stroke="#ffe39a" strokeWidth="1.600" strokeLinecap="round" /><path d="M12 5V2.500M9 2.500h6" stroke="#9aa6b2" strokeWidth="2.200" strokeLinecap="round" /></>,
  kayak: <><path d="M1.500 13c4 6.500 17 6.500 21 0-6 1.500-15 1.500-21 0z" fill="#e5533b" /><path d="M9.500 14.200h5" stroke="#1d2330" strokeWidth="2" strokeLinecap="round" /><path d="M5 20L19 5" stroke="#d9c08a" strokeWidth="1.400" /><path d="M3.500 21.500l3-3M17.500 6.500l3-3" stroke="#ffd166" strokeWidth="3" strokeLinecap="round" /></>,
  kayak2: <><path d="M.8 13c4 6.500 18.400 6.500 22.400 0-6 1.500-16.400 1.500-22.400 0z" fill="#2fa08a" /><path d="M6.500 14.200h3.500M14 14.200h3.500" stroke="#1d2330" strokeWidth="2" strokeLinecap="round" /><circle cx="8.300" cy="9" r="2.300" fill="#ff6a1f" /><circle cx="15.700" cy="9" r="2.300" fill="#ff6a1f" /></>,
  floaty: <><rect x="6.500" y="2" width="11" height="20" rx="4" fill="#ff6f91" /><path d="M10 7.500v12.500M14 7.500v12.500" stroke="#fff3f6" strokeWidth="1.600" strokeLinecap="round" /><rect x="8" y="3.300" width="8" height="3.200" rx="1.600" fill="#fff3f6" /><circle cx="17.500" cy="13" r="1.500" fill="#1d2330" /></>,
  floaty2: <><rect x="2.500" y="3" width="19" height="18" rx="4" fill="#28b5c4" /><path d="M7.250 9v10M12 5v14M16.750 9v10" stroke="#eafcff" strokeWidth="1.600" strokeLinecap="round" /><rect x="4.300" y="4.5" width="6.200" height="3" rx="1.500" fill="#eafcff" /><rect x="13.500" y="4.5" width="6.200" height="3" rx="1.500" fill="#eafcff" /></>,
  floaty4: <><rect x="4" y="1" width="16" height="22" rx="5" fill="#ffb347" /><path d="M8.300 3.500v5M15.700 3.500v5M8.300 15.500v5M15.700 15.500v5" stroke="#fff7e6" strokeWidth="2.600" strokeLinecap="round" /><circle cx="12" cy="12" r="3.200" fill="#28b5c4" /><circle cx="12" cy="12" r="1.500" fill="#1d2330" /></>,
  kettle: <><path d="M7 9.500a5 5.500 0 0 1 10 0" stroke="#9aa6b2" strokeWidth="1.500" fill="none" /><path d="M17.500 13l4-2.500-.5 3-3 3z" fill="#2f7f86" /><path d="M5 19.500c-1-5 1-9 7-9s8 4 7 9c0 1-1 1.500-2 1.500H7c-1 0-2-.5-2-1.500z" fill="#2f7f86" /><circle cx="12" cy="10" r="1.500" fill="#2f3a46" /><path d="M7.500 15c.3-1.500 1.200-2.500 2.500-3" stroke="#7cc0bd" strokeWidth="1.300" fill="none" strokeLinecap="round" /></>,
  teaLeaves: <><path d="M6 5h12v15.500H6z" fill="#3f7a3a" /><path d="M6 5l2-2h8l2 2z" fill="#2c5a2a" /><rect x="6" y="9" width="12" height="7.500" fill="#f4e3b4" /><path d="M8.500 14.500c0-3.500 3-4.500 7-4-.3 3.500-3 5.500-7 4z" fill="#3f8a2e" /></>,
  mug: foodIcon({ kind: 'cup', c: '#1f565b', d: '#2f7f86' }),
  paperCup: foodIcon({ kind: 'paper', c: '#cfc8b8', d: '#f4efe4' }),
  coffeeTable: <><path d="M4 11l14 10.500M20 11L6 21.500" stroke="#7a5230" strokeWidth="1.800" strokeLinecap="round" /><rect x="1.500" y="9" width="21" height="3" rx="1" fill="#b98a55" /><path d="M8.500 9v3M15.500 9v3" stroke="#8a6238" strokeWidth=".8" /><path d="M4 8.500l.8-4h4.400l.8 4z" fill="#2f7f86" /><path d="M9.600 5.500l2-1" stroke="#2f7f86" strokeWidth="1.400" strokeLinecap="round" /><path d="M14 2.500h5l-1.500 3h-2zM14.300 8.500c0-2 .8-2.500 1.500-3h1.400c.7.500 1.500 1 1.500 3z" fill="#6b4024" /></>,
  grinder: <><path d="M12 4V2h7" stroke="#c9d2da" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" fill="none" /><circle cx="19.500" cy="2.500" r="1.800" fill="#5a3520" /><path d="M7 10c0-4 2-6 5-6s5 2 5 6z" fill="#c9a24a" /><rect x="5" y="10" width="14" height="11.500" rx="1.200" fill="#8a5a34" /><rect x="7.500" y="14.500" width="9" height="4.500" rx=".6" fill="#6b4024" /><circle cx="12" cy="16.700" r="1" fill="#e2c277" /></>,
  pourOver: <><path d="M5 2.500h14l-4.500 7h-5z" fill="#f4efe4" /><path d="M7.500 4h9l-3 4.700h-3z" fill="#5a3520" /><rect x="7" y="9.300" width="10" height="1.700" rx=".8" fill="#c9a24a" /><path d="M9 11h6c.3 2 3.500 3.500 3.500 7 0 2.500-1.500 3.500-3 3.500h-7c-1.500 0-3-1-3-3.500 0-3.500 3.200-5 3.500-7z" fill="#cfe6ee" opacity=".7" /><path d="M6 16.800h12c.8 2.900-.7 4.200-2.500 4.200h-7c-1.800 0-3.300-1.300-2.500-4.200z" fill="#4a2a18" /></>,
  frenchPress: <><path d="M12 1.500V6" stroke="#c9d2da" strokeWidth="1.400" /><circle cx="12" cy="2" r="1.500" fill="#2f3a46" /><path d="M16 9h3a1.500 1.500 0 0 1 1.500 1.500v6A1.500 1.500 0 0 1 19 18h-3" stroke="#2f3a46" strokeWidth="1.800" fill="none" /><rect x="6" y="7.500" width="11" height="14" rx="1.200" fill="#cfe6ee" opacity=".7" /><path d="M6.800 12h9.400v8.700H6.800z" fill="#4a2a18" /><rect x="5.300" y="5.500" width="12.400" height="2.500" rx="1.200" fill="#c9d2da" /><path d="M6 11.500h11M6 21h11" stroke="#c9d2da" strokeWidth="1.300" /></>,
  mokaPot: <><path d="M16 5.500h3.500L18 13" stroke="#2f3a46" strokeWidth="2" fill="none" strokeLinejoin="round" /><path d="M7 4h9.500l-1.500 8.500H8.500L6 5.500z" fill="#c9d2da" /><path d="M8 12.500h7.500l2 9H6z" fill="#aab4be" /><path d="M10.500 4l.5 8.500M10.500 13.500L9.500 21" stroke="#eef3f6" strokeWidth="1.200" /><rect x="7.500" y="11.700" width="8.500" height="2" rx=".6" fill="#7f8b96" /><circle cx="11.700" cy="2.800" r="1.400" fill="#2f3a46" /><circle cx="14" cy="17" r=".9" fill="#c9a24a" /></>,
  coffeeBeans: <><path d="M6 6h12l1 14.500a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z" fill="#8a5a34" /><path d="M6.500 2.500h11l.5 4H6z" fill="#6b4024" /><rect x="7" y="10" width="10" height="7.500" rx="1" fill="#f4e3b4" /><ellipse cx="12" cy="13.700" rx="3.300" ry="2.300" fill="#4a2a18" transform="rotate(-25 12 13.700)" /><path d="M9.300 14.800c1.500.2 2-2.400 5.300-2.200" stroke="#c99a6a" strokeWidth=".9" fill="none" /></>,
  zupui5: <g transform="translate(2.400 4.500) scale(.8)"><ZupuiIcon /></g>,
  zupui10: <ZupuiIcon />,
  campChair: <><path d="M6 3l2.500 10h8L18 3z" fill="#2f6f86" /><path d="M5.500 13h13.500v2.400H5.500z" fill="#3f8aa3" /><path d="M7 21l10-7M17 21L7 14M6.200 3l1 11M17.800 3l-1 11" stroke="#c9d2da" strokeWidth="1.500" strokeLinecap="round" /><path d="M4 10h3.500M16.500 10H20" stroke="#f3a45c" strokeWidth="2.200" strokeLinecap="round" /></>,
  lantern: <><circle cx="12" cy="14" r="9.500" fill="#ffd98a" opacity=".28" /><path d="M8 7a4 4 0 0 1 8 0" stroke="#9aa6b2" strokeWidth="1.500" fill="none" /><path d="M8.500 9L12 6l3.500 3z" fill="#c8442e" /><rect x="8" y="10.500" width="8" height="7.500" rx="1.500" fill="#ffdf9a" /><path d="M7 9h10v2H7zM7 17.500h10V21H7z" fill="#c8442e" /><path d="M12 12.200c1.200 1.500 1.700 2.200 1.700 3a1.700 1.700 0 0 1-3.400 0c0-.8.5-1.500 1.700-3z" fill="#ff8a2a" /></>,
  sleepingBag: <><path d="M6 4.500h12A2.500 2.500 0 0 1 20.500 7v11a3.500 3.500 0 0 1-3.500 3.500H7A3.500 3.500 0 0 1 3.500 18V7A2.500 2.500 0 0 1 6 4.500z" fill="#3f6d9a" /><path d="M3.500 9h17v2.500h-17z" fill="#f3a45c" /><rect x="7" y="2.500" width="10" height="5" rx="2.200" fill="#f4f2ec" /><path d="M17 11.500v10" stroke="#f4efe0" strokeWidth="1.300" strokeDasharray="1.500 1.200" /></>,
  fairyLights: <><path d="M1.500 6c4 7 7 7 10.500 1.500C15 13 18.500 13 22.500 6" fill="none" stroke="#4f8f5a" strokeWidth="1.600" /><circle cx="5" cy="12" r="2.300" fill="#ffd166" /><circle cx="12" cy="10.500" r="2.300" fill="#ff8a5c" /><circle cx="19" cy="12" r="2.300" fill="#7cd6ff" /><circle cx="8.500" cy="16.500" r="2" fill="#ffe9a8" /><circle cx="15.500" cy="16.500" r="2" fill="#ff9fd6" /></>,
  bunting: <><path d="M1.500 5c7 4.500 14 4.500 21 0" fill="none" stroke="#f2ead8" strokeWidth="1.500" /><path d="M2.500 6l5 2-2.500 7z" fill="#e5533b" /><path d="M9 8.300h6l-3 8z" fill="#f4d37c" /><path d="M16.500 8l5-2-2.500 9z" fill="#2fb58a" /></>,
  tentStar: <><circle cx="12" cy="13" r="9.500" fill="#ffd98a" opacity=".28" /><path d="M12 1v4" stroke="#9aa6b2" strokeWidth="1.300" /><path d="M12 4.500l2.600 5.700 6.200.7-4.600 4.200 1.300 6.100L12 18.100l-5.500 3.100 1.300-6.100-4.600-4.200 6.200-.7z" fill="#ffd166" /><path d="M12 9l1.300 3 3.200.3-2.400 2.100.7 3.100-2.800-1.600z" fill="#fff3cf" /></>,
  puanThrow: <><path d="M3 5h18v13H3z" fill="#a8202e" /><path d="M3 7.500h18M3 15.500h18" stroke="#1d1a20" strokeWidth="1.800" /><path d="M5 11.500l2-2 2 2-2 2zM10 11.500l2-2 2 2-2 2zM15 11.500l2-2 2 2-2 2z" fill="#f4efe0" /><path d="M4.500 18v3M8 18v3M12 18v3M16 18v3M19.500 18v3" stroke="#f4efe0" strokeWidth="1.300" /></>,
  doorRug: <><ellipse cx="12" cy="13" rx="10.500" ry="6.500" fill="#b5533c" /><ellipse cx="12" cy="13" rx="7.800" ry="4.600" fill="#f4d37c" /><ellipse cx="12" cy="13" rx="5" ry="2.800" fill="#2f7f86" /></>,
  flowerPots: <><path d="M7 14h10l-1.500 8h-7z" fill="#c8693a" /><path d="M6 12.500h12v2.500H6z" fill="#b35a2f" /><path d="M12 12.500V6M9 12.500L7 8.500M15 12.500l2-4" stroke="#3f8a2e" strokeWidth="1.500" /><circle cx="12" cy="4.5" r="2.700" fill="#ff6b9d" /><circle cx="6.500" cy="7.500" r="2.300" fill="#ffd166" /><circle cx="17.500" cy="7.500" r="2.300" fill="#f2f5f7" /></>,
  bamboo: <><path d="M7 21L9 3M12.500 21V3M18 21L16 3" stroke="#7f9f45" strokeWidth="3" strokeLinecap="round" /><path d="M6 15h3.600M6.800 9h3.400M11 13h3M11 7.500h3M15.400 15.500h3.600M15 9.500h3.400" stroke="#4f6f2a" strokeWidth="1.400" strokeLinecap="round" /><path d="M16.500 5c2-1.800 3.600-1.800 5-1-1 1.700-2.800 2.200-5 1zM8.600 5.500C6.800 3.700 5 3.500 3.400 4.200c1 1.800 3 2.300 5.200 1.300z" fill="#5fa53f" /></>,
  leaves: <><path d="M4 20C3 10 9 3 20 3c1 11-6 17-16 17z" fill="#3f8a35" /><path d="M4 20C8 14 13 9 19 4" stroke="#a5cf72" strokeWidth="1.500" fill="none" strokeLinecap="round" /><path d="M9 14.500l-.6-5M12.500 11l-.2-5M9 14.500l5 .8M12.500 11l5.200.4" stroke="#7fb858" strokeWidth="1.100" strokeLinecap="round" /></>,
  vine: <><ellipse cx="12" cy="13" rx="8" ry="6" fill="none" stroke="#4f7a30" strokeWidth="2.600" /><ellipse cx="12" cy="11.500" rx="6.500" ry="4.5" fill="none" stroke="#7a9a48" strokeWidth="2" /><path d="M18.500 15c1.800 1.500 1.500 4-.3 6" stroke="#4f7a30" strokeWidth="2.200" fill="none" strokeLinecap="round" /><path d="M5 8C3.500 5.500 4 3.500 5.500 2.500 7.300 4 7.300 6.300 5 8zM19 8c.4-2.700 2-3.700 3.600-3.700.2 2.200-1.200 3.700-3.600 3.700z" fill="#5fa53f" /></>,
  sticks: <><path d="M3 9l17 7M4 16L20 8M3 12.500h18" stroke="#8a5f3c" strokeWidth="3.2" strokeLinecap="round" /><path d="M14 6.500l3 3M7 7l1.5 3.5" stroke="#6b4a30" strokeWidth="1.8" strokeLinecap="round" /><rect x="10.2" y="8" width="3.6" height="9" rx="1.5" fill="#d9b77a" /></>,
  thleng: <><ellipse cx="12" cy="13" rx="10.5" ry="6" fill="#c9973f" /><ellipse cx="12" cy="12.2" rx="9" ry="4.8" fill="#e9c877" /><ellipse cx="12" cy="12.6" rx="6.2" ry="3" fill="#d9b05a" /></>,
  projector: <><path d="M10 14 3 9.500V2h18v7.500L14 14z" fill="#5fe9ff" opacity=".28" /><rect x="3" y="2" width="18" height="8" rx="1" fill="#5fe9ff" opacity=".55" /><path d="M10.500 4v4l3.500-2z" fill="#fff" /><rect x="3.500" y="14" width="17" height="7" rx="2.200" fill="#e8edf2" /><circle cx="9" cy="17.500" r="2.400" fill="#26394c" /><circle cx="9" cy="17.500" r="1.200" fill="#5fe9ff" /><path d="M14 16.500h4M14 18.500h4" stroke="#8fa3b5" strokeWidth="1" /></>,
  speaker: <><path d="M6 9V5.500h12V9" fill="none" stroke="#ff7a3d" strokeWidth="1.8" strokeLinejoin="round" /><rect x="2" y="8" width="20" height="12" rx="4.5" fill="#26394c" /><path d="M2 12.500A4.500 4.500 0 0 1 4.500 8.500v11A4.500 4.500 0 0 1 2 15.500zM22 12.500a4.500 4.500 0 0 0-2.500-4v11a4.500 4.500 0 0 0 2.500-4z" fill="#ff7a3d" /><circle cx="8.7" cy="14" r="3" fill="#0d141b" /><circle cx="15.3" cy="14" r="3" fill="#0d141b" /><circle cx="8.7" cy="14" r="1.3" fill="#8fa3b5" /><circle cx="15.3" cy="14" r="1.3" fill="#8fa3b5" /></>,
  kite: <KiteIcon />,
  ...FLOWER_ICONS,
  proCamera: <><path d="M2 8.5a1.5 1.5 0 0 1 1.5-1.5H6l1.3-2h4.4L13 7h1v12H3.5A1.5 1.5 0 0 1 2 17.5z" fill="#3a4557" /><rect x="3.5" y="9" width="3" height="1.6" rx=".6" fill="#c83313" /><rect x="9" y="8.6" width="8.5" height="9" rx="1" fill="#eef2f5" /><path d="M14 8.6v9" stroke="#c83313" strokeWidth="1.2" /><rect x="17.5" y="7.4" width="4" height="11.4" rx="1" fill="#1d2330" /><rect x="21" y="8.6" width="1.4" height="9" rx=".7" fill="#6fb7ff" /></>,
  gift: <><rect x="4" y="8" width="16" height="13" rx="1.5" fill="#2fb58a" /><path d="M12 8v13M4 13h16M12 8C8 8 7 3 10 3s2 5 2 5 0-5 3-5 1 5-3 5" stroke="#ffd166" strokeWidth="2.4" fill="none" /></>,
  guitar: <><circle cx="9" cy="16" r="5.5" fill="#e5383b" /><path d="M11 14L20 4" stroke="#b97a4e" strokeWidth="3" /><circle cx="9" cy="16" r="1.6" fill="#0f1d2b" /></>,
  gelBlaster: <><path d="M3 9h13v5h-5l-1 6H6l1-6H3z" fill="#2f6fed" /><rect x="15" y="10" width="7" height="2.6" fill="#ffb84d" /><circle cx="9" cy="6.5" r="3.2" fill="#5ff0b0" /></>,
  gelPistol: <><path d="M5 8h11v4.5h-5l-1.3 6H6.3l1-6H5z" fill="#c8742a" /><rect x="15" y="9" width="4" height="2.4" fill="#ffd166" /><circle cx="9" cy="6.3" r="2.3" fill="#ff9f43" /></>,
  gelViper: <><path d="M5 8h11v4.5h-5l-1.3 6H6.3l1-6H5z" fill="#1d2330" /><rect x="15" y="9" width="4" height="2.4" fill="#ff5d5d" /><rect x="8.5" y="5" width="4" height="2.4" rx=".6" fill="#2a2f3a" /><circle cx="12" cy="6.2" r=".9" fill="#ff3b3b" /></>,
  gelLongshot: <><path d="M1.5 10h12v4H8.5l-1 5.5H4.5l1-5.5h-4z" fill="#6b7a88" /><rect x="13" y="11" width="10" height="1.8" fill="#dfe7ee" /><circle cx="6.5" cy="7.8" r="2.1" fill="#9fdcff" /></>,
  gelFrost: <><path d="M1.5 10h12v4H8.5l-1 5.5H4.5l1-5.5h-4z" fill="#16324a" /><rect x="13" y="11" width="10" height="1.8" fill="#bfefff" /><rect x="4" y="6" width="8" height="2.6" rx="1.3" fill="#0d1b2a" /><circle cx="12" cy="7.3" r="1.2" fill="#5fc8ff" /></>,
  gelRepeater: <><path d="M2 9.500h15v4.500H9.500l-1 6H5l1-6H2z" fill="#3b2f8f" /><path d="M3.500 11.200h12" stroke="#5ff0b0" strokeWidth="1.4" /><rect x="16" y="10" width="7" height="1.5" fill="#8a7bff" /><rect x="16" y="12.2" width="7" height="1.5" fill="#4fd8e8" /><circle cx="8.5" cy="7" r="2.9" fill="#d06bff" /></>,
  gelScatter: <><path d="M2 9h12v5.500H9l-1 6H4.500l1-6H2z" fill="#dfeffa" /><path d="M14 8l8-2v11l-8-2z" fill="#7fb8ff" /><circle cx="7.5" cy="6.5" r="3" fill="#9fdcff" /></>,
  gelComet: <><rect x="2" y="8" width="19" height="7" rx="3.5" fill="#4a2c1a" /><rect x="17" y="7" width="4.5" height="9" rx="1.5" fill="#f2bf2f" /><path d="M8 15h4l-1.500 6H7z" fill="#2c1a10" /><circle cx="7" cy="11.5" r="2.2" fill="#ff7a3d" /></>,
  skateboard: <><path d="M2 10l3 3h14l3-3" fill="none" stroke="#e5383b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><circle cx="7.5" cy="17" r="2.3" fill="#f2f5f7" /><circle cx="16.5" cy="17" r="2.3" fill="#f2f5f7" /></>,
  bike: <><path d="M15.5 4.5l2 8.5c-1.8.6-2.7 2-3 4H7.5" fill="none" stroke="#ffc400" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /><path d="M4 12.5h8v3H4z" fill="#ffc400" /><rect x="2.5" y="6.5" width="6.5" height="5" rx="1" fill="#c83313" /><path d="M12.5 4.5h3" stroke="#c9d3dc" strokeWidth="2" strokeLinecap="round" /><circle cx="6" cy="18.5" r="2.5" fill="#f2f5f7" /><circle cx="18.5" cy="18.5" r="2.5" fill="#f2f5f7" /></>,
  scooter: <><path d="M14 4h4l2 14H5" fill="none" stroke="#38a3ff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="5" cy="19" r="2.3" fill="#f2f5f7" /><circle cx="20" cy="19" r="2.3" fill="#f2f5f7" /></>,
  cityBike: <><circle cx="5" cy="18" r="3" fill="none" stroke="#d65355" strokeWidth="1.8" /><circle cx="19" cy="18" r="3" fill="none" stroke="#d65355" strokeWidth="1.8" /><path d="M5 18l4-7 4 7H5l4-7h5l5 7m-7-7-2-3m6 0h-4" fill="none" stroke="#e9edf0" strokeWidth="1.6" strokeLinejoin="round" /></>,
  miniCar: <><path d="M3 15l2-5h4l3-4h5l4 4h2l1 5v4h-3a3 3 0 0 0-6 0H10a3 3 0 0 0-6 0H3z" fill="#f2b544" stroke="#30383e" strokeWidth="1.2" /><path d="M10 10l2-3h4l3 3z" fill="#96cad2" /></>,
  car: <><path d="M3 15l2-5h4l3-4h5l4 4h2l1 5v4h-3a3 3 0 0 0-6 0H10a3 3 0 0 0-6 0H3z" fill="#d6e0e7" stroke="#30383e" strokeWidth="1.2" /><path d="M10 10l2-3h4l3 3z" fill="#96cad2" /></>,
  sedan: <><path d="M3 15l2-5h4l3-4h5l4 4h2l1 5v4h-3a3 3 0 0 0-6 0H10a3 3 0 0 0-6 0H3z" fill="#5d87b8" stroke="#30383e" strokeWidth="1.2" /><path d="M10 10l2-3h4l3 3z" fill="#96cad2" /></>,
  convertible: <><path d="M3 15l2-5h4l3-2h5l4 2h2l1 5v4h-3a3 3 0 0 0-6 0H10a3 3 0 0 0-6 0H3z" fill="#d65355" stroke="#30383e" strokeWidth="1.2" /><path d="M10 10l2-2h4l3 2z" fill="#96cad2" /></>,
  suv: <><path d="M3 14l1-6h15l2 3h2l1 7v1h-3a3 3 0 0 0-6 0H10a3 3 0 0 0-6 0H3z" fill="#397c68" stroke="#30383e" strokeWidth="1.2" /><path d="M6 9h5v4H5zM12 9h5v4h-5z" fill="#96cad2" /></>,
  balloon: <><path d="M12 15v7" stroke="#f4f2ec" strokeWidth="1.2" /><path d="M12 15c-4 0-6-3.5-6-6.5S8.5 2.5 12 2.5s6 3 6 6-2 6.5-6 6.5z" fill="#ff3b6b" /><path d="M10.5 15.5h3l-1.5 1.5z" fill="#ff3b6b" /></>,
  plush: <><circle cx="12" cy="8.5" r="5" fill="#b98e62" /><circle cx="7.5" cy="4.5" r="2" fill="#8a6a4a" /><circle cx="16.5" cy="4.5" r="2" fill="#8a6a4a" /><ellipse cx="12" cy="17" rx="6" ry="5" fill="#b98e62" /><ellipse cx="12" cy="10" rx="2" ry="1.4" fill="#e8d9bd" /><rect x="8" y="12.6" width="8" height="1.6" fill="#e5383b" /></>,
  cottonCandy: <><path d="M12 13v9" stroke="#f4f2ec" strokeWidth="1.6" /><circle cx="12" cy="8" r="6" fill="#ff9fd6" /><circle cx="15" cy="6" r="3" fill="#bfe6ff" /></>,
  popcorn: <><path d="M6 9h12l-2 12H8z" fill="#f4f2ec" /><path d="M8.5 9l1 12M12 9v12M15.5 9l-1 12" stroke="#e5383b" strokeWidth="1.6" /><circle cx="8" cy="7.5" r="2.2" fill="#ffe9a8" /><circle cx="12" cy="6" r="2.4" fill="#ffe9a8" /><circle cx="16" cy="7.5" r="2.2" fill="#ffe9a8" /></>,
  pinwheel: <><path d="M12 12v10" stroke="#2c6fa8" strokeWidth="1.6" /><path d="M12 12L12 3l5 4z" fill="#ff5d8f" /><path d="M12 12h9l-4 5z" fill="#ffd166" /><path d="M12 12v9l-5-4z" fill="#5fd3ff" /><path d="M12 12H3l4-5z" fill="#5ff0b0" /></>,
  skates: <><path d="M5 4h6v8l7 2a2 2 0 0 1 2 2v1H5z" fill="#f4f2ec" /><rect x="4" y="16.5" width="17" height="2" rx="1" fill="#ff5dc8" /><circle cx="7" cy="20.5" r="1.8" fill="#5fe9ff" /><circle cx="12.5" cy="20.5" r="1.8" fill="#5fe9ff" /><circle cx="18" cy="20.5" r="1.8" fill="#5fe9ff" /></>,
  knife: <><path d="M4 20l3-3" stroke="#3a2a20" strokeWidth="3.2" strokeLinecap="round" /><path d="M6 16.5l1.5 1.5" stroke="#ffd166" strokeWidth="2" /><path d="M7.5 15L19 3.5c1 2-1 7-7 13z" fill="#dfe9f2" /><path d="M8.5 14L19 3.5" stroke="#9fb3c4" strokeWidth=".9" /></>,
  bat: <><path d="M4.5 19.5L17 7a3 3 0 0 1 4 4L8.5 23.5" fill="#f4fbff" transform="translate(-1 -3)" /><path d="M3 21l2.5-2.5" stroke="#5fc8ff" strokeWidth="3" strokeLinecap="round" /><path d="M8 13.5l4 4" stroke="#9fdcff" strokeWidth="1.2" /></>,
  zopaChem: <><path d="M10.2 13.8L17.6 3.2c1.4-.6 3 .2 3.6 1.6l.3 1.4-8.6 10.2z" fill="#cfd8e0" /><path d="M10.2 13.8L17.6 3.2l1.2.4-7.4 10.6z" fill="#7f8b98" /><path d="M13.1 16.4l8.4-10.2" stroke="#ffffff" strokeWidth="1" strokeLinecap="round" /><path d="M3.5 21.5l7.4-7.2" stroke="#6b4426" strokeWidth="3" strokeLinecap="round" /><path d="M5.3 18.6l1.6 1.6M7.4 16.6l1.6 1.6" stroke="#d9b77a" strokeWidth="1.2" /><path d="M9.6 13.6l2.4 2.4" stroke="#9aa6b2" strokeWidth="2.2" strokeLinecap="round" /></>,
  sword: <><path d="M13.5 10.5L21 3v2.5L14.8 11.8z" fill="#bfefff" /><path d="M7 14l9-9 3 0 0 3-9 9z" fill="#dff6ff" /><path d="M5 12.5l6.5 6.5" stroke="#f2bf2f" strokeWidth="2.4" strokeLinecap="round" /><path d="M3 21l5-5" stroke="#16324a" strokeWidth="2.8" strokeLinecap="round" /><circle cx="3.2" cy="20.8" r="1.6" fill="#5fc8ff" /></>,
  fountain: <><path d="M7 22l2.5-11h5L17 22z" fill="#2fb58a" /><path d="M8 18h8M8.9 14.5h6.2" stroke="#ffd166" strokeWidth="1.3" /><rect x="9" y="9.5" width="6" height="2" rx=".6" fill="#ffd166" /><path d="M12 8V2M9 8.5L6 3.5M15 8.5l3-5M7.5 9.5L3 7M16.5 9.5L21 7" stroke="#ffe27a" strokeWidth="1.5" strokeLinecap="round" /><circle cx="12" cy="2" r="1" fill="#ff7ac8" /><circle cx="5.6" cy="3" r="1" fill="#5fe9ff" /><circle cx="18.4" cy="3" r="1" fill="#b98bff" /></>,
  bomb: <><circle cx="11" cy="14.5" r="7" fill="#273347" /><circle cx="8.6" cy="12" r="2" fill="#ffffff" opacity=".35" /><rect x="9" y="5.6" width="4" height="3" rx=".8" fill="#8a98ab" /><path d="M11 5.6c0-2 1.6-3.2 3.6-2.6" stroke="#c9a46a" strokeWidth="1.4" fill="none" strokeLinecap="round" /><path d="M16.5 3l3-1.5M17 4.8l3 .4M16 1.2l.6-1" stroke="#ffd166" strokeWidth="1.5" strokeLinecap="round" /><circle cx="15.6" cy="3" r="1.3" fill="#ff8a3c" /></>,
  firework: <><path d="M12 22v-6" stroke="#c9a46a" strokeWidth="1.4" /><rect x="9" y="7" width="6" height="10" rx="1" fill="#e63e6d" /><path d="M9 10h6M9 13.5h6" stroke="#ffd166" strokeWidth="1.4" /><path d="M8.5 7L12 2l3.5 5z" fill="#ffd166" /><path d="M4 4l2 2M20 4l-2 2M3 10h2.5M21 10h-2.5" stroke="#5fe9ff" strokeWidth="1.6" strokeLinecap="round" /></>,
  hoverboard: <><rect x="2" y="9" width="20" height="5" rx="2.5" fill="#1d2530" /><rect x="3" y="9.5" width="18" height="1.6" rx=".8" fill="#8a7bff" /><path d="M5 17h14" stroke="#5fe9ff" strokeWidth="2.4" strokeLinecap="round" opacity=".8" /></>,
  ...Object.fromEntries(FOOD_ITEMS.map((f) => [f, foodIcon(FOODS[f])])) as Record<FoodItem, React.ReactNode>,
}
export const ItemIcon = ({ item, size = 30 }: { item: ItemId; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{I[item]}</svg>
