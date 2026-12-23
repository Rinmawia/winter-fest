import { INSTAGRAM_URL, SPONSOR_CONTACT, SPONSOR_FREE, sponsorLogo } from '@winter-fest/shared'
import { useBiz } from '../lib/biz.ts'

/** The main sponsor on one line, under the carnival games. */
export function SponsorLine() {
  const s = useBiz((b) => b.sponsor)
  const logo = sponsorLogo(s)
  if (!s) return <p className="sponsor-line"><b>{SPONSOR_FREE}</b><a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" aria-label={`${SPONSOR_CONTACT} on Instagram`}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5.5" /><circle cx="12" cy="12" r="4.3" /><circle cx="17" cy="7" r="1.1" fill="currentColor" stroke="none" /></svg>{SPONSOR_CONTACT}</a></p>
  return <p className="sponsor-line"><span>Sponsored by</span>{logo ? <img key={logo} className={s.dark ? 'dark' : ''} src={logo} alt={s.name} /> : <b>{s.name}</b>}</p>
}
