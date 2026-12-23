/**
 * Who runs Winter Fest. Shown on the policy pages Razorpay reviews, so it must match the
 * name, address and contact details in the Razorpay application.
 * Anything still containing XXXX is a placeholder; `npm run build` lists what is left.
 */
export const BUSINESS = {
  site: 'https://tlangmi.co',
  /** Exactly as on the PAN or registration certificate */
  legalName: 'Lalrinmawia Khiangte',
  /** Person who answers privacy complaints */
  contactName: 'Lalrinmawia Khiangte',
  address: 'K10/A, Chanmari West, Aizawl, Mizoram 796007, India',
  email: 'chibai@rinmawia.me',
  phone: '+91 82599 44141',
  /** City whose courts handle disputes */
  courts: 'Aizawl, Mizoram',
  /** Leave empty if not registered for GST */
  gstin: '',
  policiesUpdated: '24 December 2026',
}
export const missingBusiness = () => Object.entries(BUSINESS).filter(([, v]) => v.includes('XXXX')).map(([k]) => k)
