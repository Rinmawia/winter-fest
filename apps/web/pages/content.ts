/**
 * The public pages Razorpay reviews, as plain HTML so they read without JavaScript.
 * Prices and business details come from packages/shared, so they always match the game.
 */
import { BUSINESS as B, COIN_PACKS, COIN_PAISE, SNAP_TTL_MS, SUPER_TIERS, paiseFor, rupees } from '@winter-fest/shared'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const mail = B.email.includes('@') ? `<a href="mailto:${esc(B.email)}">${esc(B.email)}</a>` : esc(B.email)
const tel = /^\+?[\d\s-]{8,}$/.test(B.phone) ? `<a href="tel:${B.phone.replace(/[^\d+]/g, '')}">${esc(B.phone)}</a>` : esc(B.phone)
const who = esc(B.legalName)
const coin = rupees(COIN_PAISE)
const NAV = [['about', 'About'], ['pricing', 'Pricing'], ['contact', 'Contact'], ['terms', 'Terms'], ['privacy', 'Privacy'], ['refunds', 'Refunds'], ['delivery', 'Delivery']]

const contact = `<dl>
<dt>Business</dt><dd>${who}</dd>
<dt>Address</dt><dd>${esc(B.address)}</dd>
<dt>Email</dt><dd>${mail}</dd>
<dt>Phone</dt><dd>${tel}</dd>
${B.gstin ? `<dt>GSTIN</dt><dd>${esc(B.gstin)}</dd>` : ''}
</dl>`
const packs = `<table><thead><tr><th>Pack</th><th>Price</th></tr></thead><tbody>
${COIN_PACKS.map((p) => `<tr><td>${p.coins} coins</td><td>${rupees(paiseFor(p.coins))}</td></tr>`).join('\n')}
</tbody></table>`
const supers = `<table><thead><tr><th>Super chat</th><th>Time in the sky</th><th>Cost</th><th>In rupees</th></tr></thead><tbody>
${SUPER_TIERS.map((t) => `<tr><td>${t.label}</td><td>${t.seconds} seconds</td><td>${t.coins} coins</td><td>${rupees(paiseFor(t.coins))}</td></tr>`).join('\n')}
</tbody></table>`

