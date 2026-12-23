// ============================================================
// Адаптер Supabase: общая база данных вместо localStorage.
// Ключи заданы в index.html (window.SUPABASE_URL / SUPABASE_ANON_KEY).
// ============================================================
(function () {
  const URL = window.SUPABASE_URL || '';
  const KEY = window.SUPABASE_ANON_KEY || '';

  // fetch с таймаутом, чтобы сеть/база не «вешали» интерфейс навсегда
  function fetchT(url, opts = {}, timeout = 4000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    return fetch(url, { ...opts, signal: ctrl.signal }).finally(() => clearTimeout(t));
  }

  // Повтор при сетевых сбоях (соединение периодически обрывается)
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
  async function fetchRetry(url, opts = {}, tries = 4) {
    let lastErr;
    for (let i = 0; i < tries; i++) {
      try {
        const res = await fetchT(url, opts, 6000);
        if (res.status >= 500 && i < tries - 1) { lastErr = new Error('HTTP ' + res.status); await sleep(200 * (i + 1)); continue; }
        return res;
      } catch (e) {
        lastErr = e;
        if (i < tries - 1) await sleep(200 * (i + 1));
      }
    }
    throw lastErr;
  }

  // «Хеджированный» запрос: сеть до Supabase нестабильна — запросы то мгновенные,
  // то повисают. Запускаем несколько параллельных попыток и берём первый успех.
  async function fetchRace(url, opts = {}) {
    const attempt = () => fetchT(url, opts, 5000).then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res;
    });
    return new Promise((resolve, reject) => {
      let settled = false;
      const tryOnce = () => {
        if (settled) return;
        attempt().then((res) => { if (!settled) { settled = true; resolve(res); } })
          .catch(() => { if (!settled) setTimeout(tryOnce, 500); });
      };
      // 4 параллельных "волны", каждая повторяет попытку до успеха
      tryOnce();
      setTimeout(tryOnce, 400);
      setTimeout(tryOnce, 900);
      setTimeout(tryOnce, 1500);
      // предохранитель от бесконечного ожидания
      setTimeout(() => { if (!settled) { settled = true; reject(new Error('timeout')); } }, 30000);
    });
  }

  function cfg() {
    if (!URL || !KEY) return null;
    return { url: URL, key: KEY };
  }
  function enabled() { return !!cfg(); }

  const H = (c) => ({ apikey: c.key, Authorization: 'Bearer ' + c.key });

  async function readState() {
    const c = cfg();
    if (!c) return null;
    const res = await fetchRace(c.url + '/rest/v1/app_state?key=eq.state&select=value', { headers: H(c) });
    const rows = await res.json();
    if (!rows.length) return null;
    return rows[0].value;
  }

  async function writeState(value) {
    const c = cfg();
    if (!c) return null;
    // UPSERT: надёжно создаёт строку, если её ещё нет, и обновляет существующую.
    // (PATCH по несуществующей строке возвращает 204, но ничего не пишет!)
    // upsert идемпотентен, поэтому используем параллельные попытки с повторами:
    // сеть до Supabase периодически обрывает соединение, а одиночная запись
    // из-за этого терялась (группы/настройки не доходили до других устройств).
    await fetchRace(c.url + '/rest/v1/app_state?on_conflict=key', {
      method: 'POST',
      headers: { ...H(c), 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ key: 'state', value }),
      keepalive: false
    });
    return true;
  }

  // ---------- умное слияние состояний ----------
  // base   — состояние, каким мы его последний раз видели в общей базе
  // local  — наши текущие данные
  // remote — свежие данные из общей базы
  function itemKey(x) {
    return (x && typeof x === 'object' && x.id !== undefined) ? String(x.id) : JSON.stringify(x);
  }
  function mergeArray(baseArr, localArr, remoteArr) {
    baseArr = baseArr || []; localArr = localArr || []; remoteArr = remoteArr || [];
    const baseMap = new Map(baseArr.map(x => [itemKey(x), x]));
    const localMap = new Map(localArr.map(x => [itemKey(x), x]));
    const out = new Map(remoteArr.map(x => [itemKey(x), x]));
    // удаления, сделанные локально
    for (const k of baseMap.keys()) if (!localMap.has(k)) out.delete(k);
    // добавления и изменения, сделанные локально
    for (const [k, v] of localMap) {
      if (!baseMap.has(k) || JSON.stringify(baseMap.get(k)) !== JSON.stringify(v)) out.set(k, v);
    }
    return [...out.values()];
  }
  function isEmpty(v) { return v === undefined || v === null || v === ''; }
  function mergeObject(baseObj, localObj, remoteObj) {
    baseObj = baseObj || {}; localObj = localObj || {}; remoteObj = remoteObj || {};
    const out = { ...remoteObj };
    for (const k of Object.keys(baseObj)) if (!(k in localObj)) delete out[k];
    for (const k of Object.keys(localObj)) {
      const known = (k in baseObj);
      if (!known || JSON.stringify(baseObj[k]) !== JSON.stringify(localObj[k])) {
        // Ключа не было в базе сравнения — это НЕ наше осознанное изменение.
        // Пустое локальное значение не должно затирать непустое из общей базы
        // (иначе устройство со старым кэшем сотрёт чужой логотип/баннер).
        if (!known && isEmpty(localObj[k]) && !isEmpty(remoteObj[k])) continue;
        out[k] = localObj[k];
      }
    }
    return out;
  }
  function mergeStates(base, local, remote) {
    if (!remote) return local;
    // Нет базы сравнения (первое подключение устройства или сбой сети).
    // ВАЖНО: настройки (логотип, баннер, название, тема…) — МИРОВЫЕ,
    // их ведёт преподаватель, и они должны приходить из общей базы.
    // Иначе устройство со старым кэшем навсегда застрянет со старой картинкой
    // и затрёт новую обратно в базу.
    if (!base) {
      const out = {};
      const keys = new Set([...Object.keys(local || {}), ...Object.keys(remote || {})]);
      for (const k of keys) {
        if (k === 'session') continue;
        const l = local ? local[k] : undefined;
        const r = remote ? remote[k] : undefined;
        if (Array.isArray(l) || Array.isArray(r)) {
          out[k] = mergeArray([], Array.isArray(l) ? l : [], Array.isArray(r) ? r : []);
        } else if (k === 'settings') {
          // настройки: общая база — источник истины
          out[k] = { ...(l || {}), ...(r || {}) };
        } else if (l && typeof l === 'object') {
          out[k] = mergeObject({}, l, r || {});
        } else {
          out[k] = (l !== undefined && l !== null && l !== '') ? l : r;
        }
      }
      return out;
    }
    const out = {};
    const keys = new Set([...Object.keys(base || {}), ...Object.keys(local || {}), ...Object.keys(remote || {})]);
    for (const k of keys) {
      if (k === 'session') continue; // сессия — только локальная
      const b = base[k], l = local[k], r = remote[k];
      if (Array.isArray(l) || Array.isArray(b) || Array.isArray(r)) {
        out[k] = mergeArray(Array.isArray(b) ? b : [], Array.isArray(l) ? l : [], Array.isArray(r) ? r : []);
      } else if (l && typeof l === 'object') {
        out[k] = mergeObject(b || {}, l, r || {});
      } else if (b === undefined || JSON.stringify(b) !== JSON.stringify(l)) {
        out[k] = l;                       // локальное изменение
      } else {
        out[k] = (r !== undefined ? r : l); // чужие изменения
      }
    }
    return out;
  }

  // Простое «умное» слияние: сохраняем свежие данные других устройств,
  // а свои (локальные) изменения/удаления — тоже применяем.
  // merged(remote, local) возвращает итоговое состояние.
  async function mergeWrite(local, mergedFn) {
    const c = cfg();
    if (!c) return null;
    try {
      const remote = await readState();
      const result = remote ? mergedFn(remote, local) : local;
      await writeState(result);
      return result;
    } catch (e) {
      await writeState(local);
      return local;
    }
  }

  async function listAnswers() {
    const c = cfg();
    if (!c) return [];
    const res = await fetchT(c.url + '/rest/v1/exam_answers?select=*&order=created_at.desc', { headers: H(c) });
    if (!res.ok) return [];
    return await res.json();
  }
  async function insertAnswer(a) {
    const c = cfg();
    if (!c) return null;
    const res = await fetchT(c.url + '/rest/v1/exam_answers', {
      method: 'POST',
      headers: { ...H(c), 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(a)
    });
    if (!res.ok) throw new Error('Supabase answer insert: ' + res.status);
    return await res.json();
  }

  window.SupabaseAdapter = { enabled, readState, writeState, mergeWrite, mergeStates, listAnswers, insertAnswer };
})();
