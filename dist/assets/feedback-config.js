// The existing feedback API is used only on the published site.
// Local tests and preview use an independent loopback service, never a production fallback.
(() => {
  const at = window.location;
  const live = at?.origin === 'https://xiaolan-kong.github.io' &&
    at.pathname.startsWith('/probably-stolen-tools/');
  const local = at?.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(at.hostname);
  window.PS_FEEDBACK = {
    apiBase: live ? 'https://qeidtbijsdfbkcpwxmfa.supabase.co/functions/v1/feedback'
      : local ? at.origin + '/functions/v1/feedback' : '',
    local
  };
})();