interface Page { title: string; lead: string; body: string; dated?: boolean }
export const PAGES: Record<string, Page> = {
  about: {
    title: 'About Winter Fest',
    lead: 'Winter Fest is an online night concert you walk around in. It runs in the browser, with nothing to install, and you do not need an account to play.',
    body: `
<p>You make a blocky avatar and join other people on a 3D festival ground. There is a stage with a live video stream, a light and drone show, arcade games, stalls and a Christmas tree for wishes. You can chat, take in-game photos and hang out with friends.</p>
<h2>What is free and what is paid</h2>
<p>Coming in, watching the stream, chatting and playing the arcade are free. The one paid extra is a super chat: a short message that the drones write across the virtual sky and that shows on the side screens. Super chats are paid for with coins, at ${coin} a coin. See <a href="/pricing">pricing</a>.</p>
<h2>Market stalls</h2>
<p>Businesses can <a href="/business">register</a> in the My shop app on the phone in the game, and show their products at a stall. You deal with them directly. Winter Fest does not take orders or payments for them.</p>
<h2>What coins are not</h2>
<p>Coins are not a currency or an investment. They cannot be withdrawn, sold or sent to another player, and they buy nothing outside Winter Fest. There is no betting here. The arcade is free to play, and its only reward is a place on the high score list.</p>
<h2>Who runs it</h2>
<p>Winter Fest is run by ${who} in India. <a href="/contact">Contact us</a>.</p>`,
  },
  pricing: {
    title: 'Pricing',
    lead: `Winter Fest is free to enter. Coins cost ${coin} each and pay for super chats.`,
    body: `
<h2>Coin packs</h2>
${packs}
<p>Prices are in Indian rupees and are the full amount you pay. Each pack is a one-time purchase. There are no subscriptions and nothing renews by itself.</p>
<h2>What coins buy</h2>
${supers}
<p>A super chat is a message of up to 48 characters, written by the drone show and shown on the side screens. If others are waiting, yours flies after theirs.</p>
<h2>How to buy</h2>
<ol><li><a href="/">Enter the fest</a> and tap the coin button in the top right corner.</li><li>Pick a pack and pay through Razorpay by UPI, card or another method it offers you.</li><li>The coins show up in the game once the payment is confirmed. See <a href="/delivery">delivery</a>.</li></ol>`,
  },
  contact: {
    title: 'Contact us',
    lead: 'Write or call about a payment, a refund, something you saw in the game, or your personal data.',
    body: `${contact}
<h2>Help with a payment</h2>
<p>Send us the payment ID from your Razorpay receipt (it starts with <code>pay_</code>) or the wallet ID shown in the coin shop. Please never send card numbers, UPI PINs or one-time passwords. We will not ask for them.</p>
<p>We reply within 2 working days.</p>`,
  },
  terms: {
    title: 'Terms and conditions',
    lead: `These terms are an agreement between you and ${who} (“we”), who runs Winter Fest at ${B.site.replace('https://', '')}. By using Winter Fest you accept them.`,
    dated: true,
    body: `
<h2>Using Winter Fest</h2>
<p>Anyone can walk around for free. If you are under 18, use Winter Fest with the permission of a parent or guardian. Only adults may buy coins, so a parent or guardian has to make the purchase for a minor.</p>
<h2>How to behave</h2>
<p>Do not harass people, post hateful, sexual, threatening or illegal content, share other people's private details, advertise without our agreement, cheat, or try to break or overload the service. This covers names, chat, wishes, photos and super chats.</p>
<p>A filter stars out many offensive words, but it is not perfect. We may remove content that breaks these rules, and mute, remove or ban people who post it.</p>
<h2>Businesses</h2>
<p>Only register a business you are allowed to act for, and keep its details, products and prices true and lawful. We review a business before it gets a stall and may refuse, move or suspend it. What you put in your profile and product list is shown publicly, except the parts marked as only for us.</p>
<p>Sales at a stall are between you and the business. We are not a party to them, and coins cannot be used for them.</p>
<h2>Coins</h2>
<ul>
<li>One coin costs ${coin}. Current packs are on the <a href="/pricing">pricing page</a>.</li>
<li>Coins are a limited right to use paid features inside Winter Fest. They are not money, a deposit, a prepaid payment instrument or a virtual currency you can trade.</li>
<li>Coins cannot be exchanged for cash, sold, given to another player or used anywhere else. The <a href="/refunds">refund policy</a> says when we return the money you paid.</li>
<li>Coins cannot be won. The arcade is free and gives no prizes.</li>
<li>Players have no accounts. Coins are tied to the browser you bought them in through a cookie. If you clear it or change device, <a href="/contact">contact us</a> with your payment ID and we will move unspent coins to your new wallet.</li>
</ul>
<h2>Super chats</h2>
<p>Super chats are public and fly in the order they are bought. We may take one down if it breaks these rules.</p>
<h2>Your content</h2>
<p>What you write stays yours. You allow us to show it inside Winter Fest so the service can work.</p>
<h2>Other services</h2>
<p>The concert video is played from YouTube, and payments are handled by Razorpay. Their own terms apply to those parts.</p>
<h2>Availability and liability</h2>
<p>We try to keep Winter Fest running, but it may be interrupted or changed, and the live stream depends on others. As far as the law allows, our total liability for paid features is limited to what you paid us in the three months before the problem. Nothing here removes rights you have under Indian consumer law.</p>
<p>If we close Winter Fest for good, we will refund unspent coins that were bought.</p>
<h2>Changes and law</h2>
<p>We may update these terms and will change the date on this page when we do. Indian law applies, and the courts in ${esc(B.courts)} have jurisdiction.</p>
<h2>Contact</h2>${contact}`,
  },
  privacy: {
    title: 'Privacy policy',
    lead: `This explains what ${who} (“we”) collects when you use Winter Fest, and why. We do not sell personal data.`,
    dated: true,
    body: `
<h2>What we collect</h2>
<ul>
<li><b>Your avatar.</b> The name and look you choose are kept in a cookie in your browser and shown to other players. You do not have to use your real name.</li>
<li><b>A random ID.</b> A cookie holds a random code that links this browser to its coins, scores and private photos. We store a scrambled version of it.</li>
<li><b>What you post.</b> Wishes, super chats, high scores and in-game photos are stored, and so are replies to photos and a record of which players opened one. The sender sees the replies and the number. Chat messages are passed on to players and not stored by us.</li>
<li><b>Purchases.</b> We store the order number, payment ID, amount, time and your coin history. Razorpay collects your contact and payment details. We never see your full card number, UPI PIN or bank password.</li>
<li><b>Business accounts.</b> If you register a business we store your sign-in email, a scrambled version of your password, the business profile, your products and pictures, and the contact person and address you give us.</li>
<li><b>Moderation.</b> If someone is muted or banned, we keep the scrambled ID of their browser, the name they used and the date.</li>
<li><b>Technical data.</b> Our hosting provider, Cloudflare, processes your IP address and request details to deliver and protect the site.</li>
</ul>
<p>In-game photos are pictures of the 3D world. Winter Fest does not use your camera, microphone or location.</p>
<h2>What we use it for</h2>
<p>To run the game, remember your avatar, deliver coins, review businesses and show their stalls, answer support requests, prevent abuse and fraud, and keep the records the law asks for. We do not use it for advertising.</p>
<h2>Who else receives it</h2>
<ul>
<li><b>Other players</b> see your name, avatar, movement, public messages, wishes, scores, super chats, the photos you send them and your replies to theirs. They can save those photos to their own device.</li>
<li><b>Razorpay</b> processes payments. See its <a href="https://razorpay.com/privacy-policy/" rel="noopener">privacy policy</a>.</li>
<li><b>Cloudflare</b> hosts the site and the game's database.</li>
<li><b>Supabase</b> stores business accounts, products and pictures, and handles business sign-in. Approved business profiles are public, except the contact person and address.</li>
<li><b>YouTube (Google)</b> plays the concert video and may set its own cookies. See <a href="https://policies.google.com/privacy" rel="noopener">Google's privacy policy</a>.</li>
<li><b>Authorities</b>, when the law requires it.</li>
</ul>
<p>These companies may process data outside India.</p>
<h2>How long we keep it</h2>
<p>Photos and the replies to them stop being available after ${SNAP_TTL_MS / 3_600_000} hours and are then deleted. Wishes, scores and super chats stay until the event is over or you ask us to remove them. Business accounts stay until you ask us to delete them. Mutes and bans stay until we lift them. Payment records are kept for as long as tax and accounting law requires. Cookies last up to a year, and you can clear them in your browser at any time, but this also removes access to your coins.</p>
<h2>Children</h2>
<p>If you are under 18, ask a parent or guardian before using Winter Fest. If a child has shared personal data without permission, tell us and we will delete it.</p>
<h2>Your rights</h2>
<p>You can ask us what we hold about you, have it corrected or deleted, withdraw your consent or make a complaint. Write to ${esc(B.contactName)}, who handles privacy complaints, at ${mail}. Include your wallet ID from the coin shop, or your business sign-in email, so we can find your data. If you are not satisfied with our answer, you can complain to the Data Protection Board of India.</p>
<h2>Contact</h2>${contact}`,
  },
  refunds: {
    title: 'Cancellation and refund policy',
    lead: 'You can get your money back for coins you have not spent within 7 days of buying them.',
    dated: true,
    body: `
<h2>Refunds we give</h2>
<ul>
<li><b>Unspent coins.</b> Ask within 7 days of buying and we refund the coins you have not used, at the price you paid.</li>
<li><b>Charged but no coins.</b> If money left your account and the coins did not arrive within 24 hours, we add the coins or refund you in full, whichever you prefer.</li>
<li><b>Charged twice.</b> We refund the extra payment in full.</li>
<li><b>A super chat that never flew</b> because of a fault on our side. We return the coins.</li>
</ul>
<h2>What we do not refund</h2>
<p>Coins already spent on a super chat that was shown, and super chats we took down because they broke the <a href="/terms">terms</a>.</p>
<h2>Cancelling</h2>
<p>You can close the payment window at any time before paying, and you will not be charged. A super chat starts or joins the queue as soon as you send it, so it cannot be cancelled afterwards. Nothing renews, so there is no subscription to cancel.</p>
<h2>How to ask</h2>
<p>Write to ${mail} or call ${tel} with your payment ID (it starts with <code>pay_</code>) and the reason. We reply within 2 working days.</p>
<p>Approved refunds go back to the payment method you used. They usually arrive within 5 to 7 working days, depending on your bank. The refunded coins are removed from your wallet.</p>
<h2>Contact</h2>${contact}`,
  },
  delivery: {
    title: 'Shipping and delivery policy',
    lead: 'Everything we sell is digital. Nothing is shipped, and there are no delivery charges.',
    dated: true,
    body: `
<p>Coins are added to your wallet in the game as soon as Razorpay confirms your payment, which usually takes a few seconds. You see the new balance in the top right corner and the payment ID in the coin shop.</p>
<p>Some payments take longer to confirm. If you close the page or lose your connection while paying, open Winter Fest again in the same browser and the coins will be there once the payment is confirmed.</p>
<p>Super chats fly straight away, or after the ones already waiting.</p>
<h2>If coins do not arrive</h2>
<p>If they are not there after 24 hours, <a href="/contact">contact us</a> with your payment ID. We will add them or <a href="/refunds">refund you</a>.</p>`,
  },
}

