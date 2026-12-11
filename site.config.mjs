// Need Solutions: site settings.
// Fill these in before launch (see BUILD-GUIDE.md section 6).
// Anything left empty keeps the placeholder from the design, e.g. "[CITY]",
// and `npm run build` lists what is still missing.

export default {
  // The live address of the site, with https:// and no trailing slash,
  // e.g. "https://www.example.com". Used for Google (canonical links, sitemap)
  // and for link previews on WhatsApp, X, LinkedIn and Facebook.
  // On Vercel, the production domain is picked up automatically if left empty.
  url: process.env.SITE_URL || '',

  email: '',        // replaces [YOUR EMAIL]
  whatsapp: '',     // replaces [YOUR WHATSAPP NUMBER] and [YOUR NUMBER], e.g. "+234 800 000 0000"
  city: '',         // replaces [CITY]
  privacyUpdated: '', // replaces [DATE] on the privacy page, e.g. "1 January 2027"

  // Contact form. Create a free form at https://formspree.io (or any service that
  // accepts a normal form POST and returns JSON) and paste its endpoint here,
  // e.g. "https://formspree.io/f/abcdwxyz". Enquiries are then emailed to you.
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
  sameAs: ['https://x.com/NSolutions01'],
  twitter: '@NSolutions01',
};
