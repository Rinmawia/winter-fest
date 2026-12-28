import { minimizeDrone, openDrone, recordMax, startDrone, stopDrone } from '../lib/drone.ts'
import { useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'

/** Everybody's own drone: what it does, and two ways to take off. */
export function DroneApp({ Bar }: { Bar: (p: { title: string }) => React.ReactNode }) {
  const touch = useStore((s) => s.touch)
  const mini = useStore((s) => s.droneMini)
  const minutes = recordMax() / 60_000
  return (
    <>
      <Bar title="Drone" />
      <div className="drone-app">
        <div className="drone-hero"><Icon n="drone" size={64} /><p>Fly a camera over the fest and make your own videos.</p></div>
        {mini ? (
          <>
            <button className="btn primary" onClick={openDrone}><Icon n="drone" size={18} />Fly it again</button>
            <button className="btn" onClick={stopDrone}><Icon n="close" size={18} />Land</button>
          </>
        ) : (
          <>
            <button className="btn primary" onClick={() => startDrone('me')}><Icon n="user" size={18} />Film me</button>
            <button className="btn" onClick={() => { startDrone(); minimizeDrone() }}><Icon n="shrink" size={18} />Film me while I play</button>
            <button className="btn" onClick={() => startDrone()}><Icon n="drone" size={18} />Fly freely</button>
          </>
        )}
        <ul>
          <li><b>Track</b> {touch ? 'Tap' : 'Click'} a player, a cat, Clover or a place. The drone aims at it, follows it or circles it.</li>
          <li><b>Minimize</b> The drone follows you and keeps recording while you walk, ride, fish or dance. A small bar has its buttons, with more under the arrow.</li>
          <li><b>Turn</b> Hold the turn buttons{!touch && ' or J and K'}. While it follows somebody, it goes round them.</li>
          <li><b>Closer and Farther</b> The drone itself flies in or out, and the lens stays as it is{!touch && '. Or hold Y and H'}.</li>
          <li><b>Zoom</b> {touch ? 'Pinch' : 'Scroll'}, or use − and +.</li>
          <li><b>Effects</b> Blur what is not in focus, roll the camera, or do a dolly zoom: the drone flies in or out and the lens makes up for it, so only the background moves.</li>
          <li><b>Realistic</b> Shadows, light rays and film colors for this flight, for strong phones and computers.</li>
          <li><b>HD</b> Videos in full HD: 1920x1080, or 1080x1920 upright. Off makes 720p, for slower phones and smaller files.</li>
          <li><b>Record</b> The video is upright or lying as your screen is. The buttons and the chat are not in it. Save it to the Gallery app or download it. It has the sounds of the fest as loud as you hear them, but not the music that comes from YouTube{Number.isFinite(minutes) && `. It can be up to ${minutes} minutes long`}.</li>
        </ul>
        <p className="hint">Your avatar stays where it is, unless you minimize the drone. Others nearby see your drone with your name on it, hear its motors, and see a red light while it records. Your own motors are not in your videos.</p>
      </div>
    </>
  )
}
