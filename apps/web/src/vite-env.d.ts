/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** host:port of the realtime server. Defaults to the page's own host. */
  readonly VITE_PARTY_HOST?: string
  /** YouTube live stream id for the main screen. */
  readonly VITE_YOUTUBE_ID?: string
}
