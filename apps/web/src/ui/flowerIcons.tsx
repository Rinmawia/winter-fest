import type { FlowerItem, SingleFlower } from '@winter-fest/shared'

/** One flower head round 0,0, about 12 wide. */
function bloom(kind: SingleFlower, c?: string) {
  const ring = (n: number, rx: number, ry: number, out: number, fill: string, turn = 0) => Array.from({ length: n }, (_, i) => <ellipse key={`${out}${turn}${i}`} cx="0" cy={-out} rx={rx} ry={ry} fill={fill} transform={`rotate(${turn + (i * 360) / n})`} />)
  switch (kind) {
    case 'rose': return <><circle r="5.6" fill={c ?? '#d4213a'} /><path d="M-5.300 1.500C-3-2 3-2.500 5.300 1.500 4 5.500-4 5.500-5.300 1.500z" fill="#fff" opacity=".16" /><path d="M-2.800-.6c0-3 5.400-3.200 5.400 0 0 2.600-3.800 2.600-3.800.4 0-1.400 2-1.400 2-.2" fill="none" stroke="#5e0714" strokeWidth=".9" strokeLinecap="round" opacity=".7" /></>
    case 'tulip': return <><path d="M-4.800-5l2.600 2.600L0-6l2.200 3.600L4.800-5C6 2 3.500 5.500 0 5.500S-6 2-4.800-5z" fill={c ?? '#a355c9'} /><path d="M0-6c2.600 3.600 2.600 8 0 11.500-2.600-3.500-2.600-7.900 0-11.500z" fill="#fff" opacity=".2" /></>
    case 'lily': return <>{ring(6, 1.7, 3.4, 3.4, c ?? '#fbf7f2')}{ring(6, 0.45, 1.6, 2.2, '#e58aa8')}<circle r="1" fill="#cfe3a0" />{[0, 120, 240].map((a) => <circle key={a} cy="-2.600" r=".8" fill="#c8651b" transform={`rotate(${a + 30})`} />)}</>
    case 'sunflower': return <>{ring(12, 1.3, 2.4, 4.2, '#f7b916')}<circle r="3.100" fill="#4a2a14" /><circle r="1.500" fill="#7a4a24" /></>
    case 'daisy': return <>{ring(9, 1.1, 2.3, 3.3, c ?? '#fdfdf8')}<circle r="1.900" fill="#ffc928" /></>
    case 'carnation': return <>{ring(8, 1.8, 2, 3.6, c ?? '#ef7fa4')}{ring(6, 1.6, 1.8, 1.9, '#f9a9c3', 20)}<circle r="1.200" fill="#fbd3df" /></>
    case 'senhri': return <>{ring(5, 1, 2, 2, c ?? '#d92b1c')}<circle r=".9" fill="#ffb02e" /></>
  }
}
const stem = <><path d="M12 22.500V9" stroke="#3f8a2e" strokeWidth="1.500" strokeLinecap="round" /><path d="M12 18c.5-3 3-4.500 5.500-4.300C17.300 16.500 15 18.300 12 18zM12 20.500c-.5-2.600-2.600-4-5-3.800.2 2.400 2.300 4 5 3.800z" fill="#4f9a3a" /></>
const single = (kind: SingleFlower) => <>{stem}<g transform="translate(12 7.500) scale(1.150)">{bloom(kind)}</g></>
function bunch(paper: string, ribbon: string, heads: [SingleFlower, string?][]) {
  const at = [[5.4, 9.2], [18.6, 9.2], [8.6, 5], [15.4, 5], [12, 9.8]]
  return <><path d="M3.500 11h17L13.600 22.500h-3.200z" fill={paper} /><path d="M12 11l1.600 11.500h-3.200z" fill="#000" opacity=".12" /><circle cx="12" cy="8.500" r="6" fill="#3f8a2e" />{at.map(([x, y], i) => <g key={i} transform={`translate(${x} ${y}) scale(.68)`}>{bloom(...heads[i % heads.length])}</g>)}<path d="M8.300 16.800h7.400l-1 2H9.300z" fill={ribbon} /></>
}
export const FLOWER_ICONS: Record<FlowerItem, React.ReactNode> = {
  daisy: single('daisy'), carnation: single('carnation'), tulip: single('tulip'), sunflower: single('sunflower'), rose: single('rose'), lily: single('lily'),
  // A spray of small ones
  senhri: <><path d="M9 22.500C10 15 11.500 8 16 3" fill="none" stroke="#3f8a2e" strokeWidth="1.400" strokeLinecap="round" /><path d="M9.500 20c-2.700 0-4.800-1.500-5.500-4 2.800-.3 5 1.200 5.500 4z" fill="#4f9a3a" />{[[16.5, 3.8], [12, 6], [17, 8.6], [10, 11], [15.5, 13.4]].map(([x, y]) => <g key={y} transform={`translate(${x} ${y}) scale(.85)`}>{bloom('senhri')}</g>)}</>,
  posy: bunch('#dfeedd', '#ff8fb3', [['daisy'], ['carnation']]),
  tulipBunch: bunch('#f6efe0', '#8b3fb5', [['tulip', '#e23b4e'], ['tulip', '#f7b916'], ['tulip'], ['tulip', '#f58ab0'], ['tulip', '#ff8a3c']]),
  sunflowerBunch: bunch('#d8b98a', '#3f6d9a', [['sunflower']]),
  mixedBouquet: bunch('#cfe6f2', '#f2bf2f', [['sunflower'], ['lily'], ['tulip'], ['daisy'], ['rose']]),
  lilyBouquet: bunch('#f3dfe8', '#d9779a', [['lily'], ['lily', '#f7b3c8']]),
  roseBouquet: bunch('#343a46', '#d92b3c', [['rose']]),
}
