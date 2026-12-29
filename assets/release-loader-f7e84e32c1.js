/* Loads the private release only for accounts the server allows. Everyone else gets the current app. */
(async () => {
  const URL_ = 'https://dikthezsghsssnwtctem.supabase.co', KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRpa3RoZXpzZ2hzc3Nud3RjdGVtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkwOTgzNzUsImV4cCI6MjEwNDY3NDM3NX0.k_ZM3EB3GSXnQevQemvI4G_BRV3NgHtpWVjBAklXOLs', STORE = 'sb-dikthezsghsssnwtctem-auth-token';
  const token = () => { try { return JSON.parse(localStorage.getItem(STORE))?.access_token || null; } catch { return null; } };
  const person = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || null; } catch { return null; } };
  /* true or false is an answer from the server; null means no answer */
  const allowed = async (t) => {
    if (!t) return false;
    try {
      const r = await fetch(URL_ + '/rest/v1/rpc/cw_release', { method: 'POST', headers: { apikey: KEY, authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(6000) });
      if (!r.ok) return null;
      return (await r.json()) === true;
    } catch { return null; }
  };
  const reload = () => {
    let log = [];
    try { log = JSON.parse(sessionStorage.getItem('release-reloads')) || []; } catch { /* ignore */ }
    log = log.filter((n) => Date.now() - n < 60000);
    if (log.length >= 6) return false;
    try { sessionStorage.setItem('release-reloads', JSON.stringify([...log, Date.now()])); } catch { /* ignore */ }
    location.reload();
    return true;
  };
  let seen = token(), answer = await allowed(seen);
  for (let i = 0; i < 3 && token() !== seen; i++) { seen = token(); answer = await allowed(seen); }
  const next = answer === true && token() === seen;
  let owner = next ? person(seen) : null, asking = false, retryAt = answer === null ? Date.now() + 5000 : 0;
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = next ? '/assets/index-DgRqXEar.css' : '/assets/index-rrRpX5Pw.css';
  const js = document.createElement('script'); js.type = 'module'; js.src = next ? '/assets/index-BYns9sm0.js' : '/assets/index-6eff008be461d.js';
  document.head.append(css, js);
  let asked = seen;
  setInterval(async () => {
    const t = token();
    /* hide the private screens the moment a different account, or none, is signed in */
    if (next) document.documentElement.style.visibility = person(t) === owner ? '' : 'hidden';
    const retry = retryAt && Date.now() >= retryAt;
    if (asking || (t === asked && !retry)) return;
    asking = true;
    try {
      const a = await allowed(t);
      if (token() !== t) return; /* stale reply: the session changed while waiting */
      asked = t; retryAt = 0;
      if (a === null) {
        retryAt = Date.now() + 5000;
        if (next && person(t) !== owner) reload(); /* cannot confirm a new account: use the current app */
        return;
      }
      if (a !== next) reload();
      else if (next) { owner = person(t); document.documentElement.style.visibility = ''; }
    } finally { asking = false; }
  }, 500);
})();
