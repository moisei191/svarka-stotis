// ============================================================
// Адаптер Supabase: общая база данных вместо localStorage.
// Подставь ключи в переменные окружения Vercel:
//   SUPABASE_URL, SUPABASE_ANON_KEY
// или временно ниже (для теста), см. TODO.
// ============================================================
(function () {
  const URL = window.SUPABASE_URL || '';
  const KEY = window.SUPABASE_ANON_KEY || '';

  // fetch с таймаутом, чтобы сеть/база не «вешали» интерфейс навсегда
  function fetchT(url, opts = {}) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    return fetch(url, { ...opts, signal: ctrl.signal }).finally(() => clearTimeout(t));
  }

  function cfg() {
    if (!URL || !KEY) return null;
    return { url: URL, key: KEY };
  }
  function enabled() { return !!cfg(); }

  async function readState() {
    const c = cfg();
    if (!c) return null;
    const res = await fetchT(c.url + '/rest/v1/app_state?key=eq.state&select=value', {
      headers: { apikey: c.key, Authorization: 'Bearer ' + c.key }
    });
    if (!res.ok) throw new Error('Supabase read: ' + res.status);
    const rows = await res.json();
    if (!rows.length) return null;
    return rows[0].value;
  }

  async function writeState(value) {
    const c = cfg();
    if (!c) return null;
    const res = await fetchT(c.url + '/rest/v1/app_state?key=eq.state', {
      method: 'PATCH',
      headers: {
        apikey: c.key,
        Authorization: 'Bearer ' + c.key,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ value })
    });
    if (res.status === 204) return true;

    const ins = await fetchT(c.url + '/rest/v1/app_state', {
      method: 'POST',
      headers: {
        apikey: c.key,
        Authorization: 'Bearer ' + c.key,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ key: 'state', value })
    });
    if (!ins.ok && ins.status !== 409) throw new Error('Supabase write: ' + ins.status);
    return true;
  }

  async function listAnswers() {
    const c = cfg();
    if (!c) return [];
    const res = await fetchT(c.url + '/rest/v1/exam_answers?select=*&order=created_at.desc', {
      headers: { apikey: c.key, Authorization: 'Bearer ' + c.key }
    });
    if (!res.ok) return [];
    return await res.json();
  }
  async function insertAnswer(a) {
    const c = cfg();
    if (!c) return null;
    const res = await fetchT(c.url + '/rest/v1/exam_answers', {
      method: 'POST',
      headers: {
        apikey: c.key,
        Authorization: 'Bearer ' + c.key,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify(a)
    });
    if (!res.ok) throw new Error('Supabase answer insert: ' + res.status);
    return await res.json();
  }

  window.SupabaseAdapter = { enabled, readState, writeState, listAnswers, insertAnswer };
})();