import { BUSINESS, SPONSOR_FREE, sponsorLogo } from '@winter-fest/shared'
import { useBiz } from '../lib/biz.ts'

/** The main sponsor on one line, under the carnival games. */
export function SponsorLine() {
  const s = useBiz((b) => b.sponsor)
  const logo = sponsorLogo(s)
  if (!s) return <p className="sponsor-line"><b>{SPONSOR_FREE}</b><a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a></p>
  return <p className="sponsor-line"><span>Sponsored by</span>{logo ? <img key={logo} className={s.dark ? 'dark' : ''} src={logo} alt={s.name} /> : <b>{s.name}</b>}</p>
}
