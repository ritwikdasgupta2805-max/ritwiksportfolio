// Supabase project for the Studio Manager.
// The URL and the publishable (anon) key are meant to be public: every table and file
// is locked to logged-in studio members by row-level security (see supabase/schema.sql).
export const CONFIG = {
  url: 'https://tsubzipfqfvuglduymqn.supabase.co',
  key: 'sb_publishable_ZvfCuEFvpzZ6zOembmOq1A_0JFdKX_V', // publishable key: safe to be public
};

// Local test server (studio/dev/devserver.mjs) – only on port 8787.
if (typeof location !== 'undefined' && location.port === '8787') {
  CONFIG.url = location.origin;
  CONFIG.key = 'local-dev';
}
