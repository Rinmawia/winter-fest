/** The feed in the Snap app: posts that stay, on a profile others can follow. People are named by their tag, as in private chats. */
export const FEED = {
  /** Longest caption, comment and bio. */
  caption: 300, comment: 200, bio: 100,
  /** Posts, comments (with their answers) and notifications in one go. */
  page: 8, grid: 30, comments: 20, news: 30,
  /** Answers sent along with a comment, and people in a list of followers or likes. */
  replies: 60, people: 200,
  /** How many posts one person can have, how many comments a post, and how many notifications are kept. */
  posts: 500, talk: 2000, keep: 200,
  /** The picture, as a data address. */
  img: 420_000,
} as const
/** Width over height. Upright like Instagram's, and never wider or narrower than the ends of this. */
export const POST_SHAPE = { usual: 4 / 5, least: 9 / 16, most: 1.91 } as const

/** Somebody as the feed shows them. `look` is packed, see packLook. */
export interface FeedWho { tag: string; name: string; look: string | null; /** You follow them. */ on?: boolean }
export interface FeedPost {
  id: number
  by: string
  /** Its picture is at /api/pic/<pic>. */
  pic: string
  ratio: number
  caption: string
  ts: number
  likes: number
  liked: boolean
  comments: number
  mine: boolean
}
export interface FeedComment {
  id: number
  by: string
  text: string
  ts: number
  /** The comment it is an answer under, and whom it answers. */
  re?: number
  to?: string
  /** You may delete it: it is yours, or under your post. */
  del: boolean
}
export interface FeedProfile { tag: string; bio: string; posts: number; followers: number; following: number; mine: boolean; /** They follow you. */ back: boolean }
export type NewsKind = 'follow' | 'like' | 'comment' | 'reply'
export interface FeedNews { id: number; kind: NewsKind; by: string; ts: number; fresh: boolean; post?: number; pic?: string; comment?: number; text?: string }
export type FeedShow = 'all' | 'following'
export type PeopleOf = 'followers' | 'following' | 'likes'

/** `k` is made up by the sender and comes back with `done`. Sending it again never does it twice. */
export type FeedClientMsg =
  | { t: 'social'; do: 'post'; k: string; img: string; ratio: number; caption: string }
  | { t: 'social'; do: 'unpost'; id: number }
  | { t: 'social'; do: 'page'; show: FeedShow; before?: number }
  | { t: 'social'; do: 'one'; id: number }
  | { t: 'social'; do: 'profile'; tag: string; before?: number }
  | { t: 'social'; do: 'bio'; text: string }
  | { t: 'social'; do: 'follow'; tag: string; on: boolean }
  | { t: 'social'; do: 'like'; id: number; on: boolean }
  | { t: 'social'; do: 'comments'; id: number; before?: number }
  | { t: 'social'; do: 'comment'; k: string; id: number; text: string; re?: number }
  | { t: 'social'; do: 'uncomment'; id: number }
  | { t: 'social'; do: 'people'; of: PeopleOf; key: string }
  | { t: 'social'; do: 'news'; before?: number }

/** `who` has everybody the message names. */
export type FeedServerMsg =
  | { t: 'social'; is: 'page'; show: FeedShow; before?: number; posts: FeedPost[]; more: boolean; who: FeedWho[] }
  /** One post, or null when it is gone. */
  | { t: 'social'; is: 'one'; id: number; post: FeedPost | null; who: FeedWho[] }
  /** Null when there is no such person, or one of you blocked the other. Without `posts` only the numbers changed. */
  | { t: 'social'; is: 'profile'; tag: string; profile: FeedProfile | null; before?: number; posts?: FeedPost[]; more?: boolean; who: FeedWho[] }
  /** Somebody posted. */
  | { t: 'social'; is: 'new'; id: number; by: string }
  | { t: 'social'; is: 'gone'; id: number }
  /** `liked` is set for whoever tapped. */
  | { t: 'social'; is: 'likes'; id: number; likes: number; liked?: boolean }
  | { t: 'social'; is: 'comments'; id: number; before?: number; list: FeedComment[]; more: boolean; who: FeedWho[] }
  | { t: 'social'; is: 'comment'; id: number; c: FeedComment; comments: number; who: FeedWho[] }
  | { t: 'social'; is: 'uncomment'; id: number; ids: number[]; comments: number }
  | { t: 'social'; is: 'people'; of: PeopleOf; key: string; who: FeedWho[] }
  | { t: 'social'; is: 'news'; before?: number; list: FeedNews[]; more: boolean; who: FeedWho[] }
  /** How many notifications you have not seen, with the newest when it just came in. */
  | { t: 'social'; is: 'unread'; n: number; news?: FeedNews; who?: FeedWho[] }
  /** What was asked with `k` is through, or was refused. A notice says why. */
  | { t: 'social'; is: 'done'; k: string; ok: boolean }
