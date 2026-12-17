import '@fontsource-variable/inter'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { wake } from './lib/account.ts'
import './styles.css'

// Cookies are per host, so a wallet bought on www would be missing without it
if (location.hostname === 'www.tlangmi.co') location.replace(location.href.replace('//www.', '//'))

// Whoever is signed in, or comes from a sign-up or password email
else void wake()

// Signs and name tags are drawn to canvases, which need the font up front
void Promise.race([document.fonts.load('800 40px "Inter Variable"'), new Promise((r) => setTimeout(r, 2500))]).finally(() => {
  createRoot(document.getElementById('root')!).render(<App />)
})