export function renderPage(slug: string): string {
  const p = PAGES[slug]
  return shell(p.title, p.lead, `
<header><a class="brand" href="/">Winter Fest</a><a class="enter" href="/">Enter the fest</a></header>
<main><h1>${p.title}</h1><p class="lead">${p.lead}</p>${p.dated ? `<p class="date">Last updated ${B.policiesUpdated}</p>` : ''}${p.body}</main>
<footer><nav>${NAV.map(([k, l]) => `<a href="/${k}"${k === slug ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav><p>Winter Fest is run by ${who}.</p></footer>`)
}

/** Razorpay asks for a sample invoice with the website details. Only served by `npm run dev`. */
export function renderInvoice(): string {
  const p = COIN_PACKS[0]
  return shell('Sample invoice', 'Sample invoice', `
<main class="invoice"><p class="stamp">Sample, not a real sale</p><h1>Invoice</h1>
<dl><dt>Invoice no.</dt><dd>SAMPLE-0001</dd><dt>Date</dt><dd>${B.policiesUpdated}</dd><dt>Billed to</dt><dd>Sample Customer</dd><dt>Payment ID</dt><dd>pay_SAMPLE</dd></dl>
<h2>From</h2>${contact}
<table><thead><tr><th>Item</th><th>Quantity</th><th>Rate</th><th>Amount</th></tr></thead><tbody>
<tr><td>Winter Fest coins (digital, used inside the game)</td><td>${p.coins}</td><td>${coin}</td><td>${rupees(paiseFor(p.coins))}</td></tr>
<tr><td colspan="3"><b>Total paid</b></td><td><b>${rupees(paiseFor(p.coins))}</b></td></tr></tbody></table>
<p>Delivered digitally to the buyer's in-game wallet. Nothing is shipped.</p></main>`)
}

const shell = (title: string, desc: string, body: string) => `<!doctype html>
<html lang="en-IN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}${title.includes('Winter Fest') ? '' : ' | Winter Fest'}</title><meta name="description" content="${desc.replace(/"/g, '&quot;')}">
<style>
@font-face { font-family: Rubik; src: url(/fonts/rubik.woff2) format('woff2'); font-weight: 300 900; font-display: swap; }
:root { color-scheme: dark; --ink: #0f1d2b; --line: #35506c; --snow: #eef4f7; --dim: #a9bccd; --lamp: #ffb84d; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--ink); color: var(--snow); font: 17px/1.6 Rubik, system-ui, sans-serif; }
header, main, footer { width: min(720px, 100% - 40px); margin-inline: auto; }
header { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 20px 0; }
a { color: var(--lamp); text-underline-offset: 3px; overflow-wrap: anywhere; }
:focus-visible { outline: 3px solid var(--lamp); outline-offset: 3px; }
.brand { font-weight: 900; font-size: 22px; text-decoration: none; }
.enter { background: var(--lamp); color: var(--ink); font-weight: 700; padding: 9px 16px; border-radius: 10px; text-decoration: none; }
h1 { font-size: clamp(32px, 7vw, 46px); line-height: 1.1; font-weight: 800; letter-spacing: -.01em; margin: 36px 0 14px; text-wrap: balance; }
h2 { font-size: 22px; line-height: 1.25; margin: 36px 0 8px; }
p, ul, ol { margin: 0 0 14px; } li { margin-bottom: 8px; } ul, ol { padding-left: 22px; }
.lead { font-size: 20px; line-height: 1.5; } .date { color: var(--dim); font-size: 15px; }
code { font-size: .92em; background: #1f3a56; padding: 1px 5px; border-radius: 4px; }
table { width: 100%; border-collapse: collapse; margin: 12px 0 18px; font-variant-numeric: tabular-nums; }
th, td { text-align: left; padding: 10px 12px 10px 0; border-bottom: 1px solid var(--line); vertical-align: top; } th { color: var(--dim); font-size: 15px; font-weight: 600; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 8px 20px; margin: 16px 0; } dt { color: var(--dim); } dd { margin: 0; overflow-wrap: anywhere; }
footer { margin-top: 56px; padding: 20px 0 40px; border-top: 1px solid var(--line); color: var(--dim); font-size: 15px; }
footer nav { display: flex; flex-wrap: wrap; gap: 6px 18px; margin-bottom: 10px; } footer a { color: var(--snow); padding: 4px 0; } footer [aria-current] { color: var(--lamp); }
@media (max-width: 480px) { th, td { padding-right: 8px; font-size: 15px; } .lead { font-size: 18px; } }
@media print { :root { color-scheme: light; --ink: #fff; --snow: #111; --dim: #555; --line: #bbb; --lamp: #111; } }
.stamp { display: inline-block; margin-top: 30px; border: 2px solid; padding: 4px 12px; font-weight: 700; }
</style></head><body>${body}
</body></html>
`
