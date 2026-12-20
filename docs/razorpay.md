# Razorpay: application and setup

## 1. Fill in your details

Edit `packages/shared/src/business.ts`. The name, address and phone must match your Razorpay application. `npm run build` lists anything still missing. The address and phone are public on the contact page.

Read the policy pages too. They make promises in your name: a 7-day refund on unspent coins, replies within 2 working days, and a refund of unspent bought coins if the fest closes. They are drafts, not legal advice, so have someone qualified check them.

Then deploy and open every link below.

## 2. Ask Razorpay about the coins first

Razorpay's [terms](https://razorpay.com/terms/) prohibit virtual currency, and credits that can be monetized, resold, converted to goods or services, or leave the virtual world. They also prohibit real-money gaming. Winter Fest coins are built to stay out of that: no cash-out, no transfers, no paid entry to anything with a prize, nothing to buy outside the game. Whether that is enough is Razorpay's decision, so get an answer in writing. Text you can send:

> We run Winter Fest (https://tlangmi.co), a free online concert in the browser. We want to sell coin packs from ₹10 to ₹1,000 (one coin is ₹0.10). Coins can only be used inside the event: super chats, outfit pieces, pets and toy items. They cannot be withdrawn, resold, transferred to other users or used outside the event. Nothing paid can be entered to win anything: the in-game blaster match and the prize wheel are free, and give small coin rewards. Are these payments allowed on our account, and which business category should we choose?

If they say no, sell super chats directly in rupees (₹10, ₹30, ₹50) with no coins.

Describe the coins openly in the application. An account approved under another description can be suspended later.

## 3. Website details in the dashboard

Account & Settings → Business website detail.

| Field | Value |
|---|---|
| Website | https://tlangmi.co |
| About us | https://tlangmi.co/about |
| Contact us | https://tlangmi.co/contact |
| Pricing | https://tlangmi.co/pricing |
| Terms and conditions | https://tlangmi.co/terms |
| Privacy policy | https://tlangmi.co/privacy |
| Cancellation and refunds | https://tlangmi.co/refunds |
| Shipping, if asked | https://tlangmi.co/delivery |
| Login needed to pay? | No |
| Sample invoice | Run `npm run dev`, open http://localhost:5180/sample-invoice and print it to PDF |

## 4. Try test mode

Create test keys in the dashboard, then make `apps/server/.dev.vars` (git ignores it):

```
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
```

Restart `npm run dev`. The shop now opens Razorpay's test checkout. Razorpay's [test payment details](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) include the UPI ID `success@razorpay`.

Without keys, `npm run dev` gives out free demo coins. The deployed site shows "Coins go on sale soon" until it has keys.

## 5. Go live

1. Once the account is active, create live keys and store them. Each command asks for the value:

   ```bash
   npx wrangler secret put RAZORPAY_KEY_ID --name winter-fest
   npx wrangler secret put RAZORPAY_KEY_SECRET --name winter-fest
   npx wrangler secret put RAZORPAY_WEBHOOK_SECRET --name winter-fest
   ```

   Make up the webhook secret yourself: a long random string.
2. In the dashboard add a webhook: URL `https://tlangmi.co/api/razorpay`, the same secret, events `payment.captured`, `order.paid` and `refund.processed`.
3. Set payment capture to automatic.
4. Buy the ₹10 pack yourself, send a super chat, then refund a second purchase from the dashboard and check that its coins disappear.

## How it works

- The price is fixed by the server. The browser only sends the pack it wants.
- Coins are credited only after the server asks Razorpay and sees a captured payment for the right amount. This happens after checkout, on the webhook, and when a player reconnects.
- A balance is the sum of a ledger, and each payment, refund and super chat can be booked only once.
- Refund from the Razorpay dashboard. The webhook removes the coins, as far as they are unspent, so check the balance first.

`npm run test:pay` checks all of this against a stand-in for Razorpay.
