/* =========================================================
   LNK Imperial Logistics — public site configuration
   ---------------------------------------------------------
   Only PUBLIC values belong here. The Supabase "anon" key is
   designed to be public: all access is controlled by Row Level
   Security in the database. NEVER put the Supabase service-role key,
   Paystack secret key or any password in this file.
   ========================================================= */
window.LNK_CONFIG = {
  // Supabase project → Settings → API
  supabaseUrl: '',        // e.g. 'https://abcd1234.supabase.co'
  supabaseAnonKey: '',    // the "anon public" key

  // Primary WhatsApp number in international format WITHOUT "+".
  // Can also be changed from Admin → Settings (that value wins when Supabase is connected).
  whatsappNumber: '2347075127282',

  // Chat assistant: instant answers always work. Set chatAI to true AFTER deploying the
  // "chat-assistant" Edge Function with an ANTHROPIC_API_KEY secret (see README, section 8)
  // to also answer open-ended questions with AI.
  chatAI: false,

  // Homepage background video. Put compressed files in /assets/video/ (see README).
  // If the files are missing or cannot play, the hero automatically shows the fallback image.
  heroVideo: {
    desktop: '/assets/video/hero-1080.mp4',
    mobile: '/assets/video/hero-720.mp4',
  },
};
