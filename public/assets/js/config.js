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
  supabaseUrl: 'https://oxorbhgiwcrllquseltm.supabase.co',
  // The "anon public" key (eyJ...) or the newer "publishable" key (sb_publishable_...). Both are public.
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im94b3JiaGdpd2NybGxxdXNlbHRtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0MTAxMzQsImV4cCI6MjExMjk4NjEzNH0.55kqBzLibG53Y43tfWwzIPBEXfc2pjBrl1ssGNjHk1A',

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
