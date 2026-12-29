// ============================================================
// Адаптер Supabase: общая база данных вместо localStorage.
// Ключи заданы в index.html (window.SUPABASE_URL / SUPABASE_ANON_KEY).
// ============================================================
(function () {
  const URL = window.SUPABASE_URL || '';
  const KEY = window.SUPABASE_ANON_KEY || '';

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  // Сеть до Supabase нестабильна (обрывы, зависания). Работаем аккуратно:
  // ОДИН запрос за раз, последовательные повторы с паузами. Параллельные
  // «волны» запросов забивали соединения браузера, и запись не проходила.
  const queue = [];
  let busy = false;
  async function drain() {
    if (busy) return;
    busy = true;
    try {
      while (queue.length) {
        const item = queue.shift();
        try { item.resolve(await item.task()); } catch (e) { item.reject(e); }
      }
    } finally { busy = false; }
  }
  // urgent=true — задача встаёт в начало очереди (запись важнее чтения)
  function enqueue(task, urgent) {
    return new Promise((resolve, reject) => {
      const item = { task, resolve, reject };
      if (urgent) queue.unshift(item); else queue.push(item);
      drain();
    });
  }

  // Запрос с повторами: только последовательно, с нарастающей паузой.
  // ВАЖНО: тело ответа читаем ПОД ТЕМ ЖЕ таймаутом, что и запрос. Раньше
  // таймаут снимался сразу после получения заголовков, и res.json() мог
  // висеть вечно — из-за этого pushShared застревал (sharedSaving=true) и
  // синхронизация больше не запускалась.
  async function request(url, opts = {}, tries = 3, timeout = 8000) {
    let lastErr;
    for (let i = 0; i < tries; i++) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeout);
      try {
        const res = await fetch(url, { ...opts, signal: ctrl.signal, cache: 'no-store' });
        const text = await res.text();   // тело — под тем же таймаутом
        clearTimeout(t);
        if (res.status >= 500 || res.status === 429) { lastErr = new Error('HTTP ' + res.status); }
        else return { status: res.status, ok: res.ok, text };   // 4xx тоже не повторяем
      } catch (e) { lastErr = e; clearTimeout(t); }
      if (i < tries - 1) await sleep(400 * Math.pow(2, i));   // 400 → 800 → ...
    }
    throw lastErr || new Error('network error');
  }

  function cfg() {
    if (!URL || !KEY) return null;
    return { url: URL, key: KEY };
  }
  function enabled() { return !!cfg(); }

  // Для анонимного (publishable) ключа Supabase достаточно одного заголовка
  // apikey. Заголовок Authorization: Bearer в этой сети заставлял запросы
  // (особенно POST) висеть и обрываться, из-за чего ответы студентов не
  // доезжали: GET с Authorization шёл 25 с, POST — рвался, а без него тот же
  // POST проходил за ~5 с.
  const H = (c) => ({ apikey: c.key });

  async function readState() {
    const c = cfg();
    if (!c) return null;
    // Чтение полного состояния (~4–12 КБ). На медленной сети телефона один
    // запрос может висеть, поэтому читаем «наперегонки» (два одинаковых GET
    // с зазором 2 с, первый успешный побеждает) — как у групп.
    //
    // ВАЖНО: при обрыве сети race() выбрасывает исключение, и его НЕЛЬЗЯ
    // глотать и превращать в null. Приложение считает null признаком «база
    // пуста» и тогда записывает локальное состояние ПОВЕРХ базы — так можно
    // стереть чужие данные (это и происходило: база теряла преподавателя,
    // папки, логотип и ответы студентов). Поэтому здесь null возвращаем
    // ТОЛЬКО когда сервер честно ответил 200 с пустым списком строк.
    const url = c.url + '/rest/v1/app_state?key=eq.state&select=value';
    const opts = { headers: H(c) };
    const res = await race(url, [
      { url, opts, delay: 0 },
      { url, opts, delay: 2000 }
    ], 20000);
    if (!res.ok) throw new Error('Supabase read: ' + res.status);
    let rows = [];
    try { rows = JSON.parse(res.text || '[]'); } catch (e) {}
    if (!rows.length) return null;
    return rows[0].value;
  }

  async function writeState(value) {
    const c = cfg();
    if (!c) return null;
    // UPSERT: надёжно создаёт строку, если её ещё нет, и обновляет существующую.
    // (PATCH по несуществующей строке возвращает 204, но ничего не пишет!)
    // upsert идемпотентен → безопасно повторять при обрывах.
    // Запись идёт 7–45 с на медленной сети. Как и у групп (writeGroups), пишем
    // «наперегонки»: два одинаковых POST с зазором. Первый успешный побеждает;
    // оба идемпотентны (тот же value) — дубль безопасен. Раньше запись была
    // ОДНИМ запросом и на телефоне не проходила — из-за этого результаты,
    // сообщения и ответы студентов не доезжали до общей базы (а группы доезжали:
    // у них гонка уже была).
    const body = JSON.stringify({ key: 'state', value });
    const wurl = c.url + '/rest/v1/app_state?on_conflict=key';
    const opts = {
      method: 'POST',
      headers: { ...H(c), 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body,
      keepalive: false
    };
    try {
      const res = await race(wurl, [
        { url: wurl, opts, delay: 0 },
        { url: wurl, opts, delay: 3000 }
      ], 30000);
      if (!res.ok) throw new Error('Supabase write: ' + res.status);
      return true;
    } catch (e) {
      throw new Error('Supabase write: ' + ((e && e.message) || String(e)));
    }
  }

  // ---------- лёгкая синхронизация групп ----------
  // Группы лежат и в основном состоянии (key='state'), и в отдельной
  // МАЛЕНЬКОЙ строке (key='groups', ~150 байт). Телефону с нестабильной
  // связью проще прочитать/записать её, чем всё состояние (12 КБ).
  //
  // ВАЖНО: у лёгких запросов своя ОТДЕЛЬНАЯ очередь. Раньше они вставали в
  // общую очередь за записью всего состояния (readState + writeState могут
  // идти десятки секунд и повторяться) — и на телефоне нажатие «Добавить»/
  // «Удалить» ждало эту запись минуту, казалось, что кнопки не работают.
  // ВАЖНО (замеры на реальной сети): чтение занимает 0.5–21 с, а запись —
  // 20–45 с. Поэтому здесь большие таймауты и отдельные цепочки для чтения
  // и записи: долгая запись не должна блокировать опрос изменений.
  let readChain = Promise.resolve();
  let writeChain = Promise.resolve();
  function light(task, kind) {
    const prev = kind === 'w' ? writeChain : readChain;
    const p = prev.then(task, task);
    const next = p.then(() => {}, () => {});
    if (kind === 'w') writeChain = next; else readChain = next;
    return p;
  }
  // ---------- «наперегонки» (на медленной мобильной сети) ----------
  // На телефоне один запрос до Supabase может висеть и не уложиться в таймаут.
  // Запускаем несколько вариантов запроса с небольшим сдвигом и берём первый
  // успешный ответ. Вариант с apikey в адресе — «простой» CORS-запрос, без
  // предварительного preflight-запроса (на телефоне это заметная экономия).
  async function race(url, variants, timeout) {
    // variants: [{ url, opts, delay }]
    const ctrls = [];
    let lastErr = null;
    return await new Promise((resolve, reject) => {
      let pending = variants.length, settled = false;
      const finish = () => { if (--pending === 0 && !settled) { settled = true; reject(lastErr || new Error('network error')); } };
      variants.forEach((v) => {
        setTimeout(() => {
          if (settled) { finish(); return; }
          const ctrl = new AbortController();
          ctrls.push(ctrl);
          const t = setTimeout(() => ctrl.abort(), timeout);
          fetch(v.url, { ...(v.opts || {}), signal: ctrl.signal, cache: 'no-store' })
            .then((res) => res.text().then((text) => ({ status: res.status, ok: res.ok, text })))
            .then((r) => {
              clearTimeout(t);
              if (r.ok) { if (!settled) { settled = true; ctrls.forEach((c) => { try { c.abort(); } catch (e) {} }); resolve(r); } }
              else { lastErr = new Error('HTTP ' + r.status); finish(); }
            })
            .catch((e) => { clearTimeout(t); lastErr = e; finish(); });
        }, v.delay || 0);
      });
    });
  }

  // Диагностика последнего чтения групп (что и почему не пришло) — показывается
  // пользователю на экране входа, чтобы понять причину (сеть/ошибка сервера).
  let gDiag = { at: 0, ok: null, err: '', ms: 0 };
  // «Автомат» для Supabase: если база несколько раз подряд не ответила, на
  // время (SKIP_MS) НЕ тратим 5-сек таймаут каждые 3 с опроса — читаем сразу
  // резервный канал. Периодически пробуем базу снова.
  let sbSkipUntil = 0;
  let sbFailCount = 0;
  const SB_SKIP_MS = 60000;
  function humanErr(e) {
    const n = String((e && (e.name || e.message)) || e || '');
    if (n === 'AbortError' || /abort/i.test(n)) return 'таймаут (сеть не отвечает)';
    if (!n) return 'ошибка сети';
    return n;
  }
  // Запасной канал: groups.json в этом же репозитории. Телефоны, чья сеть не
  // пропускает прямой доступ к Supabase, читают список групп отсюда.
  //
  // Проблема свежести: raw.githubusercontent.com и GitHub Pages кэшируются CDN
  // (до 5–10 минут), и query-параметр их кэш НЕ сбрасывает надёжно. Единственный
  // гарантированно свежий канал — Contents API GitHub (api.github.com, читает
  // файл прямо из git), но у него лимит 60 запросов/час на IP анонимно.
  // Поэтому: основной опрос идёт по raw (дешёвый, без лимита), а раз в 60 с —
  // «контрольный» запрос к api.github.com; берём тот список, у которого новее
  // метка at. Так новая группа видна телефону за секунды (raw обычно свеж после
  // push), а если CDN задержал кэш — подстраховывает api.github.com.
  const GROUPS_RAW = 'https://raw.githubusercontent.com/moisei191/svarka-stotis/main/groups.json';
  const GROUPS_API = 'https://api.github.com/repos/moisei191/svarka-stotis/contents/groups.json';
  let lastApiCheck = 0;   // время последнего обращения к api.github.com (мс)
  const API_CHECK_MS = 60000;  // 1 раз/мин на устройство: всегда свежий список в пределах минуты, при этом не исчерпываем лимит GitHub-API (60/час).

  // Резервный канал данных студентов: students.json в том же репозитории.
  // Supabase на некоторых устройствах/сетях нестабилен, а GitHub (raw) доступен
  // почти всегда — именно он и делает список групп надёжным. Данным студентов
  // даём такой же запасной путь, чтобы ответы доходили до преподавателя даже
  // когда Supabase рвётся.
  const STUDENTS_RAW = 'https://raw.githubusercontent.com/moisei191/svarka-stotis/main/students.json';
  const STUDENTS_API = 'https://api.github.com/repos/moisei191/svarka-stotis/contents/students.json';
  let lastStudentsApiCheck = 0;

  async function fetchGroupsJson(url, timeoutMs, rawMedia) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      const headers = {};
      // Contents API без спец-заголовка отдаёт JSON-обёртку с base64.
      // С Accept raw-media он возвращает само содержимое файла.
      if (rawMedia) headers['Accept'] = 'application/vnd.github.raw+json';
      const res = await fetch(url + (url.includes('?') ? '&' : '?') + '_=' + Date.now(), { signal: ctrl.signal, cache: 'no-store', mode: 'cors', headers });
      const txt = await res.text();
      clearTimeout(t);
      if (!res.ok) return null;
      const v = JSON.parse(txt);
      if (!v || !Array.isArray(v.groups)) return null;
      return { groups: v.groups.map(x => String(x || '').trim()).filter(Boolean), at: Number(v.at || 0) };
    } catch (e) { return null; }
  }

  async function readGroupsJson() {
    // Два запроса параллельно: raw (всегда) и api.github.com (раз в 60 с).
    const jobs = [fetchGroupsJson(GROUPS_RAW, 12000)];
    let apiGet = null;
    if (Date.now() - lastApiCheck >= API_CHECK_MS) {
      lastApiCheck = Date.now();
      apiGet = fetchGroupsJson(GROUPS_API, 12000, true);
      jobs.push(apiGet);
    }
    const results = await Promise.all(jobs);
    const raw = results[0];
    const api = apiGet ? results[1] : null;
    // Берём свежий по метке at; если api доступен — он источник истины.
    if (api && (!raw || api.at >= raw.at)) return api;
    if (raw) return raw;
    if (api) return api;
    // Крайний случай: raw недоступен — пробуем тот же файл на Pages.
    return await fetchGroupsJson('./groups.json', 10000);
  }

  // ---------- резервный канал данных студентов (students.json) ----------
  function parseStudentsJson(v) {
    if (!v || typeof v !== 'object') return null;
    const out = {};
    for (const f of ['users', 'results', 'examAttempts', 'examIssued', 'feedback', 'daily', 'dictMarks', 'prizes']) {
      out[f] = v[f] !== undefined ? v[f] : (f === 'daily' ? {} : []);
    }
    out.at = Number(v.at || 0);
    return out;
  }
  async function fetchStudentsJson(url, timeoutMs, rawMedia) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      const headers = {};
      if (rawMedia) headers['Accept'] = 'application/vnd.github.raw+json';
      const res = await fetch(url + (url.includes('?') ? '&' : '?') + '_=' + Date.now(), { signal: ctrl.signal, cache: 'no-store', mode: 'cors', headers });
      const txt = await res.text();
      clearTimeout(t);
      if (!res.ok) return null;
      return parseStudentsJson(JSON.parse(txt));
    } catch (e) { return null; }
  }
  async function readStudentsJson() {
    // raw всегда, api.github.com раз в 60 с (для свежести мимо CDN-кэша).
    const jobs = [fetchStudentsJson(STUDENTS_RAW, 12000)];
    let apiGet = null;
    if (Date.now() - lastStudentsApiCheck >= API_CHECK_MS) {
      lastStudentsApiCheck = Date.now();
      apiGet = fetchStudentsJson(STUDENTS_API, 12000, true);
      jobs.push(apiGet);
    }
    const results = await Promise.all(jobs);
    const raw = results[0];
    const api = apiGet ? results[1] : null;
    if (api && (!raw || api.at >= raw.at)) return api;
    if (raw) return raw;
    if (api) return api;
    return await fetchStudentsJson('./students.json', 10000);
  }

  // Принудительно свежее чтение резервного канала: сбрасываем троттлинг и
  // спрашиваем api.github.com напрямую (читает из git, без CDN-кэша). Для
  // кнопки «Обновить» и при входе в приложение.
  async function readGroupsJsonFresh() {
    lastApiCheck = 0;
    return readGroupsJson();
  }

  async function readGroups() {
    const c = cfg();
    const t0 = Date.now();
    // Supabase — источник истины. Сначала пробуем его с КОРОТКИМ таймаутом
    // (когда база доступна, она отвечает за ~0,3 с). Не ставим в очередь
    // light(): на телефоне прямые чтения Supabase виснут, и в очереди они
    // копились бы, забивая соединения. Если база не отвечает быстро — читаем
    // резерв. Если база не отвечает несколько раз подряд — на время (60 с)
    // вообще её не дёргаем, чтобы не тратить таймаут на каждый опрос.
    if (c && Date.now() >= sbSkipUntil) {
      try {
        const base = c.url + '/rest/v1/app_state?key=eq.groups&select=value';
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 3000);
        const res = await fetch(base, { headers: H(c), signal: ctrl.signal, cache: 'no-store' });
        const text = await res.text();
        clearTimeout(t);
        if (res.ok) {
          let rows = [];
          try { rows = JSON.parse(text || '[]'); } catch (e) {}
          const v = rows[0] && rows[0].value;
          if (v && Array.isArray(v.groups)) {
            sbFailCount = 0;
            gDiag = { at: Date.now(), ok: true, src: 'supabase', err: '', ms: Date.now() - t0 };
            return { groups: v.groups.map(x => String(x || '').trim()).filter(Boolean), at: Number(v.at || 0), src: 'supabase' };
          }
        }
        sbFailCount++;
        if (sbFailCount >= 3) { sbSkipUntil = Date.now() + SB_SKIP_MS; sbFailCount = 0; }
      } catch (e) {
        sbFailCount++;
        if (sbFailCount >= 3) { sbSkipUntil = Date.now() + SB_SKIP_MS; sbFailCount = 0; }
      }
    }
    // Резервный канал groups.json (raw + контрольный api.github.com).
    const fb = await readGroupsJson();
    if (fb) {
      gDiag = { at: Date.now(), ok: true, src: 'site', err: '', ms: Date.now() - t0 };
      return { groups: fb.groups, at: fb.at, src: 'site' };
    }
    gDiag = { at: Date.now(), ok: false, err: 'база и резерв не ответили', ms: Date.now() - t0 };
    return null;
  }
  function groupsDiag() { return gDiag; }
  async function writeGroups(groups, at) {
    const c = cfg();
    if (!c) return false;
    try {
      const wurl = c.url + '/rest/v1/app_state?on_conflict=key';
      const body = JSON.stringify({ key: 'groups', value: { groups: groups || [], at: Number(at) || Date.now() } });
      const opts = {
        method: 'POST',
        headers: { ...H(c), 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body,
        keepalive: false
      };
      // Запись идёт 20–45 с на медленной сети. Пишем «наперегонки»: второй
      // запрос уходит через 3 с, если первый ещё не ответил. Оба идемпотентны
      // (upsert с одной и той же меткой) — дубль безопасен.
      const res = await light(() => race(wurl, [
        { url: wurl, opts, delay: 0 },
        { url: wurl, opts, delay: 3000 }
      ], 30000), 'w');
      return !!res.ok;
    } catch (e) { return false; }
  }

  // ---------- лёгкая синхронизация данных студентов (шардинг) ----------
  // Каждый студент пишет СВОИ данные в отдельную строку ключа stu:<userId>.
  // Раньше все писали ОДНУ общую строку key='students' целиком: два студента,
  // ответившие одновременно, «кто последний — тот прав» затирал чужой ответ.
  // Теперь слоты не пересекаются, и гонка исчезает физически. Общая строка
  // key='students' хранит только СПИСОК (users) — регистр преподавателя и
  // студентов, нужный для входа и списка «Анализ студентов».
  const LIGHT_FIELDS = ['results', 'examAttempts', 'examIssued', 'feedback', 'daily', 'dictMarks', 'prizes'];

  function emptyStudents() {
    return { users: [], results: [], examAttempts: [], examIssued: [], feedback: [], daily: {}, dictMarks: [], prizes: [] };
  }
  function dedupArr(arr) {
    const key = (x) => (x && x.id !== undefined) ? 'id:' + x.id : JSON.stringify(x);
    const seen = new Set(); const out = [];
    for (const x of arr) { const k = key(x); if (seen.has(k)) continue; seen.add(k); out.push(x); }
    return out;
  }
  // legacy — строка key='students' (может хранить И users, И старые light-поля,
  // которые писали старые версии до шардинга). slotRows — слоты stu:<userId>.
  // Объединяем и дедуплицируем, чтобы совместимость не теряла ни старые, ни
  // новые данные и не давала дублей при переходе версий.
  function assembleStudents(legacy, slotRows) {
    legacy = legacy || {};
    const usersById = new Map();
    for (const u of (Array.isArray(legacy.users) ? legacy.users : [])) {
      if (u && u.id !== undefined) usersById.set(String(u.id), u);
    }
    const agg = { users: [], results: [], examAttempts: [], examIssued: [], feedback: [], daily: {}, dictMarks: [], prizes: [] };
    // Старые light-поля прямо в строке students (клиенты до v42) — обратная
    // совместимость, чтобы не терять их на переходе версии.
    for (const f of LIGHT_FIELDS) {
      if (f === 'daily') { if (legacy.daily && typeof legacy.daily === 'object') Object.assign(agg.daily, legacy.daily); }
      else if (Array.isArray(legacy[f])) agg[f] = agg[f].concat(legacy[f]);
    }
    // Слоты — ИСТОЧНИК ИСТИНЫ по студенту: данные И его существование. Если
    // слот есть, а студента нет в реестре (например, реестр перезаписала старая
    // версия) — восстанавливаем студента из его данных (имя/группа есть в его
    // записях). Иначе данные студента были бы СКРЫТЫ, хотя он реально ответил.
    for (const r of slotRows) {
      const uid = String((r && r.key) || '').replace(/^stu:/, '');
      if (!uid) continue;
      const v = r && r.value ? r.value : {};
      for (const f of LIGHT_FIELDS) {
        if (f === 'daily') { if (v.daily && typeof v.daily === 'object') Object.assign(agg.daily, v.daily); }
        else if (Array.isArray(v[f])) agg[f] = agg[f].concat(v[f]);
      }
      // Профиль из слота — первоисточник имени/группы. Если его нет (слот от
      // старой версии), восстанавливаем из первой записи с данными.
      if (v.profile && v.profile.name) {
        const p = v.profile;
        usersById.set(uid, { id: uid, name: p.name, role: 'student', group: p.group || '' });
      } else if (!usersById.has(uid)) {
        let name = 'Студент', group = '';
        const probe = (v.feedback || [])[0] || (v.results || [])[0] || (v.examAttempts || [])[0] || (v.examIssued || [])[0] || (v.dictMarks || [])[0] || (v.prizes || [])[0];
        if (probe) { if (probe.studentName) name = probe.studentName; if (probe.group) group = probe.group; }
        usersById.set(uid, { id: uid, name, role: 'student', group });
      }
    }
    agg.users = [...usersById.values()];
    for (const f of LIGHT_FIELDS) if (f !== 'daily') agg[f] = dedupArr(agg[f]);
    return agg;
  }
  async function readStudents() {
    const c = cfg();
    if (!c) throw new Error('Supabase not configured');
    const base = c.url + '/rest/v1/app_state';
    // Список (реестр + возможные старые light-поля) и все слоты — параллельно.
    // При обрыве сети request() бросает; НЕ глушим — иначе запись могла бы
    // пойти по «пустой» базе и стереть чужие данные.
    const [rowRes, slotsRes] = await Promise.all([
      request(base + '?key=eq.students&select=value', { headers: H(c) }, 2, 15000),
      request(base + '?key=like.stu:*&select=key,value', { headers: H(c) }, 2, 15000)
    ]);
    if (!rowRes.ok) throw new Error('Supabase read roster: ' + rowRes.status);
    if (!slotsRes.ok) throw new Error('Supabase read slots: ' + slotsRes.status);
    let legacy = {};
    try { const rows = JSON.parse(rowRes.text || '[]'); legacy = (rows[0] && rows[0].value) || {}; } catch (e) {}
    let slotRows = [];
    try { slotRows = JSON.parse(slotsRes.text || '[]'); } catch (e) {}
    return assembleStudents(legacy, slotRows);
  }
  // Чтение данных студентов для ПОКАЗА (опрос): сначала ПРОБУЕМ Supabase
  // коротко. Если не успел — читаем резерв students.json с GitHub (телефону
  // нужен запасной путь). Запись идёт строго через Supabase и не зависит
  // от этого чтения, так что устаревший резерв ничего не стирает.
  async function readStudentsAny() {
    const c = cfg();
    if (c) {
      const base = c.url + '/rest/v1/app_state';
      try {
        // Телефону преподавателя нужно ЧИТАТЬ свежие данные. Раньше таймаут был
        // 4 с и 1 попытка — на слабой сети телефон не успевал и падал в резерв
        // students.json (а мост, публикующий этот резерв, мог быть не запущен,
        // из-за чего телефон видел пустоту). Теперь даём 10 с и 2 попытки: на
        // v40+ телефон достаёт Supabase за ~0,4 с, так что этого хватит почти
        // всегда, и телефон читает саму базу, а не устаревший резерв.
        const [rowRes, slotsRes] = await Promise.all([
          request(base + '?key=eq.students&select=value', { headers: H(c) }, 2, 10000),
          request(base + '?key=like.stu:*&select=key,value', { headers: H(c) }, 2, 10000)
        ]);
        if (rowRes.ok && slotsRes.ok) {
          let legacy = {};
          try { const rows = JSON.parse(rowRes.text || '[]'); legacy = (rows[0] && rows[0].value) || {}; } catch (e) {}
          let slotRows = [];
          try { slotRows = JSON.parse(slotsRes.text || '[]'); } catch (e) {}
          return assembleStudents(legacy, slotRows);
        }
      } catch (e) { /* supabase не ответил быстро — идём в резерв */ }
    }
    return await readStudentsJson();
  }
  // Запись списка (регистр преподавателя и студентов) в общую строку students.
  async function writeRoster(users) {
    const c = cfg();
    if (!c) return false;
    try {
      const wurl = c.url + '/rest/v1/app_state?on_conflict=key';
      // ВАЖНО: НЕ пишем только { users }. Upsert (resolution=merge-duplicates)
      // ЗАМЕНЯЕТ значение строки целиком, а не сливает ключи — если записать
      // { users }, то старые ответы (feedback/results), которые ещё пишут в эту
      // строку СТАРЫЕ версии приложения (до шардинга), будут стёрты. Поэтому:
      // читаем текущую строку, меняем в ней только users, остальное сохраняем.
      let current = {};
      try {
        const rr = await request(c.url + '/rest/v1/app_state?key=eq.students&select=value', { headers: H(c) }, 1, 6000);
        if (rr.ok) { const rows = JSON.parse(rr.text || '[]'); current = (rows[0] && rows[0].value) || {}; }
      } catch (e) {}
      const value = { ...current, users: users || [] };
      const body = JSON.stringify({ key: 'students', value });
      const opts = {
        method: 'POST',
        headers: { ...H(c), 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body,
        keepalive: false
      };
      const res = await request(wurl, opts, 2, 20000);
      return !!res.ok;
    } catch (e) { return false; }
  }
  // Запись слота одного студента. Каждый слот независим — параллельные ответы
  // разных студентов не конфликтуют. Слот САМОДОСТАТОЧЕН: помимо данных он хранит
  // profile { id, name, group, role } — имя/группа берутся отсюда, а не из общего
  // реестра, поэтому студента нельзя потерять, даже если реестр перезаписали.
  async function writeStudentSlot(userId, slice) {
    const c = cfg();
    if (!c) return false;
    try {
      const wurl = c.url + '/rest/v1/app_state?on_conflict=key';
      const value = { results: [], examAttempts: [], examIssued: [], feedback: [], daily: {}, dictMarks: [], prizes: [] };
      for (const f of LIGHT_FIELDS) {
        if (slice && slice[f] !== undefined) value[f] = slice[f];
      }
      if (slice && slice.profile) value.profile = slice.profile;
      const body = JSON.stringify({ key: 'stu:' + userId, value });
      const opts = {
        method: 'POST',
        headers: { ...H(c), 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body,
        keepalive: false
      };
      const res = await request(wurl, opts, 2, 20000);
      return !!res.ok;
    } catch (e) { return false; }
  }
  // Удалить слот студента (при удалении студента преподавателем) — иначе его
  // старая строка «воскресла» бы при следующем чтении агрегата.
  async function deleteStudentSlot(userId) {
    const c = cfg();
    if (!c) return false;
    try {
      const res = await request(c.url + '/rest/v1/app_state?key=eq.stu:' + encodeURIComponent(userId), { headers: H(c), method: 'DELETE' }, 1, 12000);
      return !!res.ok;
    } catch (e) { return false; }
  }
  // СОВМЕСТИМОСТЬ со старыми app.js (до шардинга): они вызывали writeStudents(весь
  // агрегат) и ждали, что он запишет всё в строку students. Раскладываем агрегат
  // по слотам и реестру — старые клиенты прозрачно переходят на новую схему,
  // и их ответы доезжают без потери (и без гонки). Список users пишем в реестр
  // с сохранением старых полей (writeRoster уже читает текущую строку).
  async function writeStudents(value) {
    const c = cfg();
    if (!c) return false;
    try {
      value = value || {};
      const users = Array.isArray(value.users) ? value.users : [];
      const slots = {};
      const slot = (uid) => (slots[uid] || (slots[uid] = { results: [], examAttempts: [], examIssued: [], feedback: [], daily: {}, dictMarks: [], prizes: [] }));
      for (const f of LIGHT_FIELDS) {
        if (f === 'daily') {
          const d = value.daily || {};
          for (const uid of Object.keys(d)) slot(uid).daily[uid] = d[uid];
        } else if (Array.isArray(value[f])) {
          for (const rec of value[f]) { if (rec && rec.userId) slot(rec.userId)[f].push(rec); }
        }
      }
      // реестр (сохраняет legacy-поля в строке students)
      await writeRoster(users);
      // слоты
      let ok = true;
      for (const uid of Object.keys(slots)) ok = (await writeStudentSlot(uid, slots[uid])) && ok;
      return ok;
    } catch (e) { return false; }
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
  // Список групп — отдельный «мировой» список, который ведёт преподаватель.
  // У него своя метка времени groupsAt: побеждает та версия, которую меняли
  // позже. Так и добавление, и УДАЛЕНИЕ групп гарантированно доходят до всех
  // устройств (обычное слияние массивов «воскрешало» удалённые группы).
  function pickGroups(local, remote) {
    const la = Number((local && local.groupsAt) || 0);
    const ra = Number((remote && remote.groupsAt) || 0);
    const lGroups = (local && Array.isArray(local.groups)) ? local.groups : [];
    const rGroups = (remote && Array.isArray(remote.groups)) ? remote.groups : [];
    if (la > ra) return { groups: lGroups.slice(), groupsAt: la };
    if (ra > la) return { groups: rGroups.slice(), groupsAt: ra };
    // Метки равны (или обе отсутствуют — старые данные): берём версию из
    // общей базы; если её нет — локальную.
    if ((remote && Array.isArray(remote.groups))) return { groups: rGroups.slice(), groupsAt: ra };
    return { groups: lGroups.slice(), groupsAt: la };
  }

  function mergeStates(base, local, remote) {
    if (!remote) return local;
    const gp = pickGroups(local, remote);
    // Нет базы сравнения (первое подключение устройства или сбой сети).
    // ВАЖНО: настройки (логотип, баннер, название, тема…) — МИРОВЫЕ,
    // их ведёт преподаватель, и они должны приходить из общей базы.
    // Иначе устройство со старым кэшем навсегда застрянет со старой картинкой
    // и затрёт новую обратно в базу.
    if (!base) {
      const out = {};
      const keys = new Set([...Object.keys(local || {}), ...Object.keys(remote || {})]);
      for (const k of keys) {
        if (k === 'session' || k === 'groups' || k === 'groupsAt') continue;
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
      out.groups = gp.groups;
      out.groupsAt = gp.groupsAt;
      return out;
    }
    const out = {};
    const keys = new Set([...Object.keys(base || {}), ...Object.keys(local || {}), ...Object.keys(remote || {})]);
    for (const k of keys) {
      if (k === 'session' || k === 'groups' || k === 'groupsAt') continue; // сессия — локальная; группы — по метке времени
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
    out.groups = gp.groups;
    out.groupsAt = gp.groupsAt;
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
    const res = await enqueue(() => request(c.url + '/rest/v1/exam_answers?select=*&order=created_at.desc', { headers: H(c) }, 3));
    if (!res.ok) return [];
    try { return JSON.parse(res.text || '[]'); } catch (e) { return []; }
  }
  async function insertAnswer(a) {
    const c = cfg();
    if (!c) return null;
    const res = await enqueue(() => request(c.url + '/rest/v1/exam_answers', {
      method: 'POST',
      headers: { ...H(c), 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(a)
    }, 3, 25000), true);
    if (!res.ok) throw new Error('Supabase answer insert: ' + res.status);
    try { return JSON.parse(res.text || '[]'); } catch (e) { return []; }
  }

  // Диагностика сетевого слоя (для отладки синхронизации)
  function debug() { return { busy, queue: queue.length }; }

  window.SupabaseAdapter = { enabled, readState, writeState, readStudents, readStudentsAny, writeStudents, writeRoster, writeStudentSlot, deleteStudentSlot, readGroups, readGroupsJsonFresh, writeGroups, groupsDiag, mergeWrite, mergeStates, listAnswers, insertAnswer, debug };
})();
