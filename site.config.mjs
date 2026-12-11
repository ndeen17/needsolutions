// Need Solutions: site settings.
// Fill these in before launch (see BUILD-GUIDE.md section 6).
// Anything left empty keeps the placeholder from the design, e.g. "[CITY]",
// and `npm run build` lists what is still missing.

export default {
  // The live address of the site, with https:// and no trailing slash,
  // e.g. "https://www.example.com". Used for Google (canonical links, sitemap)
  // and for link previews on WhatsApp, X, LinkedIn and Facebook.
  // On Vercel, the production domain is picked up automatically if left empty.
  url: process.env.SITE_URL || 'https://needsolutions.com.ng',

  email: 'team@needsolutions.com.ng', // replaces [YOUR EMAIL]
  whatsapp: '+234 916 037 1929', // replaces [YOUR WHATSAPP NUMBER] and [YOUR NUMBER]
  whatsappLink: 'https://wa.link/sj5rwm', // where WhatsApp links go (opens a chat with a pre-filled message)
  city: 'Abuja',    // replaces [CITY]
  privacyUpdated: '11 December 2026', // replaces [DATE] on the privacy page

  // Contact form: enquiries are emailed to you by Web3Forms (free, no account).
  // Get a key at https://web3forms.com by entering the email that should receive
  // enquiries, then paste the key they email you here.
  formAccessKey: '994308d0-14e9-49a5-a43f-4bdbd49c4ef4',
  // Only if you use another form service (e.g. Formspree) instead: its endpoint URL.
  formEndpoint: '',

  // About page
  story: '',                 // replaces [YOUR STORY: ...]
  team: ['', '', ''],        // names that replace the three [NAME] placeholders, in order
  studioPhoto: '',           // optional: an image in assets/images/, e.g. "team.jpg"
  portraits: ['', '', ''],   // optional: one image per team member, in the same order

  // Industry page FAQ ends with "[CONFIRM DETAILS]". Set to true once the
  // data-safety answer has been checked, and the note is removed.
  dataSafetyConfirmed: false,

  // Official social profiles (shown to Google as the same organisation).
  // X is in the design's footer; any others listed here are added below it.
  sameAs: ['https://x.com/NSolutions01', 'https://www.tiktok.com/@nsolutions04'],
  twitter: '@NSolutions01',
};
