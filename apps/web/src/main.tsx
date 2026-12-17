import '@fontsource-variable/rubik'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './styles.css'

// Cookies are per host, so a wallet bought on www would be missing without it
if (location.hostname === 'www.tlangmi.co') location.replace(location.href.replace('//www.', '//'))

// A sign-up or password email was opened: take the sign-in now, the phone shows it after entering
else if (/access_token=|error_description=/.test(location.hash)) void import('./portal/sb.ts')

// Signs and name tags are drawn to canvases, which need the font up front
void Promise.race([document.fonts.load('800 40px "Rubik Variable"'), new Promise((r) => setTimeout(r, 2500))]).finally(() => {
  createRoot(document.getElementById('root')!).render(<App />)
})
