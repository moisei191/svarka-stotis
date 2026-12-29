/* ============================================================
   Сварочные технологии — ГБПОУ «СТОТиС»
   Одностраничное PWA-приложение. Данные — в localStorage.
   ============================================================ */

'use strict';

const LS_KEY = 'stotis_app';
const LS_SESSION = 'stotis_session';

/* ---------- tiny helpers ---------- */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const escapeAttr = esc;
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const dayKey = () => new Date().toISOString().slice(0, 10);

function pick(arr, n) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}
function shuffle(arr) { return pick(arr, arr.length); }

/* ---------- state ---------- */
let state;

function seed() {
  const admin = { id: 'admin', name: 'Преподаватель', login: 'admin', pass: 'admin123', role: 'admin' };
  const fBasics = { id: 'f_basics', title: 'Основы сварочного дела', locked: false, parentId: null, order: 0 };
  const fSafety = { id: 'f_safety', title: 'Техника безопасности', locked: false, parentId: null, order: 1 };
  const fGost = { id: 'f_gost', title: 'ГОСТы и стандарты', locked: false, parentId: null, order: 2 };
  return {
    users: [admin],
    settings: {
      appName: 'Сварочные технологии',
      org: 'ГБПОУ «СТОТиС»',
      prizeTitle: 'Сертификат и освобождение от экзамена',
      dailyPoints: 10,
      perTaskPoints: 5,
      passRatio: 0.8,
      teacherEmail: 'moisei191@mail.ru',
      accent: 'orange',
      logo: null,
      icons: null,
      recoveryCode: 'welding2024',
      emailjsServiceId: '',
      emailjsTemplateId: '',
      emailjsPublicKey: '',
      bannerImage: null,
      bannerTitle: '',
      bannerSub: '',
      showMini: true,
      showAssistant: true,
      showProgress: true,
      showFeedback: true
    },
    folders: [fBasics, fSafety, fGost],
    materials: [
      { id: 'm1', folderId: 'f_basics', title: 'Виды дуговой сварки и полярность', content: WELDING_BASICS, locked: false },
      { id: 'm2', folderId: 'f_basics', title: 'Дефекты сварных швов', content: 'К основным дефектам сварного шва относятся поры, непровар, подрез, шлаковые включения и трещины. Поры — полости, заполненные газом. Непровар — местное несплавление основного металла с наплавленным. Подрез — углубление по краю шва, ослабляющее сечение. Шлаковые включения образуются при недостаточной очистке шва. Трещины — самый опасный вид дефектов.', locked: false },
      { id: 'm3', folderId: 'f_safety', title: 'Требования безопасности', content: SAFETY.join(' '), locked: false },
      { id: 'm4', folderId: 'f_gost', title: 'Основные ГОСТы сварки', content: 'ГОСТ 5264-80 устанавливает основные типы, конструктивные элементы и размеры сварных соединений при ручной дуговой сварке. ГОСТ 14771-76 определяет соединения при дуговой сварке в защитных газах. ГОСТ 2246-70 описывает сварочную проволоку. ГОСТ 9467-75 — классификация покрытых электродов для ручной дуговой сварки.', locked: false }
    ],
    results: [],
    prizes: [],
    daily: {},
    dict: null,
    gosts: null,
    gostRenames: {},
    dictMarks: [],
    customExams: [],
    customMetals: [],
    metalOverrides: {},
    hiddenMetals: [],
    examAttempts: [],
    examIssued: [],
    feedback: [],
    lockedExamFolders: [],
    hiddenExams: [],
    examRenames: {},
    session: null,
    theme: 'dark',
    groups: [],
    groupsAt: 0
  };
}

// Докатка полей для данных, сохранённых до обновления структуры
function migrate() {
  state.users = state.users || [];
  state.folders = state.folders || [];
  state.materials = state.materials || [];
  state.results = state.results || [];
  state.prizes = state.prizes || [];
  state.daily = state.daily || {};
  state.settings = state.settings || {};
  state.folders.forEach(f => { if (f.parentId === undefined) f.parentId = null; if (f.order === undefined) f.order = 0; });
  state.materials.forEach((m, i) => { if (m.locked === undefined) m.locked = false; if (m.order === undefined) m.order = i; if (m.file === undefined) m.file = null; if (m.allowQuiz === undefined) m.allowQuiz = true; if (m.allowCards === undefined) m.allowCards = true; });
  if (state.dict === undefined) state.dict = null;
  if (state.gosts === undefined) state.gosts = null;
  if (state.gostRenames === undefined) state.gostRenames = {};
  if (state.dictMarks === undefined) state.dictMarks = [];
  if (!state.settings.prizeTitle) state.settings.prizeTitle = 'Сертификат и освобождение от экзамена';
  if (!state.settings.dailyPoints) state.settings.dailyPoints = 10;
  if (!state.settings.perTaskPoints) state.settings.perTaskPoints = 5;
  if (!state.settings.passRatio) state.settings.passRatio = 0.8;
  if (!state.settings.teacherEmail) state.settings.teacherEmail = 'moisei191@mail.ru';
  if (!state.settings.appName) state.settings.appName = 'Сварочные технологии';
  if (!state.settings.org) state.settings.org = 'ГБПОУ «СТОТиС»';
  if (state.settings.accent === undefined) state.settings.accent = 'orange';
  if (state.settings.logo === undefined) state.settings.logo = null;
  if (state.settings.icons === undefined) state.settings.icons = null;
  if (state.settings.recoveryCode === undefined) state.settings.recoveryCode = 'welding2024';
  if (state.settings.emailjsServiceId === undefined) state.settings.emailjsServiceId = '';
  if (state.settings.emailjsTemplateId === undefined) state.settings.emailjsTemplateId = '';
  if (state.settings.emailjsPublicKey === undefined) state.settings.emailjsPublicKey = '';
  if (state.settings.bannerImage === undefined) state.settings.bannerImage = null;
  if (state.settings.bannerTitle === undefined) state.settings.bannerTitle = '';
  if (state.settings.bannerSub === undefined) state.settings.bannerSub = '';
  if (state.settings.showMini === undefined) state.settings.showMini = true;
  if (state.settings.showAssistant === undefined) state.settings.showAssistant = true;
  if (state.settings.showProgress === undefined) state.settings.showProgress = true;
  if (state.settings.showFeedback === undefined) state.settings.showFeedback = true;
  if (state.customExams === undefined) state.customExams = [];
  if (state.customMetals === undefined) state.customMetals = [];
  if (state.metalOverrides === undefined) state.metalOverrides = {};
  if (state.hiddenMetals === undefined) state.hiddenMetals = [];
  if (state.examAttempts === undefined) state.examAttempts = [];
  if (state.examIssued === undefined) state.examIssued = [];
  if (state.feedback === undefined) state.feedback = [];
  if (state.lockedExamFolders === undefined) state.lockedExamFolders = [];
  if (state.hiddenExams === undefined) state.hiddenExams = [];
  if (state.examRenames === undefined) state.examRenames = {};
  if (!Array.isArray(state.groups)) state.groups = [];
  state.groups = state.groups.map(g => String(g || '').trim()).filter(Boolean);
  if (state.groupsAt === undefined) state.groupsAt = 0;
  // доустановить поля у старых попыток экзаменов
  (state.examAttempts || []).forEach((a, i) => {
    if (a.id === undefined) a.id = 'at' + i + '_' + Math.random().toString(36).slice(2, 8);
    if (a.grade === undefined) a.grade = null;
    if (a.studentName === undefined) { const usr = state.users.find(x => x.id === a.userId); a.studentName = usr ? usr.name : ''; }
    if (a.group === undefined) { const usr = state.users.find(x => x.id === a.userId); a.group = usr ? (usr.group || '') : ''; }
  });
}

// Привести состояние к «полному» виду (со всеми полями, которые добавляет migrate),
// не трогая текущее state. Нужно для корректного сравнения с общей базой:
// в базе может не быть новых полей (groups и т.п.), и без нормализации каждое
// сравнение считалось бы изменением → бесконечные повторные записи.
function normalizeState(obj) {
  const copy = JSON.parse(JSON.stringify(obj || {}));
  delete copy.session;
  const prevState = state;
  try {
    state = copy;
    migrate();
    return JSON.parse(JSON.stringify(copy));
  } finally {
    state = prevState;
  }
}

// Канонический ключ состояния: одинаковый JSON независимо от порядка ключей.
// Нужен для сравнения «изменилось ли состояние» — порядок ключей после слияния
// может отличаться, и обычный JSON.stringify давал ложные «изменения».
function stateKey(obj) {
  const seen = new WeakSet();
  const walk = (v) => {
    if (v && typeof v === 'object') {
      if (seen.has(v)) return 'null';
      seen.add(v);
      if (Array.isArray(v)) return '[' + v.map(walk).join(',') + ']';
      const keys = Object.keys(v).sort();
      return '{' + keys.map(k => JSON.stringify(k) + ':' + walk(v[k])).join(',') + '}';
    }
    return JSON.stringify(v);
  };
  return walk(obj);
}

function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) { state = JSON.parse(raw); migrate(); }
  } catch (e) { /* ignore */ }
  if (!state) state = seed();
  // Встроенный в сайт логотип: если он новее того, что лежит в настройках, —
  // применяем (так новый логотип доедет до устройства даже без связи с базой).
  try {
    const built = (typeof window !== 'undefined' && window.SITE_LOGO) ? window.SITE_LOGO : '';
    const builtAt = (typeof window !== 'undefined' && window.SITE_LOGO_AT) ? window.SITE_LOGO_AT : 0;
    if (built && builtAt > (state.settings.logoAt || 0)) {
      state.settings.logo = built;
      state.settings.logoAt = builtAt;
    }
  } catch (e) {}
  // Сессия — только на этом устройстве (не общая): каждый входит сам
  let sess = null;
  try { sess = localStorage.getItem(LS_SESSION); } catch (e) {}
  if (!sess && state.session) { sess = state.session; try { localStorage.setItem(LS_SESSION, sess); } catch (e) {} }
  state.session = sess || null;
}

function saveSessionLocal() {
  try {
    if (state.session) localStorage.setItem(LS_SESSION, state.session);
    else localStorage.removeItem(LS_SESSION);
  } catch (e) {}
}

let sharedBase = null;        // состояние общей базы, каким мы его видели в последний раз
let sharedSaveTimer = null;   // дебаунс записи
const LS_SHARED_BASE = 'stotis_shared_base';

// База сравнения для трёхстороннего слияния: храним последнее известное
// состояние общей базы в браузере, чтобы после перезагрузки понимать,
// что изменили мы, а что — другие устройства.
function loadSharedBase() {
  try {
    const raw = localStorage.getItem(LS_SHARED_BASE);
    if (raw) { sharedBase = normalizeState(JSON.parse(raw)); return; }
  } catch (e) {}
  sharedBase = null;
}
function rememberSharedBase(obj) {
  sharedBase = JSON.parse(JSON.stringify(obj));
  try { localStorage.setItem(LS_SHARED_BASE, JSON.stringify(sharedBase)); } catch (e) {}
}

function save() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { toast('Не удалось сохранить данные', 'err'); }
  saveSessionLocal();
  if (window.SupabaseAdapter && window.SupabaseAdapter.enabled()) {
    // Тяжёлое состояние (логотип, материалы, настройки) пишет ТОЛЬКО
    // преподаватель. Студент его не меняет, а запись 12 КБ на телефоне
    // длится 20+ секунд и рвётся — она и замедляла обновление страницы.
    if (isAdmin()) scheduleSharedSave();
    // Студенческие данные досылаем отдельным лёгким каналом (надёжно и быстро)
    scheduleStudentsSave();
  }
}

// Запись в общую базу с объединением изменений (чтобы не затереть чужие данные)
function scheduleSharedSave() {
  clearTimeout(sharedSaveTimer);
  sharedSaveTimer = setTimeout(pushShared, 700);
}

// Немедленная отправка (для критичных данных: ответы экзамена, оценки).
// Тяжёлое состояние (логотип/материалы) пишет ТОЛЬКО преподаватель — студент
// шлёт лишь лёгкий канал (flushStudents), иначе запись 12 КБ на телефоне
// длится 20+ секунд и тормозит всю синхронизацию.
function flushShared() {
  clearTimeout(sharedSaveTimer);
  if (!isAdmin()) return Promise.resolve();
  return pushShared().catch(() => {});
}

let sharedSaving = false;   // идёт запись в общую базу
let sharedDirty = false;    // за время записи появились новые локальные изменения
let sharedRetryTimer = null;     // повтор записи после обрыва сети
let sharedFailCount = 0;         // сколько попыток подряд не удалось
let lastSync = { ts: 0, ok: null, error: '', bytes: 0 };

function syncInfoText() {
  if (!lastSync.ts) return 'Общая база: синхронизация ещё не выполнялась.';
  const d = new Date(lastSync.ts);
  const hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
  if (lastSync.ok) return '✅ Запись в базу: OK · ' + hh + ' · ' + Math.round(lastSync.bytes / 1024) + ' КБ';
  return '❌ Ошибка записи (' + hh + '): ' + lastSync.error + ' · ' + Math.round(lastSync.bytes / 1024) + ' КБ';
}
function updateSyncInfo() {
  const el = document.getElementById('syncInfo');
  if (el) el.textContent = syncInfoText();
}

// Пробная запись для диагностики
async function testSyncWrite() {
  const A = window.SupabaseAdapter;
  if (!A || !A.enabled()) { toast('Общая база не настроена', 'err'); return; }
  const snap = JSON.parse(JSON.stringify(state)); delete snap.session;
  const bytes = JSON.stringify(snap).length;
  try {
    await A.writeState(snap);
    lastSync = { ts: Date.now(), ok: true, error: '', bytes };
    toast('Запись в базу прошла успешно (' + Math.round(bytes / 1024) + ' КБ)', 'ok');
  } catch (e) {
    lastSync = { ts: Date.now(), ok: false, error: e.message || String(e), bytes };
    toast('Ошибка записи: ' + (e.message || e), 'err');
  }
  updateSyncInfo();
}

async function pushShared() {
  const A = window.SupabaseAdapter;
  if (!A || !A.enabled()) return;
  // Если запись уже идёт — просто попросим повторить после неё (без перезаписи состояния)
  if (sharedSaving) { sharedDirty = true; return; }
  // РАННИЙ ВЫХОД: тяжёлое состояние (логотип/материалы/настройки) не менялось —
  // значит менять строку key=state не нужно (данные студентов ушли лёгким
  // каналом). Иначе медленное чтение 12 КБ на слабой сети «зависало» страницу
  // на 20–30 секунд при каждом ответе/оценке.
  if (stateKey(heavySlice(state)) === stateKey(heavySlice(sharedBase || {}))) {
    return;
  }
  sharedSaving = true;
  try {
    for (;;) {
      sharedDirty = false;
      const snapshot = JSON.parse(JSON.stringify(state));
      delete snapshot.session;
      const bytes = JSON.stringify(snapshot).length;
      const remote = await A.readState();
      const remoteN = normalizeState(remote);
      // Лёгкая строка групп — источник истины по списку групп. Не затираем её
      // старым состоянием: если своих неотправленных правок групп нет — берём
      // список оттуда (метки времени не сравниваем, часы телефона могут врать).
      try {
        const lg = await A.readGroups();
        if (lg && Array.isArray(lg.groups)) {
          remoteN.groups = lg.groups.slice();
          remoteN.groupsAt = Number(lg.at || 0);
        }
      } catch (e) {}
      // Группы в основное состояние пишем только из общей базы: изменения
      // групп ведутся отдельной очередью действий (runGroupsSync). Старый
      // локальный снимок не должен «продвигать» старый список с новой меткой.
      snapshot.groups = remoteN.groups || [];
      snapshot.groupsAt = remoteN.groupsAt || 0;
      // ДАННЫЕ СТУДЕНТОВ владеет ТОЛЬКО лёгкая строка key=students. Тяжёлый
      // канал (state) их не читает и не пишет — иначе устаревшая копия из
      // state затрёт свежий ответ/студента (это и была потеря данных).
      const heavyBase = stripStudentFields(sharedBase);
      const heavySnap = stripStudentFields(snapshot);
      const heavyRemote = stripStudentFields(remoteN);
      const merged = A.mergeStates(heavyBase, heavySnap, heavyRemote);
      // БЫСТРАЯ ОТСЕЧКА: если изменились ТОЛЬКО данные студентов (оценки,
      // ответы, сообщения) — они уже ушли лёгким каналом key=students, и
      // тяжёлую запись state писать не нужно.
      const heavyChanged = stateKey(merged) !== stateKey(heavyRemote);
      if (heavyChanged) {
        await A.writeState(merged);
      }
      lastSync = { ts: Date.now(), ok: true, error: '', bytes };
      sharedFailCount = 0;
      if (sharedRetryTimer) { clearTimeout(sharedRetryTimer); sharedRetryTimer = null; }
      rememberSharedBase(stripStudentFields(normalizeState(merged)));

      // Пока шла запись, пользователь мог что-то изменить (например, загрузить логотип).
      // НЕ затираем такие изменения старым снимком — объединяем, но сохраняем
      // локальные данные студентов (ими владеет лёгкий канал).
      const current = JSON.parse(JSON.stringify(state));
      const sess = state.session;
      const finalHeavy = A.mergeStates(heavySnap, stripStudentFields(current), merged);
      const stu = studentsSlice(current);
      state = JSON.parse(JSON.stringify({ ...finalHeavy, ...stu }));
      migrate();
      state.session = sess;
      try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
      if (!sharedDirty) break;
    }
  } catch (e) {
    lastSync = { ts: Date.now(), ok: false, error: (e && e.message) || String(e), bytes: JSON.stringify(state).length };
    if (e && e.message) console.error('Supabase save:', e.message);
    // Сеть до Supabase нестабильна: обрыв не должен терять изменения.
    // Повторяем запись с нарастающей паузой (до 6 попыток).
    sharedFailCount++;
    if (sharedFailCount <= 6 && A.enabled()) {
      const delay = Math.min(30000, 1500 * Math.pow(1.7, sharedFailCount - 1));
      if (sharedRetryTimer) clearTimeout(sharedRetryTimer);
      sharedRetryTimer = setTimeout(() => { sharedRetryTimer = null; pushShared(); }, delay);
    }
  }
  finally { sharedSaving = false; updateSyncInfo(); }
}

// Периодическая синхронизация: свежие данные преподавателя/студентов
let sharedPollTimer = null;
let groupsPollTimer = null;
let studentsPollTimer = null;
function startSharedPolling() {
  if (sharedPollTimer) return;
  sharedPollTimer = setInterval(async () => {
    if (document.hidden) return;
    await pullShared();
  }, 15000);
  // Свежие ответы студентов и выданные билеты нужны обеим сторонам, поэтому
  // лёгкую строку students (небольшую, без логотипа) опрашиваем ЧАСТО — раз в
  // 3 секунды. Студенту нужны выданные преподавателем билеты и отметки словаря,
  // преподавателю — ответы/сообщения студентов. У всех данные обновляются быстро.
  if (!studentsPollTimer) {
    studentsPollTimer = setInterval(() => {
      if (document.hidden) return;
      if (window.SupabaseAdapter && window.SupabaseAdapter.readStudents) {
        pullStudentsLight().catch(() => {});
      }
    }, 3000);
  }
  // Группы (маленькая строка ~150 байт) опрашиваем часто — раз в 3 секунды.
  // Запасной канал (groups.json через raw.githubusercontent.com) отдаёт
  // обновление за ~2 с, поэтому 3 с достаточно, чтобы студент увидел
  // новую/удалённую группу на экране входа практически сразу.
  if (!groupsPollTimer) {
    groupsPollTimer = setInterval(() => {
      if (document.hidden) return;
      try { syncGroupsLight().catch(() => {}); } catch (e) {}
    }, 3000);
  }
}

let sharedPulling = false;   // уже идёт чтение общей базы (не наслаиваем опросы)
async function pullShared() {
  const A = window.SupabaseAdapter;
  if (!A || !A.enabled()) return;
  // Не запускаем синхронизацию, пока идёт запись (иначе перетрём свои же изменения)
  if (sharedSaving || sharedPulling) return;
  // Пока группы ещё не дошли до базы — не подтягиваем старое состояние,
  // иначе оно затрёт только что добавленные/удалённые группы на экране.
  if (groupsSyncRunning || groupsDirtyNow()) return;
  sharedPulling = true;
  try {
    await pullSharedInner();
  } finally { sharedPulling = false; }
}

async function pullSharedInner() {
  const A = window.SupabaseAdapter;
  if (!A || !A.enabled()) return;
  try {
    const remote = await A.readState();
    if (!remote) return;
    // Лёгкая строка групп — единственный источник истины по списку групп
    // (не сравниваем метки времени: часы телефона могут спешить, и его старая
    // копия навсегда считалась бы «новее» базы).
    let lg = null;
    try { lg = await A.readGroups(); } catch (e) {}
    if (lg && Array.isArray(lg.groups)) {
      remote.groups = lg.groups.slice();
      remote.groupsAt = Number(lg.at || 0);
    }
    const mySnapshot = JSON.parse(JSON.stringify(state));
    delete mySnapshot.session;
    // Группы НЕ участвуют в общем слиянии: их ведёт отдельная очередь действий
    // (добавить/удалить поверх свежего списка из базы). Здесь берём список
    // из базы, чтобы старый локальный снимок не мог его перезаписать.
    if (lg && Array.isArray(lg.groups)) {
      mySnapshot.groups = lg.groups.slice();
      mySnapshot.groupsAt = Number(lg.at || 0);
    }
    // Данные студентов владеет ТОЛЬКО лёгкая строка. Тяжёлое слияние их не
    // трогает, чтобы устаревшая копия из state не затёрла свежие ответы.
    const heavyBase = stripStudentFields(sharedBase);
    const heavyMy = stripStudentFields(mySnapshot);
    const heavyRemote = stripStudentFields(remote);
    const merged = A.mergeStates(heavyBase, heavyMy, heavyRemote);
    // Сравниваем НОРМАЛИЗОВАННЫЕ состояния (с докатанными полями). Иначе новые
    // поля (groups и др.), которых ещё нет в базе, на каждом опросе выглядели
    // бы как изменение и слали бесконечные записи (шторм запросов).
    const mergedN = normalizeState(merged);
    const myN = normalizeState(heavyMy);
    const remoteN = normalizeState(heavyRemote);
    const changed = stateKey(mergedN) !== stateKey(myN);
    rememberSharedBase(remoteN);
    // Строку групп пишет ТОЛЬКО очередь действий (runGroupsSync: «добавить»/
    // «удалить» поверх свежего списка из базы). Здесь её не трогаем — иначе
    // старый снимок списка мог бы вернуть удалённую группу.
    // Если локальные изменения (не группы) не дошли до базы — досылаем их.
    if (stateKey(mergedN) !== stateKey(remoteN)) scheduleSharedSave();
    if (changed) {
      const sess = state.session;
      const stu = studentsSlice(state);   // сохраняем свои студенческие данные
      state = JSON.parse(JSON.stringify({ ...merged, ...stu }));
      migrate();
      state.session = sess;
      try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
      // не сбиваем ввод: если открыто окно или поле в фокусе — обновим экран позже
      const ae = document.activeElement;
      const typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '');
      const modalOpen = !document.getElementById('modalBg')?.hidden;
      // На экране входа список групп мог измениться (преподаватель добавил
      // группы на другом устройстве). Перерисовываем экран входа, даже если
      // фокус сейчас в поле ввода (иначе новые группы не появятся в списке).
      // Но если пользователь уже что-то выбрал в списке групп — не сбрасываем.
      const onAuth = !currentUser();
      if (onAuth) {
        const sel = document.getElementById('stGroup');
        const curGroup = sel ? sel.value : '';
        const nameVal = document.getElementById('stName')?.value || '';
        if (JSON.stringify(merged.groups || []) !== JSON.stringify(mySnapshot.groups || [])) {
          renderAuth();
          try {
            if (nameVal) document.getElementById('stName').value = nameVal;
            const sel2 = document.getElementById('stGroup');
            if (sel2 && curGroup) sel2.value = curGroup;
          } catch (e) {}
        }
      } else if (!typing && !modalOpen) {
        render();
      }
    }
  } catch (e) {}
}

// Асинхронная загрузка общей базы поверх локального кеша (сессию не трогаем)
async function loadShared() {
  const A = window.SupabaseAdapter;
  if (!A || !A.enabled()) return null;
  try {
    const remote = await A.readState();
    if (remote && typeof remote === 'object') {
      const localSession = state.session;
      // Список групп берём из лёгкой строки (источник истины) — и в «общую
      // базу», и в локальный снимок (если своих неотправленных правок нет).
      let lg = null;
      try { lg = await A.readGroups(); } catch (e) {}
      if (lg && Array.isArray(lg.groups)) {
        remote.groups = lg.groups.slice();
        remote.groupsAt = Number(lg.at || 0);
      }
      // Берём СВЕЖИЙ локальный снимок (мог измениться, пока шёл запрос).
      const localNow = JSON.parse(JSON.stringify(state));
      delete localNow.session;
      if (lg && Array.isArray(lg.groups)) {
        // Список — из базы; неотправленные действия (если есть) накладываем
        // сверху, чтобы интерфейс не мигал старым списком.
        let g = lg.groups.slice();
        try { for (const op of groupsOps) g = applyGroupOp(g, op).list; } catch (e) {}
        localNow.groups = g;
        localNow.groupsAt = Number(lg.at || 0);
      }
      // sharedBase — состояние общей базы, каким мы его видели раньше.
      // При первом входе это null → слияние «осторожное»: локальные непустые
      // значения (логотип, баннер) не теряются, даже если в базе их ещё нет.
      // Данные студентов владеет ТОЛЬКО лёгкая строка — тяжёлое слияние их
      // не трогает, чтобы не затереть свежие ответы устаревшей копией из state.
      const heavyBase = stripStudentFields(sharedBase);
      const heavyLocal = stripStudentFields(localNow);
      const heavyRemote = stripStudentFields(remote);
      const merged = A.mergeStates(heavyBase, heavyLocal, heavyRemote);
      const mergedN = normalizeState(merged);
      const remoteN = normalizeState(heavyRemote);
      rememberSharedBase(remoteN);
      const stu = studentsSlice(state);   // свои студенческие данные не теряем
      state = JSON.parse(JSON.stringify({ ...mergedN, ...stu }));
      migrate();
      state.session = localSession || null; // вход — только локальный
      try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
      // Если локальные данные добавили что-то сверх базы — сразу сохраняем
      if (stateKey(mergedN) !== stateKey(remoteN)) scheduleSharedSave();
      return 'ok';
    }
    // общей базы ещё нет — отправим текущие данные как основу
    return 'empty';
  } catch (e) { /* остаёмся на локальном */ }
  return null;
}

/* ============================================================
   Лёгкая строка данных студентов (key='students')
   ------------------------------------------------------------
   Результаты, ответы экзаменов, выданные билеты, сообщения,
   ежедневные задания, оценки словаря, призы и список студентов
   живут в отдельной НЕБОЛЬШОЙ строке общей базы — как список
   групп (key='groups'). Полное состояние (key='state') содержит
   логотип/материалы и пишется на телефоне 20+ секунд, из-за чего
   ответы студентов не доходили до преподавателя. Студенческие
   данные — это пара КБ без картинок, пишутся «наперегонки» и
   доезжают даже на слабой сети телефона.
   ============================================================ */
const STUDENT_FIELDS = ['users', 'results', 'examAttempts', 'examIssued', 'feedback', 'daily', 'dictMarks', 'prizes'];
// Поля, которыми владеет ТОЛЬКО лёгкая строка key=students. Список users
// НЕ входит: он должен оставаться и в строке state (там логин преподавателя
// и список студентов), иначе чистые устройства не могли войти/видеть список.
const LIGHT_ONLY_FIELDS = ['results', 'examAttempts', 'examIssued', 'feedback', 'daily', 'dictMarks', 'prizes'];
const LS_STUDENTS_BASE = 'stotis_students_base';
let studentsBase = null;      // последнее известное состояние строки students в общей базе
let studentsSaveTimer = null;
let studentsSaving = false;
let studentsDirty = false;
let studentsRetryTimer = null;
let studentsFailCount = 0;

function loadStudentsBase() {
  try {
    const raw = localStorage.getItem(LS_STUDENTS_BASE);
    if (raw) { studentsBase = JSON.parse(raw); return; }
  } catch (e) {}
  studentsBase = null;
}
function rememberStudentsBase(obj) {
  studentsBase = JSON.parse(JSON.stringify(obj));
  try { localStorage.setItem(LS_STUDENTS_BASE, JSON.stringify(studentsBase)); } catch (e) {}
}

// Только студенческие поля состояния (без картинок/материалов/настроек).
function studentsSlice(src) {
  src = src || {};
  return {
    users: JSON.parse(JSON.stringify(src.users || [])),
    results: JSON.parse(JSON.stringify(src.results || [])),
    examAttempts: JSON.parse(JSON.stringify(src.examAttempts || [])),
    examIssued: JSON.parse(JSON.stringify(src.examIssued || [])),
    feedback: JSON.parse(JSON.stringify(src.feedback || [])),
    daily: JSON.parse(JSON.stringify(src.daily || {})),
    dictMarks: JSON.parse(JSON.stringify(src.dictMarks || [])),
    prizes: JSON.parse(JSON.stringify(src.prizes || []))
  };
}
// «Тяжёлая» часть состояния: всё, КРОМЕ лёгких полей студентов, групп и сессии.
// По ней решаем, нужно ли писать медленную строку key=state.
// ВАЖНО: users остаётся в тяжёлой строке (там логин преподавателя и список
// студентов), иначе чистые устройства не смогут войти и увидеть список.
function heavySlice(src) {
  src = src || {};
  const out = { ...src };
  for (const f of LIGHT_ONLY_FIELDS) delete out[f];
  delete out.groups; delete out.groupsAt; delete out.session;
  return out;
}
// Убрать из объекта только лёгкие поля студентов (для тяжёлых слияний).
// Тяжёлый канал (state) владеет users (логин/список), но НЕ владеет
// результатами, ответами и сообщениями — ими владеет лёгкая строка students.
function stripStudentFields(obj) {
  const out = { ...(obj || {}) };
  for (const f of LIGHT_ONLY_FIELDS) delete out[f];
  return out;
}

