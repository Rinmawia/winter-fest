/**
 * Word filter, run on the server for chat, names, wishes, captions and super chats.
 * Add words (any language) to BLOCKED. Matching ignores case, leetspeak, stretched letters,
 * common endings, "*" stand-ins and s p a c e d out letters, but only ever matches whole
 * words, so "class" and "Scunthorpe" are safe.
 */
export const BLOCKED = [
  'fuck', 'fucker', 'motherfucker', 'fuk', 'fck', 'shit', 'bullshit', 'shitty', 'bitch', 'biatch', 'bastard', 'ass', 'asshole', 'arsehole', 'dumbass', 'jackass',
  'dick', 'dickhead', 'cock', 'cocksucker', 'pussy', 'cunt', 'twat', 'wanker', 'prick', 'slut', 'whore', 'hoe', 'porn', 'penis', 'vagina', 'boob', 'boobs', 'tits',
  'cum', 'jizz', 'dildo', 'blowjob', 'rape', 'rapist', 'nigger', 'nigga', 'faggot', 'fag', 'retard', 'retarded', 'tranny', 'kike', 'chink', 'spic', 'paki', 'kys',
  'chutiya', 'bhenchod', 'behenchod', 'madarchod', 'gandu', 'randi', 'bhosdike',
  'zawnga', 'chhu', 'zanga', 'zang', 'chhui', 'chhu uih', 'zaga', 'zwnga', 'zonga', 'zoga',
  'tilte', 'nei lian', 'hurherh', 'huri', 'hura', 'dep dep', 'til', 'eka', 'zuna', 'eki', 'tili',
]
const set = new Set(BLOCKED)
const PHRASES = BLOCKED.filter((word) => /\s/.test(word))
const phrasePattern = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${PHRASES.map((phrase) => phrase.split(/\s+/u).join('[\\s._-]+')).join('|')})(?![\\p{L}\\p{N}])`,
  'giu',
)
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i', '|': 'i' }
const SUFFIXES = ['', 's', 'es', 'ed', 'er', 'ers', 'ing', 'in', 'y']

const hit = (w: string) => SUFFIXES.some((s) => w.endsWith(s) && set.has(w.slice(0, w.length - s.length)))

function isBad(token: string): boolean {
  const word = token.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
  if (word.includes('*')) {
    if (word.replace(/[^\p{L}]/gu, '').length < 2) return false
    const re = new RegExp(`^${word.replace(/[^\p{L}*]/gu, '').replace(/\*+/g, '\\p{L}{1,3}')}$`, 'u')
    return BLOCKED.some((b) => re.test(b))
  }
  if (!/\p{L}/u.test(word)) return false
  const plain = word.replace(/[!|]+$/, '').replace(/[0134578@$!|]/g, (c) => LEET[c]).replace(/[^\p{L}]/gu, '')
  return hit(plain) || hit(plain.replace(/(.)\1{2,}/gu, '$1$1')) || hit(plain.replace(/(.)\1+/gu, '$1'))
}

export function censor(text: string): string {
  const mask = (s: string) => s.replace(/[^\s]/g, '*')
  return text
    .replace(phrasePattern, mask)
    // f u c k / f.u.c.k / f-u-c-k
    .replace(/(?<![\p{L}\p{N}])(?:[\p{L}\p{N}@$][\s._-]+){2,}[\p{L}\p{N}@$](?![\p{L}\p{N}])/gu, (m) => (isBad(m.replace(/[\s._-]+/g, '')) ? mask(m) : m))
    .replace(/[\p{L}\p{N}\p{M}@$!|*]+/gu, (m) => (isBad(m) ? '*'.repeat(m.length) : m))
}

/** Collapse whitespace, drop control and bidi characters, cap the length. */
export function cleanText(input: unknown, max: number): string {
  if (typeof input !== 'string') return ''
  const flat = input.replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === '‍' ? c : ' ')).replace(/\s+/g, ' ').trim()
  return [...flat].slice(0, max).join('').trim()
}
export const cleanAndCensor = (input: unknown, max: number) => censor(cleanText(input, max))
