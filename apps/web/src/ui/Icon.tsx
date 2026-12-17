import { type ItemId } from '@winter-fest/shared'

const dot = (x: number, y: number) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.15" fill="currentColor" stroke="none" />
const P = {
  chat: <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />,
  phone: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.8" /><path d="M10.5 18.5h3" /></>,
  bag: <><path d="M5 8h14l1 11.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5z" /><path d="M8.5 10.5V6.5a3.5 3.5 0 0 1 7 0v4" /></>,
  smile: <><circle cx="12" cy="12" r="9" /><path d="M8 14.2c1.6 2.4 6.4 2.4 8 0" />{dot(9, 10)}{dot(15, 10)}</>,
  sky: <path d="M12 3l2.5 5.7 6.2.6-4.7 4.1 1.4 6.1L12 16.3l-5.4 3.2L8 13.4 3.3 9.3l6.2-.6z" />,
  coin: <><circle cx="12" cy="12" r="9.2" fill="#f2bf2f" stroke="none" /><circle cx="12" cy="12" r="6.8" fill="none" stroke="#b97a12" strokeWidth="1.3" /><path d="M12 7.8v8.4M8.4 9.9l7.2 4.2M15.6 9.9l-7.2 4.2" stroke="#fffbe8" strokeWidth="1.7" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  back: <path d="M15 4.5L7.5 12l7.5 7.5" />,
  camera: <><path d="M4 7.5h3.5L9 5h6l1.5 2.5H20A1.5 1.5 0 0 1 21.5 9v9a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5z" /><circle cx="12" cy="13" r="3.6" /></>,
  flip: <path d="M4 10a8 8 0 0 1 14-4l2 2M20 3v5h-5M20 14a8 8 0 0 1-14 4l-2-2M4 21v-5h5" />,
  bolt: <path d="M13 2.5L5 13.5h6l-1 8 9-12h-6z" />,
  torch: <><path d="M7 3h10v3.5l-2.5 4V21h-5V10.5L7 6.5z" /><path d="M7 6.5h10M12 13v2.5" /></>,
  save: <path d="M12 3.5v12M7 10.5l5 5 5-5M4.5 20.5h15" />,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  text: <path d="M5 6V4h14v2M12 4v16M9 20h6" />,
  snaps: <><path d="M8 5.5V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-.5" /><rect x="3" y="6" width="13" height="15.5" rx="2" /></>,
  give: <><rect x="4" y="9" width="16" height="12" rx="1.5" /><path d="M12 9v12M4 14h16M12 9C7 9 6 3 9.5 3S12 9 12 9s-1-6 2.5-6S17 9 12 9" /></>,
  map: <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15" />,
  gear: <><circle cx="12" cy="12" r="3.2" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" /><circle cx="12" cy="12" r="6.5" /></>,
  jump: <path d="M12 4.5l6.5 7.5H15v7H9v-7H5.5z" />,
  shield: <path d="M12 2.5l8 3v6c0 5.5-3.5 8.5-8 10.5-4.5-2-8-5-8-10.5v-6z" />,
  scope: <><circle cx="12" cy="12" r="7" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" />{dot(12, 12)}</>,
  shop: <path d="M4 10v10.5h16V10M3 4h18l1 5a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0zM9.5 20.5V14h5v6.5" />,
  send: <path d="M3.5 4.5l17 7.5-17 7.5 2.5-7.5zM6 12h8" />,
  dice: <><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />{[[8.3, 8.3], [15.7, 15.7], [12, 12], [15.7, 8.3], [8.3, 15.7]].map(([x, y]) => dot(x, y))}</>,
  pencil: <path d="M16.9 4.5l1.6-1.7a1.9 1.9 0 0 1 2.7 2.7L6.8 19.8a4.5 4.5 0 0 1-1.9 1.1l-2.7.8.8-2.7a4.5 4.5 0 0 1 1.1-1.9zM16.9 4.5l2.6 2.6" />,
  user: <><circle cx="12" cy="8" r="4.2" /><path d="M4 21c.6-4.5 3.8-6.5 8-6.5s7.4 2 8 6.5" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  lock: <><rect x="5" y="10.5" width="14" height="10.5" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></>,
  hanger: <path d="M9.5 6.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2.9-1.2 1.8v.5L2.8 17.5c-.9.7-.5 2 .7 2h17c1.2 0 1.6-1.3.7-2L12 11" />,
  ticket: <path d="M3 8a1.5 1.5 0 0 1 1.5-1.5h15A1.5 1.5 0 0 1 21 8v2.2a1.9 1.9 0 0 0 0 3.6V16a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16v-2.2a1.9 1.9 0 0 0 0-3.6zM14.5 7v2M14.5 11v2M14.5 15v2" />,
} as const
export type IconName = keyof typeof P
export function Icon({ n, size = 22 }: { n: IconName; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{P[n]}</svg>
}

const I: Record<ItemId, React.ReactNode> = {
  glowstick: <rect x="10" y="3" width="4" height="18" rx="2" fill="#5ff0b0" transform="rotate(30 12 12)" />,
  snowball: <circle cx="12" cy="12" r="8" fill="#f4fbff" />,
  cocoa: <><rect x="5" y="8" width="11" height="12" rx="2" fill="#e5383b" /><path d="M16 11h3v5h-3" fill="none" stroke="#e5383b" strokeWidth="2" /><rect x="6.5" y="6" width="8" height="4" rx="2" fill="#f4fbff" /></>,
  sparkler: <><path d="M6 21L14 10" stroke="#9aa6b2" strokeWidth="2" /><path d="M15 2v12M9 8h12M11 4l8 8M19 4l-8 8" stroke="#ffe9a8" strokeWidth="1.8" /></>,
  foamHand: <><rect x="6" y="10" width="12" height="11" rx="2" fill="#ffb84d" /><rect x="12" y="2" width="4" height="11" rx="2" fill="#ffb84d" /></>,
  candyCane: <path d="M9 21V8a4 4 0 0 1 8 0v1" fill="none" stroke="#e5383b" strokeWidth="4" strokeDasharray="4 2.5" />,
  gift: <><rect x="4" y="8" width="16" height="13" rx="1.5" fill="#2fb58a" /><path d="M12 8v13M4 13h16M12 8C8 8 7 3 10 3s2 5 2 5 0-5 3-5 1 5-3 5" stroke="#ffd166" strokeWidth="2.4" fill="none" /></>,
  guitar: <><circle cx="9" cy="16" r="5.5" fill="#e5383b" /><path d="M11 14L20 4" stroke="#b97a4e" strokeWidth="3" /><circle cx="9" cy="16" r="1.6" fill="#0f1d2b" /></>,
  gelBlaster: <><path d="M3 9h13v5h-5l-1 6H6l1-6H3z" fill="#2f6fed" /><rect x="15" y="10" width="7" height="2.6" fill="#ffb84d" /><circle cx="9" cy="6.5" r="3.2" fill="#5ff0b0" /></>,
  gelRepeater: <><path d="M2 9.500h15v4.500H9.500l-1 6H5l1-6H2z" fill="#3b2f8f" /><path d="M3.500 11.200h12" stroke="#5ff0b0" strokeWidth="1.4" /><rect x="16" y="10" width="7" height="1.5" fill="#8a7bff" /><rect x="16" y="12.2" width="7" height="1.5" fill="#4fd8e8" /><circle cx="8.5" cy="7" r="2.9" fill="#d06bff" /></>,
  gelScatter: <><path d="M2 9h12v5.500H9l-1 6H4.500l1-6H2z" fill="#dfeffa" /><path d="M14 8l8-2v11l-8-2z" fill="#7fb8ff" /><circle cx="7.5" cy="6.5" r="3" fill="#9fdcff" /></>,
  gelComet: <><rect x="2" y="8" width="19" height="7" rx="3.5" fill="#4a2c1a" /><rect x="17" y="7" width="4.5" height="9" rx="1.5" fill="#f2bf2f" /><path d="M8 15h4l-1.500 6H7z" fill="#2c1a10" /><circle cx="7" cy="11.5" r="2.2" fill="#ff7a3d" /></>,
  skateboard: <><path d="M2 10l3 3h14l3-3" fill="none" stroke="#e5383b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><circle cx="7.5" cy="17" r="2.3" fill="#f2f5f7" /><circle cx="16.5" cy="17" r="2.3" fill="#f2f5f7" /></>,
  scooter: <><path d="M14 4h4l2 14H5" fill="none" stroke="#38a3ff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="5" cy="19" r="2.3" fill="#f2f5f7" /><circle cx="20" cy="19" r="2.3" fill="#f2f5f7" /></>,
}
export const ItemIcon = ({ item, size = 30 }: { item: ItemId; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{I[item]}</svg>