// Трёхстороннее слияние студенческих данных: массивы — по id (удаления
// тоже учитываются), объект daily — по ключам. Семантика та же, что у
// mergeStates в supabase.js, но только для лёгких полей.
function mergeStudents(base, local, remote) {
  base = base || {}; local = local || {}; remote = remote || {};
  const key = (x) => (x && typeof x === 'object' && x.id !== undefined) ? String(x.id) : JSON.stringify(x);
  function arr(b, l, r) {
    b = b || []; l = l || []; r = r || [];
    const bm = new Map(b.map(x => [key(x), x]));
    const lm = new Map(l.map(x => [key(x), x]));
    const out = new Map(r.map(x => [key(x), x]));
    // Честное трёхстороннее слияние БЕЗ «воскрешения»: элемент, удалённый на
    // сервере (есть в base и local, нет в remote), НЕ возвращаем — иначе
    // удалённые преподавателем записи снова «оживали» из устаревшего кэша
    // телефона. Параллельные добавления теперь защищает шардинг по студенту
    // (у каждого свой слот), а не это слияние.
    for (const k of bm.keys()) if (!lm.has(k)) out.delete(k);          // локальные удаления
    for (const [k, v] of lm) if (!bm.has(k) || JSON.stringify(bm.get(k)) !== JSON.stringify(v)) out.set(k, v);  // локальные добавления/правки
    return [...out.values()];
  }
  function daily(b, l, r) {
    b = b || {}; l = l || {}; r = r || {};
    const out = { ...r };
    for (const k of Object.keys(b)) if (!(k in l)) delete out[k];
    for (const k of Object.keys(l)) if (!(k in b) || JSON.stringify(b[k]) !== JSON.stringify(l[k])) out[k] = l[k];
    return out;
  }
  const out = {};
  for (const f of STUDENT_FIELDS) {
    out[f] = (f === 'daily') ? daily(base[f], local[f], remote[f]) : arr(base[f], local[f], remote[f]);
  }
  return out;
}

function applyStudentsSlice(slice) {
  for (const f of STUDENT_FIELDS) state[f] = slice[f];
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
}

// Отправить студенческие данные в общую базу (лёгкий быстрый путь).
// Студенческие данные разложены по слотам: каждый студент пишет СВОЮ строку
// stu:<userId>, поэтому параллельные ответы разных студентов не конфликтуют.
// Общая строка key=students хранит только СПИСОК users (реестр входа).

// Разнести сводные студенческие данные по слотам каждого студента.
// Слот содержит ТОЛЬКО записи этого студента (по полю userId, а daily — по
// ключу объекта). Список users возвращается отдельно (реестр).
function partitionStudents(slice) {
  slice = slice || {};
  const users = Array.isArray(slice.users) ? JSON.parse(JSON.stringify(slice.users)) : [];
  const slots = {};
  const empty = () => ({ results: [], examAttempts: [], examIssued: [], feedback: [], daily: {}, dictMarks: [], prizes: [] });
  const slot = (uid) => (slots[uid] || (slots[uid] = empty()));
  (slice.results || []).forEach(r => { if (r && r.userId) slot(r.userId).results.push(r); });
  (slice.examAttempts || []).forEach(a => { if (a && a.userId) slot(a.userId).examAttempts.push(a); });
  (slice.examIssued || []).forEach(e => { if (e && e.userId) slot(e.userId).examIssued.push(e); });
  (slice.feedback || []).forEach(f => { if (f && f.userId) slot(f.userId).feedback.push(f); });
  (slice.dictMarks || []).forEach(m => { if (m && m.userId) slot(m.userId).dictMarks.push(m); });
  (slice.prizes || []).forEach(p => { if (p && p.userId) slot(p.userId).prizes.push(p); });
  const daily = slice.daily || {};
  for (const uid of Object.keys(daily)) { const s = slot(uid); s.daily = s.daily || {}; s.daily[uid] = daily[uid]; }
  // Профиль студента (имя/группа) вкладываем в слот — слот становится
  // самодостаточным, и преподаватель видит ФИО, даже если реестр перезаписан.
  for (const u of users) {
    if (u && u.role === 'student' && u.id !== undefined) {
      const s = slot(String(u.id));
      s.profile = { id: u.id, name: u.name, group: u.group || '' };
    }
  }
  return { users, slots };
}

// Трёхстороннее слияние ОДНОГО слота студента (только лёгкие поля, без users).
function mergeLight(base, local, remote) {
  base = base || {}; local = local || {}; remote = remote || {};
  const key = (x) => (x && typeof x === 'object' && x.id !== undefined) ? String(x.id) : JSON.stringify(x);
  const arr = (b, l, r) => {
    b = b || []; l = l || []; r = r || [];
    const bm = new Map(b.map(x => [key(x), x]));
    const lm = new Map(l.map(x => [key(x), x]));
    const out = new Map(r.map(x => [key(x), x]));
    for (const k of bm.keys()) if (!lm.has(k)) out.delete(k);
    for (const [k, v] of lm) if (!bm.has(k) || JSON.stringify(bm.get(k)) !== JSON.stringify(v)) out.set(k, v);
    return [...out.values()];
  };
  const obj = (b, l, r) => {
    b = b || {}; l = l || {}; r = r || {};
    const out = { ...r };
    for (const k of Object.keys(b)) if (!(k in l)) delete out[k];
    for (const k of Object.keys(l)) if (!(k in b) || JSON.stringify(b[k]) !== JSON.stringify(l[k])) out[k] = l[k];
    return out;
  };
  const out = {};
  for (const f of LIGHT_ONLY_FIELDS) out[f] = (f === 'daily') ? obj(base[f], local[f], remote[f]) : arr(base[f], local[f], remote[f]);
  return out;
}

// Слияние списка пользователей (реестра) по id — с честными удалениями.
function mergeUsersArr(b, l, r) {
  b = b || []; l = l || []; r = r || [];
  const key = (x) => (x && x.id !== undefined) ? String(x.id) : JSON.stringify(x);
  const bm = new Map(b.map(x => [key(x), x]));
  const lm = new Map(l.map(x => [key(x), x]));
  const out = new Map(r.map(x => [key(x), x]));
  for (const kk of bm.keys()) if (!lm.has(kk)) out.delete(kk);
  for (const [kk, v] of lm) if (!bm.has(kk) || JSON.stringify(bm.get(kk)) !== JSON.stringify(v)) out.set(kk, v);
  return [...out.values()];
}

async function pushStudentsLight() {
  const A = window.SupabaseAdapter;
  if (!A || !A.enabled() || !A.readStudents || !A.writeStudentSlot || !A.writeRoster) return;
  if (studentsSaving) { studentsDirty = true; return; }
  studentsSaving = true;
  try {
    const local = studentsSlice(state);
    const base = studentsBase || {};
    // Свежий сервер (реестр + все слоты) — чтобы не затереть параллельные правки.
    let remote = null;
    try { remote = await A.readStudents(); } catch (e) { remote = base; }
    const LP = partitionStudents(local);
    const BP = partitionStudents(base);
    const RP = partitionStudents(remote || base);

    // 1) Реестр пользователей (строка students = { users }).
    let rosterNow = LP.users;
    if (stateKey(LP.users) !== stateKey(RP.users)) {
      rosterNow = mergeUsersArr(BP.users, LP.users, RP.users);
      await A.writeRoster(rosterNow);
    }

    // 2) Слоты. Пишем только изменённые (местная копия отличается от сервера).
    const ids = new Set([...Object.keys(LP.slots), ...Object.keys(RP.slots), ...Object.keys(BP.slots)]);
    for (const uid of ids) {
      const lp = LP.slots[uid] || { results: [], examAttempts: [], examIssued: [], feedback: [], daily: {}, dictMarks: [], prizes: [] };
      const bp = BP.slots[uid] || {};
      const rp = RP.slots[uid] || {};
      // НЕ удаляем слот, если студента нет в текущем реестре: реестр могли
      // перезаписать (старая версия / другой клиент), но данные студента в слоте
      // ценны и должны сохраниться. Удаление делает только delUser() точечно.
      if (stateKey(lp) === stateKey(rp)) continue; // слот не менялся
      const merged = mergeLight(bp, lp, rp);
      // добиваем профиль в слот, чтобы сохранить имя/группу студента
      if (lp.profile && lp.profile.name) merged.profile = lp.profile;
      await A.writeStudentSlot(uid, merged);
    }
    rememberStudentsBase(local);
    studentsFailCount = 0;
    if (studentsRetryTimer) { clearTimeout(studentsRetryTimer); studentsRetryTimer = null; }
    if (studentsDirty) { studentsDirty = false; setTimeout(() => { pushStudentsLight(); }, 300); }
  } catch (e) {
    // Сеть рваная: обрыв не должен терять данные — повторяем с нарастающей
    // паузой (до 6 попыток), как и у тяжёлого канала.
    studentsFailCount++;
    if (studentsFailCount <= 6 && A.enabled()) {
      const delay = Math.min(30000, 1200 * Math.pow(1.7, studentsFailCount - 1));
      if (studentsRetryTimer) clearTimeout(studentsRetryTimer);
      studentsRetryTimer = setTimeout(() => { studentsRetryTimer = null; pushStudentsLight(); }, delay);
    }
  } finally { studentsSaving = false; }
}
function scheduleStudentsSave() {
  clearTimeout(studentsSaveTimer);
  studentsSaveTimer = setTimeout(pushStudentsLight, 700);
}
function flushStudents() {
  clearTimeout(studentsSaveTimer);
  return pushStudentsLight().catch(() => {});
}

// Подтянуть свежие студенческие данные из общей базы.
let studentsPulling = false;
async function pullStudentsLight() {
  const A = window.SupabaseAdapter;
  if (!A || !A.enabled() || !A.readStudents) return;
  // Не наслаиваем чтения: медленная сеть (9–15 с на ответ) + частый опрос
  // создавали вал перекрывающихся запросов, которые забивали соединение и
  // мешали записи студента. Один опрос в каждый момент времени.
  if (studentsSaving || studentsPulling) return;
  studentsPulling = true;
  try {
    let remote;
    // Для ПОКАЗА читаем с резервом: телефон преподавателя часто не достаёт
    // Supabase, но надёжно читает students.json с GitHub (как и список групп).
    // Запись (pushStudentsLight) по-прежнему идёт строго через Supabase и не
    // зависит от этого чтения, так что устаревший резерв ничего не стирает.
    const reader = A.readStudentsAny || A.readStudents;
    try { remote = await reader(); } catch (e) { return; }
    if (!remote) return;
    const local = studentsSlice(state);
    const merged = mergeStudents(studentsBase || {}, local, remote);
    // Для ПРЕПОДАВАТЕЛЯ список студентов (users) — реестр из общей базы. Другой
    // пользователь (преподаватель на другом устройстве) мог удалить студента,
    // а устаревший локальный кеш телефона всё ещё его держит; трёхстороннее
    // слияние вернуло бы такого «призрака». Реестр — источник истины: берём его,
    // а локально сохраняем только администратора (чтобы не потерять доступ).
    if (isAdmin() && Array.isArray(remote.users) && remote.users.length) {
      const rUsers = JSON.parse(JSON.stringify(remote.users));
      const admins = (local.users || []).filter(u => u && u.role === 'admin');
      for (const a of admins) if (!rUsers.some(u => u && u.id === a.id)) rUsers.push(JSON.parse(JSON.stringify(a)));
      merged.users = rUsers;
    }
    rememberStudentsBase(remote);
    const before = stateKey(studentsSlice(state));
    applyStudentsSlice(merged);
    if (stateKey(studentsSlice(state)) !== before) {
      const ae = document.activeElement;
      const typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '');
      if (!typing) render();
    }
  } finally {
    studentsPulling = false;
  }
}

/* ---------- toast / fx ---------- */
let toastTimer;
function toast(msg, kind) {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast show ' + (kind || '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.className = 'toast', 2600);
}

function sparks() {
  const wrap = $('#sparks');
  wrap.hidden = false;
  wrap.innerHTML = '';
  const cx = innerWidth / 2, cy = innerHeight * 0.6;
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('div');
    s.className = 'spark';
    const ang = Math.random() * Math.PI * 2;
    const dist = 90 + Math.random() * 220;
    s.style.left = cx + 'px';
    s.style.top = cy + 'px';
    s.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
    s.style.setProperty('--dy', Math.sin(ang) * dist - 60 + 'px');
    s.style.animationDelay = (Math.random() * 0.25) + 's';
    wrap.appendChild(s);
  }
  setTimeout(() => { wrap.hidden = true; wrap.innerHTML = ''; }, 1400);
}

/* ---------- modal ---------- */
function openModal(html) {
  $('#modalBox').innerHTML = html;
  $('#modalBg').hidden = false;
}
function closeModal() { $('#modalBg').hidden = true; $('#modalBox').innerHTML = ''; }
$('#modalBg').addEventListener('click', (e) => { if (e.target.id === 'modalBg') closeModal(); });

/* ---------- auth ---------- */
function currentUser() { return state.users.find((u) => u.id === state.session) || null; }
function isAdmin() { const u = currentUser(); return u && u.role === 'admin'; }

function logout() {
  state.session = null;
  save();
  render();
}

function login(login, pass) {
  const u = state.users.find((x) => x.role === 'admin' && x.login.toLowerCase() === login.trim().toLowerCase() && x.pass === pass);
  if (!u) { toast('Неверный логин или пароль преподавателя', 'err'); return; }
  state.session = u.id;
  save();
  toast('Добро пожаловать, ' + u.name + '!', 'ok');
  render();
}

// Смена логина и пароля администратора (в настройках «Преподавателю»)
function changeAdminCredentials(newLogin, newPass) {
  const admin = state.users.find(x => x.role === 'admin');
  if (!admin) return;
  const l = (newLogin || '').trim();
  const p = (newPass || '');
  if (!l) { toast('Логин не может быть пустым', 'err'); return; }
  if (p.length < 4) { toast('Пароль должен быть не короче 4 символов', 'err'); return; }
  admin.login = l;
  admin.pass = p;
  save();
  toast('Доступ преподавателя обновлён', 'ok');
}

// Восстановление доступа: проверяем код из настроек, показываем логин и даём задать новый пароль
function adminByRecoveryCode(code) {
  if ((code || '').trim() !== String(state.settings.recoveryCode || '').trim()) {
    toast('Неверный код восстановления', 'err');
    return;
  }
  const admin = state.users.find(x => x.role === 'admin');
  if (!admin) return;
  openModal(`
    <h3>🔑 Восстановление доступа</h3>
    <p class="muted">Логин преподавателя: <b>${esc(admin.login)}</b></p>
    <label class="field">Новый пароль</label>
    <input id="recoverPass" type="password" placeholder="Не менее 4 символов" />
    <div class="row mt">
      <button class="btn primary" onclick="setRecoveredPass()">Сохранить новый пароль</button>
      <button class="btn" onclick="closeModal()">Отмена</button>
    </div>`);
}
function setRecoveredPass() {
  const p = document.getElementById('recoverPass').value;
  const admin = state.users.find(x => x.role === 'admin');
  if (!admin) return;
  if (p.length < 4) { toast('Пароль не короче 4 символов', 'err'); return; }
  admin.pass = p;
  save(); closeModal();
  toast('Пароль обновлён. Войдите с новым паролем.', 'ok');
}

// Студент входит по ФИО и группе (без пароля и регистрации).
// Профиль с прогрессом создаётся автоматически при первом входе.
// Если ФИО уже есть, группа обновляется на введённую.
function studentEnter(name, group) {
  const n = (String(name || '')).trim();
  const g = (String(group || '')).trim();
  if (!n) { toast('Введите ваше ФИО', 'err'); return; }
  if (!g) { toast('Введите вашу группу', 'err'); return; }
  const list = allGroups();
  if (list.length && !list.includes(g)) { toast('Выберите группу из списка', 'err'); return; }
  let u = state.users.find((x) => x.role === 'student' && x.name.toLowerCase() === n.toLowerCase());
  if (!u) {
    u = { id: uid(), name: n, role: 'student', group: g };
    state.users.push(u);
  } else {
    u.group = g;  // обновить группу, если студент зашёл повторно
  }
  state.session = u.id;
  save();
  toast('Добро пожаловать, ' + u.name + ' (группа ' + u.group + ')!', 'ok');
  render();
}

// Список доступных групп: только то, что задал преподаватель в Конструкторе.
// Раньше сюда ещё подмешивались группы из профилей студентов — из-за этого
// удалённая группа «возвращалась» в список, как только её кто-то выбирал.
function allGroups() {
  const out = [];
  const push = (v) => { const s = String(v || '').trim(); if (s && !out.includes(s)) out.push(s); };
  (state.groups || []).forEach(push);
  return out;
}

// Поле «Группа» на экране входа: список из Конструктора, а если список пуст —
// обычное текстовое поле (как раньше).
function groupFieldHtml() {
  const list = allGroups();
  if (!list.length) return `<input id="stGroup" placeholder="Например: СВ-21" />`;
  return `<select id="stGroup">
      <option value="">— выберите группу —</option>
      ${list.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}
    </select>`;
}

// ----- Группы в Конструкторе -----
// Как это работает (важно для телефонов с медленной связью):
//  1) нажатие кнопки СРАЗУ меняет список локально и перерисовывает экран —
//     даже если сети нет (раньше кнопка ждала ответа базы и «зависала»);
//  2) в фоне операция (добавить X / удалить Y) применяется к СВЕЖЕМУ списку
//     из общей базы и записывается отдельной маленькой строкой key='groups';
//  3) основное состояние тоже обновляется (flushShared) — но уже без
//     задержки интерфейса.
// Мгновенное локальное применение операции (без ожидания сети).
function applyGroupOp(list, op) {
  const arr = (list || []).map(x => String(x || '').trim()).filter(Boolean);
  if (!op) return { list: arr, changed: false };
  if (op.type === 'add') {
    if (arr.some(g => g.toLowerCase() === op.name.toLowerCase())) return { list: arr, changed: false };
    return { list: arr.concat([op.name]), changed: true };
  }
  if (op.type === 'remove') {
    const out = arr.filter(x => x !== op.name);
    return { list: out, changed: out.length !== arr.length };
  }
  if (op.type === 'addMany') {
    const out = arr.slice();
    let n = 0;
    (op.names || []).forEach(g => { if (g && !out.includes(g)) { out.push(g); n++; } });
    return { list: out, changed: n > 0, added: n };
  }
  return { list: arr, changed: false };
}

// Мгновенное локальное применение операции (без ожидания сети).
function groupsLocalApply(op) {
  const r = applyGroupOp(state.groups || [], op);
  if (r.changed) {
    state.groups = r.list;
    state.groupsAt = Date.now();
    save();
    try { renderScreen(); } catch (e) {}
    // Запоминаем само действие — повторим, даже если сеть оборвётся.
    if (op && op.type) { groupsOps.push(op); saveGroupOps(); }
  }
  return r;
}

// Очередь НЕОТПРАВЛЕННЫХ ДЕЙСТВИЙ (не снимков списка!).
// Раньше при обрыве сети телефон повторял запись СТАРОГО снимка списка с новой
// меткой времени — и мог перезаписать базу, вернув удалённые группы. Теперь
// храним и повторяем само действие («добавить X» / «удалить Y»), а применяем
// его к СВЕЖЕМУ списку из базы. Переживает перезагрузку страницы.
const GP_OPS_KEY = 'stotis_group_ops';
let groupsOps = [];
try { groupsOps = JSON.parse(localStorage.getItem(GP_OPS_KEY) || '[]') || []; } catch (e) { groupsOps = []; }
function saveGroupOps() { try { localStorage.setItem(GP_OPS_KEY, JSON.stringify(groupsOps)); } catch (e) {} }
function groupsDirtyNow() { return groupsOps.length > 0; }

let groupsSyncRunning = false;
let groupsFailCount = 0;                 // сколько раз подряд не удалось записать
let groupsRetryTimer = null;
let groupsSyncState = { ok: null, ts: 0 };   // для надписи о состоянии отправки

function groupsSyncText() {
  if (groupsSyncRunning) return '⏳ Отправляем группы в базу…';
  if (!groupsSyncState.ts) return 'Группы отправляются в общую базу автоматически.';
  const d = new Date(groupsSyncState.ts);
  const hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
  return groupsSyncState.ok ? ('✅ Группы сохранены в общую базу · ' + hh) : ('⏳ Нет связи с базой — повторяем отправку… ' + hh);
}
function updateGroupsSyncInfo() {
  const el = document.getElementById('groupsSyncInfo');
  if (el) el.textContent = groupsSyncText();
  const el2 = document.getElementById('authGroupsInfo');
  if (el2) el2.textContent = authGroupsStatusText();
}

// Краткая строка для экрана входа: откуда список групп и дошла ли связь.
function authGroupsStatusText() {
  const A = window.SupabaseAdapter;
  const n = (state.groups || []).length;
  if (!A || !A.enabled()) return n ? ('Групп в списке: ' + n) : 'Групп пока нет — введите группу вручную';
  const d = A.groupsDiag ? A.groupsDiag() : null;
  if (!d || !d.at) return 'Групп в списке: ' + n + ' · запрашиваем общую базу…';
  if (d.ok && d.src === 'supabase') return 'Групп в списке: ' + n + ' · база онлайн (' + Math.round(d.ms / 100) / 10 + ' с)';
  if (d.ok) return 'Групп в списке: ' + n + ' · из резервного канала сайта (база недоступна на этой сети)';
  return 'Групп в списке: ' + n + ' · база и резерв не ответили: ' + (d.err || 'ошибка') + ' · пробуем ещё…';
}

// Ставит изменение в очередь и запускает фоновую отправку (не ждём).
function queueGroupsSync() {
  runGroupsSync();
}

// Фоновая отправка. Берём СВЕЖИЙ список групп из базы, применяем к нему
// ВСЕ ожидающие действия (добавить/удалить) и записываем результат.
// Так удалённая группа не вернётся: даже если отправку повторить через
// минуту, она повторит именно УДАЛЕНИЕ, а не старый снимок списка.
async function runGroupsSync() {
  if (groupsSyncRunning) return;
  const A = window.SupabaseAdapter;
  if (!A || !A.enabled()) return;
  groupsSyncRunning = true;
  groupsSyncState = { ok: null, ts: groupsSyncState.ts };
  updateGroupsSyncInfo();
  try {
    while (groupsOps.length) {
      const ops = groupsOps.slice();
      let lg = null;
      try { lg = await A.readGroups(); } catch (e) {}
      // Свежий список из базы (если прочитать не удалось — повторим позже).
      if (!lg || !Array.isArray(lg.groups)) {
        groupsFailCount++;
        groupsSyncState = { ok: false, ts: Date.now() };
        updateGroupsSyncInfo();
        if (groupsRetryTimer) clearTimeout(groupsRetryTimer);
        groupsRetryTimer = setTimeout(() => { groupsRetryTimer = null; runGroupsSync(); }, 5000);
        return;
      }
      let base = lg.groups.slice();
      for (const op of ops) base = applyGroupOp(base, op).list;
      const at = Math.max(Date.now(), Number(lg.at || 0) + 1);
      const wrote = await A.writeGroups(base, at);
      if (!wrote) {
        groupsFailCount++;
        groupsSyncState = { ok: false, ts: Date.now() };
        updateGroupsSyncInfo();
        if (groupsRetryTimer) clearTimeout(groupsRetryTimer);
        groupsRetryTimer = setTimeout(() => { groupsRetryTimer = null; runGroupsSync(); }, 5000);
        return;
      }
      // Доставлено — убираем именно эти действия из очереди.
      groupsOps.splice(0, ops.length);
      saveGroupOps();
      groupsFailCount = 0;
      groupsSyncState = { ok: true, ts: Date.now() };
      state.groups = base;
      state.groupsAt = at;
      try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
      if (!groupsOps.length) {
        const ae = document.activeElement;
        const typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '');
        if (!typing) { try { renderScreen(); } catch (e) {} }
      }
      updateGroupsSyncInfo();
      // Основное состояние (для логотипа, курсов и т.д.) — тоже в фоне.
      try { flushShared(); } catch (e) {}
    }
  } catch (e) {
    groupsFailCount++;
    groupsSyncState = { ok: false, ts: Date.now() };
    updateGroupsSyncInfo();
    if (groupsRetryTimer) clearTimeout(groupsRetryTimer);
    groupsRetryTimer = setTimeout(() => { groupsRetryTimer = null; runGroupsSync(); }, 5000);
  } finally { groupsSyncRunning = false; updateGroupsSyncInfo(); }
}

// Лёгкая подтяжка списка групп из общей базы (маленький запрос).
// Вызывается на экране входа и при опросе: телефону не нужно читать всё состояние.
async function syncGroupsLight(force) {
  const A = window.SupabaseAdapter;
  if (!A || !A.enabled()) return false;
  if (syncGroupsLight._busy) return false;   // защита от наслаивания/рекурсии
  syncGroupsLight._busy = true;
  try {
    return await syncGroupsLightInner(A, force);
  } catch (e) { return false; }
  finally { syncGroupsLight._busy = false; }
}

async function syncGroupsLightInner(A, force) {
  // Принудительное обновление читает резервный канал свежо (мимо CDN-кэша),
  // обычный опрос — обычным readGroups (что быстрее).
  const lg = force && A.readGroupsJsonFresh ? await A.readGroupsJsonFresh() : await A.readGroups();
  if (!lg || !Array.isArray(lg.groups)) { updateGroupsSyncInfo(); return false; }
  const at = Number(lg.at || 0);
  const localGroups = (state.groups || []).map(x => String(x || '').trim()).filter(Boolean);
  // Список групп в общей базе — единственный источник истины. Никаких
  // сравнений «чей timestamp новее»: если часы телефона спешат, его старая
  // копия списка навсегда считалась бы «новее» базы и никогда не обновилась.
  // Свои неотправленные изменения не трогаем — вдруг это ещё не ушло в базу.
  const ownEdit = !force && (groupsDirtyNow() || groupsSyncRunning);
  if (ownEdit) { updateGroupsSyncInfo(); return false; }
  // Защита от отката: резервный канал (CDN) может отдать УСТАРЕВШИЙ список
  // с более старой меткой at. Не применяем его поверх более свежего —
  // иначе только что добавленная/удалённая группа «откатится» на телефоне.
  // Обе метки пишет один и тот же источник (устройство, менявшее группы),
  // поэтому их сравнение корректно.
  const localAt = Number(state.groupsAt || 0);
  if (!force && localAt > 0 && at > 0 && at < localAt) {
    updateGroupsSyncInfo();
    return false;
  }
  if (JSON.stringify(lg.groups) === JSON.stringify(localGroups)) {
    state.groupsAt = at;
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
    updateGroupsSyncInfo();
    return false;
  }
  // Принимаем список из общей базы.
  if (groupsRetryTimer) { clearTimeout(groupsRetryTimer); groupsRetryTimer = null; }
  state.groups = lg.groups.slice();
  state.groupsAt = at;
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
  if (!currentUser()) {
    // Экран входа: обновляем список, сохраняя введённое ФИО и выбранную группу.
    const nameVal = document.getElementById('stName')?.value || '';
    const curGroup = document.getElementById('stGroup')?.value || '';
    renderAuth();
    try {
      if (nameVal) document.getElementById('stName').value = nameVal;
      const sel = document.getElementById('stGroup');
      if (sel && curGroup) sel.value = curGroup;
    } catch (e) {}
  } else {
    const ae = document.activeElement;
    const typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '');
    const modalOpen = !document.getElementById('modalBg')?.hidden;
    if (!typing && !modalOpen) renderScreen();
  }
  updateGroupsSyncInfo();
  return true;
}

// Кнопка «Обновить группы сейчас» — принудительно перечитать список из базы.
async function refreshGroupsNow() {
  const A = window.SupabaseAdapter;
  if (!A || !A.enabled()) { toast('Общая база не настроена', 'err'); return; }
  toast('Обновляем список групп…', 'ok');
  // Если сейчас идёт обычный опрос — дождёмся его завершения.
  for (let i = 0; i < 40 && syncGroupsLight._busy; i++) await new Promise(r => setTimeout(r, 500));
  const changed = await syncGroupsLight(true);
  updateGroupsSyncInfo();
  if (changed) toast('Список групп обновлён', 'ok');
  else toast('Список уже актуальный или база недоступна', 'err');
}
function addGroup() {
  const inp = document.getElementById('newGroupName');
  const v = String(inp && inp.value || '').trim();
  if (!v) { toast('Введите название группы', 'err'); return; }
  // Сразу локально (не ждём сеть)
  const r = groupsLocalApply({ type: 'add', name: v });
  if (!r.changed) { toast('Такая группа уже есть', 'err'); return; }
  queueGroupsSync();
  toast('Группа добавлена', 'ok');
}
function delGroup(arg) {
  // Принимаем и имя группы, и её индекс (совместимость со старыми кнопками).
  let g;
  if (typeof arg === 'number') g = (state.groups || [])[arg];
  else g = String(arg === undefined || arg === null ? '' : arg);
  if (!g || !(state.groups || []).includes(g)) return;
  // Без confirm(): в мобильных браузерах/WebView диалог confirm() часто
  // блокируется и возвращает false — из-за этого удаление групп молча
  // отменялось. Удаляем сразу, вернуть группу можно той же кнопкой «Добавить».
  groupsLocalApply({ type: 'remove', name: g });
  queueGroupsSync();
  toast('Группа удалена', 'ok');
}
function addGroupsFromStudents() {
  const candidates = [];
  (state.users || []).forEach(u => {
    if (u.role !== 'student') return;
    const g = String(u.group || '').trim();
    if (g && !candidates.includes(g)) candidates.push(g);
  });
  const r = groupsLocalApply({ type: 'addMany', names: candidates });
  if (!r.changed) { toast('Новых групп у студентов нет', 'err'); return; }
  queueGroupsSync();
  toast('Добавлено групп: ' + r.added, 'ok');
}

/* ============================================================
   RENDERING
   ============================================================ */
