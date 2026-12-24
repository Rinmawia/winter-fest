/** Private chats, kept on the server. People are named by their tag, which is the same on every visit. */
export const DM_MAX = 500
/** How many messages one page of a chat has, and how many of them are kept. */
export const DM_PAGE = 40
export const DM_KEEP = 1000
/** Photos kept in all chats together. After that the oldest go, and their message says so. */
export const DM_PHOTOS = 8000
export const DM_PINS = 5
/** The row over a message you hold down. Any other emoji works too, see isReaction. */
export const REACTIONS = ['❤️', '😂', '😮', '😢', '🙏', '👍'] as const

/** One message, as one of the two people sees it. */
export interface DmMsg {
  id: number
  mine: boolean
  text: string
  ts: number
  /** Width over height of the photo that came with it. The picture itself is fetched with dmImg. */
  img?: number
  /** What it answers. */
  re?: DmQuote
  /** Your reaction and theirs. */
  my?: string
  their?: string
  /** Taken back by whoever wrote it. */
  gone?: boolean
}
export interface DmQuote { id: number; mine: boolean; text: string; img?: boolean; gone?: boolean }
export interface DmChat {
  /** The other person. `look` is packed, see packLook. */
  tag: string
  name: string
  look: string | null
  /** Null when there is nothing in it, as after deleting it. */
  last: DmMsg | null
  unread: number
  pinned: boolean
  blocked: boolean
  /** The newest message they have read. */
  read: number
}

export type DmClientMsg =
  /** `k` is made up by the sender and comes back with the message. Sending it again never makes a second one. */
  | { t: 'dm'; to: string; text: string; k: string; img?: string; ratio?: number; re?: number }
  /** A page of a chat: the newest, or those before a message. */
  | { t: 'dmGet'; tag: string; before?: number }
  | { t: 'dmImg'; id: number }
  | { t: 'dmRead'; tag: string; id: number }
  | { t: 'dmReact'; id: number; emoji: string | null }
  /** Take your own message back, for both. */
  | { t: 'dmUnsend'; id: number }
  /** `delete` clears it for you alone. */
  | { t: 'dmChat'; tag: string; do: 'pin' | 'unpin' | 'delete' | 'block' | 'unblock' }
  | { t: 'dmType'; tag: string }

export type DmServerMsg =
  /** A new message, as the chat's `last`. `k` is set for whoever sent it. */
  | { t: 'dm'; chat: DmChat; k?: string }
  /** It was not taken. A notice says why. */
  | { t: 'dmNo'; k: string }
  | { t: 'dmPage'; tag: string; before?: number; msgs: DmMsg[]; more: boolean }
  /** A message changed: a reaction, or it was taken back. `reacted` is set when they just reacted to yours. */
  | { t: 'dmMsg'; tag: string; msg: DmMsg; reacted?: boolean }
  | { t: 'dmImg'; id: number; img: string | null }
  /** They read up to here, or with `mine` you did, in another tab. */
  | { t: 'dmRead'; tag: string; id: number; mine?: boolean }
  | { t: 'dmChats'; chats: DmChat[] }
  | { t: 'dmType'; tag: string }

const PICTURE = String.raw`(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})*(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})*)*)`
const ONE = new RegExp(PICTURE, 'gu')
const ONLY = new RegExp(String.raw`^(?:${PICTURE}|\s)+$`, 'u')
/** How many emoji a message is made of, or 0 when there is anything else in it. */
export const emojiCount = (text: string): number => (ONLY.test(text) ? (text.match(ONE)?.length ?? 0) : 0)
export const isReaction = (v: unknown): v is string => typeof v === 'string' && v.length <= 24 && !/\s/.test(v) && emojiCount(v) === 1
