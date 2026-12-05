// Supabase project for the Studio Manager.
// The URL and the publishable (anon) key are meant to be public: every table and file
// is locked to logged-in studio members by row-level security (see supabase/schema.sql).
export const CONFIG = {
  url: '',   // e.g. https://abcdefghijklmnop.supabase.co
  key: '',   // publishable key (sb_publishable_…) or legacy anon key
};

// Local test server (studio/dev/devserver.mjs) – only on port 8787.
if (typeof location !== 'undefined' && location.port === '8787') {
  CONFIG.url = location.origin;
  CONFIG.key = 'local-dev';
}