let view = 'home';
let activeFolder = null;
let quizTasks = [];
let quizIndex = 0;
let quizScore = 0;
let flashCards = [];
let cardIndex = 0;
let miniTab = 'metal';
let genQuizFolder = null;
let openTasks = [];
let openIndex = 0;
let openScoreRaw = 0;
let genOpenFolder = null;
let dictSelectedStudent = null;
let examView = 'list';        // 'list' | 'ticket' | 'answer'
let currentExamId = null;
let currentTicket = null;
let currentIssuedId = null;   // id выдачи текущего билета

const ACCENT_THEMES = {
  orange: { accent: '#ff8a00', accent2: '#ffb300', glow: 'rgba(255,138,0,.35)' },
  blue: { accent: '#38bdf8', accent2: '#7dd3fc', glow: 'rgba(56,189,248,.35)' },
  green: { accent: '#22c55e', accent2: '#86efac', glow: 'rgba(34,197,94,.35)' },
  red: { accent: '#ef4444', accent2: '#fca5a5', glow: 'rgba(239,68,68,.35)' },
  purple: { accent: '#a855f7', accent2: '#d8b4fe', glow: 'rgba(168,85,247,.35)' }
};

// Реестр иконок приложения. Преподаватель может менять их в Конструкторе.
const DEFAULT_ICONS = {
  navHome: '⚡', navCourses: '📚', navMini: '🧰', navAssistant: '🤖',
  navProgress: '📈', navFeedback: '✉️', navAnalytics: '📊', navBuilder: '🛠️', navAdmin: '⚙️',
  navExams: '🎓',
  miniMetal: '🛠', miniCurrent: '⚡', miniDict: '📖', miniGost: '📜', miniMetals: '🧲', miniSafety: '🦺',
  folder: '📁', subfolder: '📂', doc: '📄', file: '📎', lock: '🔒', unlock: '🔓', term: '🔤',
  gostPdf: '📕', gostDoc: '📘', gostRtf: '📙', gostImage: '🖼️', gostGeneric: '📄',
  metal: '🧲', student: '👤', done: '✅', fail: '❌', star: '⭐', note: '📝'
};

function icon(key) {
  const custom = state.settings.icons && state.settings.icons[key];
  if (custom) return custom;
  return DEFAULT_ICONS[key] || '🔹';
}

// Список иконок, доступных для редактирования в Конструкторе
const ICON_EDITOR_KEYS = [
  { key: 'navHome', label: 'Главная' },
  { key: 'navCourses', label: 'Обучение' },
  { key: 'navMini', label: 'Мини-приложения' },
  { key: 'navAssistant', label: 'Помощник' },
  { key: 'navProgress', label: 'Прогресс' },
  { key: 'navFeedback', label: 'Обратная связь' },
  { key: 'navAnalytics', label: 'Анализ студентов' },
  { key: 'navBuilder', label: 'Конструктор' },
  { key: 'navAdmin', label: 'Преподавателю' },
  { key: 'miniMetal', label: 'Калькулятор металла' },
  { key: 'miniCurrent', label: 'Сила тока' },
  { key: 'miniDict', label: 'Словарь' },
  { key: 'miniGost', label: 'ГОСТы' },
  { key: 'miniMetals', label: 'Металлы' },
  { key: 'miniSafety', label: 'Безопасность' },
  { key: 'folder', label: 'Папка' },
  { key: 'subfolder', label: 'Подпапка' },
  { key: 'doc', label: 'Документ' },
  { key: 'file', label: 'Файл' },
  { key: 'lock', label: 'Заблокировано' },
  { key: 'unlock', label: 'Разблокировано' },
  { key: 'term', label: 'Термин словаря' },
  { key: 'gostPdf', label: 'ГОСТ PDF' },
  { key: 'gostDoc', label: 'ГОСТ Word' },
  { key: 'gostRtf', label: 'ГОСТ RTF' },
  { key: 'gostImage', label: 'ГОСТ изображение' },
  { key: 'gostGeneric', label: 'ГОСТ (другой)' },
  { key: 'metal', label: 'Металлы и сплавы' },
  { key: 'student', label: 'Студент' },
  { key: 'done', label: 'Выполнено' },
  { key: 'fail', label: 'Не выполнено' },
  { key: 'star', label: 'Звезда' },
  { key: 'note', label: 'Заметка' }
];

const NAV = [
  { id: 'home', label: 'Главная', icokey: 'navHome' },
  { id: 'courses', label: 'Обучение', icokey: 'navCourses' },
  { id: 'exams', label: 'Электронные экзамены', icokey: 'navExams' },
  { id: 'mini', label: 'Мини-приложения', icokey: 'navMini', studentVis: () => state.settings.showMini },
  { id: 'assistant', label: 'Помощник', icokey: 'navAssistant', studentVis: () => state.settings.showAssistant },
  { id: 'progress', label: 'Прогресс', icokey: 'navProgress', studentVis: () => state.settings.showProgress },
  { id: 'feedback', label: 'Обратная связь', icokey: 'navFeedback', studentVis: () => state.settings.showFeedback },
  { id: 'analytics', label: 'Анализ студентов', icokey: 'navAnalytics', adminOnly: true },
  { id: 'builder', label: 'Конструктор', icokey: 'navBuilder', adminOnly: true },
  { id: 'admin', label: 'Преподавателю', icokey: 'navAdmin', adminOnly: true }
];

function render() {
  load0();
  const u = currentUser();
  if (!u) { renderAuth(); return; }
  renderNav();
  renderScreen();
}

function load0() { if (!state) load(); }

// ---------- сворачиваемые секции (аккордеоны) ----------
// Храним состояние свёрнутости в памяти вкладки: после перерисовки экрана
// (onclick → render()) раскрытые секции остаются раскрытыми.
// Значения: true — раскрыто, false/undefined — свёрнуто.
const openSections = {};

// Сворачиваемая карточка-аккордеон. key — уникальный ключ секции
// (например 'builder-icons'), title — заголовок, body — внутренний HTML.
// По умолчанию раскрыта; opts.defaultOpen = false — свёрнута изначально.
function accCard(key, title, body, opts) {
  opts = opts || {};
  const dflt = opts.defaultOpen !== false;
  const open = (openSections[key] === undefined) ? dflt : openSections[key];
  return `<details class="card mb acc-card" data-acc="${esc(key)}"${open ? ' open' : ''}>
    <summary class="acc-sum"><span class="acc-title">${title}</span></summary>
    <div class="acc-body">${body}</div>
  </details>`;
}

// Сохранять состояние раскрытия карточек (событие toggle не всплывает,
// поэтому ловим его на фазе перехвата на документе — один раз на всё приложение).
function initAccordions() {
  if (window.__accBound) return;
  window.__accBound = true;
  document.addEventListener('toggle', (e) => {
    const d = e.target;
    if (d && d.matches && d.matches('details[data-acc]')) openSections[d.dataset.acc] = d.open;
  }, true);
}

// Принудительное обновление приложения: снять старый кэш и service worker,
// сбросить историю синхронизации (чтобы настройки пришли из общей базы) и
// открыть свежую версию. Помогает на телефонах, где приложение «застревает»
// на старой версии из кэша.
async function forceAppUpdate() {
  toast('Обновляем приложение…', 'ok');
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => { try { return r.unregister(); } catch (e) { return null; } }));
    }
  } catch (e) {}
  try {
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (e) {}
  try { localStorage.removeItem('stotis_shared_base'); } catch (e) {}
  // дать время на завершение операций и открыть свежую версию
  setTimeout(() => { location.replace('./?fresh=' + Date.now()); }, 400);
}

function renderAuth() {
  $('#sidebar').innerHTML = '';
  $('#bottomNav').innerHTML = '';
  $('#app').innerHTML = `
    <div class="auth-wrap card">
      <img class="auth-logo" src="${logoSrc()}" alt="логотип" />
      <h2 class="page-title" style="text-align:center">${esc(state.settings.appName)}</h2>
      <p class="page-sub" style="text-align:center">${esc(state.settings.org)}</p>

      <label class="field">👤 Студент — ФИО</label>
      <input id="stName" placeholder="Например: Иванов Иван" />
      <label class="field">🏫 Группа</label>
      ${groupFieldHtml()}
      <p class="small muted" id="authGroupsInfo" style="margin:6px 0 0">${esc(authGroupsStatusText())}</p>
      <button class="btn primary block mt" onclick="studentEnter(document.getElementById('stName').value, document.getElementById('stGroup').value)">Продолжить как студент</button>
      <button class="btn ghost sm block mt" onclick="refreshGroupsNow()">🔄 Обновить список групп</button>
      <p class="small muted" style="text-align:center">Регистрация не нужна — прогресс запомнится по вашему имени и группе.</p>

      <div class="mt" style="border-top:1px solid var(--line); padding-top:14px">
        <label class="field">⚙️ Вход для преподавателя</label>
        <input id="lLogin" placeholder="Логин" />
        <input class="mt" id="lPass" type="password" placeholder="Пароль" />
        <button class="btn arc block mt" onclick="login(document.getElementById('lLogin').value,document.getElementById('lPass').value)">Войти</button>
        <div class="row mt" style="gap:8px">
          <button class="btn ghost sm" onclick="showRecoveryForm()">🔑 Забыли пароль?</button>
          <button class="btn ghost sm" onclick="sendRecoveryEmail()">📧 Код на почту</button>
        </div>
        <button class="btn ghost sm block mt" onclick="forceAppUpdate()">🔄 Обновить приложение</button>
        <p class="small muted" style="text-align:center;margin:10px 0 0">Версия приложения: <b id="appVerLabel">${esc(APP_VERSION)}</b></p>
        ${/netlify\.app$/i.test(location.hostname) ? `<p class="small" style="text-align:center;color:#f59e0b;margin:8px 0 0">⚠️ Вы открываете старую копию сайта. Новый адрес: <a href="https://moisei191.github.io/svarka-stotis/" style="color:var(--accent)">moisei191.github.io/svarka-stotis</a></p>` : ''}
      </div>
    </div>`;
  document.getElementById('stName')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') studentEnter(document.getElementById('stName').value, document.getElementById('stGroup').value); });
  document.getElementById('stGroup')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') studentEnter(document.getElementById('stName').value, document.getElementById('stGroup').value); });
  const lp = document.getElementById('lPass');
  lp?.addEventListener('keydown', (e) => { if (e.key === 'Enter') login(document.getElementById('lLogin').value, lp.value); });
  // Экран входа: сразу подтягиваем свежий список групп (лёгким запросом) —
  // чтобы на телефоне появлялись группы, добавленные на другом устройстве.
  try { syncGroupsLight().catch(() => {}); } catch (e) {}
}

// Показать форму восстановления (ввод кода)
function showRecoveryForm() {
  openModal(`
    <h3>🔑 Восстановление доступа</h3>
    <p class="small muted">Введите код восстановления, заданный в настройках приложения. Код можно запросить на почту ${esc(state.settings.teacherEmail)}.</p>
    <label class="field">Код восстановления</label>
    <input id="recoverCode" placeholder="Например: welding2024" />
    <div class="row mt">
      <button class="btn primary" onclick="adminByRecoveryCode(document.getElementById('recoverCode').value)">Проверить код</button>
      <button class="btn" onclick="closeModal()">Отмена</button>
    </div>`);
  setTimeout(() => document.getElementById('recoverCode')?.focus(), 50);
}
// Обобщённая отправка письма через EmailJS. Возвращает Promise<boolean> (успех).
async function sendViaEmailJS(params) {
  const s = state.settings;
  const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: s.emailjsServiceId,
      template_id: s.emailjsTemplateId,
      user_id: s.emailjsPublicKey,
      template_params: params
    })
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(emailjsErrorMessage(txt) || txt || ('HTTP ' + res.status));
  }
  return true;
}

// Расшифровка типовых ошибок EmailJS в понятный текст
function emailjsErrorMessage(raw) {
  if (!raw) return '';
  const r = String(raw).toLowerCase();
  if (r.includes('public key') || r.includes('public_key')) {
    return 'Неверный «Public Key». Откройте dashboard.emailjs.com/admin/account → раздел «API» (или «Account» → «API Keys»), скопируйте строку Public Key и вставьте её в поле «Public Key» приложения.';
  }
  if (r.includes('service id') || r.includes('service_id') || r.includes('service')) {
    return 'Неверный «Service ID». Проверьте, что скопирован именно Service ID (формат service_xxxx) из раздела Email Services.';
  }
  if (r.includes('template id') || r.includes('template_id') || r.includes('template')) {
    return 'Неверный «Template ID». Проверьте, что скопирован именно Template ID (формат template_xxxx).';
  }
  if (r.includes('gmail') && r.includes('enable less secure')) {
    return 'SMTP-провайдер отклонил вход. Для mail.ru используйте пароль приложения, для gmail — пароль приложения (App Password).';
  }
  return '';
}

// Отправить письмо с кодом восстановления на почту преподавателя.
// Если настроен EmailJS — отправка через REST API; иначе fallback на mailto.
function sendRecoveryEmail() {
  const s = state.settings;
  const email = s.teacherEmail;
  const subject = 'Восстановление доступа — ' + s.appName;
  const body = 'Запрошен код восстановления пароля преподавателя.\nКод: ' + s.recoveryCode;

  if (s.emailjsServiceId && s.emailjsTemplateId && s.emailjsPublicKey) {
    sendViaEmailJS({ to_email: email, subject: subject, message: body, code: s.recoveryCode })
      .then(() => toast('Код отправлен на ' + email, 'ok'))
      .catch((e) => toast('Не удалось отправить: ' + e.message, 'err'));
    toast('Отправка письма…', 'ok');
    return;
  }
  fallbackMailto(email, subject, body);
}

// Тестовое письмо для проверки связки EmailJS → SMTP
function sendTestEmail() {
  const s = state.settings;
  const email = s.teacherEmail;
  const toEmail = (document.getElementById('testEmailTo')?.value || email).trim();
  if (!toEmail) { toast('Укажите адрес получателя', 'err'); return; }
  if (!s.emailjsServiceId || !s.emailjsTemplateId || !s.emailjsPublicKey) {
    toast('Сначала введите Service ID, Template ID и Public Key', 'err');
    return;
  }
  const btnToast = toast('Отправка тестового письма…', 'ok');
  sendViaEmailJS({
    to_email: toEmail,
    subject: 'Тест — ' + s.appName,
    message: 'Тестовое письмо из Конструктора приложения. Если вы его видите — EmailJS и SMTP настроены верно.',
    code: 'TEST-OK'
  })
    .then(() => toast('Тестовое письмо отправлено на ' + toEmail, 'ok'))
    .catch((e) => toast('Ошибка отправки: ' + e.message, 'err'));
}
function fallbackMailto(email, subject, body) {
  window.location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  toast('EmailJS не настроен — открываю почтовый клиент', 'ok');
}

function renderNav() {
  const u = currentUser();
  const admin = isAdmin();
  const items = admin
    ? NAV
    : NAV.filter(n => !n.adminOnly && (n.studentVis === undefined || n.studentVis()));
  $('#sidebar').innerHTML = `
    <div class="brand">
      <img class="logo" src="${logoSrc()}" alt="" />
      <div><h1>${esc(state.settings.appName)}</h1><div class="sub">${esc(state.settings.org)}</div></div>
    </div>
    ${items.map(n => `<button class="nav-item ${view === n.id ? 'active' : ''}" data-nav="${n.id}"><span class="ico">${icon(n.icokey)}</span>${n.label}</button>`).join('')}
    <div class="side-foot">
      <div class="role-chip">Роль: <b>${u.role === 'admin' ? 'Преподаватель' : 'Студент'}</b><br><span class="small">${esc(u.name)}${u.group ? ' · ' + esc(u.group) : ''}</span></div>
      <button class="btn ghost sm block" onclick="toggleTheme()">${state.theme === 'dark' ? '☀️ Светлая тема' : '🌙 Тёмная тема'}</button>
      <button class="btn ghost sm block" onclick="logout()">Выйти</button>
    </div>`;
  // В нижнем меню — ВСЕ разделы (прокручивается по горизонтали).
  // Раньше показывались только первые 5, и преподаватель с телефона не мог
  // попасть в «Конструктор» и «Преподавателю» (они в конце списка).
  $('#bottomNav').innerHTML = items.map(n => `
    <button data-nav="${n.id}" class="${view === n.id ? 'active' : ''}"><span class="bico">${icon(n.icokey)}</span>${n.label}</button>`).join('');
  document.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => {
    const target = b.dataset.nav;
    // уход с экзамена через меню сбрасывает взят билет
    if (target !== 'exams' && (examView === 'ticket' || examView === 'answer') && currentTicket) {
      resetExam();
    }
    view = target; renderNav(); renderScreen(); window.scrollTo(0, 0);
  }));
}

function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  document.body.className = state.theme === 'light' ? 'light' : '';
  save();
  renderNav();
}

// Встроенный в сайт логотип (window.SITE_LOGO из site-logo.js).
// Нужен, чтобы картинка появлялась даже без связи с общей базой.
function siteLogo() {
  return (typeof window !== 'undefined' && window.SITE_LOGO) ? window.SITE_LOGO : '';
}
function siteLogoAt() {
  return (typeof window !== 'undefined' && window.SITE_LOGO_AT) ? window.SITE_LOGO_AT : 0;
}

// Актуальный логотип (загруженный преподавателем, встроенный в сайт или стандартный)
function logoSrc() {
  const cur = state.settings.logo;
  const built = siteLogo();
  // Если встройка новее локальной картинки/сброса — показываем её
  if (built && siteLogoAt() > (state.settings.logoAt || 0)) return built;
  return cur || 'icon.svg';
}

// Применить акцентный цвет темы на страницу (CSS-переменные)
function applyAccent(accent) {
  const t = ACCENT_THEMES[accent] || ACCENT_THEMES.orange;
  const root = document.documentElement;
  root.style.setProperty('--accent', t.accent);
  root.style.setProperty('--accent-2', t.accent2);
  root.style.setProperty('--glow', t.glow);
}

function topbar(title, sub) {
  return `
    <div class="topbar"><img class="logo" src="${logoSrc()}" alt=""/><h1>${esc(title)}</h1>
      <button class="btn ghost sm theme-btn" onclick="toggleTheme()">${state.theme === 'dark' ? '☀️' : '🌙'}</button>
    </div>
    <div class="hero-glow mb">
      <h1 class="page-title title-glow"><span class="spark-icon">⚡</span> ${esc(title)}</h1>
      ${sub ? `<p class="page-sub">${sub}</p>` : ''}
    </div>`;
}

function renderScreen() {
  const app = $('#app');
  const u = currentUser();
  const admin = isAdmin();
  // Защита: студент не должен попадать в скрытые разделы
  if (!admin) {
    if (view === 'mini' && !state.settings.showMini) view = 'home';
    if (view === 'assistant' && !state.settings.showAssistant) view = 'home';
    if (view === 'progress' && !state.settings.showProgress) view = 'home';
    if (view === 'feedback' && !state.settings.showFeedback) view = 'home';
  }
  switch (view) {
    case 'home': app.innerHTML = screenHome(u); break;
    case 'courses': app.innerHTML = screenCourses(u); break;
    case 'exams': app.innerHTML = screenExams(u); break;
    case 'mini': app.innerHTML = screenMini(); break;
    case 'assistant': app.innerHTML = screenAssistant(); break;
    case 'progress': app.innerHTML = screenProgress(u); break;
    case 'feedback': app.innerHTML = screenFeedback(u); break;
    case 'analytics': app.innerHTML = isAdmin() ? screenAnalytics() : screenHome(u); break;
    case 'builder': app.innerHTML = isAdmin() ? screenBuilder() : screenHome(u); break;
    case 'admin': app.innerHTML = isAdmin() ? screenAdmin() : screenHome(u); break;
    default: app.innerHTML = screenHome(u);
  }
  afterRender();
}

/* ============================================================
   SCREENS
   ============================================================ */
const HOME_BANNERS = ['banners/banner1.svg', 'banners/banner2.svg', 'banners/banner3.svg', 'banners/banner4.svg', 'banners/banner5.svg'];

// Баннер на главной: своя картинка преподавателя, иначе ежедневная из набора
function homeBannerSrc() {
  if (state.settings.bannerImage) return state.settings.bannerImage;
  const day = Math.floor(Date.now() / 86400000);
  return HOME_BANNERS[day % HOME_BANNERS.length];
}
// Приветствие в зависимости от времени суток
function greetingText() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Доброе утро';
  if (h >= 12 && h < 18) return 'Добрый день';
  if (h >= 18 && h < 23) return 'Добрый вечер';
  return 'Доброй ночи';
}
// Загрузка своей картинки для баннера (преподаватель)
function uploadBannerImage(input) {
  const f = input && input.files && input.files[0];
  if (!f) return;
  if (!/^image\//.test(f.type)) { toast('Выберите изображение (PNG/JPG/WebP)', 'err'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const raw = String(reader.result || '');
    if (f.type === 'image/svg+xml' || raw.startsWith('data:image/svg+xml')) {
      if (raw.length > 200000) { toast('SVG слишком большой (до 200 КБ)', 'err'); return; }
      state.settings.bannerImage = raw;
      save(); flushShared(); toast('Картинка баннера обновлена', 'ok'); render();
      return;
    }
    const img = new Image();
    img.onload = () => {
      // баннер: до 900px по ширине и не больше ~60 КБ (чтобы надёжно уходил в облако)
      const dataUrl = compressToDataUrl(img, 900, 60000, true);
      if (!dataUrl) { toast('Не удалось уменьшить изображение', 'err'); return; }
      state.settings.bannerImage = dataUrl;
      save(); flushShared(); toast('Картинка баннера обновлена', 'ok'); render();
    };
    img.onerror = () => toast('Не удалось прочитать изображение', 'err');
    img.src = raw;
  };
  reader.readAsDataURL(f);
}
function removeBannerImage() {
  if (!confirm('Вернуть ежедневную смену картинок?')) return;
  state.settings.bannerImage = null;
  save(); flushShared(); toast('Баннер вернётся к ежедневной смене', 'ok'); render();
}
// Подставить плейсхолдеры в настраиваемый текст баннера
function bannerText(template, u) {
  return String(template || '')
    .replace(/\{name\}/g, u.name || 'студент')
    .replace(/\{group\}/g, u.group || '')
    .replace(/\{org\}/g, state.settings.org || '')
    .replace(/\{greeting\}/g, greetingText());
}
function bannerTitleFor(u) {
  const t = state.settings.bannerTitle;
  if (t && t.trim()) return bannerText(t, u);
  return greetingText() + ', ' + (u.name || 'студент') + '! 👋';
}
function bannerSubFor(u) {
  const t = state.settings.bannerSub;
  if (t && t.trim()) return bannerText(t, u);
  return state.settings.org + ' · осваиваем сварочное дело вместе 🔥';
}

function screenHome(u) {
  const admin = isAdmin();
  const today = dailyProgress(u.id);
  const st = studentStats(u.id);
  const badge = unclaimedPrize(u.id);
  const banner = homeBannerSrc();
  return `
    ${topbar('Главная', admin ? 'Панель преподавателя — управление обучением' : 'Панель студента — быстрое обучение и награды')}
    <div class="home-banner mb" style="background-image:url('${esc(banner)}')">
      <div class="home-banner-overlay">
        <h1 class="home-banner-title">${esc(bannerTitleFor(u))}</h1>
        <p class="home-banner-sub">${esc(bannerSubFor(u))}</p>
      </div>
    </div>
    ${(badge && !admin) ? `
      <div class="card mb" style="border-color: var(--accent); animation: pop .4s ease">
        <div class="spread">
          <div><h3 style="margin:0;color:var(--accent)">🏆 Вы получили приз!</h3>
            <p class="small muted" style="margin:4px 0 0">${esc(state.settings.prizeTitle)} — за прохождение курса. Обратитесь к преподавателю.</p></div>
          <button class="btn primary sm" onclick="claimPrize('${escapeAttr(badge)}')">Получить</button>
        </div>
      </div>` : ''}
    ${admin ? '' : `
    <div class="grid cols-3 mb">
      <div class="card metric orange"><div class="num">${st.points}</div><div class="lbl">баллов</div></div>
      <div class="card metric arc"><div class="num">${st.stars}</div><div class="lbl">звёзд</div></div>
      <div class="card metric green"><div class="num">${st.done}/${st.total}</div><div class="lbl">курсы пройдены</div></div>
    </div>

    <h3 class="section-title">📅 Ежедневное задание <span class="small muted">(по материалу курса «Обучение»)</span></h3>
    <div class="card mb">
      <div id="dailyBox"></div>
    </div>

    `}
    <h3 class="section-title">🧰 Быстрый доступ</h3>
    <div class="grid cols-2">
      ${miniTilesForHome().slice(0, 6).map(t => tileHTML(t)).join('')}
    </div>`;
}

function dailyProgress(userId) {
  const d = state.daily[userId];
  return (d && d.date === dayKey()) ? d : null;
}

// Ежедневные задания: два задания в день (викторина + заполнение пропуска),
// строятся из материалов курса. Каждый день меняются (день задаёт смещение).
function dailyTasks() {
  const day = Math.floor(Date.now() / 86400000);
  const units = sourceText('__all__').trim();
  const sents = units.split(/[.!?…]+\s*/).map(s => s.replace(/\s+/g, ' ').trim()).filter(s => s.length > 28);
  const blanks = sents.map(blankWord).filter(Boolean);

  if (blanks.length >= 6) {
    // Задание 1: викторина (пропуск слова, 4 варианта)
    const a = blanks[day % blanks.length];
    const bSecond = blanks[(day + Math.floor(blanks.length / 2)) % blanks.length];
    const mk = (target) => {
      const distr = pick(blanks.map(x => x.answer).filter(v => v !== target.answer), 3);
      while (distr.length < 3) distr.push('—');
      const opts = shuffle([target.answer, ...distr]);
      return { type: 'blank', question: 'Вставьте пропущенное слово: «' + target.question + '»', variants: opts, answer: opts.indexOf(target.answer), description: 'Прочитайте материал курса и выберите верное слово.' };
    };
    return [mk(a), mk(bSecond)];
  }

  // Фолбэк — встроенный банк (если курс пуст)
  const t1 = DAILY_TASKS[day % DAILY_TASKS.length];
  const t2 = DAILY_TASKS[(day + 4) % DAILY_TASKS.length];
  return [
    { type: 'quiz', question: t1.q, variants: t1.variants.slice(), answer: t1.answer, description: 'Выберите один правильный ответ. Проверяет знание сварочных терминов и ГОСТов.' },
    { type: 'quiz', question: t2.q, variants: t2.variants.slice(), answer: t2.answer, description: 'Выберите один правильный ответ. Проверяет понимание процесса сварки.' }
  ];
}

function drawDaily() {
  const u = currentUser();
  const admin = isAdmin();
  const done = dailyProgress(u.id);
  const el = $('#dailyBox');
  if (!el) return;   // на главной преподавателя ежедневного задания нет
  if (done) {
    el.innerHTML = `<p>✅ Задания сегодня выполнены: <b>${done.correct}/${done.total}</b> правильно.</p><p class="small muted">Приходите завтра за новой парой заданий и баллами!</p>`;
    return;
  }
  const tasks = dailyTasks();
  const perDone = done ? done.correct : 0;
  el.innerHTML = `
    <div class="daily-head">
      <div class="daily-desc">${admin
        ? '📘 Ежедневная практика — два задания по материалу курса. Вы вошли как преподаватель, поэтому баллы и звёзды не начисляются (режим тестирования).'
        : '📘 Ежедневная практика — два задания по материалу курса. Каждый день они меняются. Ответьте правильно, чтобы получить <b>+' + state.settings.dailyPoints + ' баллов</b> и ⭐.'}</div>
    </div>
    ${tasks.map((t, ti) => `
      <div class="daily-task mb">
        <div class="small muted" style="display:flex;align-items:center;gap:8px">
          <span class="badge ${ti === 0 ? 'arc' : 'warn'}">Задание ${ti + 1}</span>
          <span>${esc(t.description || '')}</span>
        </div>
        <p class="quiz-q" style="font-size:16px">${esc(t.question)}</p>
        <div>${t.variants.map((v, i) => `<button class="opt" data-ti="${ti}" data-i="${i}">${esc(v)}</button>`).join('')}</div>
      </div>`).join('')}`;

  el.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
    const ti = +b.dataset.ti;
    const i = +b.dataset.i;
    const t = tasks[ti];
    const ok = i === t.answer;
    if (admin) {
      // преподаватель: просто отмечаем ответ, без баллов/записей
      b.closest('.daily-task').querySelectorAll('.opt').forEach(x => { x.disabled = true; if (+x.dataset.i === t.answer) x.classList.add('correct'); else if (+x.dataset.i === i && !ok) x.classList.add('wrong'); });
      toast(ok ? '✅ Верно' : '❌ ' + t.variants[t.answer], ok ? 'ok' : 'err');
      return;
    }
    const cur = state.daily[u.id] || { date: dayKey(), correct: 0, total: 0, answered: [] };
    cur.date = dayKey();
    cur.answered = cur.answered || [];
    if (!cur.answered.includes(ti)) {
      cur.answered.push(ti);
      cur.total += 1;
      if (ok) cur.correct += 1;
    }
    state.daily[u.id] = cur;
    if (ok) { addStudentResult(u.id, 'daily', dayKey(), 'Ежедневное задание ' + (ti + 1), 1, 1); }
    save();
    // пометить кнопки
    b.closest('.daily-task').querySelectorAll('.opt').forEach(x => { x.disabled = true; if (+x.dataset.i === t.answer) x.classList.add('correct'); else if (+x.dataset.i === i && !ok) x.classList.add('wrong'); });
    if (ok) { toast('Верно! +' + state.settings.dailyPoints + ' баллов и ⭐', 'ok'); sparks(); }
    else { toast('Неверно. Правильный ответ: ' + t.variants[t.answer], 'err'); }
    if (cur.answered.length >= tasks.length) drawDaily();
  }));
}

function addResult(userId, folderId, matId, title, correct, total) {
  state.results.push({ userId, folderId, matId, title, correct, total, ts: Date.now() });
}

