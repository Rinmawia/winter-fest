import type { ItemId } from '@winter-fest/shared'

const P = {
  chat: <path d="M4 5h16v11H10l-5 4v-4H4z" />,
  phone: <><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M10.5 18.5h3" stroke="var(--ink)" /></>,
  bag: <><path d="M4 8h16l-1 13H5z" /><path d="M8.5 10V6a3.5 3.5 0 0 1 7 0v4" fill="none" /></>,
  smile: <><circle cx="12" cy="12" r="9" /><path d="M8 14c1 2.4 7 2.4 8 0M9 9.5v.5M15 9.5v.5" stroke="var(--ink)" fill="none" /></>,
  sky: <path d="M12 2l2.6 6.6L21 9.5l-5 4.4 1.6 7.1L12 17l-5.6 4L8 13.9 3 9.5l6.4-.9z" />,
  coin: <><circle cx="12" cy="12" r="9" /><path d="M12 7v10M7.7 9.5l8.6 5M16.3 9.5l-8.6 5" stroke="var(--ink)" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" fill="none" />,
  back: <path d="M15 5l-7 7 7 7" fill="none" />,
  camera: <><path d="M3 7h4l2-3h6l2 3h4v13H3z" /><circle cx="12" cy="13" r="3.8" fill="var(--ink)" stroke="none" /></>,
  flip: <path d="M4 10a8 8 0 0 1 14-4l2 2M20 3v5h-5M20 14a8 8 0 0 1-14 4l-2-2M4 21v-5h5" fill="none" />,
  bolt: <path d="M13 2L5 14h6l-1 8 9-13h-6z" />,
  torch: <><path d="M7 3h10v4l-2.5 3.5V21h-5V10.5L7 7z" /><path d="M7 6.5h10M12 13v2.5" stroke="var(--ink)" /></>,
  save: <path d="M12 3v12M6.5 10L12 15.5 17.5 10M4 20.5h16" fill="none" />,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" fill="var(--ink)" stroke="none" /></>,
  text: <path d="M5 6V4h14v2M12 4v16M9 20h6" fill="none" />,
  snaps: <><rect x="7" y="3" width="13" height="16" rx="2.5" fill="none" /><rect x="3" y="6" width="13" height="16" rx="2.5" /></>,
  give: <><rect x="4" y="9" width="16" height="12" rx="1.5" /><path d="M12 9v12M4 14h16" stroke="var(--ink)" /><path d="M12 9C7 9 6 3 9.5 3S12 9 12 9s-1-6 2.5-6S17 9 12 9" fill="none" /></>,
  map: <><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15M15 6v15" stroke="var(--ink)" /></>,
  gear: <><circle cx="12" cy="12" r="5.5" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.8 2.8M16.2 16.2L19 19M19 5l-2.8 2.8M7.8 16.2L5 19" fill="none" /></>,
  jump: <path d="M12 4l7 8h-4v7H9v-7H5z" />,
  shield: <path d="M12 2l8 3v6c0 5.5-3.5 9-8 11-4.5-2-8-5.5-8-11V5z" />,
  scope: <path fillRule="evenodd" d="M11 1h2v3.1a8 8 0 0 1 6.9 6.9H23v2h-3.1a8 8 0 0 1-6.9 6.9V23h-2v-3.1A8 8 0 0 1 4.1 13H1v-2h3.100A8 8 0 0 1 11 4.100zM12 6.500a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zm0 4a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z" />,
  shop: <path fillRule="evenodd" d="M3 3h18l2 6a3 3 0 0 1-2 2.800V21H3v-9.200A3 3 0 0 1 1 9zm3 10v5h6v-5zm8 0v8h4v-8z" />,
  send: <path d="M3 4l18 8-18 8 3-8z" />,
  dice: <><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M8 8h.01M16 16h.01M12 12h.01M16 8h.01M8 16h.01" stroke="var(--ink)" strokeWidth="3" /></>,
} as const
export type IconName = keyof typeof P
export function Icon({ n, size = 22 }: { n: IconName; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{P[n]}</svg>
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
  skateboard: <><path d="M2 10l3 3h14l3-3" fill="none" stroke="#e5383b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><circle cx="7.5" cy="17" r="2.3" fill="#f2f5f7" /><circle cx="16.5" cy="17" r="2.3" fill="#f2f5f7" /></>,
  scooter: <><path d="M14 4h4l2 14H5" fill="none" stroke="#38a3ff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="5" cy="19" r="2.3" fill="#f2f5f7" /><circle cx="20" cy="19" r="2.3" fill="#f2f5f7" /></>,
}
export const ItemIcon = ({ item, size = 30 }: { item: ItemId; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{I[item]}</svg>