// Записывает результат только для студентов (не преподавателя)
function addStudentResult(userId, folderId, matId, title, correct, total) {
  if (isAdminId(userId)) return;
  addResult(userId, folderId, matId, title, correct, total);
}
// Проверка: является ли userId преподавателем
function isAdminId(userId) {
  const u = state.users.find(x => x.id === userId);
  return !!(u && u.role === 'admin');
}

function unclaimedPrize(userId) {
  const el = state.prizes.find(p => p.userId === userId && !p.claimed);
  return el ? el.folderId : null;
}
function claimPrize(folderId) {
  const u = currentUser();
  const p = state.prizes.find(p => p.userId === u.id && p.folderId === folderId && !p.claimed);
  if (p) { p.claimed = true; save(); toast('Поздравляем! Покажите это экран преподавателю 🎉', 'ok'); sparks(); render(); }
}

/* ---------- courses ---------- */
function childFolders(parentId) {
  return state.folders.filter(f => f.parentId === parentId).sort((a, b) => a.order - b.order);
}
function rootFolders() { return childFolders(null); }

// Материалы конкретной папки (документы внутри папки).
function folderMaterials(folderId) {
  return state.materials.filter(m => m.folderId === folderId).sort((a, b) => (a.order || 0) - (b.order || 0));
}

// Материалы папки + все материалы её вложенных подпапок (для генерации заданий по курсу).
function folderMaterialsDeep(folderId) {
  const ids = new Set([folderId]);
  let changed = true;
  while (changed) {
    changed = false;
    state.folders.forEach(f => { if (ids.has(f.parentId)) { if (!ids.has(f.id)) { ids.add(f.id); changed = true; } } });
  }
  return state.materials.filter(m => ids.has(m.folderId));
}

// Путь (хлебные крошки) к текущей папке.
function folderPath(id) {
  const parts = [];
  let cur = state.folders.find(f => f.id === id);
  let guard = 0;
  while (cur && guard++ < 30) { parts.unshift(cur); cur = state.folders.find(f => f.id === cur.parentId); }
  return parts;
}

function screenCourses(u) {
  const admin = isAdmin();
  const roots = rootFolders();
  return `
    ${topbar('Обучение', 'Курсы с материалами и заданиями')}
    ${admin ? `<div class="row mb"><button class="btn primary" onclick="newFolder(null)">➕ Новый курс</button></div>` : ''}
    ${accCard('courses-root', `${icon('folder')} Курсы <span class="acc-count">${roots.length}</span>`, `<div class="list">
      ${roots.map(f => {
        const done = folderDone(u.id, f.id);
        return `
        <div class="item" data-dt="folder" data-did="${f.id}" draggable="${admin}">
          <div class="ico-lg folder">${f.locked ? icon('lock') : icon('folder')}</div>
          <div class="grow">
            <div class="t">${esc(f.title)} ${f.locked ? '<span class="badge lock">закрыт</span>' : '<span class="badge ok">открыт</span>'} ${done ? '<span class="badge arc">пройдено</span>' : ''}</div>
            <div class="d">${folderStatsLine(f.id)}</div>
          </div>
          <div class="row" style="flex:none; min-width:0">
            ${admin
              ? `<button class="btn ${f.locked ? 'open' : 'closed'} sm" onclick="toggleLockFolder('${f.id}')">${f.locked ? `${icon('unlock')} Курс открыт` : `${icon('lock')} Курс закрыт`}</button>
                 <button class="btn ghost sm" onclick="openFolder('${f.id}')">Открыть</button>
                 <button class="btn ghost sm" onclick="renameFolder('${f.id}')">✏️</button>
                 <button class="btn danger sm" onclick="delFolder('${f.id}')">🗑</button>`
              : (f.locked ? `<button class="btn closed sm" disabled>${icon('lock')} Курс закрыт</button>` : `<button class="btn open sm" onclick="openFolder('${f.id}')">${icon('unlock')} Курс открыт</button>`)}
          </div>
        </div>`;
      }).join('') || '<p class="muted">Курсов пока нет. Нажмите «Новый курс».</p>'}
    </div>`)}`;
}

function folderStatsLine(folderId) {
  const subs = childFolders(folderId);
  const mats = folderMaterials(folderId);
  const totalMats = folderMaterialsDeep(folderId).length;
  return `${subs.length} подпапк· ${mats.length} докум. здесь · всего ${totalMats} материал(ов)`;
}

function folderDescendants(id) {
  const ids = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    state.folders.forEach(f => { if (ids.has(f.parentId)) { if (!ids.has(f.id)) { ids.add(f.id); changed = true; } } });
  }
  return ids;
}

function folderDone(userId, folderId) {
  const q = state.results.filter(r => r.folderId === folderId && r.userId === userId);
  const ok = q.reduce((s, r) => s + r.correct, 0);
  const tot = q.reduce((s, r) => s + r.total, 0);
  return tot > 0 && ok / tot >= state.settings.passRatio;
}

function openFolder(id) {
  activeFolder = id;
  const f = state.folders.find(x => x.id === id);
  if (!f) { gotoCourses(); return; }
  const admin = isAdmin();
  const subs = childFolders(id);
  const mats = folderMaterials(id);
  const crumb = folderPath(id).map(p => `<a href="javascript:void(0)" onclick="openFolder('${p.id}')">${esc(p.title)}</a>`).join(' › ');
  const app = $('#app');
  app.innerHTML = `
    ${topbar(f.title, 'Папка курса')}
    <div class="row mb">
      <button class="btn ghost sm" onclick="${f.parentId ? `openFolder('${f.parentId}')` : 'gotoCourses()'}">← Назад</button>
      <span class="small muted">${crumb}</span>
    </div>
    ${admin ? `<div class="row mb">
      <button class="btn primary sm" onclick="newFolder('${id}')">➕ Подпапка</button>
      <button class="btn arc sm" onclick="addMaterial('${id}')">📄 Добавить документ</button>
      <button class="btn arc sm" onclick="addFileMaterial('${id}')">📎 Загрузить файл (PDF/Word/PPT)</button>
      <button class="btn ${f.locked ? 'open' : 'closed'} sm" onclick="toggleLockFolder('${id}')">${f.locked ? '🔓 Открыть папку' : '🔒 Закрыть папку'}</button>
    </div>
    <p class="small muted mb">💡 Перетаскивайте элементы мышью, чтобы менять порядок; документ можно перетащить в подпапку.</p>` : (f.locked ? '<p class="muted">Эта папка закрыта преподавателем.</p>' : '')}

    ${subs.length ? accCard('folder-' + id + '-folders', `${icon('subfolder')} Папки <span class="acc-count">${subs.length}</span>`, `<div class="list">` +
      subs.map(c => `
        <div class="item" data-dt="folder" data-did="${c.id}" draggable="${admin}">
          <div class="ico-lg subfolder">${c.locked ? icon('lock') : icon('subfolder')}</div>
          <div class="grow"><div class="t">${esc(c.title)} ${c.locked ? '<span class="badge lock">закрыта</span>' : '<span class="badge ok">открыта</span>'}</div>
            <div class="d">${folderStatsLine(c.id)}</div></div>
          <div class="row" style="flex:none; min-width:0">
            ${admin
              ? `<button class="btn ${c.locked ? 'open' : 'closed'} sm" onclick="toggleLockFolder('${c.id}')">${c.locked ? `${icon('unlock')} Открыть` : `${icon('lock')} Закрыть`}</button>
                 <button class="btn ghost sm" onclick="openFolder('${c.id}')">Открыть</button>
                 <button class="btn ghost sm" onclick="renameFolder('${c.id}')">✏️</button>
                 <button class="btn danger sm" onclick="delFolder('${c.id}')">🗑</button>`
              : (c.locked ? `<button class="btn closed sm" disabled>${icon('lock')} Закрыть</button>` : `<button class="btn open sm" onclick="openFolder('${c.id}')">${icon('unlock')} Открыть</button>`)}
          </div>
        </div>`).join('') + `</div>`) : ''}

    ${mats.length ? accCard('folder-' + id + '-docs', `${icon('doc')} Документы <span class="acc-count">${mats.length}</span>`, `<div class="list">` +
      mats.map(m => {
        const lockedM = m.locked;
        const isFile = !!(m.file && m.file.url);
        const canQuiz = m.allowQuiz !== false;
        const canCards = m.allowCards !== false;
        return `
        <div class="item" data-dt="material" data-did="${m.id}" data-folder="${id}" draggable="${admin}">
          <div class="ico-lg ${lockedM ? 'lockeddoc' : 'doc'}">${lockedM ? icon('lock') : (isFile ? icon('file') : icon('doc'))}</div>
          <div class="grow"><div class="t">${esc(m.title)} ${lockedM ? '<span class="badge lock">заблокирован</span>' : '<span class="badge ok">доступен</span>'} ${isFile ? '<span class="badge arc">файл</span>' : ''}</div>
            <div class="d">${isFile ? (esc((m.file.ext || '').toUpperCase()) + ' · ' + esc(m.file.name)) : (esc(m.content.slice(0, 90)) + '…')}</div>
            ${admin ? `<div class="task-toggles">
              <button class="task-toggle ${canQuiz ? 'on' : 'off'}" onclick="toggleMaterialTask('${m.id}','quiz')" title="Тест">🎲 ${canQuiz ? 'вкл' : 'выкл'}</button>
              <button class="task-toggle ${canCards ? 'on' : 'off'}" onclick="toggleMaterialTask('${m.id}','cards')" title="Карточки">🃏 ${canCards ? 'вкл' : 'выкл'}</button>
            </div>` : ''}
          </div>
          <div class="row" style="flex:none; min-width:0">
            ${(admin || !lockedM) ? `<button class="btn sm" onclick="readMaterial('${m.id}')">${isFile ? 'Смотреть' : 'Читать'}</button>` : `<button class="btn sm" disabled>🔒</button>`}
            ${(admin || !lockedM) ? `<button class="btn sm" onclick="downloadMaterial('${m.id}')">⬇️ Скачать</button>` : ''}
            ${(admin || (canQuiz && !lockedM)) ? `<button class="btn arc sm" onclick="genTasks('${m.id}', 'quiz')">🎲 Тест</button>` : ''}
            ${(admin || (canCards && !lockedM)) ? `<button class="btn arc sm" onclick="genTasks('${m.id}', 'cards')">🃏 Карточки</button>` : ''}
            ${admin ? `<button class="btn ${lockedM ? 'open' : 'closed'} sm" onclick="toggleLockMaterial('${m.id}')">${lockedM ? `${icon('unlock')} Открыть` : `${icon('lock')} Закрыть`}</button>
            <button class="btn danger sm" onclick="delMaterial('${m.id}')">🗑</button>` : ''}
          </div>
        </div>`;
      }).join('') + `</div>`) : '<p class="muted">Документов в этой папке пока нет.</p>'}

    ${accCard('folder-' + id + '-tasks', '🎲 Задания по всему курсу', `<div class="grid cols-2">
      <button class="btn arc block" onclick="genTasks('${f.id}', 'quiz')">🎲 Сгенерировать тест</button>
      <button class="btn arc block" onclick="genTasks('${f.id}', 'cards')">🃏 Сгенерировать карточки</button>
      <button class="btn arc block" onclick="genTasks('${f.id}', 'open')">🧠 Открытые вопросы (ИИ)</button>
    </div>`)}`;
}

function readMaterial(id) {
  const m = state.materials.find(x => x.id === id);
  if (!m) return;
  const admin = isAdmin();
  if (m.locked && !admin) { toast('Документ заблокирован преподавателем', 'err'); return; }
  if (m.file && m.file.url) {
    previewDoc(m.file.url, m.title, m.file.ext, m.id);
    return;
  }
  openModal(`<h3>${esc(m.title)}</h3><p style="white-space:pre-wrap; line-height:1.6">${esc(m.content)}</p>
    <div class="row mt"><button class="btn" onclick="closeModal()">Закрыть</button></div>`);
}

// Скачать материал студенту: текстовый документ → .txt, файл → исходный файл.
function downloadMaterial(id) {
  const m = state.materials.find(x => x.id === id);
  if (!m) return;
  const admin = isAdmin();
  if (m.locked && !admin) { toast('Документ заблокирован преподавателем', 'err'); return; }
  if (m.file && m.file.url) {
    // скачать исходный файл
    const a = document.createElement('a');
    a.href = m.file.url;
    a.download = m.file.name || ('материал.' + (m.file.ext || 'bin'));
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('Файл скачивается…', 'ok');
    return;
  }
  // текстовый документ → .txt
  const blob = new Blob([m.title + '\n\n' + (m.content || '')], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (m.title || 'материал').replace(/[\\/:*?"<>|]/g, '_') + '.txt';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Материал скачан', 'ok');
}

/* ---------- admin folder/materials ---------- */
function newFolder(parentId) {
  const p = parentId ? state.folders.find(f => f.id === parentId) : null;
  openModal(`<h3>${p ? 'Новая подпапка' : 'Новый курс'}</h3>
    <label class="field">Название</label>
    <input id="fName" placeholder="Например: Сварка трубопроводов" />
    <div class="row mt"><button class="btn primary" onclick="createFolder('${parentId ? parentId : ''}')">Создать</button><button class="btn" onclick="closeModal()">Отмена</button></div>`);
  setTimeout(() => $('#fName')?.focus(), 50);
}
function createFolder(parentId) {
  const title = $('#fName').value.trim();
  if (!title) { toast('Введите название', 'err'); return; }
  const parent = parentId || null;
  const siblings = childFolders(parent);
  state.folders.push({ id: uid(), title, locked: false, parentId: parent, order: siblings.length });
  save(); closeModal(); toast('Создано', 'ok');
  if (parent) openFolder(parent); else renderScreen();
}
function renameFolder(id) {
  const f = state.folders.find(x => x.id === id);
  openModal(`<h3>Переименовать</h3><label class="field">Название</label><input id="fName" value="${esc(f.title)}" />
    <div class="row mt"><button class="btn primary" onclick="saveRename('${id}')">Сохранить</button><button class="btn" onclick="closeModal()">Отмена</button></div>`);
}
function saveRename(id) {
  const f = state.folders.find(x => x.id === id);
  const v = $('#fName').value.trim();
  if (!v) { toast('Пустое название', 'err'); return; }
  f.title = v; save(); closeModal(); toast('Сохранено', 'ok'); renderScreen();
}
function toggleLockFolder(id) {
  const f = state.folders.find(x => x.id === id);
  f.locked = !f.locked; save();
  toast(f.locked ? 'Курс/папка закрыт(а)' : 'Курс/папка открыт(а)', f.locked ? 'err' : 'ok');
  if (activeFolder === id) openFolder(id); else renderScreen();
}
function toggleLockMaterial(id) {
  const m = state.materials.find(x => x.id === id);
  m.locked = !m.locked; save();
  toast(m.locked ? 'Документ заблокирован' : 'Документ открыт', m.locked ? 'err' : 'ok');
  openFolder(m.folderId);
}
// Включить/выключить тест или карточки у конкретного документа
function toggleMaterialTask(id, kind) {
  const m = state.materials.find(x => x.id === id);
  if (!m) return;
  if (kind === 'quiz') m.allowQuiz = (m.allowQuiz === false) ? true : false;
  else if (kind === 'cards') m.allowCards = (m.allowCards === false) ? true : false;
  save();
  const label = kind === 'quiz' ? 'Тест' : 'Карточки';
  const on = kind === 'quiz' ? (m.allowQuiz !== false) : (m.allowCards !== false);
  toast(label + ': ' + (on ? 'включено' : 'выключено'), 'ok');
  openFolder(m.folderId);
}
function delFolder(id) {
  if (!confirm('Удалить папку вместе со всеми вложенными папками и документами?')) return;
  const ids = folderDescendants(id);
  state.folders = state.folders.filter(x => !ids.has(x.id));
  state.materials = state.materials.filter(m => !ids.has(m.folderId));
  save(); toast('Папка удалена', 'ok');
  activeFolder = null; renderScreen();
}
function addMaterial(folderId) {
  openModal(`<h3>Новый документ</h3>
    <label class="field">Заголовок</label><input id="mTitle" placeholder="Тема материала" />
    <label class="field">Текст документа (используется для генерации заданий)</label>
    <textarea id="mText" rows="7" placeholder="Вставьте текст лекции или материала…"></textarea>
    <div class="row mt"><button class="btn primary" onclick="createMaterial('${folderId}')">Добавить</button><button class="btn" onclick="closeModal()">Отмена</button></div>`);
}
function createMaterial(folderId) {
  const t = $('#mTitle').value.trim();
  const c = $('#mText').value.trim();
  if (!t || !c) { toast('Заполните заголовок и текст', 'err'); return; }
  state.materials.push({ id: uid(), folderId, title: t, content: c, locked: false, order: state.materials.length });
  save(); closeModal(); toast('Документ добавлен', 'ok');
  openFolder(folderId);
}
function delMaterial(id) {
  if (!confirm('Удалить документ?')) return;
  const m = state.materials.find(x => x.id === id);
  state.materials = state.materials.filter(x => x.id !== id);
  save(); toast('Документ удалён', 'ok'); openFolder(m.folderId);
}

/* ---------- task generation ----------
   Источник для генерации определяется по факту наличия id в списках:
   - материал (любой id из state.materials) — задание по одному документу;
   - папка (id из state.folders) — задание по всем документам курса (вместе с подпапками).
   ---------- */
// Определить, является ли id материалом, по факту наличия в списке
// (встроенные документы имеют id "m1".."m4", созданные — случайный id).
function isMaterialId(srcId) {
  return !!(srcId && state.materials.some(m => m.id === srcId));
}

function sourceText(srcId) {
  if (srcId === '__all__') {
    return visibleMaterials().map(m => m.content || '').join('\n');
  }
  if (isMaterialId(srcId)) {
    const m = state.materials.find(x => x.id === srcId);
    return m ? (m.content || '') : '';
  }
  return folderMaterialsDeep(srcId).map(m => m.content || '').join('\n');
}

// Материалы, доступные студенту: документ не заблокирован и лежит
// в цепочке папок, где нет ни одной заблокированной папки.
function visibleMaterials() {
  const lockedChain = new Set();
  const walk = (id) => {
    if (!id) return false;
    if (lockedChain.has(id)) return true;
    const f = state.folders.find(x => x.id === id);
    if (!f) return false;
    if (f.locked || walk(f.parentId)) { lockedChain.add(id); return true; }
    return false;
  };
  return state.materials.filter(m => !m.locked && !walk(m.folderId));
}
function sourceFolderId(srcId) {
  if (isMaterialId(srcId)) { const m = state.materials.find(x => x.id === srcId); return m ? m.folderId : null; }
  return srcId;
}
function sentencesOfText(text) {
  return text.split(/[.!?…]+\s*/).map(s => s.replace(/\s+/g, ' ').trim()).filter(s => s.length > 28);
}
const STOPWORDS = new Set(['который','которые','такой','своих','свои','этого','этом','также','является','основных','основные','процессе','защитного','защитных','металле','металла','металл','через','между','следует','быть','при','для','как','что','это']);
function blankWord(sentence) {
  const words = sentence.split(/\s+/);
  const candidates = words
    .map((w, i) => ({ w: w.replace(/^[\(\[«"'«„]+|[\)\]»"'»]+[.,;:]+$/g, '').replace(/[.,;:]+$/, ''), i }))
    .filter(o => /^[А-Яа-яЁёA-Za-z]{5,}$/.test(o.w) && !STOPWORDS.has(o.w.toLowerCase()));
  candidates.sort((a, b) => b.w.length - a.w.length);
  const pickc = candidates.find(o => o.i > 0 && o.i < words.length - 1) || candidates[0];
  if (!pickc) return null;
  const word = words[pickc.i];
  const clean = pickc.w;
  const blanked = word.replace(clean, '_____');
  words[pickc.i] = blanked;
  return { question: words.join(' '), answer: clean, full: sentence };
}

function buildTasksFromText(text, count) {
  const sents = sentencesOfText(text);
  const blanks = sents.map(blankWord).filter(Boolean);
  if (!blanks.length) return [];
  const chosen = pick(blanks, Math.min(count, blanks.length));
  return chosen.map(b => {
    const distractors = pick(blanks.map(x => x.answer).filter(a => a !== b.answer), 3);
    while (distractors.length < 3) distractors.push('—');
    const opts = shuffle([b.answer, ...distractors]);
    return { type: 'test', question: b.question, options: opts, answer: opts.indexOf(b.answer), full: b.full };
  });
}

function buildCardsFromText(text, count) {
  const sents = sentencesOfText(text);
  const chosen = pick(sents, Math.min(count, sents.length));
  return chosen.map(s => {
    const b = blankWord(s) || { answer: s.split(' ').slice(0, 3).join(' '), full: s, question: s };
    return { front: b.question, back: b.full, answer: b.answer };
  });
}

// Получить текст задания по источнику. Для загруженного файла — асинхронно извлечь с сервера.
async function resolveTaskText(srcId) {
  if (isMaterialId(srcId)) {
    const m = state.materials.find(x => x.id === srcId);
    if (m && m.file && m.file.url) {
      // если уже распознавали ранее — используем кеш без повторного OCR
      if (m.file.ocrText) {
        return { text: m.file.ocrText, file: true, ext: m.file.ext, url: m.file.url };
      }
      const r = await apiCall('/api/preview', { url: m.file.url });
      return { text: r.text || '', file: true, ext: m.file.ext, url: m.file.url };
    }
    return { text: m ? (m.content || '') : '', file: false };
  }
  return { text: sourceText(srcId), file: false };
}

async function genTasks(srcId, kind) {
  const folderId = sourceFolderId(srcId);
  // Проверка доступности теста/карточек для конкретного документа (студент)
  if (!isAdmin() && isMaterialId(srcId)) {
    const m = state.materials.find(x => x.id === srcId);
    if (m) {
      if (kind === 'quiz' && m.allowQuiz === false) { toast('Тест по этой теме отключён преподавателем', 'err'); return; }
      if (kind === 'cards' && m.allowCards === false) { toast('Карточки по этой теме отключены преподавателем', 'err'); return; }
    }
  }
  const resolved = await resolveTaskText(srcId);
  let text = resolved.text.trim();
  if (!text && resolved.file && (resolved.ext === 'pdf' || resolved.ext === 'pptx' || resolved.ext === 'ppt')) {
    // Предложить OCR через MASS AI (распознавание картинок/сканов)
    if (!aiOnline()) { toast('Распознавание доступно только при запуске через сервер (node serve.js)', 'err'); return; }
    openModal(`
      <h3>🤖 Распознать текст через ИИ?</h3>
      <p class="small muted">В документе нет извлекаемого текста (возможно, это сканы или изображения). Приложение отправит изображения на распознавание в MASS AI — это платная операция.</p>
      <div class="row mt">
        <button class="btn primary" onclick="runOcrAndGen('${escapeAttr(srcId)}', '${escapeAttr(kind)}', '${escapeAttr(resolved.url)}')">Распознать (ИИ)</button>
        <button class="btn" onclick="closeModal()">Отмена</button>
      </div>`);
    return;
  }
  if (!text) {
    if (resolved.file) {
      toast('В этом файле нет извлекаемого текста (скан/картинки или бинарный .doc/.ppt).', 'err');
    } else {
      toast('Нет материала для заданий', 'err');
    }
    return;
  }
  finishGenTasks(folderId, kind, text);
}

// Запустить OCR на сервере и затем сгенерировать задания.
// Распознанный текст кешируется в файле материала для повторного использования.
async function runOcrAndGen(srcId, kind, url) {
  closeModal();
  const app = $('#app');
  app.innerHTML = `${topbar('Распознавание через ИИ', 'OCR (MASS AI)')}
    <div class="card" style="text-align:center; padding:30px"><div style="font-size:40px">🖼️</div>
    <p class="muted mt">ИИ распознаёт текст в документе. Это может занять до минуты…</p>
    <div class="bar mt" style="max-width:320px; margin:14px auto 0"><span style="width:60%; animation: ocrbar 1.2s ease-in-out infinite"></span></div></div>`;
  try {
    const r = await apiCall('/api/ocr', { url });
    const text = (r.text || '').trim();
    const folderId = sourceFolderId(srcId);
    if (!text) { toast('Не удалось распознать текст в документе.', 'err'); openFolder(folderId); return; }
    // кешировать OCR-текст в материал, чтобы тесты/карточки генерировались мгновенно
    const m = state.materials.find(x => x.id === srcId);
    if (m && m.file) {
      m.file.ocrText = text;
      save();
    }
    finishGenTasks(folderId, kind, text);
  } catch (e) {
    toast('Ошибка распознавания: ' + e.message, 'err');
    const folderId = sourceFolderId(srcId);
    openFolder(folderId);
  }
}

function finishGenTasks(folderId, kind, text) {
  if (kind === 'open') { genOpenTasksText(folderId, text); return; }
  const tasks = kind === 'quiz' ? buildTasksFromText(text, 8) : [];
  const cards = kind === 'cards' ? buildCardsFromText(text, 10) : [];
  if (kind === 'quiz' && !tasks.length) { toast('Текста слишком мало для теста — добавьте больше материала', 'err'); openFolder(folderId); return; }
  if (kind === 'cards' && !cards.length) { toast('Текста слишком мало для карточек — добавьте больше материала', 'err'); openFolder(folderId); return; }
  if (kind === 'quiz') {
    quizTasks = tasks; quizIndex = 0; quizScore = 0; genQuizFolder = folderId;
    drawQuiz();
  } else {
    flashCards = cards; cardIndex = 0;
    drawCards();
  }
}

/* ---------- открытые вопросы через ИИ ---------- */
function genOpenTasksText(folderId, text) {
  if (!text.trim()) { toast('Нет материала в папке', 'err'); return; }
  if (!aiOnline()) { toast('ИИ доступен только при запуске через сервер (node serve.js)', 'err'); return; }

  const app = $('#app');
  app.innerHTML = `${topbar('Открытые вопросы', 'Генерация с помощью ИИ…')}
    <div class="card" style="text-align:center; padding:30px"><div style="font-size:40px">🤖</div>
    <p class="muted mt">ИИ составляет вопросы по материалу. Это займёт несколько секунд…</p></div>`;

  aiCall('generate', { text })
    .then((r) => {
      const tasksArray = Array.isArray(r.tasks) ? r.tasks : [];
      if (!tasksArray.length) { toast('ИИ не смог составить вопросы. Попробуйте ещё раз.', 'err'); openFolder(folderId); return; }
      openTasks = tasksArray.map((t) => ({ q: t.q, a: t.a, score: 0, feedback: '' }));
      openIndex = 0; openScoreRaw = 0; genOpenFolder = folderId;
      drawOpen();
    })
    .catch((e) => { toast('Ошибка ИИ: ' + e.message, 'err'); openFolder(folderId); });
}

function drawOpen() {
  const app = $('#app');
  if (openIndex >= openTasks.length) {
    const total = openTasks.length;
    const avg = openScoreRaw / total;
    const u = currentUser();
    const correct = openTasks.filter(t => t.score >= state.settings.passRatio).length;
    const pts = Math.round(state.settings.perTaskPoints * correct);
    const admin = isAdmin();
    if (!admin) {
      addResult(u.id, genOpenFolder, 'gen-open', 'Открытые вопросы (ИИ)', correct, total);
    }
    const passed = avg >= state.settings.passRatio;
    if (passed && !admin) awardPrize(u.id, genOpenFolder);
    save();
    app.innerHTML = `
      ${topbar('Результат — открытые вопросы', 'Проверено ИИ')}
      <div class="card mb" style="text-align:center">
        <div style="font-size:52px">${passed ? '🏆' : '📝'}</div>
        <h2>${Math.round(avg * 100)}% точности</h2>
        <p class="muted">${passed ? (admin ? 'Результат зафиксирован (режим преподавателя — без баллов).' : 'Отлично! Ответы засчитаны.') : 'Попробуйте ещё раз после повторения материала.'}</p>
        ${passed && !admin ? `<p class="muted small">+${pts} баллов</p>` : ''}
        <div class="row mt" style="justify-content:center">
          <button class="btn primary" onclick="gotoCourses()">К папкам</button>
        </div>
      </div>
      <div class="list">
        ${openTasks.map(t => `<div class="item"><div class="ico-lg">${t.score >= state.settings.passRatio ? '✅' : '❌'}</div>
          <div class="grow"><div class="t">${esc(t.q)}</div><div class="d">${esc(t.feedback || '')}</div></div>
          <span class="badge ${t.score >= state.settings.passRatio ? 'ok' : 'warn'}">${Math.round(t.score * 100)}%</span></div>`).join('')}
      </div>`;
    if (passed && !admin) sparks();
    return;
  }
  const t = openTasks[openIndex];
  app.innerHTML = `
    ${topbar('Открытый вопрос', `Вопрос ${openIndex + 1} из ${openTasks.length}`)}
    <div class="bar mb" style="margin-bottom:16px"><span style="width:${(openIndex / openTasks.length) * 100}%"></span></div>
    <div class="card">
      <p class="quiz-q">${esc(t.q)}</p>
      <label class="field">Ваш ответ</label>
      <textarea id="openAnswer" rows="5" placeholder="Сформулируйте ответ своими словами…"></textarea>
      <button class="btn primary block mt" onclick="submitOpenAnswer()">Проверить ответ</button>
      <div id="openGrade" class="mt"></div>
    </div>`;
}

function submitOpenAnswer() {
  const ans = document.getElementById('openAnswer')?.value.trim();
  if (!ans) { toast('Напишите ответ', 'err'); return; }
  const t = openTasks[openIndex];
  const box = document.getElementById('openGrade');
  const btn = document.querySelector('button[onclick="submitOpenAnswer()"]');
  if (btn) btn.disabled = true;
  box.innerHTML = '<p class="muted">🤖 ИИ проверяет ответ…</p>';

  aiCall('grade', { question: t.q, expected: t.a, answer: ans })
    .then((r) => {
      const score = Math.max(0, Math.min(1, r.score || 0));
      t.score = score; t.feedback = r.feedback || '';
      openScoreRaw += score;
      box.innerHTML = `<div class="card mt" style="background:${score >= state.settings.passRatio ? 'rgba(34,197,94,.12)' : 'rgba(239,68,68,.12)'}">
        <div class="spread"><b>Оценка: ${Math.round(score * 100)}%</b><button class="btn sm" onclick="nextOpen()">Дальше →</button></div>
        <p class="small mt">${esc(t.feedback || '')}</p>
        <p class="small muted">Эталон: ${esc(t.a)}</p>
      </div>`;
    })
    .catch((e) => { box.innerHTML = `<p class="small" style="color:var(--bad)">Ошибка: ${esc(e.message)}</p>`; if (btn) btn.disabled = false; });
}
function nextOpen() { openIndex++; drawOpen(); }

function drawQuiz() {
  const app = $('#app');
  if (quizIndex >= quizTasks.length) {
    const total = quizTasks.length;
    const ratio = quizScore / total;
    const u = currentUser();
    const pts = state.settings.perTaskPoints * quizScore;
    const admin = isAdmin();
    if (!admin) {
      addResult(u.id, genQuizFolder, 'gen', 'Сгенерированный тест', quizScore, total);
    }
    const passed = ratio >= state.settings.passRatio;
    if (passed && !admin) awardPrize(u.id, genQuizFolder);
    save();
    app.innerHTML = `
      ${topbar('Результат теста', 'Автоматическая проверка завершена')}
      <div class="card mb" style="text-align:center">
        <div style="font-size:52px">${passed ? '🏆' : '📝'}</div>
        <h2>${quizScore} из ${total} правильных</h2>
        <p class="muted">${passed ? (admin ? 'Результат зафиксирован (режим преподавателя — без баллов).' : 'Отлично! Курс засчитан как пройденный.') : 'Попробуйте ещё раз — материал доступен в папке.'}</p>
        ${passed && !admin ? `<p class="muted small">+${pts} баллов</p>` : ''}
        <div class="row mt" style="justify-content:center">
          <button class="btn primary" onclick="gotoCourses()">К папкам</button>
          <button class="btn" onclick="genTasks('${genQuizFolder}','quiz')">Пройти ещё раз</button>
        </div>
      </div>`;
    if (passed && !admin) sparks();
    return;
  }
  const t = quizTasks[quizIndex];
  app.innerHTML = `
    ${topbar('Тест', `Вопрос ${quizIndex + 1} из ${quizTasks.length}`)}
    <div class="bar mb" style="margin-bottom:16px"><span style="width:${(quizIndex / quizTasks.length) * 100}%"></span></div>
    <div class="card">
      <p class="quiz-q">${esc(t.question)}</p>
      <div>${t.options.map((o, i) => `<button class="opt" data-i="${i}">${esc(o)}</button>`).join('')}</div>
    </div>`;
  app.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
    const i = +b.dataset.i;
    const ok = i === t.answer;
    if (ok) quizScore++;
    app.querySelectorAll('.opt').forEach(x => { x.disabled = true; if (+x.dataset.i === t.answer) x.classList.add('correct'); else if (+x.dataset.i === i && !ok) x.classList.add('wrong'); });
    setTimeout(() => { toast(ok ? '✅ Верно' : '❌ ' + esc(t.answer), ok ? 'ok' : 'err'); quizIndex++; if (quizIndex >= quizTasks.length) drawQuiz(); else { drawQuiz(); } }, 900);
  }));
}

function drawCards() {
  const app = $('#app');
  if (cardIndex >= flashCards.length) {
    app.innerHTML = `
      ${topbar('Карточки', 'Запоминание пройдено')}
      <div class="card" style="text-align:center"><div style="font-size:48px">🃏</div><h2>Карточки закончились</h2>
      <button class="btn primary" onclick="gotoCourses()">К папкам</button></div>`;
    return;
  }
  const c = flashCards[cardIndex];
  app.innerHTML = `
    ${topbar('Карточки', `Карточка ${cardIndex + 1} из ${flashCards.length}`)}
    <div class="card" style="text-align:center; padding:34px 22px">
      <div id="flipCard">
        <p class="quiz-q" style="font-size:18px">${esc(c.front)}</p>
        <button class="btn arc mt" onclick="flipCard()">Показать ответ</button>
      </div>
      <div class="row mt" style="justify-content:center">
        <button class="btn ghost" onclick="cardPrev()">← Назад</button>
        <button class="btn primary" onclick="cardNext()">Дальше →</button>
      </div>
    </div>`;
}
function flipCard() {
  const c = flashCards[cardIndex];
  $('#flipCard').innerHTML = `<p class="quiz-q" style="font-size:18px">${esc(c.back)}</p>
    <p class="badge arc">Ответ: ${esc(c.answer)}</p>`;
}
function cardPrev() { if (cardIndex > 0) { cardIndex--; drawCards(); } }
function cardNext() { cardIndex++; drawCards(); }

function awardPrize(userId, folderId) {
  if (!folderDone(userId, folderId)) return;
  if (state.prizes.some(p => p.userId === userId && p.folderId === folderId)) return;
  state.prizes.push({ userId, folderId, claimed: false, ts: Date.now() });
}

/* ---------- stats ---------- */
function studentStats(userId) {
  const rs = state.results.filter(r => r.userId === userId && r.folderId !== 'daily');
  const dictPts = state.dictMarks.filter(m => m.userId === userId).length;
  const points = rs.reduce((s, r) => s + r.correct * state.settings.perTaskPoints, 0) +
    (dailyProgress(userId)?.correct ? state.settings.dailyPoints : 0) + dictPts;
  const stars = rs.reduce((s, r) => s + (r.correct / r.total >= state.settings.passRatio ? 1 : 0), 0) +
    (dailyProgress(userId)?.correct ? 1 : 0);
  const folders = rootFolders().filter(f => !f.locked);
  const done = folders.filter(f => folderDone(userId, f.id)).length;
  return { points, stars, done, total: folders.length, dictPts };
}

function screenProgress(u) {
  const st = studentStats(u.id);
  const rs = state.results.filter(r => r.userId === u.id).slice().reverse().slice(0, 12);
  const pct = st.total ? Math.round(st.done / st.total * 100) : 0;
  const examAnswers = (state.examAttempts || []).filter(a => a.userId === u.id).slice().reverse();
  return `
    ${topbar('Прогресс', 'Шкала обучения и история')}
    <div class="card mb">
      <div class="spread mb"><h3 style="margin:0">Общий прогресс курсов</h3><b>${pct}%</b></div>
      <div class="bar mb"><span style="width:${pct}%"></span></div>
      <div class="grid cols-3">
        <div class="metric orange"><div class="num">${st.points}</div><div class="lbl">баллов</div></div>
        <div class="metric arc"><div class="num">${st.stars}</div><div class="lbl">звёзд</div></div>
        <div class="metric green"><div class="num">${st.done}/${st.total}</div><div class="lbl">курсы</div></div>
      </div>
    </div>
    <div class="grid cols-4 mb">
      ${rootFolders().filter(f => !f.locked).map(f => {
        const d = folderDone(u.id, f.id);
        return `<div class="card" style="text-align:center"><div style="font-size:26px">${d ? icon('done') : icon('folder')}</div><div class="small">${esc(f.title)}</div></div>`;
      }).join('')}
    </div>

    <h3 class="section-title">🎓 Оценки за экзамены</h3>
    <div class="card mb">
      ${examAnswers.length ? `
        <div class="list">
          ${examAnswers.map(a => `
            <div class="item">
              <div class="ico-lg ${a.grade ? 'doc' : 'lockeddoc'}">${a.grade ? '🎓' : '📝'}</div>
              <div class="grow">
                <div class="t">${esc(a.examTitle || '')} — Билет № ${esc(String(a.ticketNumber))}</div>
                <div class="d">${new Date(a.ts).toLocaleString('ru-RU')}</div>
              </div>
              ${a.grade
                ? `<span class="badge ${gradeBadge(a.grade)}">${gradeLabel(a.grade)}</span>`
                : '<span class="badge warn">на проверке</span>'}
            </div>`).join('')}
        </div>` : '<p class="muted">Вы ещё не сдавали экзамены.</p>'}
    </div>

    <h3 class="section-title">История выполненного</h3>
    <div class="list">
      ${rs.map(r => `<div class="item"><div class="ico-lg">${r.correct === r.total ? icon('star') : icon('note')}</div>
        <div class="grow"><div class="t">${esc(r.title)}</div><div class="d">${new Date(r.ts).toLocaleString('ru-RU')}</div></div>
        <span class="badge ${r.correct === r.total ? 'ok' : 'warn'}">${r.correct}/${r.total}</span></div>`).join('') || '<p class="muted">Пока нет выполненных заданий.</p>'}
    </div>`;
}

/* ============================================================
   MINI APPS
   ============================================================ */
function screenMini() {
  return `
    ${topbar('Мини-приложения', 'Полезные инструменты сварщика')}
    <div class="tabs mb">
      ${[
        { id: 'metal', l: `${icon('miniMetal')} Калькулятор металла` },
        { id: 'current', l: `${icon('miniCurrent')} Сила тока` },
        { id: 'dict', l: `${icon('miniDict')} Словарь` },
        { id: 'gost', l: `${icon('miniGost')} ГОСТы` },
        { id: 'metals', l: `${icon('miniMetals')} Металлы` },
        { id: 'safety', l: `${icon('miniSafety')} Безопасность` }
      ].map(t => `<div class="tab ${miniTab === t.id ? 'active' : ''}" onclick="setMiniTab('${t.id}')">${t.l}</div>`).join('')}
    </div>
    <div id="miniBody"></div>`;
}
function setMiniTab(t) { miniTab = t; renderScreen(); }

function drawMini() {
  const el = $('#miniBody');
  if (!el) return;
  el.innerHTML = {
    metal: miniMetal(),
    current: miniCurrent(),
    dict: miniDict(),
    gost: miniGost(),
    metals: miniMetals(),
    safety: miniSafety()
  }[miniTab];
  if (miniTab === 'dict') bindDictSearch();
  if (miniTab === 'current') bindCurrent();
  if (miniTab === 'metal') bindMetal();
}

function tileHTML(t) {
  const locked = t.locked ? '<span class="lock-ico">🔒</span>' : '';
  return `<button class="tile" onclick="${t.onclick}">${locked}<span class="tico">${t.ico}</span><span class="tt">${esc(t.t)}</span><span class="td">${esc(t.d)}</span></button>`;
}

function miniTilesForHome() {
  return [
    { ico: icon('miniMetal'), t: 'Калькулятор металла', d: 'Вес заготовок', locked: false, onclick: "gotoMini('metal')" },
    { ico: icon('miniCurrent'), t: 'Сила сварочного тока', d: 'MMA · TIG · MIG/MAG', locked: false, onclick: "gotoMini('current')" },
    { ico: icon('miniDict'), t: 'Словарь сварщика', d: 'Термины и определения', locked: false, onclick: "gotoMini('dict')" },
    { ico: icon('miniGost'), t: 'ГОСТы', d: '5264-80, 14771-76 и др.', locked: false, onclick: "gotoMini('gost')" },
    { ico: icon('miniMetals'), t: 'Металлы и сплавы', d: 'Справочник по сварке', locked: false, onclick: "gotoMini('metals')" },
    { ico: icon('miniSafety'), t: 'Безопасность', d: 'Основные требования', locked: false, onclick: "gotoMini('safety')" }
  ];
}
function gotoMini(tab) { view = 'mini'; miniTab = tab; renderNav(); renderScreen(); window.scrollTo(0, 0); }
function gotoCourses() { view = 'courses'; activeFolder = null; renderNav(); renderScreen(); window.scrollTo(0, 0); }

function miniMetal() {
  return `<div class="card">
    <h3>Расчёт веса металла</h3>
    <label class="field">Форма</label>
    <select id="mShape">
      <option value="plate">Лист / пластина</option>
      <option value="rod">Пруток (круг)</option>
    </select>
    <label class="field">Материал</label>
    <select id="mMat">${METALS.map(m => `<option value="${m.density}">${esc(m.name)} (${m.density} г/см³)</option>`).join('')}</select>
    <div id="mDims"></div>
    <label class="field">Плотность (г/см³)</label>
    <input id="mDensity" type="number" step="0.01" value="7.85" />
    <button class="btn primary block mt" onclick="calcMetal()">Рассчитать вес</button>
    <div id="mRes" class="mt" style="text-align:center; font-size:18px"></div>
  </div>`;
}
function bindMetal() {
  const draw = () => {
    const shape = $('#mShape').value;
    $('#mDims').innerHTML = shape === 'plate'
      ? `<label class="field">Длина (мм)</label><input id="mL" type="number" value="1000" />
         <label class="field">Ширина (мм)</label><input id="mW" type="number" value="500" />
         <label class="field">Толщина (мм)</label><input id="mT" type="number" value="5" />`
      : `<label class="field">Диаметр (мм)</label><input id="mD" type="number" value="20" />
         <label class="field">Длина (мм)</label><input id="mL" type="number" value="1000" />`;
  };
  draw();
  $('#mShape').addEventListener('change', draw);
  $('#mMat').addEventListener('change', () => { $('#mDensity').value = $('#mMat').value; });
}
function calcMetal() {
  const dens = parseFloat($('#mDensity').value) || 7.85;
  const shape = $('#mShape').value;
  let vol; // cm3
  if (shape === 'plate') {
    const L = parseFloat($('#mL').value) / 10, W = parseFloat($('#mW').value) / 10, T = parseFloat($('#mT').value) / 10;
    vol = L * W * T;
  } else {
    const d = parseFloat($('#mD').value) / 10, L = parseFloat($('#mL').value) / 10;
    vol = Math.PI * (d / 2) ** 2 * L;
  }
  const kg = vol * dens / 1000;
  $('#mRes').innerHTML = `Вес ≈ <b>${kg.toFixed(2)} кг</b>`;
}

function miniCurrent() {
  return `<div class="card">
    <h3>Расчёт силы сварочного тока</h3>
    <div class="grid cols-2">
      <div><label class="field">Способ сварки</label>
      <select id="cMode">
        <option value="mma">Ручная дуговая (ММА / РДС)</option>
        <option value="tig">Аргонодуговая (TIG)</option>
        <option value="mig">Полуавтоматическая (MIG/MAG)</option>
      </select></div>
      <div><label class="field">Род тока</label>
      <select id="cKind"><option value="dc">Постоянный (DC)</option><option value="ac">Переменный (AC)</option></select></div>
      <div><label class="field">Полярность</label>
      <select id="cPol"><option value="straight">Прямая (электрод −)</option><option value="reverse" selected>Обратная (электрод +)</option></select></div>
      <div><label class="field">Пространственное положение</label>
      <select id="cPos"><option value="lower">Нижнее</option><option value="vertical">Вертикальное</option><option value="horizontal">Горизонтальное</option><option value="overhead">Потолочное</option></select></div>
    </div>
    <div id="cParams"></div>
    <button class="btn primary block mt" onclick="calcCurrent()">⚡ Рассчитать ток</button>
    <div id="cRes" class="card mt" style="display:none"></div>
  </div>`;
}
function bindCurrent() {
  const draw = () => {
    const m = $('#cMode').value;
    $('#cParams').innerHTML = m === 'mma'
      ? `<div class="grid cols-2">
           <div><label class="field">Диаметр электрода (мм)</label><select id="cD"><option>2</option><option>3</option><option selected>4</option><option>5</option><option>6</option></select></div>
           <div><label class="field">Толщина металла (мм)</label><input id="cT" type="number" value="4" /></div>
           <div><label class="field">Скос кромок</label><select id="cBevel"><option>Без скоса</option><option>V-образный</option><option>X-образный</option><option>U-образный</option></select></div>
           <div><label class="field">Сортамент металла</label><select id="cGrade"><option>Углеродистая сталь</option><option>Низколегированная сталь</option><option>Нержавеющая сталь</option></select></div>
         </div>`
      : `<div class="grid cols-2">
           <div><label class="field">Толщина металла (мм)</label><input id="cT" type="number" value="3" /></div>
           <div><label class="field">${m === 'tig' ? 'Диаметр вольфрамового электрода (мм)' : 'Диаметр проволоки (мм)'}</label><select id="cDia">${m === 'tig'
             ? '<option>1.6</option><option selected>2.4</option><option>3.2</option><option>4</option>'
             : '<option>0.8</option><option selected>1.0</option><option>1.2</option><option>1.6</option>'}</select></div>
           <div><label class="field">Скос кромок</label><select id="cBevel"><option>Без скоса</option><option>V-образный</option><option>X-образный</option><option>U-образный</option></select></div>
           <div><label class="field">Сортамент металла</label><select id="cGrade"><option>Углеродистая сталь</option><option>Алюминий и сплавы</option><option>Нержавеющая сталь</option><option>Медь и сплавы</option></select></div>
         </div>`;
  };
  draw();
  $('#cMode').addEventListener('change', () => { draw(); $('#cRes').style.display = 'none'; });
  $('#cMode').dispatchEvent(new Event('change'));
}
function calcCurrent() {
  const m = $('#cMode').value;
  const t = parseFloat($('#cT').value) || 3;
  const pos = $('#cPos').value;
  const pol = $('#cPol').value;
  const kind = $('#cKind').value;
  const bevel = $('#cBevel').value;
  const grade = $('#cGrade').value;

  let base = 0, coeff = 1, noteParts = [];
  let desc = '';

  if (m === 'mma') {
    const d = parseFloat($('#cD').value);
    // базовый ток по диаметру электрода
    let k = 40;
    if (grade === 'Нержавеющая сталь') k = 35;
    if (grade === 'Низколегированная сталь') k = 42;
    base = k * d;
    desc = `Электрод Ø${d} мм, ${grade.toLowerCase()}`;
    noteParts.push(`${grade}: коэффициент ≈ ${k} А/мм`);
  } else if (m === 'tig') {
    const dia = parseFloat($('#cDia').value);
    const per = checkGradeTig(grade);
    base = per * t;
    if (dia && dia > 0) { /* вольфрам ограничивает макс. ток */ }
    coeff = polarityCoef(pol);
    desc = `TIG, толщина ${t} мм, ${grade.toLowerCase()}, Ø вольфрама ${dia} мм`;
    noteParts.push(`${grade}: ориентир ${per} А/мм`);
    if (kind === 'ac') noteParts.push('Для алюминия используется переменный ток (AC)');
  } else {
    // MIG/MAG
    const dia = parseFloat($('#cDia').value);
    let per = 55;
    if (grade.includes('Алюмин')) per = 60;
    if (grade.includes('Нержав')) per = 50;
    if (grade.includes('Медь')) per = 65;
    base = per * t;
    if (dia && dia <= 1.0) base *= 0.93;   // тонкая проволока
    desc = `MIG/MAG, толщина ${t} мм, ${grade.toLowerCase()}, проволока Ø${dia} мм`;
    noteParts.push(`${grade}: ориентир ${per} А/мм`);
  }

  // Род тока и полярность
  if (pol === 'reverse') coeff *= 1.0;      // обратная полярность — стандарт
  else coeff *= 0.85;                        // прямая — меньше проплавление
  if (kind === 'ac') coeff *= 1.0;

  // Положение
  if (pos === 'vertical' || pos === 'horizontal') coeff *= 0.85;
  if (pos === 'overhead') coeff *= 0.75;
  if (pos !== 'lower') noteParts.push('Для вертикальных/потолочных швов ток снижают на 15–25%');

  // Скос кромок
  if (bevel === 'V-образный' || bevel === 'U-образный') base *= 1.1;
  if (bevel === 'X-образный') base *= 1.15;
  if (bevel !== 'Без скоса') noteParts.push(bevel + ' скос увеличивает потребный ток');

  let value = base * coeff;
  let lo = Math.round(value * 0.9), hi = Math.round(value * 1.1);
  const polarityName = pol === 'reverse' ? 'обратная' : 'прямая';
  const kindName = kind === 'dc' ? 'DC' : 'AC';
  const posName = { lower: 'нижнее', vertical: 'вертикальное', horizontal: 'горизонтальное', overhead: 'потолочное' }[pos];

  const el = $('#cRes');
  el.style.display = 'block';
  el.innerHTML = `<h4>Рекомендуемый ток: <b style="color:var(--accent)">${lo}–${hi} A</b></h4>
    <p class="small muted">${esc(desc)}</p>
    <div class="grid cols-2 mt">
      <div class="small muted">Род тока: <b>${kindName}</b></div>
      <div class="small muted">Полярность: <b>${polarityName}</b></div>
      <div class="small muted">Положение: <b>${esc(posName)}</b></div>
      <div class="small muted">Скос кромок: <b>${esc(bevel)}</b></div>
    </div>
    ${noteParts.map(n => `<p class="small mt">• ${esc(n)}</p>`).join('')}
    <p class="small">⚠️ Точное значение подбирают пробным швом по конкретному режиму.</p>`;
}
function checkGradeTig(grade) {
  if (grade.includes('Алюмин')) return 30;
  if (grade.includes('Нержав')) return 35;
  if (grade.includes('Медь')) return 75;
  return 40;
}
function polarityCoef(pol) { return pol === 'reverse' ? 1.0 : 0.85; }

function dictTerms() {
  if (state.dict && state.dict.length) return state.dict;
  if (window.DICTIONARY_TERMS && window.DICTIONARY_TERMS.length) return window.DICTIONARY_TERMS;
  return TERMS;
}
// Список студентов для отметки выполнения словаря
function dictStudents() {
  return state.users.filter(u => u.role === 'student').sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}
function dictSelectedId() {
  const list = dictStudents();
  if (!list.length) return null;
  if (dictSelectedStudent && list.some(s => s.id === dictSelectedStudent)) return dictSelectedStudent;
  return list[0].id;
}
function dictMarked(userId, term) {
  return state.dictMarks.some(m => m.userId === userId && m.term === term);
}

function miniDict() {
  const admin = isAdmin();
  const students = dictStudents();
  return `<div class="card">
    <h3>Словарь сварщика <span class="badge arc">${dictTerms().length} терминов</span></h3>
    ${admin ? `<div class="spread mb">
      <button class="btn primary sm" onclick="addDictTerm()">➕ Добавить термин</button>
      ${students.length ? `<div style="display:flex;align-items:center;gap:8px;min-width:200px">
        <span class="small muted">Студент:</span>
        <select id="dictStudentSel" style="min-width:170px">${students.map(s => `<option value="${s.id}" ${s.id === dictSelectedId() ? 'selected' : ''}>${esc(s.name)}${s.group ? ' · ' + esc(s.group) : ''}</option>`).join('')}</select>
      </div>` : '<span class="badge warn">нет студентов</span>'}
    </div>` : ''}
    <input id="dictSearch" placeholder="Поиск термина…" />
    <div class="list mt" id="dictList"></div>
  </div>`;
}
function bindDictSearch() {
  const draw = () => {
    const q = ($('#dictSearch').value || '').toLowerCase();
    const admin = isAdmin();
    const selId = admin ? dictSelectedId() : null;
    const items = dictTerms().filter(t => t.term.toLowerCase().includes(q) || t.def.toLowerCase().includes(q));
    $('#dictList').innerHTML = items.map((t, i) => {
      const checked = admin && selId && dictMarked(selId, t.term);
      return `<div class="item">
        <div class="ico-lg">${icon('term')}</div>
        <div class="grow"><div class="t">${esc(t.term)}</div><div class="d dict-def">${esc(t.def)}</div></div>
        ${admin ? `<label class="dict-check" title="Отметить выполнение">
          <input type="checkbox" data-term="${escapeAttr(t.term)}" ${checked ? 'checked' : ''} onchange="toggleDictMark(this)" />
          <span class="check-mark">✓</span>
        </label>` : ''}
        ${admin ? `<button class="btn danger sm" onclick="delDictTerm(${i})">🗑</button>` : ''}
      </div>`;
    }).join('') || '<p class="muted">Ничего не найдено.</p>';
  };
  draw();
  $('#dictSearch').addEventListener('input', draw);
  const sel = $('#dictStudentSel');
  if (sel) {
    sel.addEventListener('change', () => { dictSelectedStudent = sel.value; draw(); });
  }
}
function toggleDictMark(cb) {
  const term = cb.dataset.term;
  const userId = dictSelectedId();
  if (!userId) { toast('Нет студента для отметки', 'err'); return; }
  if (cb.checked) {
    if (!dictMarked(userId, term)) {
      state.dictMarks.push({ userId, term, ts: Date.now() });
      const st = state.users.find(u => u.id === userId);
      toast('Отметка поставлена: ' + (st ? st.name : '') + ' +1 балл', 'ok');
    }
  } else {
    state.dictMarks = state.dictMarks.filter(m => !(m.userId === userId && m.term === term));
    toast('Отметка снята', 'ok');
  }
  save();
  flushStudents();
}
function addDictTerm() {
  openModal(`<h3>Новый термин</h3>
    <label class="field">Термин</label><input id="dTerm" placeholder="Например: Ванна сварочная" />
    <label class="field">Определение</label><textarea id="dDef" rows="4" placeholder="Текст определения…"></textarea>
    <div class="row mt"><button class="btn primary" onclick="saveDictTerm()">Добавить</button><button class="btn" onclick="closeModal()">Отмена</button></div>`);
}
function saveDictTerm() {
  const t = $('#dTerm').value.trim();
  const d = $('#dDef').value.trim();
  if (!t || !d) { toast('Заполните термин и определение', 'err'); return; }
  if (state.dict === null) state.dict = dictTerms().slice();
  state.dict.push({ term: t, def: d });
  save(); closeModal(); toast('Термин добавлен', 'ok'); renderScreen();
}
function delDictTerm(i) {
  const terms = dictTerms();
  if (!terms[i]) return;
  if (!confirm('Удалить термин «' + terms[i].term + '»?')) return;
  if (state.dict === null) state.dict = terms.slice();
  state.dict.splice(i, 1);
  save(); renderScreen();
}

function gostFiles() {
  const renames = state.gostRenames || {};
  const base = (window.GOST_FILES && window.GOST_FILES.length) ? window.GOST_FILES : [];
  const extra = (state.gosts && state.gosts.length) ? state.gosts : [];
  const apply = (g) => {
    const key = g.id || g.renameKey;
    if (key && renames[key]) return { ...g, name: renames[key], renamed: true };
    return g;
  };
  return { base: base.map(apply), extra: extra.map(apply), all: base.map(apply).concat(extra.map(apply)) };
}
function gostUrl(g) {
  if (g.url) return g.url;           // загруженный файл
  return 'ГОСТы/' + encodeURIComponent(g.file);  // файл из папки
}
function gostExtIcon(ext) {
  if (ext === 'pdf') return icon('gostPdf');
  if (ext === 'doc' || ext === 'docx') return icon('gostDoc');
  if (ext === 'rtf') return icon('gostRtf');
  if (ext === 'ppt' || ext === 'pptx') return icon('gostDoc');
  if (ext === 'jpg' || ext === 'jpeg' || ext === 'png') return icon('gostImage');
  return icon('gostGeneric');
}
// Скачать ГОСТ: для пути из папки — открыть ссылку как скачивание,
// для загруженного файла — скачать по URL.
function downloadGost(name, url, ext) {
  const safeName = (name || 'гост').replace(/[\\/:*?"<>|]/g, '_');
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName + (ext ? '.' + ext : '');
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast('Файл скачивается…', 'ok');
}
function miniGost() {
  const admin = isAdmin();
  const { all, extra } = gostFiles();
  return `<div class="card">
    <h3>База ГОСТов <span class="badge arc">${all.length} документов</span></h3>
    ${admin ? `<div class="row mb"><button class="btn primary sm" onclick="addGostFile()">➕ Добавить ГОСТ</button></div>` : ''}
    <p class="small muted">Нажмите на документ, чтобы открыть его встроенным просмотром.</p>
    <div class="list mt">${all.map((g, i) => {
      const isExtra = i >= (all.length - extra.length) && extra.length > 0;
      const gid = g.id || '';
      return `
        <div class="item" style="cursor:pointer" onclick="previewDoc('${escapeAttr(g.url || g.file)}', '${escapeAttr(g.name)}', '${escapeAttr(g.ext)}')">
          <div class="ico-lg">${gostExtIcon(g.ext)}</div>
          <div class="grow"><div class="t">${esc(g.name)}${g.renamed ? ' <span class="badge arc">изменён</span>' : ''}</div>
          <div class="d">формат: ${esc((g.ext || '').toUpperCase())}</div></div>
          <button class="btn sm" onclick="event.stopPropagation();downloadGost('${escapeAttr(g.name)}', '${escapeAttr(gostUrl(g))}', '${escapeAttr(g.ext || '')}')">⬇️ Скачать</button>
          ${admin ? `<button class="btn ghost sm" onclick="event.stopPropagation();renameGost('${escapeAttr(gid)}', ${isExtra ? i - (all.length - extra.length) : 'null'}, ${isExtra ? 'true' : 'false'})">✏️</button>` : ''}
          ${admin && isExtra ? `<button class="btn danger sm" onclick="event.stopPropagation();delGostFile(${i - (all.length - extra.length)})">🗑</button>` : ''}
          <span class="badge arc">смотреть</span>
        </div>`;
    }).join('')}</div>
  </div>`;
}
function addGostFile() {
  openModal(`<h3>Добавить документ ГОСТ</h3>
    <p class="small muted">Выберите файл PDF, Word (doc/docx) или PowerPoint (ppt/pptx).</p>
    <input type="file" id="gostFileInput" accept=".pdf,.doc,.docx,.ppt,.pptx,.rtf" />
    <div class="row mt"><button class="btn primary" onclick="uploadGostFile()">Загрузить</button><button class="btn" onclick="closeModal()">Отмена</button></div>`);
}
function uploadGostFile() {
  const inp = $('#gostFileInput');
  const f = inp && inp.files && inp.files[0];
  if (!f) { toast('Выберите файл', 'err'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const dataBase64 = String(reader.result || '').split(',')[1] || '';
    uploadFile(f.name, dataBase64)
      .then((r) => {
        if (state.gosts === null) state.gosts = [];
        state.gosts.push({ id: uid(), name: f.name, ext: (f.name.split('.').pop() || '').toLowerCase(), url: r.url, ts: Date.now() });
        save(); closeModal(); toast('ГОСТ добавлен', 'ok'); renderScreen();
      })
      .catch((e) => { toast('Ошибка загрузки: ' + e.message, 'err'); });
  };
  reader.readAsDataURL(f);
}
function delGostFile(i) {
  if (state.gosts === null || !state.gosts[i]) return;
  if (!confirm('Удалить документ из списка ГОСТов?')) return;
  state.gosts.splice(i, 1);
  save(); renderScreen();
}
// Переименовать ГОСТ (встроенный — через gostRenames, загруженный — напрямую)
function renameGost(id, index, isExtra) {
  const g = findGost(id, index, isExtra);
  if (!g) return;
  openModal(`<h3>Переименовать ГОСТ</h3>
    <label class="field">Новое название</label>
    <input id="gostRename" value="${esc(g.name)}" />
    <div class="row mt">
      <button class="btn primary" onclick="saveGostRename('${escapeAttr(id)}', ${index}, ${isExtra ? 'true' : 'false'})">Сохранить</button>
      <button class="btn" onclick="closeModal()">Отмена</button>
    </div>`);
  setTimeout(() => document.getElementById('gostRename')?.focus(), 50);
}
function findGost(id, index, isExtra) {
  if (isExtra) {
    const extra = (state.gosts || []);
    return extra[index] || null;
  }
  return (window.GOST_FILES || []).find(g => g.id === id) || null;
}
function saveGostRename(id, index, isExtra) {
  const v = document.getElementById('gostRename')?.value.trim();
  if (!v) { toast('Введите название', 'err'); return; }
  if (isExtra) {
    const extra = state.gosts || [];
    if (extra[index]) { extra[index].name = v; }
  } else {
    state.gostRenames = state.gostRenames || {};
    state.gostRenames[id] = v;
  }
  save(); closeModal(); toast('ГОСТ переименован', 'ok'); renderScreen();
}
function metalCategories() {
  return [
    { key: 'steel', title: '🔩 Стали (Ст3, Сталь 20 и др.)' },
    { key: 'aluminum', title: '🪶 Алюминий' },
    { key: 'alloy', title: '🧲 Сплавы (медь, латунь, бронза, чугун)' },
    { key: 'titanium', title: '⚙️ Титановые сплавы' },
    { key: 'other', title: 'Другое' }
  ];
}
function allMetals() {
  const overrides = state.metalOverrides || {};
  const hidden = new Set(state.hiddenMetals || []);
  // встроенные: имя как ключ, с переопределениями и скрытием
  const builtin = (METALS || [])
    .filter(m => !hidden.has(m.name))
    .map(m => {
      const o = overrides[m.name];
      const base = o ? { ...m, ...o } : { ...m };
      return { ...base, builtin: true, key: 'builtin::' + m.name };
    });
  const custom = (state.customMetals || []).map(m => ({ ...m, custom: true, key: m.id }));
  return builtin.concat(custom);
}
function metalCatItems(cat) {
  return allMetals().filter(m => (m.cat || 'other') === cat);
}
function metalByKey(key) {
  return allMetals().find(m => m.key === key);
}
function miniMetals() {
  const admin = isAdmin();
  const cats = metalCategories().map(c => ({ ...c, items: metalCatItems(c.key) })).filter(c => c.items.length);
  const hiddenCount = (state.hiddenMetals || []).length;
  return `
    ${admin ? `<div class="row mb">
      <button class="btn primary sm" onclick="addMetal()">➕ Добавить металл/сплав</button>
      ${hiddenCount ? `<button class="btn ghost sm" onclick="restoreHiddenMetals()">↩️ Восстановить скрытые (${hiddenCount})</button>` : ''}
    </div>` : ''}
    ${cats.map((c, ci) => `
      <details class="metal-acc mb" ${ci === 0 ? 'open' : ''}>
        <summary class="metal-acc-head">
          <span>${c.title}</span>
          <span class="badge arc">${c.items.length}</span>
          <span class="metal-acc-arrow">▾</span>
        </summary>
        <div class="metal-acc-body">
          <div class="list">
            ${c.items.map(m => `<div class="item">
              <div class="ico-lg">${icon('metal')}</div>
              <div class="grow"><div class="t">${esc(m.name)} <span class="badge arc">${esc(String(m.density))} г/см³</span>${m.builtin ? ' <span class="badge lock">стандарт</span>' : ''}</div>
              <div class="d">${esc(m.weld)}</div></div>
              ${admin ? `
                <button class="btn ghost sm" onclick="editMetal('${escapeAttr(m.key)}')">✏️</button>
                <button class="btn danger sm" onclick="delMetal('${escapeAttr(m.key)}')">🗑</button>` : ''}
            </div>`).join('')}
          </div>
        </div>
      </details>`).join('')}`;
}
function metalFormFields(name = '', cat = 'steel', dens = '7.85', weld = '') {
  return `
    <label class="field">Название</label>
    <input id="mName" placeholder="Например: Сталь 45" value="${esc(name)}" />
    <div class="grid cols-2">
      <div><label class="field">Категория</label>
      <select id="mCat">
        ${metalCategories().map(c => `<option value="${c.key}" ${c.key === cat ? 'selected' : ''}>${c.title}</option>`).join('')}
      </select></div>
      <div><label class="field">Плотность (г/см³)</label>
      <input id="mDens" type="number" step="0.01" value="${esc(String(dens))}" /></div>
    </div>
    <label class="field">Особенности сварки</label>
    <textarea id="mWeld" rows="4" placeholder="Опишите особенности сварки этого металла…">${esc(weld)}</textarea>`;
}
function addMetal() {
  openModal(`<h3>Добавить металл/сплав</h3>${metalFormFields()}
    <div class="row mt">
      <button class="btn primary" onclick="saveMetal()">Добавить</button>
      <button class="btn" onclick="closeModal()">Отмена</button>
    </div>`);
}
function editMetal(key) {
  const m = metalByKey(key);
  if (!m) return;
  if (m.builtin) {
    openModal(`<h3>Редактировать металл (стандартный)</h3>
      <p class="small muted">Изменения сохранятся как переопределение — исходный металл из справочника не изменится.</p>
      ${metalFormFields(m.name, m.cat || 'other', m.density, m.weld)}
      <div class="row mt">
        <button class="btn primary" onclick="saveMetalEditBuiltin('${escapeAttr(key)}')">💾 Сохранить</button>
        <button class="btn" onclick="closeModal()">Отмена</button>
      </div>`);
  } else {
    openModal(`<h3>Редактировать металл</h3>${metalFormFields(m.name, m.cat || 'other', m.density, m.weld)}
      <div class="row mt">
        <button class="btn primary" onclick="saveMetalEdit('${escapeAttr(key)}')">💾 Сохранить</button>
        <button class="btn" onclick="closeModal()">Отмена</button>
      </div>`);
  }
}
function saveMetal() {
  const name = $('#mName').value.trim();
  const cat = $('#mCat').value;
  const density = parseFloat($('#mDens').value);
  const weld = $('#mWeld').value.trim();
  if (!name) { toast('Введите название', 'err'); return; }
  if (!weld) { toast('Введите особенности сварки', 'err'); return; }
  state.customMetals.push({ id: uid(), name, cat, density: Number.isFinite(density) ? density : 7.85, weld });
  save(); closeModal();
  toast('Металл добавлен', 'ok');
  renderScreen();
}
function saveMetalEdit(id) {
  const m = (state.customMetals || []).find(x => x.id === id);
  if (!m) return;
  const name = $('#mName').value.trim();
  const cat = $('#mCat').value;
  const density = parseFloat($('#mDens').value);
  const weld = $('#mWeld').value.trim();
  if (!name) { toast('Введите название', 'err'); return; }
  if (!weld) { toast('Введите особенности сварки', 'err'); return; }
  m.name = name; m.cat = cat; m.density = Number.isFinite(density) ? density : 7.85; m.weld = weld;
  save(); closeModal();
  toast('Металл сохранён', 'ok');
  renderScreen();
}
function saveMetalEditBuiltin(key) {
  const m = metalByKey(key);
  if (!m || !m.builtin) return;
  const name = $('#mName').value.trim();
  const cat = $('#mCat').value;
  const density = parseFloat($('#mDens').value);
  const weld = $('#mWeld').value.trim();
  if (!name) { toast('Введите название', 'err'); return; }
  if (!weld) { toast('Введите особенности сварки', 'err'); return; }
  state.metalOverrides = state.metalOverrides || {};
  state.metalOverrides[m.name] = { name, cat, density: Number.isFinite(density) ? density : 7.85, weld };
  save(); closeModal();
  toast('Металл сохранён', 'ok');
  renderScreen();
}
function delMetal(key) {
  const m = metalByKey(key);
  if (!m) return;
  if (!confirm('Удалить «' + m.name + '»?')) return;
  if (m.builtin) {
    // скрыть встроенный металл
    if (!state.hiddenMetals.includes(m.name)) state.hiddenMetals.push(m.name);
    toast('Стандартный металл скрыт', 'ok');
  } else {
    state.customMetals = state.customMetals.filter(x => x.id !== m.id);
    toast('Металл удалён', 'ok');
  }
  save(); renderScreen();
}
function restoreHiddenMetals() {
  if (!state.hiddenMetals || !state.hiddenMetals.length) { toast('Скрытых металлов нет', 'err'); return; }
  if (!confirm('Восстановить все скрытые стандартные металлы (' + state.hiddenMetals.length + ' шт.)?')) return;
  state.hiddenMetals = [];
  save(); toast('Металлы восстановлены', 'ok'); renderScreen();
}
function miniSafety() {
  const mistakes = (typeof SAFETY_MISTAKES !== 'undefined') ? SAFETY_MISTAKES : [];
  return `
    <div class="card mb">
      <h3>Основные требования безопасности</h3>
      <ul style="line-height:1.7">${SAFETY.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
    </div>
    ${mistakes.length ? `
      <div class="card mb">
        <h3>⚠️ Типичные ошибки безопасной работы</h3>
        <p class="small muted">Наглядные нарушения техники безопасности, которых нельзя допускать.</p>
        <div class="safety-grid">
          ${mistakes.map(k => `
            <div class="safety-card">
              <img class="safety-img" src="${esc(k.img)}" alt="${esc(k.title)}" loading="lazy" onclick="zoomSafetyImage(this)" />
              <div class="safety-body">
                <div class="t" style="font-weight:700">${esc(k.title)}</div>
                <div class="d" style="color:var(--muted)">${esc(k.text)}</div>
              </div>
            </div>`).join('')}
        </div>
      </div>` : ''}
  `;
}
// Увеличение картинки ошибки безопасности
function zoomSafetyImage(img) {
  openModal(`
    <h3>${esc(img.alt || 'Ошибка безопасности')}</h3>
    <div style="text-align:center">
      <img src="${esc(img.src)}" alt="${esc(img.alt)}" style="max-width:100%; max-height:70vh; border-radius:12px; background:#0a0d12; padding:8px" />
    </div>
    <div class="row mt" style="justify-content:flex-end"><button class="btn" onclick="closeModal()">Закрыть</button></div>`);
}

/* ============================================================
   ASSISTANT
   ============================================================ */
function screenAssistant() {
  return `
    ${topbar('Виртуальный помощник', 'Спросите про сварку, ГОСТы, ток, дефекты')}
    <div class="card chat">
      <div class="log" id="chatLog"></div>
      <div class="row mt" style="flex:none"> 
        <input id="chatIn" placeholder="Ваш вопрос…" />
        <button class="btn arc" style="flex:none" onclick="sendChat()">Отправить</button>
      </div>
    </div>`;
}
function drawChat() {
  const el = $('#chatLog');
  el.innerHTML = '<div class="msg bot">Привет! Я помощник по сварочным технологиям. Спросите меня, например: «какой ток для электрода 3 мм», «что такое TIG», «какие ГОСТы».</div>';
}
function sendChat() {
  const inp = $('#chatIn');
  const q = inp.value.trim();
  if (!q) return;
  const log = $('#chatLog');
  log.insertAdjacentHTML('beforeend', `<div class="msg user">${esc(q)}</div>`);
  inp.value = '';
  addBotTyping(log);
  log.scrollTop = log.scrollHeight;

  if (aiOnline()) {
    aiCall('assistant', { query: q })
      .then((r) => { log.querySelector('.typing')?.remove(); log.insertAdjacentHTML('beforeend', `<div class="msg bot">${esc(r.text)}</div>`); log.scrollTop = log.scrollHeight; })
      .catch((e) => { log.querySelector('.typing')?.remove(); const rule = ASSISTANT_RULES.find(x => x.match.test(q)); log.insertAdjacentHTML('beforeend', `<div class="msg bot">${esc((rule ? rule.reply : 'Не удалось обратиться к ИИ. ' + e.message))}</div>`); log.scrollTop = log.scrollHeight; });
    return;
  }

  // Фолбэк по правилам (открытие по file:// без сервера)
  setTimeout(() => {
    log.querySelector('.typing')?.remove();
    const rule = ASSISTANT_RULES.find(r => r.match.test(q));
    const reply = rule ? rule.reply : 'Не совсем понял вопрос. Попробуйте спросить про силу тока, ГОСТы, виды сварки, дефекты, полярность или безопасность.';
    log.insertAdjacentHTML('beforeend', `<div class="msg bot">${esc(reply)}</div>`);
    log.scrollTop = log.scrollHeight;
  }, 250);
}
function addBotTyping(log) {
  log.insertAdjacentHTML('beforeend', '<div class="msg bot typing">…</div>');
}

/* ============================================================
   FEEDBACK
   ============================================================ */
function screenFeedback(u) {
  const email = state.settings.teacherEmail;
  return `
    ${topbar('Обратная связь', 'Напишите преподавателю')}
    <div class="card">
      <h3>✉️ Отправить сообщение</h3>
      <label class="field">Тема</label>
      <input id="fbSubject" placeholder="Вопрос по курсу" />
      <label class="field">Сообщение</label>
      <textarea id="fbBody" rows="6" placeholder="Ваш вопрос или комментарий…"></textarea>
      <div class="row mt">
        <button class="btn primary" onclick="sendFeedback()">📨 Отправить преподавателю</button>
        <button class="btn ghost" onclick="copyEmail()">Копировать адрес</button>
      </div>
      <p class="small muted mt">Сообщение сохранится в журнале преподавателя. При необходимости можно продублировать на почту: <b>${esc(email)}</b>.</p>
    </div>`;
}
function sendFeedback() {
  const s = String($('#fbSubject')?.value || '').trim();
  const b = String($('#fbBody')?.value || '').trim();
  if (!b) { toast('Напишите сообщение', 'err'); return; }
  const u = currentUser();
  // Сохраняем сообщение в общую базу — преподаватель увидит его в «Анализ студентов».
  state.feedback = state.feedback || [];
  state.feedback.push({
    id: uid(),
    userId: u ? u.id : '',
    studentName: u ? u.name : '',
    group: u ? (u.group || '') : '',
    subject: s || 'Без темы',
    body: b,
    ts: Date.now()
  });
  save();
  flushShared();
  flushStudents();
  $('#fbSubject').value = '';
  $('#fbBody').value = '';
  toast('Сообщение отправлено преподавателю', 'ok');
  sparks();
}
function copyEmail() {
  navigator.clipboard?.writeText(state.settings.teacherEmail).then(() => toast('Адрес скопирован', 'ok'));
}

/* ============================================================
   ЭЛЕКТРОННЫЕ ЭКЗАМЕНЫ
   ============================================================ */
function allExams() {
  const hidden = new Set(state.hiddenExams || []);
  const renames = state.examRenames || {};
  const bank = (window.EXAM_BANK && window.EXAM_BANK.length) ? window.EXAM_BANK : [];
  const custom = (state.customExams && state.customExams.length) ? state.customExams : [];
  return bank.concat(custom).filter(e => !hidden.has(e.id)).map(e => {
    if (renames[e.id]) return { ...e, title: renames[e.id], renamed: true };
    return e;
  });
}
function findExam(id) {
  return allExams().find(e => e.id === id);
}
// Папки экзаменов (уникальные folder) и их блокировка
function examFolders() {
  const map = new Map();
  for (const e of allExams()) {
    const f = e.folder || 'Без папки';
    if (!map.has(f)) map.set(f, []);
    map.get(f).push(e);
  }
  return map;
}
function isExamFolderLocked(folder) {
  return (state.lockedExamFolders || []).includes(folder);
}
function toggleExamFolderLock(folder) {
  const list = state.lockedExamFolders || [];
  const i = list.indexOf(folder);
  if (i >= 0) { list.splice(i, 1); toast('Папка «' + folder + '» разблокирована', 'ok'); }
  else { list.push(folder); toast('Папка «' + folder + '» заблокирована', 'ok'); }
  state.lockedExamFolders = list;
  save();
  renderScreen();
}
// Может ли студент взять экзамен (папка не заблокирована)
function examAvailableFor(e, admin) {
  if (admin) return true;
  return !isExamFolderLocked(e.folder || 'Без папки');
}
// Номера билетов, уже выданных по экзамену (чтобы студенты не получали одинаковые)
function issuedTicketNumbers(examId) {
  const set = new Set();
  for (const rec of state.examIssued) {
    if (rec.examId === examId) set.add(rec.ticketNumber);
  }
  // также учесть уже отправленные попытки (вдруг выдача была сброшена)
  for (const a of state.examAttempts) {
    if (a.examId === examId) set.add(a.ticketNumber);
  }
  return set;
}

// Случайный билет, исключающий уже выданные. null — свободных нет.
function pickUniqueTicket(exam, userId) {
  if (!exam || !exam.tickets || !exam.tickets.length) return null;
  const used = issuedTicketNumbers(exam.id);
  const free = exam.tickets.filter(t => !used.has(t.number));
  if (!free.length) return null;
  const i = Math.floor(Math.random() * free.length);
  return free[i];
}

function screenExams(u) {
  const admin = isAdmin();
  if (examView === 'ticket' && currentTicket && currentExamId) {
    return examTicketScreen(u);
  }
  if (examView === 'answer' && currentTicket && currentExamId) {
    return examAnswerScreen(u);
  }
  const folders = examFolders();
  return `
    ${topbar('Электронные экзамены', 'Выберите экзамен — получите случайный билет')}
    ${admin ? `<div class="row mb">
      <button class="btn primary sm" onclick="addExamFile()">➕ Добавить экзамен (docx)</button>
      <button class="btn ghost sm" onclick="rebuildExams()">🔄 Обновить билеты из папки</button>
      ${(state.hiddenExams && state.hiddenExams.length) ? `<button class="btn ghost sm" onclick="restoreHiddenExams()">↩️ Восстановить скрытые (${state.hiddenExams.length})</button>` : ''}
    </div>` : ''}
    ${[...folders.entries()].map(([folder, exams]) => {
      const locked = isExamFolderLocked(folder);
      return accCard('examfolder-' + folder, `📁 ${esc(folder)} ${locked ? '<span class="badge lock">заблокирована</span>' : '<span class="badge ok">открыта</span>'} <span class="acc-count">${exams.length}</span>`, `
        ${admin ? `<div class="row mb"><button class="btn ${locked ? 'open' : 'closed'} sm" style="flex:none" onclick="toggleExamFolderLock('${escapeAttr(folder)}')">${locked ? '🔓 Разблокировать' : '🔒 Заблокировать'}</button></div>` : ''}
        <div class="list">
          ${exams.map(e => {
            const avail = examAvailableFor(e, admin);
            return `
            <div class="item" style="${!avail ? 'opacity:.55' : ''}">
              <div class="ico-lg doc">${locked ? '🔒' : '🎓'}</div>
              <div class="grow">
                <div class="t">${esc(e.title)}</div>
                <div class="d">${esc(e.file || '')} · билетов: ${e.tickets ? e.tickets.length : 0}</div>
              </div>
              <div class="row" style="flex:none; min-width:0">
                ${avail ? `<button class="btn primary sm" onclick="startExam('${escapeAttr(e.id)}')">🎫 Взять билет</button>` : `<span class="badge lock">заблокировано</span>`}
                ${admin ? `<button class="btn ghost sm" onclick="renameExam('${escapeAttr(e.id)}')">✏️</button>` : ''}
                ${admin ? `<button class="btn danger sm" onclick="delExam('${escapeAttr(e.id)}')">🗑</button>` : ''}
              </div>
            </div>`;
          }).join('')}
        </div>`);
    }).join('') || '<p class="muted">Экзаменов пока нет. Добавьте документ с билетами.</p>'}
  `;
}

// Экран «билет»: показываем вопросы, кнопка «Перейти к ответу»
// HTML для изображений билета (картинки из word/media внутри docx)
function ticketImagesHtml(t) {
  const imgs = (t && t.images) ? t.images : [];
  if (!imgs.length) return '';
  return `<div class="exam-images">
    ${imgs.map(src => `<img class="exam-img" src="${esc(src)}" alt="рисунок к билету" loading="lazy" onclick="openImageLightbox('${escapeAttr(src)}')" />`).join('')}
  </div>`;
}
// Полноэкранный просмотр картинки
function openImageLightbox(src) {
  openModal(`
    <h3>Рисунок к билету</h3>
    <div style="text-align:center">
      <img src="${esc(src)}" alt="рисунок" style="max-width:100%; max-height:70vh; border-radius:10px" />
    </div>
    <div class="row mt" style="justify-content:flex-end"><button class="btn" onclick="closeModal()">Закрыть</button></div>`);
}

function examTicketScreen(u) {
  const exam = findExam(currentExamId);
  const t = currentTicket;
  return `
    ${topbar('Экзаменационный билет', exam ? esc(exam.title) : '')}
    <div class="card mb">
      <div class="spread mb">
        <div>
          <h3 style="margin:0">🎫 БИЛЕТ № ${esc(String(t.number))}</h3>
          <p class="small muted">${t.questions.length} вопросов · ${esc(u.name)}${u.group ? ' · ' + esc(u.group) : ''}</p>
        </div>
        <span class="badge warn">нельзя сворачивать вкладку</span>
      </div>
      ${ticketImagesHtml(t)}
      <div class="exam-questions">
        ${t.questions.map((q, i) => `<div class="exam-q"><span class="exam-q-num">${i + 1}</span><span>${esc(q)}</span></div>`).join('')}
      </div>
      <button class="btn primary block mt" onclick="examGoAnswer()">✍️ Перейти к написанию ответа</button>
    </div>`;
}

// Экран «ответ»: textarea для написания ответа
function examAnswerScreen(u) {
  const exam = findExam(currentExamId);
  const t = currentTicket;
  return `
    ${topbar('Написание ответа', 'БИЛЕТ № ' + esc(String(t.number)))}
    <div class="card">
      <div class="spread mb">
        <div>
          <h3 style="margin:0">✍️ Ваш ответ</h3>
          <p class="small muted">${esc(exam ? exam.title : '')} · ${esc(u.name)}${u.group ? ' · ' + esc(u.group) : ''}</p>
        </div>
        <button class="btn ghost sm" onclick="examBackToTicket()">← Билет</button>
      </div>
      ${ticketImagesHtml(t)}
      <div class="exam-questions mb" style="max-height:40vh; overflow-y:auto">
        ${t.questions.map((q, i) => `<div class="exam-q"><span class="exam-q-num">${i + 1}</span><span>${esc(q)}</span></div>`).join('')}
      </div>
      <label class="field">Ответ студента</label>
      <textarea id="examAnswerText" rows="12" placeholder="Напишите ответы на все вопросы билета…"></textarea>
      <div class="row mt">
        <button class="btn primary" onclick="examSubmitAnswer()">✅ Отправить ответ</button>
        <button class="btn danger" onclick="examAbort()">🚫 Отменить (взять новый билет)</button>
      </div>
      <p class="small muted mt">⚠️ Если вы свернёте вкладку или приложение — билет сбросится, и придётся брать новый.</p>
    </div>`;
}

// Анти-списывание: при потере видимости/скрытии — сброс билета (если уже взят)
function installExamGuard() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (examView === 'ticket' || examView === 'answer') && currentTicket) {
      resetExam();
      toast('Билет сброшен из-за ухода с экрана', 'err');
    }
  });
  window.addEventListener('blur', () => {
    if ((examView === 'ticket' || examView === 'answer') && currentTicket) {
      resetExam();
      toast('Билет сброшен (вкладка потеряла фокус)', 'err');
    }
  });
}
function resetExam() {
  // освободить выданный, но не отвеченный билет
  releaseIssued();
  clearExamState();
}
// Освободить выданный билет (вернуть в пул), если он не завершён
function releaseIssued() {
  if (currentIssuedId) {
    state.examIssued = state.examIssued.filter(rec => rec.id !== currentIssuedId);
    save();
  }
}
// Просто сбросить состояние, НЕ трогая запись о выдаче
function clearExamState() {
  examView = 'list';
  currentExamId = null;
  currentTicket = null;
  currentIssuedId = null;
}
function startExam(id) {
  const exam = findExam(id);
  if (!exam || !exam.tickets || !exam.tickets.length) { toast('В этом экзамене нет билетов', 'err'); return; }
  const u = currentUser();
  if (!examAvailableFor(exam, isAdmin())) { toast('Эта папка экзаменов заблокирована преподавателем', 'err'); return; }
  const ticket = pickUniqueTicket(exam, u.id);
  if (!ticket) { toast('Все билеты этого экзамена уже выданы. Обратитесь к преподавателю.', 'err'); return; }
  currentExamId = id;
  currentTicket = ticket;
  examView = 'ticket';
  // зафиксировать выдачу (номер билета виден преподавателю)
  const issueId = uid();
  currentIssuedId = issueId;
  state.examIssued.push({
    id: issueId,
    userId: u.id,
    studentName: u.name,
    group: u.group || '',
    examId: id,
    examTitle: exam.title,
    ticketNumber: ticket.number,
    ts: Date.now()
  });
  save();
  flushStudents();    // выдача билета — сразу в лёгкую строку студентов
  renderScreen();
}
function examGoAnswer() {
  examView = 'answer';
  renderScreen();
}
function examBackToTicket() {
  examView = 'ticket';
  renderScreen();
}
function examSubmitAnswer() {
  const text = document.getElementById('examAnswerText')?.value.trim();
  if (!text) { toast('Введите ответ', 'err'); return; }
  const exam = findExam(currentExamId);
  const u = currentUser();
  state.examAttempts.push({
    id: uid(),
    userId: u.id,
    studentName: u.name,
    group: u.group || '',
    examId: currentExamId,
    examTitle: exam ? exam.title : '',
    ticketNumber: currentTicket ? currentTicket.number : null,
    answer: text,
    grade: null,
    ts: Date.now()
  });
  save();
  flushShared();      // ответ студента — сразу в общую базу, без задержки
  flushStudents();    // и в лёгкую строку студентов (надёжный канал для телефонов)
  clearExamState();   // выдача остаётся в истории для преподавателя
  toast('Ответ отправлен преподавателю', 'ok');
  sparks();
  renderScreen();
}
function examAbort() {
  if (!confirm('Отменить и взять новый билет?')) return;
  resetExam();
  renderScreen();
}

/* ---------- управление экзаменами (админ) ---------- */
function addExamFile() {
  if (!aiOnline()) { toast('Загрузка экзаменов доступна при запуске через сервер (node serve.js)', 'err'); return; }
  openModal(`<h3>Добавить экзамен (билеты)</h3>
    <p class="small muted">Выберите файл .docx с экзаменационными билетами. Каждый билет должен начинаться строкой «ЭКЗАМЕНАЦИОННЫЙ БИЛЕТ № N».</p>
    <label class="field">Название экзамена</label>
    <input id="examTitle" placeholder="Например: МДК 01.01 Технология сварочных работ" />
    <input type="file" id="examFileInput" accept=".docx" class="mt" />
    <div class="row mt">
      <button class="btn primary" onclick="uploadExamFile()">📤 Загрузить</button>
      <button class="btn" onclick="closeModal()">Отмена</button>
    </div>`);
}
// Перегенерировать билеты и картинки из папки «Электронные экзамены СП»
async function rebuildExams() {
  if (!aiOnline()) { toast('Обновление доступно при запуске через сервер (node serve.js)', 'err'); return; }
  if (!confirm('Пересканировать папку «Электронные экзамены СП» и пересобрать все билеты с картинками?')) return;
  const Toast = toast('Пересборка билетов…', 'ok');
  try {
    const r = await apiCall('/api/rebuild-exams', {});
    // перезагрузить банк экзаменов из обновлённого exams.js
    try {
      const res = await fetch('exams.js?ts=' + Date.now());
      const txt = await res.text();
      const fn = new Function(txt + '\nreturn window.EXAM_BANK;');
      const bank = fn();
      if (Array.isArray(bank)) window.EXAM_BANK = bank;
    } catch (e) { /* оставить старый банк */ }
    toast('Билеты обновлены: ' + r.exams + ' экзаменов, ' + r.images + ' картинок', 'ok');
    renderScreen();
  } catch (e) {
    toast('Ошибка обновления: ' + e.message, 'err');
  }
}
function uploadExamFile() {
  const inp = document.getElementById('examFileInput');
  const f = inp && inp.files && inp.files[0];
  if (!f) { toast('Выберите файл .docx', 'err'); return; }
  const title = document.getElementById('examTitle').value.trim() || f.name.replace(/\.docx$/i, '');
  const reader = new FileReader();
  reader.onload = () => {
    const dataBase64 = String(reader.result || '').split(',')[1] || '';
    uploadFile(f.name, dataBase64)
      .then((r) => {
        // после загрузки извлечь текст и распарсить на билеты
        apiCall('/api/preview', { url: r.url })
          .then((pv) => {
            const lines = (pv.text || '').split('\n').map(s => s.trim()).filter(Boolean);
            const tickets = parseExamLines(lines);
            if (!tickets.length) { toast('Не удалось найти билеты в файле (нужны строки «ЭКЗАМЕНАЦИОННЫЙ БИЛЕТ № …»)', 'err'); return; }
            state.customExams.push({ id: uid(), title, folder: 'загружено', file: f.name, tickets, custom: true });
            save(); closeModal();
            toast('Экзамен добавлен: ' + tickets.length + ' билетов', 'ok');
            renderScreen();
          })
          .catch((e) => toast('Ошибка извлечения текста: ' + e.message, 'err'));
      })
      .catch((e) => toast('Ошибка загрузки: ' + e.message, 'err'));
  };
  reader.readAsDataURL(f);
}
const EXAM_NOISE = [/ГБПОУ/i, /Сахалинский техникум/i, /Преподаватель/i, /^Курс\s*:/i, /^Группа\s*:/i, /^_{3,}$/, /Задания для оценки/i, /^По дисциплине\s*:/i];
function parseExamLines(lines) {
  const idx = [];
  lines.forEach((l, i) => {
    if (/ЭКЗАМЕНАЦИОННЫЙ БИЛЕТ\s*№\s*(\d+)/i.test(l)) idx.push({ i, num: parseInt(RegExp.$1, 10) });
  });
  if (!idx.length) return [];
  const tickets = [];
  for (let k = 0; k < idx.length; k++) {
    const start = idx[k].i + 1;
    const end = (k + 1 < idx.length) ? idx[k + 1].i : lines.length;
    const questions = [];
    for (let i = start; i < end; i++) {
      const line = lines[i].trim();
      if (!line || EXAM_NOISE.some(r => r.test(line))) continue;
      questions.push(line);
    }
    tickets.push({ number: idx[k].num, questions });
  }
  return tickets;
}
function delExam(id) {
  const all = allExams();
  const exam = all.find(e => e.id === id);
  // экзамен мог быть скрыт, ищем также среди кастомных и банка для удаления
  const bank = (window.EXAM_BANK || []).find(e => e.id === id);
  const custom = (state.customExams || []).find(e => e.id === id);
  const target = exam || bank || custom;
  if (!target) return;
  if (!confirm('Удалить экзамен «' + target.title + '»?')) return;
  if (bank && !custom) {
    // встроенный экзамен — прячем (не удаляем физически из файла)
    if (!state.hiddenExams.includes(id)) state.hiddenExams.push(id);
    toast('Встроенный экзамен скрыт', 'ok');
  } else {
    // загруженный экзамен — удаляем полностью
    state.customExams = state.customExams.filter(e => e.id !== id);
    toast('Экзамен удалён', 'ok');
  }
  // почистить связанные выдачи и попытки
  state.examIssued = (state.examIssued || []).filter(r => r.examId !== id);
  state.examAttempts = (state.examAttempts || []).filter(a => a.examId !== id);
  save(); renderScreen();
}
// Восстановить скрытый (встроенный) экзамен
function restoreHiddenExams() {
  if (!state.hiddenExams || !state.hiddenExams.length) { toast('Скрытых экзаменов нет', 'err'); return; }
  if (!confirm('Восстановить все скрытые встроенные экзамены (' + state.hiddenExams.length + ' шт.)?')) return;
  state.hiddenExams = [];
  save(); toast('Экзамены восстановлены', 'ok'); renderScreen();
}
// Переименовать экзамен (встроенный — в examRenames, загруженный — в customExams)
function renameExam(id) {
  const exam = findExam(id);
  const bank = (window.EXAM_BANK || []).find(e => e.id === id);
  const custom = (state.customExams || []).find(e => e.id === id);
  const target = exam || bank || custom;
  if (!target) return;
  openModal(`<h3>Переименовать экзамен</h3>
    <label class="field">Новое название</label>
    <input id="examRename" value="${esc(target.title)}" />
    <div class="row mt">
      <button class="btn primary" onclick="saveExamRename('${escapeAttr(id)}')">Сохранить</button>
      <button class="btn" onclick="closeModal()">Отмена</button>
    </div>`);
  setTimeout(() => document.getElementById('examRename')?.focus(), 50);
}
function saveExamRename(id) {
  const v = document.getElementById('examRename')?.value.trim();
  if (!v) { toast('Введите название', 'err'); return; }
  const custom = (state.customExams || []).find(e => e.id === id);
  if (custom) {
    custom.title = v;
  } else {
    state.examRenames = state.examRenames || {};
    state.examRenames[id] = v;
  }
  save(); closeModal(); toast('Экзамен переименован', 'ok'); renderScreen();
}
// Удалить выданный билет (и, по выбору, связанный ответ студента)
function delExamIssue(id) {
  const rec = (state.examIssued || []).find(r => r.id === id);
  if (!rec) return;
  const hasAnswer = (state.examAttempts || []).some(a =>
    a.userId === rec.userId && a.examId === rec.examId && a.ticketNumber === rec.ticketNumber
  );
  let alsoAnswer = true;
  if (hasAnswer) {
    alsoAnswer = confirm('Удалить билет № ' + rec.ticketNumber + ' (' + rec.studentName + ')?\n\nНажмите «ОК», чтобы также удалить отправленный ответ студента, или «Отмена», чтобы удалить только запись о выдаче.');
  } else if (!confirm('Удалить выдачу билета № ' + rec.ticketNumber + ' (' + rec.studentName + ')?')) {
    return;
  }
  state.examIssued = state.examIssued.filter(r => r.id !== id);
  if (alsoAnswer) {
    state.examAttempts = state.examAttempts.filter(a =>
      !(a.userId === rec.userId && a.examId === rec.examId && a.ticketNumber === rec.ticketNumber)
    );
  }
  save();
  flushStudents();
  toast('Билет № ' + rec.ticketNumber + ' удалён', 'ok');
  renderScreen();
}

// Просмотр ответа студента (модальное окно)
function viewExamAnswer(id) {
  const a = (state.examAttempts || []).find(x => x.id === id);
  if (!a) return;
  openModal(`
    <h3>Ответ студента</h3>
    <div class="small muted mb">
      <b>${esc(a.studentName || '')}</b>${a.group ? ' · ' + esc(a.group) : ''} · ${esc(a.examTitle || '')} · Билет № ${esc(String(a.ticketNumber))} · ${new Date(a.ts).toLocaleString('ru-RU')}
    </div>
    <div class="answer-text">${esc(a.answer)}</div>
    <div class="mt">
      <span class="small muted">Оценка:</span>
      <div class="row mt" style="gap:6px; flex-wrap:wrap">
        ${[5, 4, 3, 2].map(g => `<button class="btn grade-btn ${a.grade === g ? 'grade-'+g+' active' : ''}" onclick="setExamGrade('${escapeAttr(a.id)}', ${g})">${g}</button>`).join('')}
        ${a.grade ? `<span class="badge ${gradeBadge(a.grade)}">${gradeLabel(a.grade)}</span>` : ''}
        ${a.grade !== null && a.grade !== undefined ? `<button class="btn ghost sm" onclick="setExamGrade('${escapeAttr(a.id)}', null)">снять оценку</button>` : ''}
      </div>
    </div>
    <div class="row mt" style="justify-content:flex-end">
      <button class="btn" onclick="closeModal()">Закрыть</button>
    </div>`);
}
// Поставить оценку (5/4/3/2) или снять (null)
function setExamGrade(id, grade) {
  const a = (state.examAttempts || []).find(x => x.id === id);
  if (!a) return;
  a.grade = grade;
  save();
  flushStudents();   // оценка — это данные студента: лёгкий канал, быстро
  toast(grade === null ? 'Оценка снята' : 'Оценка поставлена: ' + grade, 'ok');
  // обновить модалку, если открыта
  if (document.getElementById('modalBg') && !document.getElementById('modalBg').hidden) {
    viewExamAnswer(id);
  } else {
    renderScreen();
  }
}
function gradeLabel(g) {
  if (g === 5) return '5 — отлично';
  if (g === 4) return '4 — хорошо';
  if (g === 3) return '3 — удовлетворительно';
  if (g === 2) return '2 — неудовлетворительно';
  return 'без оценки';
}
function gradeBadge(g) {
  if (g === 5 || g === 4) return 'ok';
  if (g === 3) return 'warn';
  if (g === 2) return 'lock';
  return '';
}

/* ============================================================
   ADMIN / SETTINGS
   ============================================================ */
// Лента результатов обучения и ежедневных заданий (сводно по студентам).
function feedResultsHtml() {
  const rs = (state.results || []).slice().reverse();
  if (!rs.length) return '<p class="muted">Результатов пока нет — студенты ещё не выполняли задания.</p>';
  // группируем по студенту: последний срез активности
  const byUser = {};
  rs.forEach(r => {
    if (r.folderId === 'daily') return; // ежедневные покажем отдельной строкой ниже
    const uname = studentName(r.userId);
    if (!byUser[uname]) byUser[uname] = { correct: 0, total: 0, count: 0, ts: 0, group: studentGroup(r.userId) };
    byUser[uname].correct += r.correct;
    byUser[uname].total += r.total;
    byUser[uname].count++;
    byUser[uname].ts = Math.max(byUser[uname].ts, r.ts);
  });
  const dailyRows = (state.results || []).filter(r => r.folderId === 'daily').slice().reverse();
  const rows = Object.entries(byUser)
    .sort((a, b) => b[1].ts - a[1].ts)
    .map(([name, s]) => {
      const pct = s.total ? Math.round(s.correct / s.total * 100) : 0;
      return `<div class="item">
        <div class="ico-lg doc">${pct >= state.settings.passRatio * 100 ? '✅' : '📘'}</div>
        <div class="grow">
          <div class="t">${esc(name)}${s.group ? ' · ' + esc(s.group) : ''}</div>
          <div class="d">выполнено заданий: ${s.count} · правильных: ${s.correct}/${s.total} (${pct}%)</div>
        </div>
        <button class="btn ghost sm" onclick="gotoAnalytics()">Показать в списке</button>
      </div>`;
    }).join('');

  const daily = dailyRows.length ? `
    <div class="mt" style="border-top:1px solid var(--line); padding-top:8px">
      <div class="small muted mb" style="font-weight:600">⭐ Ежедневные задания</div>
      ${dailyRows.slice(0, 30).map(r => `<div class="item">
        <div class="ico-lg">⭐</div>
        <div class="grow"><div class="t">${esc(studentName(r.userId))}${studentGroup(r.userId) ? ' · ' + esc(studentGroup(r.userId)) : ''}</div>
        <div class="d">${esc(r.title || 'Ежедневное задание')} · ${new Date(r.ts).toLocaleString('ru-RU')}</div></div>
        <span class="badge ok">${r.correct}/${r.total}</span>
      </div>`).join('')}
    </div>` : '';

  return `<div class="list">${rows}</div>${daily}`;
}

// Лента сообщений обратной связи (свежие сверху).
function feedFeedbackHtml() {
  const fb = (state.feedback || []).slice().reverse();
  if (!fb.length) return '<p class="muted">Сообщений пока нет.</p>';
  return `<div class="list mt">
    ${fb.slice(0, 40).map(m => `
      <div class="item">
        <div class="ico-lg doc">💬</div>
        <div class="grow">
          <div class="t">${esc(m.studentName || 'Студент')}${m.group ? ' · ' + esc(m.group) : ''} — ${esc(m.subject || 'Без темы')}</div>
          <div class="d">${esc(m.body || '')}</div>
          <div class="small muted">${new Date(m.ts).toLocaleString('ru-RU')}</div>
        </div>
        <button class="btn danger sm" onclick="delFeedback('${escapeAttr(m.id)}')">🗑</button>
      </div>`).join('')}
  </div>`;
}

function studentName(userId) {
  const u = state.users.find(x => x.id === userId);
  return u ? u.name : 'Студент';
}
function studentGroup(userId) {
  const u = state.users.find(x => x.id === userId);
  return u ? (u.group || '') : '';
}
function delFeedback(id) {
  state.feedback = (state.feedback || []).filter(m => m.id !== id);
  save();
  flushStudents();   // сообщение — данные студента: лёгкий канал, быстро
  renderScreen();
}
function gotoAnalytics() {
  view = 'analytics';
  renderNav();
  renderScreen();
  // Сразу подтягиваем свежие ответы студентов (лёгкий канал, мгновенно),
  // а не ждём ближайший опрос через 4 секунды.
  if (window.SupabaseAdapter && window.SupabaseAdapter.readStudents) {
    pullStudentsLight().then(() => {
      if (view === 'analytics') renderScreen();
    }).catch(() => {});
  }
}

function screenAnalytics() {
  const students = state.users.filter(u => u.role === 'student').sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const courses = rootFolders();
  const issued = (state.examIssued || []).slice().reverse();
  const attempts = (state.examAttempts || []).slice().reverse();
  return `
    ${topbar('Анализ студентов', 'Успеваемость по фамилиям')}
    <div class="card mb">
      <h3>🎫 Выданные экзаменационные билеты</h3>
      ${issued.length ? `
        <div class="list mt">
          ${issued.slice(0, 30).map(rec => {
            const answered = attempts.some(a => a.examId === rec.examId && a.ticketNumber === rec.ticketNumber && a.userId === rec.userId);
            return `<div class="item">
              <div class="ico-lg doc">🎫</div>
              <div class="grow">
                <div class="t">${esc(rec.studentName)} ${rec.group ? ' · ' + esc(rec.group) : ''} — <b>Билет № ${esc(String(rec.ticketNumber))}</b></div>
                <div class="d">${esc(rec.examTitle || '')} · выдано ${new Date(rec.ts).toLocaleString('ru-RU')}</div>
              </div>
              <span class="badge ${answered ? 'ok' : 'warn'}">${answered ? 'ответ отправлен' : 'в процессе'}</span>
              <button class="btn danger sm" onclick="delExamIssue('${escapeAttr(rec.id)}')">🗑</button>
            </div>`;
          }).join('')}
        </div>` : '<p class="muted">Билеты ещё не выдавались.</p>'}
    </div>

    <div class="card mb">
      <h3>📝 Ответы студентов на экзамены</h3>
      ${attempts.length ? `
        <div class="list mt">
          ${attempts.slice(0, 50).map(a => `
            <div class="item">
              <div class="ico-lg ${a.grade ? 'doc' : 'lockeddoc'}">${a.grade ? '📝' : '📩'}</div>
              <div class="grow">
                <div class="t">${esc(a.studentName || '')} ${a.group ? ' · ' + esc(a.group) : ''} — Билет № ${esc(String(a.ticketNumber))}</div>
                <div class="d">${esc(a.examTitle || '')} · ${new Date(a.ts).toLocaleString('ru-RU')}</div>
              </div>
              ${a.grade ? `<span class="badge ${gradeBadge(a.grade)}">${gradeLabel(a.grade)}</span>` : '<span class="badge warn">без оценки</span>'}
              <button class="btn primary sm" onclick="viewExamAnswer('${escapeAttr(a.id)}')">👁 Просмотреть</button>
            </div>`).join('')}
        </div>` : '<p class="muted">Ответов пока нет.</p>'}
    </div>

    <div class="card mb">
      <h3>📚 Результаты обучения и ежедневных заданий</h3>
      ${feedResultsHtml()}
    </div>

    <div class="card mb">
      <h3>💬 Обратная связь от студентов</h3>
      ${feedFeedbackHtml()}
    </div>

    <div class="card mb">
      <p class="small muted">Обзор выполнения заданий каждым студентом. Курс считается пройденным при достижении ${Math.round(state.settings.passRatio * 100)}% правильных ответов.</p>
    </div>
    ${studentsByGroup(students).map(g => `
      <details class="group-acc mb" ${g.open ? 'open' : ''}>
        <summary class="group-acc-head">
          <span class="group-acc-ico">🎓</span>
          <span class="group-acc-name">${esc(g.name)}</span>
          <span class="badge arc">${g.students.length} чел.</span>
          <span class="group-acc-arrow">▾</span>
        </summary>
        <div class="group-acc-body">
          ${g.students.map(s => {
            const st = studentStats(s.id);
            const rsCount = state.results.filter(r => r.userId === s.id).length;
            const marksCount = state.dictMarks.filter(m => m.userId === s.id).length;
            return `
            <div class="card mb" style="margin-bottom:10px">
              <div class="spread mb">
                <div style="display:flex;align-items:center;gap:12px">
                  <div class="ico-lg doc" style="font-size:28px">${icon('student')}</div>
                  <div>
                    <div class="t" style="font-weight:700">${esc(s.name)}</div>
                    <div class="small muted">выполнено заданий: ${rsCount} · отметок словаря: ${marksCount}</div>
                  </div>
                </div>
                <div class="row" style="flex:none">
                  <span class="badge arc">${st.points} баллов</span>
                  <span class="badge ${st.done === st.total ? 'ok' : 'warn'}">${st.done}/${st.total} курсов</span>
                  <button class="btn danger sm" onclick="delUser('${s.id}')">🗑 Удалить</button>
                </div>
              </div>
              <div class="grid cols-4" style="gap:8px">
                ${courses.map(c => {
                  const done = folderDone(s.id, c.id);
                  return `<div class="card" style="text-align:center;padding:10px"><div style="font-size:20px">${done ? '✅' : '❌'}</div><div class="small">${esc(c.title)}</div></div>`;
                }).join('')}
              </div>
            </div>`;
          }).join('')}
        </div>
      </details>`).join('') || '<p class="muted">Студентов пока нет. Студенты появляются автоматически при входе по ФИО.</p>'}
  `;
}

// Сгруппировать студентов по группе (сортировка по названию группы)
function studentsByGroup(students) {
  const map = new Map();
  for (const s of students) {
    const g = (s.group || '').trim() || 'Без группы';
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(s);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ru')).map(([name, list]) => ({
    name, students: list, open: true
  }));
}

/* ============================================================
   КОНСТРУКТОР ПРИЛОЖЕНИЯ (админ)
   ============================================================ */
function screenBuilder() {
  const s = state.settings;
  const groups = (state.groups || []);
  return `
    ${topbar('Конструктор приложения', 'Настройка интерфейса и функций')}

    ${accCard('builder-appearance', '🎨 Внешний вид', `
      <div class="grid cols-2">
        <div>
          <label class="field">Название приложения</label>
          <input id="bAppName" value="${esc(s.appName)}" />
        </div>
        <div>
          <label class="field">Организация</label>
          <input id="bOrg" value="${esc(s.org)}" />
        </div>
        <div>
          <label class="field">Акцентный цвет</label>
          <select id="bAccent">
            ${Object.keys(ACCENT_THEMES).map(k => `<option value="${k}" ${s.accent === k ? 'selected' : ''}>${k === 'orange' ? '🟠 Оранжевый (сварка)' : k === 'blue' ? '🔵 Голубой (дуга)' : k === 'green' ? '🟢 Зелёный' : k === 'red' ? '🔴 Красный' : '🟣 Фиолетовый'}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="field">Тема по умолчанию</label>
          <select id="bTheme">
            <option value="dark" ${state.theme === 'dark' ? 'selected' : ''}>🌙 Тёмная</option>
            <option value="light" ${state.theme === 'light' ? 'selected' : ''}>☀️ Светлая</option>
          </select>
        </div>
      </div>

      <div class="mt" style="border-top:1px solid var(--line); padding-top:16px">
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
          <div class="logo-preview">
            <img id="logoPreview" src="${logoSrc()}" alt="логотип" />
          </div>
          <div style="flex:1; min-width:200px">
            <h4 style="margin:0 0 6px">🖼️ Логотип приложения</h4>
            <p class="small muted" style="margin:0 0 10px">Загрузите своё изображение (PNG/SVG/JPG). Оно заменит стандартную иконку в шапке, меню и на экране входа.</p>
            <div class="row">
              <button class="btn primary sm" onclick="document.getElementById('logoFileInput').click()">📤 Загрузить изображение</button>
              <input type="file" id="logoFileInput" accept="image/png,image/svg+xml,image/jpeg,image/webp" style="display:none" onchange="uploadLogo(this)" />
              ${s.logo ? `<button class="btn danger sm" onclick="removeLogo()">↩️ Сбросить к стандартному</button>` : ''}
            </div>
          </div>
        </div>
      </div>

      <div class="mt" style="border-top:1px solid var(--line); padding-top:16px">
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
          <div class="logo-preview" style="width:120px; height:70px">
            <img id="bannerPreview" src="${homeBannerSrc()}" alt="баннер" style="object-fit:cover" />
          </div>
          <div style="flex:1; min-width:200px">
            <h4 style="margin:0 0 6px">🖼️ Картинка на главной</h4>
            <p class="small muted" style="margin:0 0 10px">Загрузите свою картинку для приветствия на главном экране. Без неё картинка меняется автоматически каждый день.</p>
            <div class="row">
              <button class="btn primary sm" onclick="document.getElementById('bannerFileInput').click()">📤 Загрузить картинку</button>
              <input type="file" id="bannerFileInput" accept="image/png,image/svg+xml,image/jpeg,image/webp" style="display:none" onchange="uploadBannerImage(this)" />
              ${s.bannerImage ? `<button class="btn danger sm" onclick="removeBannerImage()">↩️ Ежедневная смена</button>` : ''}
            </div>
          </div>
        </div>
        <div class="grid cols-2 mt">
          <div>
            <label class="field">Заголовок приветствия</label>
            <input id="bannerTitle" placeholder="Пусто — по умолчанию: {greeting}, {name}!" value="${esc(s.bannerTitle)}" />
            <p class="small muted">Плейсхолдеры: <b>{greeting}</b> — доброе утро/день, <b>{name}</b> — имя, <b>{group}</b> — группа, <b>{org}</b> — организация.</p>
          </div>
          <div>
            <label class="field">Подпись под заголовком</label>
            <input id="bannerSub" placeholder="Пусто — по умолчанию" value="${esc(s.bannerSub)}" />
          </div>
        </div>
      </div>

      <button class="btn primary mt" onclick="saveBuilderAppearance()">💾 Сохранить вид</button>

      <div class="card mt" style="background:var(--panel-2)">
        <h4 style="margin:0 0 6px">🔄 Синхронизация с общей базой</h4>
        <p class="small" id="syncInfo" style="margin:0 0 8px">${esc(syncInfoText())}</p>
        <div class="row">
          <button class="btn sm" onclick="testSyncWrite()">Проверить запись в базу</button>
          <button class="btn ghost sm" onclick="updateSyncInfo()">Обновить статус</button>
        </div>
      </div>
    `)}

    ${accCard('builder-groups', '👥 Группы студентов', `
      <p class="small muted">Добавьте группы — студент при входе выберет свою из списка. Если список пуст, студент вводит группу вручную.</p>
      <p class="small" id="groupsSyncInfo" style="margin:0 0 8px">${esc(groupsSyncText())}</p>
      <div class="group-chips">
        ${groups.length ? groups.map((g, i) => `<span class="group-chip">${esc(g)}<button type="button" class="group-chip-x" data-group="${escapeAttr(g)}" title="Удалить" aria-label="Удалить группу ${escapeAttr(g)}">✕</button></span>`).join('')
          : '<p class="muted" style="margin:0">Групп пока нет.</p>'}
      </div>
      <div class="row mt">
        <input id="newGroupName" placeholder="Например: СВ-21" onkeydown="if(event.key==='Enter'){addGroup();}" />
        <button class="btn primary" style="flex:none" onclick="addGroup()">➕ Добавить группу</button>
      </div>
      <div class="row mt">
        <button class="btn ghost sm" style="flex:none" onclick="addGroupsFromStudents()">↗️ Добавить группы из списка студентов</button>
      </div>
      <div class="row mt">
        <button class="btn ghost sm" style="flex:none" onclick="refreshGroupsNow()">🔄 Обновить группы сейчас</button>
      </div>
    `)}

    ${accCard('builder-sections', '🧭 Разделы для студентов', `
      <p class="small muted">Включайте или скрывайте разделы в меню студента.</p>
      <div class="list">
        ${[
          { key: 'showMini', label: '🧰 Мини-приложения', desc: 'калькуляторы, справочники, ГОСТы' },
          { key: 'showAssistant', label: '🤖 Виртуальный помощник', desc: 'чат-ассистент' },
          { key: 'showProgress', label: '📈 Прогресс', desc: 'личная статистика студента' },
          { key: 'showFeedback', label: '✉️ Обратная связь', desc: 'связь с преподавателем' }
        ].map(x => `
        <div class="item">
          <div class="ico-lg">${x.label.split(' ')[0]}</div>
          <div class="grow"><div class="t">${x.label}</div><div class="d">${x.desc}</div></div>
          <button class="btn ${s[x.key] ? 'open' : 'closed'} sm" onclick="toggleBuilderSection('${x.key}')">${s[x.key] ? '✅ Показан' : '🚫 Скрыт'}</button>
        </div>`).join('')}
      </div>
    `)}

    ${accCard('builder-gamification', '🎮 Геймификация и обучение', `
      <div class="grid cols-2">
        <div>
          <label class="field">Баллов за ежедневное задание</label>
          <input id="bDaily" type="number" value="${s.dailyPoints}" />
        </div>
        <div>
          <label class="field">Баллов за верный ответ</label>
          <input id="bPer" type="number" value="${s.perTaskPoints}" />
        </div>
        <div>
          <label class="field">Порог прохождения курса (0–1)</label>
          <input id="bPass" type="number" step="0.05" min="0.1" max="1" value="${s.passRatio}" />
        </div>
        <div>
          <label class="field">Описание приза</label>
          <input id="bPrize" value="${esc(s.prizeTitle)}" />
        </div>
      </div>
      <button class="btn primary mt" onclick="saveBuilderGamification()">💾 Сохранить</button>
    `)}

    ${accCard('builder-icons', '🔤 Иконки приложения', `
      <p class="small muted">Измените эмодзи-иконки для разделов и элементов. Введите новый символ (эмодзи или текст из 1–4 символов) и нажмите «Сохранить иконки». Пустое поле вернёт стандартную иконку.</p>
      <div class="icon-editor">
        ${ICON_EDITOR_KEYS.map(k => `
          <div class="icon-field">
            <span class="icon-field-emoji" id="iconPrev_${k.key}">${icon(k.key)}</span>
            <div class="grow">
              <div class="small" style="font-weight:600">${esc(k.label)}</div>
              <input id="icon_${k.key}" value="${esc(state.settings.icons && state.settings.icons[k.key] ? state.settings.icons[k.key] : '')}" placeholder="${esc(icon(k.key))}" maxlength="4" />
            </div>
          </div>`).join('')}
      </div>
      <div class="row mt">
        <button class="btn primary" onclick="saveBuilderIcons()">💾 Сохранить иконки</button>
        <button class="btn danger" onclick="resetBuilderIcons()">↩️ Сбросить все</button>
      </div>
    `, { defaultOpen: false })}

    ${accCard('builder-tools', '⚙️ Инструменты', `
      <div class="row">
        <button class="btn" onclick="exportData()">📤 Экспорт данных</button>
        <button class="btn" onclick="importData()">📥 Импорт данных</button>
        <button class="btn danger" onclick="resetAll()">♻️ Сбросить к демо</button>
      </div>
      <p class="small muted mt">Экспорт сохраняет все папки, материалы, студентов и настройки в файл. Импорт восстановит их на другом устройстве.</p>
    `)}
  `;
}

function saveBuilderAppearance() {
  const appName = $('#bAppName').value.trim();
  const org = $('#bOrg').value.trim();
  if (!appName) { toast('Введите название', 'err'); return; }
  state.settings.appName = appName;
  if (org) state.settings.org = org;
  state.settings.accent = $('#bAccent').value;
  state.theme = $('#bTheme').value;
  state.settings.bannerTitle = ($('#bannerTitle')?.value || '').trim();
  state.settings.bannerSub = ($('#bannerSub')?.value || '').trim();
  applyAccent(state.settings.accent);
  document.body.className = state.theme === 'light' ? 'light' : '';
  save(); toast('Внешний вид обновлён', 'ok'); render();
}
function toggleBuilderSection(key) {
  state.settings[key] = !state.settings[key];
  save(); toast('Раздел обновлён', 'ok'); renderScreen();
}
function saveBuilderGamification() {
  state.settings.dailyPoints = +$('#bDaily').value || 10;
  state.settings.perTaskPoints = +$('#bPer').value || 5;
  const pass = parseFloat($('#bPass').value);
  state.settings.passRatio = (pass >= 0.1 && pass <= 1) ? pass : 0.8;
  state.settings.prizeTitle = $('#bPrize').value.trim() || state.settings.prizeTitle;
  save(); toast('Настройки геймификации сохранены', 'ok');
}
function saveBuilderIcons() {
  if (!state.settings.icons) state.settings.icons = {};
  ICON_EDITOR_KEYS.forEach(k => {
    const v = document.getElementById('icon_' + k.key)?.value.trim();
    if (v) state.settings.icons[k.key] = v;
    else delete state.settings.icons[k.key];
  });
  save(); toast('Иконки обновлены', 'ok'); render();
}
function resetBuilderIcons() {
  if (!confirm('Сбросить все иконки к стандартным?')) return;
  state.settings.icons = null;
  save(); toast('Иконки сброшены', 'ok'); render();
}

/* ---------- Логотип (загрузка/сброс) ---------- */
// Сжать растровое изображение до нужного размера в символах (data URL).
// Нужно, потому что большие запросы к базе периодически обрываются.
function compressToDataUrl(img, maxDim, maxChars, preferJpeg) {
  let dim = maxDim;
  let quality = 0.9;
  let dataUrl = '';
  for (let attempt = 0; attempt < 8; attempt++) {
    let w = img.width, h = img.height;
    if (w > dim || h > dim) { const k = Math.min(dim / w, dim / h); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k)); }
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    dataUrl = preferJpeg ? canvas.toDataURL('image/jpeg', quality) : canvas.toDataURL('image/png');
    if (dataUrl.length <= maxChars) return dataUrl;
    // не влезает — уменьшаем размер и добавляем сжатие
    dim = Math.max(32, Math.round(dim * 0.8));
    quality = Math.max(0.4, quality - 0.1);
    preferJpeg = true;
  }
  return dataUrl.length <= maxChars ? dataUrl : null;
}

function uploadLogo(input) {
  const f = input && input.files && input.files[0];
  if (!f) return;
  if (!/^image\//.test(f.type)) { toast('Выберите изображение (PNG/SVG/JPG/WebP)', 'err'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const raw = String(reader.result || '');
    // SVG — оставляем как есть; растровое — уменьшаем через canvas
    if (f.type === 'image/svg+xml' || raw.startsWith('data:image/svg+xml')) {
      if (raw.length > 200000) { toast('SVG слишком большой (до 200 КБ)', 'err'); return; }
      state.settings.logo = raw;
      state.settings.logoAt = Date.now();
      save(); flushShared(); toast('Логотип сохранён', 'ok'); render();
      return;
    }
    const img = new Image();
    img.onload = () => {
      // логотип: до 128px и не больше ~30 КБ (чтобы надёжно уходил в облако)
      const dataUrl = compressToDataUrl(img, 128, 30000, f.type === 'image/jpeg');
      if (!dataUrl) { toast('Не удалось уменьшить изображение', 'err'); return; }
      state.settings.logo = dataUrl;
      state.settings.logoAt = Date.now();
      save(); flushShared(); toast('Логотип сохранён', 'ok'); render();
    };
    img.onerror = () => toast('Не удалось прочитать изображение', 'err');
    img.src = raw;
  };
  reader.readAsDataURL(f);
}
function removeLogo() {
  if (!confirm('Вернуть стандартный логотип?')) return;
  state.settings.logo = null;
  state.settings.logoAt = Date.now();   // чтобы встроенный логотип не вернулся
  save(); flushShared(); toast('Логотип сброшен', 'ok'); render();
}

// Если в настройках сохранены большие картинки (логотип/баннер) — пересжать их,
// чтобы они надёжно уходили в общую базу (крупные запросы там обрываются).
function shrinkStoredImages() {
  const tasks = [];
  const doShrink = (key, maxDim, maxChars) => new Promise((resolve) => {
    const cur = state.settings[key];
    if (!cur || cur.length <= maxChars || cur.startsWith('data:image/svg+xml')) return resolve();
    const img = new Image();
    img.onload = () => {
      const dataUrl = compressToDataUrl(img, maxDim, maxChars, true);
      if (dataUrl) { state.settings[key] = dataUrl; }
      resolve();
    };
    img.onerror = () => resolve();
    img.src = cur;
  });
  if (state.settings.logo && state.settings.logo.length > 40000) tasks.push(doShrink('logo', 128, 30000));
  if (state.settings.bannerImage && state.settings.bannerImage.length > 80000) tasks.push(doShrink('bannerImage', 900, 60000));
  if (tasks.length) {
    Promise.all(tasks).then(() => { save(); flushShared(); });
  }
}

function screenAdmin() {
  const s = state.settings;
  const admin = state.users.find(x => x.role === 'admin');
  const students = state.users.filter(u => u.role === 'student');
  return `
    ${topbar('Преподавателю', 'Управление настройками и данными')}

    ${accCard('admin-account', '🔐 Учётная запись преподавателя', `
      <div class="grid cols-2">
        <div>
          <label class="field">Текущий логин</label>
          <input value="${esc(admin ? admin.login : '')}" disabled />
        </div>
        <div>
          <label class="field">Новый логин</label>
          <input id="adNewLogin" placeholder="Новый логин" />
        </div>
        <div>
          <label class="field">Новый пароль</label>
          <input id="adNewPass" type="password" placeholder="Не менее 4 символов" />
        </div>
        <div>
          <label class="field">Код восстановления (для «Забыли пароль?»)</label>
          <input id="adRecovery" value="${esc(s.recoveryCode)}" />
        </div>
      </div>
      <div class="row mt">
        <button class="btn primary" onclick="saveAdminCredentials()">💾 Сохранить учётку</button>
        <button class="btn ghost" onclick="sendRecoveryEmail()">📧 Отправить код на ${esc(s.teacherEmail)}</button>
      </div>
    `)}

    ${accCard('admin-email', '📧 Отправка писем (EmailJS)', `
      <p class="small muted">Чтобы код восстановления уходил на почту автоматически (без почтового клиента), подключите EmailJS. Зарегистрируйтесь на emailjs.com, создайте сервис и шаблон, затем вставьте их ID и публичный ключ. Эти значения хранятся локально.</p>
      <div class="grid cols-2">
        <div>
          <label class="field">Service ID</label>
          <input id="emailjsServiceId" value="${esc(s.emailjsServiceId)}" placeholder="service_xxx" />
        </div>
        <div>
          <label class="field">Template ID</label>
          <input id="emailjsTemplateId" value="${esc(s.emailjsTemplateId)}" placeholder="template_xxx" />
        </div>
        <div>
          <label class="field">Public Key</label>
          <input id="emailjsPublicKey" value="${esc(s.emailjsPublicKey)}" placeholder="Ключ из Account → API" />
        </div>
      </div>
      <button class="btn primary mt" onclick="saveEmailJsSettings()">💾 Сохранить EmailJS</button>

      <div class="mt" style="border-top:1px solid var(--line); padding-top:14px">
        <h4 style="margin:0 0 8px">🧪 Проверка отправки</h4>
        <div class="grid cols-2">
          <div>
            <label class="field">Получатель теста</label>
            <input id="testEmailTo" value="${esc(s.teacherEmail)}" placeholder="адрес@почта" />
          </div>
        </div>
        <div class="row mt" style="gap:8px">
          <button class="btn" onclick="sendTestEmail()">📨 Отправить тестовое письмо</button>
          <button class="btn ghost" onclick="toggleSmtpHint()">💡 SMTP для mail.ru</button>
        </div>
        <div id="smtpHint" style="display:none; margin-top:10px" class="small muted"></div>
      </div>
    `)}

    ${accCard('admin-prize', '🎁 Настройка приза', `
      <label class="field">Описание приза за прохождение курса</label>
      <input id="sPrize" value="${esc(s.prizeTitle)}" />
      <div class="row mt">
        <label class="field">Баллов за ежедневное задание</label>
        <input id="sDaily" type="number" value="${s.dailyPoints}" />
        <label class="field">Баллов за верный ответ</label>
        <input id="sPer" type="number" value="${s.perTaskPoints}" />
      </div>
      <label class="field">E-mail преподавателя (обратная связь)</label>
      <input id="sEmail" value="${esc(s.teacherEmail)}" />
      <button class="btn primary mt" onclick="saveSettings()">Сохранить настройки</button>
    `)}

    ${accCard('admin-students', '👥 Студенты <span class="acc-count">' + students.length + '</span>', `
      <div class="list">
        ${students.map(u => `<div class="item"><div class="ico-lg">${icon('student')}</div>
          <div class="grow"><div class="t">${esc(u.name)}${u.group ? ' <span class="badge arc">' + esc(u.group) + '</span>' : ''}</div><div class="d">логин: ${esc(u.login)}</div></div>
          <span class="badge arc">${studentStats(u.id).points} баллов</span>
          <button class="btn danger sm" onclick="delUser('${u.id}')">🗑</button></div>`).join('') || '<p class="muted">Студентов пока нет.</p>'}
      </div>
    `)}

    ${accCard('admin-data', '💾 Данные', `
      <p class="small muted">Данные хранятся в браузере. Делайте резервную копию и переносите её на другие устройства.</p>
      <div class="row">
        <button class="btn" onclick="exportData()">Экспорт (JSON)</button>
        <button class="btn" onclick="importData()">Импорт</button>
        <button class="btn danger" onclick="resetAll()">Сбросить к демо</button>
      </div>
    `)}`;
}
function saveSettings() {
  state.settings.prizeTitle = $('#sPrize').value.trim() || state.settings.prizeTitle;
  state.settings.dailyPoints = +$('#sDaily').value || 10;
  state.settings.perTaskPoints = +$('#sPer').value || 5;
  state.settings.teacherEmail = $('#sEmail').value.trim() || state.settings.teacherEmail;
  save(); toast('Настройки сохранены', 'ok');
}
function saveAdminCredentials() {
  const admin = state.users.find(x => x.role === 'admin');
  if (!admin) return;
  const newLogin = $('#adNewLogin').value.trim();
  const newPass = $('#adNewPass').value;
  const newRecovery = $('#adRecovery').value.trim();
  if (newLogin) {
    if (state.users.some(x => x.id !== admin.id && x.login && x.login.toLowerCase() === newLogin.toLowerCase())) {
      toast('Такой логин уже занят', 'err'); return;
    }
    admin.login = newLogin;
  }
  if (newPass) {
    if (newPass.length < 4) { toast('Пароль не короче 4 символов', 'err'); return; }
    admin.pass = newPass;
  }
  if (newRecovery) {
    state.settings.recoveryCode = newRecovery;
  }
  save(); toast('Учётная запись обновлена', 'ok'); renderScreen();
}
function saveEmailJsSettings() {
  state.settings.emailjsServiceId = $('#emailjsServiceId').value.trim();
  state.settings.emailjsTemplateId = $('#emailjsTemplateId').value.trim();
  state.settings.emailjsPublicKey = $('#emailjsPublicKey').value.trim();
  save(); toast('Настройки EmailJS сохранены', 'ok');
}
// Подсказка по настройке SMTP mail.ru в EmailJS
function toggleSmtpHint() {
  const el = document.getElementById('smtpHint');
  if (!el) return;
  if (el.style.display !== 'none') { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.innerHTML = `
    <b>Настройка сервиса EmailJS для почты Mail.ru (SMTP):</b><br>
    • На emailjs.com откройте «Email Services» → «Add New Service» → выберите тип <b>SMTP</b>.<br>
    • Поля подключения:<br>
    &nbsp;&nbsp;— <b>Host</b>: smtp.mail.ru<br>
    &nbsp;&nbsp;— <b>Port</b>: 465 (SSL) или 587 (STARTTLS)<br>
    &nbsp;&nbsp;— <b>Username</b>: moisei191@mail.ru<br>
    &nbsp;&nbsp;— <b>Password</b>: пароль приложения Mail.ru (не основной пароль!).<br>
    • Для Mail.ru нужно создать <b>пароль для внешних приложений</b>: в настройках почты → «Пароли для внешних приложений» → создать.<br>
    • В шаблоне (Email Template) используйте переменные: {{to_email}}, {{subject}}, {{message}}, {{code}}.<br>
    • В поле «To email» шаблона можно указать {{to_email}} или оставить пустым — подставляется из настроек приложения.
  `;
}
function delUser(id) {
  const u = state.users.find(x => x.id === id);
  if (!u) return;
  if (!confirm('Удалить студента «' + u.name + '» и все его результаты?')) return;
  state.users = state.users.filter(x => x.id !== id);
  state.results = state.results.filter(r => r.userId !== id);
  state.dictMarks = state.dictMarks.filter(m => m.userId !== id);
  state.examAttempts = state.examAttempts.filter(a => a.userId !== id);
  state.examIssued = state.examIssued.filter(e => e.userId !== id);
  state.feedback = state.feedback.filter(f => f.userId !== id);
  state.daily[id] && delete state.daily[id];
  state.prizes = state.prizes.filter(p => p.userId !== id);
  save();
  // точечно удаляем слот студента (его данные больше не нужны и не должны
  // воскреснуть при следующем чтении агрегата), затем досылаем реестр.
  if (window.SupabaseAdapter && window.SupabaseAdapter.deleteStudentSlot) {
    window.SupabaseAdapter.deleteStudentSlot(id).catch(() => {});
  }
  flushStudents();
  toast('Студент удалён', 'ok');
  if (view === 'analytics') renderScreen(); else render();
}
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'stotis-backup.json';
  a.click();
  toast('Файл данных скачан', 'ok');
}
function importData() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json';
  inp.onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { try { state = JSON.parse(r.result); save(); toast('Данные импортированы', 'ok'); render(); } catch (err) { toast('Неверный файл', 'err'); } };
    r.readAsText(f);
  };
  inp.click();
}
function resetAll() {
  if (!confirm('Сбросить все данные к демо-версии? Действие необратимо.')) return;
  state = seed(); save(); state.session = null; render();
}

/* ============================================================
   after render hooks
   ============================================================ */
function afterRender() {
  if (view === 'home') drawDaily();
  if (view === 'mini') drawMini();
  if (view === 'assistant') drawChat();
  if (view === 'courses' && activeFolder) { /* folder already rendered by openFolder */ }
  if (view === 'builder') bindIconEditor();
  initAccordions();
}

// Живой предпросмотр иконки при вводе в Конструкторе
function bindIconEditor() {
  document.querySelectorAll('.icon-field input').forEach(inp => {
    inp.addEventListener('input', () => {
      const key = inp.id.replace('icon_', '');
      const prev = document.getElementById('iconPrev_' + key);
      if (prev) prev.textContent = inp.value.trim() || icon(key);
    });
  });
}

/* globals for inline onclick */
window.login = login;
window.studentEnter = studentEnter;
window.addGroup = addGroup;
window.delGroup = delGroup;
window.addGroupsFromStudents = addGroupsFromStudents;
window.logout = logout;
window.changeAdminCredentials = changeAdminCredentials;
window.saveAdminCredentials = saveAdminCredentials;
window.saveEmailJsSettings = saveEmailJsSettings;
window.sendTestEmail = sendTestEmail;
window.toggleSmtpHint = toggleSmtpHint;
window.adminByRecoveryCode = adminByRecoveryCode;
window.setRecoveredPass = setRecoveredPass;
window.showRecoveryForm = showRecoveryForm;
window.sendRecoveryEmail = sendRecoveryEmail;
window.toggleTheme = toggleTheme;
window.openFolder = openFolder;
window.readMaterial = readMaterial;
window.downloadMaterial = downloadMaterial;
window.newFolder = newFolder;
window.createFolder = createFolder;
window.renameFolder = renameFolder;
window.saveRename = saveRename;
window.toggleLockFolder = toggleLockFolder;
window.toggleLockMaterial = toggleLockMaterial;
window.toggleMaterialTask = toggleMaterialTask;
window.delFolder = delFolder;
window.addMaterial = addMaterial;
window.createMaterial = createMaterial;
window.delMaterial = delMaterial;
window.genTasks = genTasks;
window.runOcrAndGen = runOcrAndGen;
window.submitOpenAnswer = submitOpenAnswer;
window.nextOpen = nextOpen;
window.flipCard = flipCard;
window.cardPrev = cardPrev;
window.cardNext = cardNext;
window.calcMetal = calcMetal;
window.calcCurrent = calcCurrent;
window.addMetal = addMetal;
window.saveMetal = saveMetal;
window.editMetal = editMetal;
window.saveMetalEdit = saveMetalEdit;
window.saveMetalEditBuiltin = saveMetalEditBuiltin;
window.delMetal = delMetal;
window.restoreHiddenMetals = restoreHiddenMetals;
window.zoomSafetyImage = zoomSafetyImage;
window.sendChat = sendChat;
window.sendFeedback = sendFeedback;
window.copyEmail = copyEmail;
window.delFeedback = delFeedback;
window.gotoAnalytics = gotoAnalytics;
window.startExam = startExam;
window.examGoAnswer = examGoAnswer;
window.examBackToTicket = examBackToTicket;
window.examSubmitAnswer = examSubmitAnswer;
window.examAbort = examAbort;
window.addExamFile = addExamFile;
window.rebuildExams = rebuildExams;
window.uploadExamFile = uploadExamFile;
window.delExam = delExam;
window.delExamIssue = delExamIssue;
window.toggleExamFolderLock = toggleExamFolderLock;
window.restoreHiddenExams = restoreHiddenExams;
window.renameExam = renameExam;
window.saveExamRename = saveExamRename;
window.viewExamAnswer = viewExamAnswer;
window.setExamGrade = setExamGrade;
window.openImageLightbox = openImageLightbox;
window.claimPrize = claimPrize;
window.saveSettings = saveSettings;
window.saveBuilderAppearance = saveBuilderAppearance;
window.saveBuilderGamification = saveBuilderGamification;
window.saveBuilderIcons = saveBuilderIcons;
window.resetBuilderIcons = resetBuilderIcons;
window.toggleBuilderSection = toggleBuilderSection;
window.uploadLogo = uploadLogo;
window.forceAppUpdate = forceAppUpdate;
window.testSyncWrite = testSyncWrite;
window.updateSyncInfo = updateSyncInfo;
window.syncInfoText = syncInfoText;
window.uploadBannerImage = uploadBannerImage;
window.removeBannerImage = removeBannerImage;
window.removeLogo = removeLogo;
window.delUser = delUser;
window.exportData = exportData;
window.importData = importData;
window.resetAll = resetAll;
window.setMiniTab = setMiniTab;
window.gotoMini = gotoMini;
window.gotoCourses = gotoCourses;
window.addDictTerm = addDictTerm;
window.saveDictTerm = saveDictTerm;
window.delDictTerm = delDictTerm;
window.toggleDictMark = toggleDictMark;
window.addGostFile = addGostFile;
window.uploadGostFile = uploadGostFile;
window.delGostFile = delGostFile;
window.renameGost = renameGost;
window.saveGostRename = saveGostRename;
window.downloadGost = downloadGost;
window.previewDoc = previewDoc;
window.ocrPreviewDoc = ocrPreviewDoc;
window.uploadMaterialFile = uploadMaterialFile;
window.addFileMaterial = addFileMaterial;

/* expose mutable view state for inline handlers */
Object.defineProperty(window, 'view', { get: () => view, set: (v) => { view = v; } });
Object.defineProperty(window, 'miniTab', { get: () => miniTab, set: (v) => { miniTab = v; } });
Object.defineProperty(window, 'activeFolder', { get: () => activeFolder, set: (v) => { activeFolder = v; } });

/* ============================================================
   AI (MASS AI / DeepSeek) через /api/ai (локальный сервер или
   serverless-прокси). Если своего прокси нет (статический хостинг),
   используется резервный прокси Netlify.
   ============================================================ */
const AI_PROXY_FALLBACK = 'https://svarka-stotis.netlify.app/api/ai';

async function aiCall(action, payload) {
  const body = JSON.stringify({ action, payload });
  const tryFetch = (url) => fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body
  });
  let res;
  try {
    res = await tryFetch('/api/ai');
  } catch (e) { res = null; }
  // Если локального прокси нет (404/405 на статическом хостинге) — резервный Netlify
  if (!res || res.status === 404 || res.status === 405) {
    res = await tryFetch(AI_PROXY_FALLBACK);
  }
  if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error || 'Ошибка ИИ: ' + res.status); }
  return res.json();
}
function apiCall(endpoint, body) {
  return fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  }).then(async (res) => {
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || 'Ошибка: ' + res.status);
    return j;
  });
}
// Загрузка файла (PDF/DOC/PPT) на сервер, возвращает { url, name, ext }
async function uploadFile(filename, dataBase64) {
  return apiCall('/api/upload', { filename, dataBase64 });
}
function aiOnline() {
  return location.protocol === 'http:' || location.protocol === 'https:';
}

/* ============================================================
   Встроенный просмотр документов (PDF / Word / PowerPoint)
   ============================================================ */
function previewDoc(urlOrFile, name, ext, materialId) {
  ext = (ext || '').toLowerCase();
  // url загруженного файла или путь к файлу из папки
  const src = urlOrFile.startsWith('/') ? urlOrFile : ('ГОСТы/' + encodeURIComponent(urlOrFile));
  const isPDF = ext === 'pdf';
  const canOCR = (ext === 'pptx' || ext === 'ppt' || ext === 'pdf') && aiOnline();
  const mid = materialId || '';
  openModal(`
    <h3>${esc(name || 'Документ')}</h3>
    <div class="preview-wrap">
      ${isPDF
        ? `<iframe src="${esc(src)}" style="width:100%;height:70vh;border:0;border-radius:10px;background:#fff"></iframe>`
        : `<div class="preview-loading">Загрузка текста документа…</div>`}
    </div>
    <div id="previewFooter" class="row mt" style="justify-content:space-between; flex-wrap:wrap; gap:8px">
      <span class="small muted">${isPDF ? 'Просмотр PDF встроен в приложение' : 'Word/PPT — показан извлечённый текст'}</span>
      <div class="row" style="flex:none; gap:6px">
        ${mid ? `
          <button class="btn arc sm" onclick="genTasks('${escapeAttr(mid)}', 'quiz')">🎲 Тест</button>
          <button class="btn arc sm" onclick="genTasks('${escapeAttr(mid)}', 'cards')">🃏 Карточки</button>` : ''}
        ${canOCR ? `<button class="btn primary sm" onclick="ocrPreviewDoc('${escapeAttr(src)}', '${escapeAttr(name || '')}', '${escapeAttr(ext)}', '${escapeAttr(mid)}')">🤖 Распознать</button>` : ''}
        <button class="btn ghost sm" onclick="closeModal()">Закрыть</button>
      </div>
    </div>`);
  if (!isPDF) {
    apiCall('/api/preview', { url: src })
      .then((r) => {
        const box = document.querySelector('.preview-loading');
        if (!box) return;
        if (r.text && r.text.trim()) {
          box.innerHTML = `<pre class="doc-text">${esc(r.text)}</pre>`;
        } else if (r.noOffice) {
          box.innerHTML = `<p class="muted">Для просмотра .doc/.ppt нужен LibreOffice. Откройте файл отдельно или установите LibreOffice — после этого перезапустите сервер.</p>`;
        } else if (canOCR) {
          box.innerHTML = `<p class="muted">Текст в презентации не найден (возможно, это картинки/сканы). Нажмите «🤖 Распознать», чтобы извлечь его через ИИ, и затем генерируйте тесты и карточки.</p>`;
        } else {
          box.innerHTML = '<p class="muted">Текст не извлечён. Файл можно открыть отдельно.</p>';
        }
      })
      .catch((e) => {
        const box = document.querySelector('.preview-loading');
        if (box) box.innerHTML = `<p class="small" style="color:var(--bad)">${esc(e.message)}</p>`;
      });
  }
}

// Распознать текст презентации/PDF прямо в предпросмотре, затем показать и сохранить кеш
async function ocrPreviewDoc(src, name, ext, materialId) {
  const box = document.querySelector('.preview-loading');
  if (box) box.innerHTML = '<p class="muted">🖼️ ИИ распознаёт изображения… это может занять до минуты.</p>';
  try {
    const r = await apiCall('/api/ocr', { url: src });
    const text = (r.text || '').trim();
    if (materialId) {
      const m = state.materials.find(x => x.id === materialId);
      if (m && m.file) { m.file.ocrText = text; save(); }
    }
    if (box) {
      if (text) box.innerHTML = `<pre class="doc-text">${esc(text)}</pre>`;
      else box.innerHTML = '<p class="muted">Не удалось распознать текст в документе.</p>';
    }
    if (text) toast('Текст распознан — теперь доступны тесты и карточки', 'ok');
  } catch (e) {
    if (box) box.innerHTML = `<p class="small" style="color:var(--bad)">${esc(e.message)}</p>`;
    toast('Ошибка распознавания: ' + e.message, 'err');
  }
}

/* ============================================================
   Загрузка файла в материалы папки
   ============================================================ */
function addFileMaterial(folderId) {
  openModal(`<h3>Загрузить документ</h3>
    <p class="small muted">Поддерживаются PDF, Word (doc/docx) и PowerPoint (ppt/pptx).</p>
    <label class="field">Название документа (необязательно)</label>
    <input id="fileTitle" placeholder="Оставить пустым — будет имя файла" />
    <input type="file" id="fileInput" accept=".pdf,.doc,.docx,.ppt,.pptx,.rtf" class="mt" />
    <div class="row mt"><button class="btn primary" onclick="uploadMaterialFile('${folderId}')">Загрузить</button><button class="btn" onclick="closeModal()">Отмена</button></div>`);
}
function uploadMaterialFile(folderId) {
  const inp = $('#fileInput');
  const f = inp && inp.files && inp.files[0];
  if (!f) { toast('Выберите файл', 'err'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const dataBase64 = String(reader.result || '').split(',')[1] || '';
    uploadFile(f.name, dataBase64)
      .then((r) => {
        const title = ($('#fileTitle').value || '').trim() || f.name;
        state.materials.push({
          id: uid(), folderId, title,
          content: '', locked: false, order: state.materials.length,
          file: { url: r.url, name: r.name, ext: r.ext }
        });
        save(); closeModal(); toast('Документ загружен', 'ok');
        openFolder(folderId);
      })
      .catch((e) => toast('Ошибка загрузки: ' + e.message, 'err'));
  };
  reader.readAsDataURL(f);
}

/* ============================================================
   Drag & Drop — смена порядка папок/документов (только админ)
   ============================================================ */

/* ============================================================
   Drag & Drop — смена порядка папок/документов (только админ)
   ============================================================ */
let dragInfo = null;

function cleanupDnd() {
  document.querySelectorAll('.dragging, .drop-target').forEach(x => x.classList.remove('dragging', 'drop-target'));
}

// Кнопка удаления группы: делегированный обработчик (надёжно работает на
// телефонах, где inline-onclick в перерисованной разметке иногда не срабатывает).
function initGroupButtons() {
  if (window.__groupBtnBound) return;
  window.__groupBtnBound = true;
  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('.group-chip-x') : null;
    if (!btn) return;
    e.preventDefault();
    const g = btn.dataset.group;
    if (g) delGroup(g);
  }, true);
}

function initDnD() {
  document.addEventListener('dragstart', (e) => {
    const el = e.target.closest('[data-did]');
    if (!el) return;
    dragInfo = { type: el.dataset.dt, id: el.dataset.did };
    el.classList.add('dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', el.dataset.did); } catch (err) {}
    }
  });

  document.addEventListener('dragover', (e) => {
    if (!dragInfo) return;
    const el = e.target.closest('[data-did]');
    if (!el) return;
    const ok = el.dataset.dt === dragInfo.type || (dragInfo.type === 'material' && el.dataset.dt === 'folder');
    if (!ok) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    document.querySelectorAll('.drop-target').forEach(x => x.classList.remove('drop-target'));
    el.classList.add('drop-target');
  });

  document.addEventListener('drop', (e) => {
    if (!dragInfo) return;
    const el = e.target.closest('[data-did]');
    if (!el) { cleanupDnd(); dragInfo = null; return; }
    const targetType = el.dataset.dt;
    const targetId = el.dataset.did;

    // Перетащили документ на папку → переносим документ в эту папку
    if (dragInfo.type === 'material' && targetType === 'folder') {
      const m = state.materials.find(x => x.id === dragInfo.id);
      if (m && m.folderId !== targetId) {
        m.folderId = targetId;
        save();
        toast('Документ перемещён в папку', 'ok');
      }
    } else if (dragInfo.type === targetType) {
      reorderSiblings(dragInfo.type, dragInfo.id, targetId);
      save();
      toast('Порядок обновлён', 'ok');
    }
    e.preventDefault();
    dragInfo = null;
    cleanupDnd();
    if (activeFolder) openFolder(activeFolder); else renderScreen();
  });

  document.addEventListener('dragend', () => { dragInfo = null; cleanupDnd(); });
}

function reorderSiblings(type, movedId, targetId) {
  if (type === 'folder') {
    const a = state.folders.find(f => f.id === movedId);
    const b = state.folders.find(f => f.id === targetId);
    if (!a || !b || a.parentId !== b.parentId || movedId === targetId) return;
    const ids = childFolders(a.parentId).map(f => f.id).filter(id => id !== movedId);
    const idx = ids.indexOf(targetId);
    ids.splice(idx, 0, movedId);
    ids.forEach((id, i) => { state.folders.find(x => x.id === id).order = i; });
  } else if (type === 'material') {
    const a = state.materials.find(m => m.id === movedId);
    const b = state.materials.find(m => m.id === targetId);
    if (!a || !b || a.folderId !== b.folderId || movedId === targetId) return;
    const ids = folderMaterials(a.folderId).map(m => m.id).filter(id => id !== movedId);
    const idx = ids.indexOf(targetId);
    if (idx < 0) return;
    ids.splice(idx, 0, movedId);
    ids.forEach((id, i) => { state.materials.find(x => x.id === id).order = i; });
  }
}

/* init */
function init() {
  load();
  loadSharedBase();   // база сравнения для слияния (переживает перезагрузку страницы)
  loadStudentsBase(); // база сравнения для лёгкой строки данных студентов
  applyAccent(state.settings.accent);
  document.body.className = state.theme === 'light' ? 'light' : '';
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      // Принудительно проверяем обновление service worker (на телефонах старый
      // service worker мог держать старую версию приложения месяцами)
      try { reg.update(); } catch (e) {}
      // Если новый SW встал — перезагружаем страницу один раз
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'activated' && navigator.serviceWorker.controller) {
            location.reload();
          }
        });
      });
    }).catch(() => {});
  }
  initDnD();
  initGroupButtons();
  installExamGuard();
  render();

  // Подгружаем общую базу в фоне (НЕ блокируем отрисовку) и обновляем экран после
  if (window.SupabaseAdapter && window.SupabaseAdapter.enabled()) {
    // Опрос запускаем СРАЗУ: раньше он начинался только после того, как
    // закончится чтение всего состояния (на телефоне это могло длиться
    // десятки секунд и тогда опрос групп вообще не стартовал).
    startSharedPolling();
    loadShared().then((res) => {
      if (res === 'empty') {
        // общая база ещё пуста — сохраним в неё текущие данные
        rememberSharedBase({});
        scheduleSharedSave();
      } else if (res === 'ok') {
        applyAccent(state.settings.accent);
        document.body.className = state.theme === 'light' ? 'light' : '';
        render();
      }
      shrinkStoredImages();   // большие логотип/баннер → сжать и дослать в базу
    }).catch(() => {});
    // Досылаем студенческие данные лёгким каналом сразу при загрузке:
    // на телефоне преподавателя уже мог накопиться студент «Моисеенко»
    // с ответами, который ещё не попал в общую базу. Лёгкая строка
    // (без логотипа/материалов) доезжает даже на слабой сети.
    setTimeout(() => { pullStudentsLight().catch(() => {}); }, 1500);
    setTimeout(() => { scheduleStudentsSave(); }, 3000);
  }
  // При уходе со страницы — дослать несохранённые данные
  window.addEventListener('pagehide', () => { if (window.SupabaseAdapter && window.SupabaseAdapter.enabled()) { flushShared(); flushStudents(); } });
  document.addEventListener('visibilitychange', () => {
    if (!window.SupabaseAdapter || !window.SupabaseAdapter.enabled()) return;
    if (document.hidden) { flushShared(); flushStudents(); }
    else { try { syncGroupsLight().catch(() => {}); } catch (e) {} pullShared(); pullStudentsLight().catch(() => {}); }   // вернулись на вкладку — сразу подтянуть свежие данные
  });
  // При возврате фокуса на окно — тоже обновить (логотип мог поменяться на другом устройстве)
  window.addEventListener('focus', () => {
    if (!window.SupabaseAdapter || !window.SupabaseAdapter.enabled()) return;
    try { syncGroupsLight().catch(() => {}); } catch (e) {}
    pullShared();
    pullStudentsLight().catch(() => {});
  });
}
init();
