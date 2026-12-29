// Наблюдатель списка групп: каждые 3 секунды читает строку groups из Supabase
// и, при изменении, мгновенно публикует groups.json через GitHub Contents API.
// Так телефон (который читает groups.json с raw.githubusercontent.com) видит
// новую/удалённую группу почти сразу после изменения на компьютере.
//
// Запуск (в каталоге проекта): node watch_groups.cjs
const https = require('https');
const fs = require('fs');
const path = require('path');

const SUPABASE = 'https://sjubroxjvtvsmtncxand.supabase.co';
const KEY = 'sb_publishable_Qf74QhJbbWwCyedRTTlaoA_ywtOXu1E';
const OWNER = 'moisei191';
const REPO = 'svarka-stotis';
const INTERVAL = 2000;

// Токен GitHub берём из .git/config (тот, что уже настроен для push).
let TOKEN = '';
try {
  const cfg = fs.readFileSync('.git/config', 'utf8');
  const m = cfg.match(/https:\/\/moisei191:([^@]+)@/);
  if (m) TOKEN = m[1];
} catch (e) {}
// В GitHub Actions токена в .git/config нет — берём предоставленный раннером
// GITHUB_TOKEN (у него есть права на запись в свой же репозиторий).
if (!TOKEN && process.env.GITHUB_TOKEN) TOKEN = process.env.GITHUB_TOKEN;

function log(...a) { console.log(new Date().toISOString(), ...a); }

function httpReq(opts, body) {
  return new Promise((resolve) => {
    const req = https.request(opts, (res) => {
      let d = '';
      res.on('data', (c) => d += c);
      res.on('end', () => resolve({ status: res.statusCode, body: d }));
    });
    req.on('error', (e) => resolve({ error: e.code || e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ error: 'timeout' }); });
    if (body) req.write(body);
    req.end();
  });
}

async function supabaseRow(key) {
  const r = await httpReq({
    host: 'sjubroxjvtvsmtncxand.supabase.co',
    path: '/rest/v1/app_state?key=eq.' + key + '&select=value',
    method: 'GET', timeout: 25000,
    headers: { apikey: KEY, 'Cache-Control': 'no-cache' }
  });
  if (r.error) return null;
  try {
    return JSON.parse(r.body)[0].value;
  } catch (e) { return null; }
}

// Данные студентов лежат в слотах key='stu:<userId>' (по одному на студента),
// а строка key='students' хранит только список users (реестр входа). Для
// резервного students.json собираем их в единый объект, как раньше.
const STUDENT_FIELDS = ['results', 'examAttempts', 'examIssued', 'feedback', 'daily', 'dictMarks', 'prizes'];
async function readStudentsAggregate() {
  // 1) строка students: реестр users + ВОЗМОЖНЫЕ старые light-поля (их пишут
  // клиенты старых версий до шардинга). Читаем целиком, как сам адаптер.
  const rowRes = await httpReq({
    host: 'sjubroxjvtvsmtncxand.supabase.co',
    path: '/rest/v1/app_state?key=eq.students&select=value',
    method: 'GET', timeout: 25000,
    headers: { apikey: KEY, 'Cache-Control': 'no-cache' }
  });
  let legacy = {};
  if (!rowRes.error) {
    try { legacy = JSON.parse(rowRes.body)[0].value || {}; } catch (e) {}
  }
  const users = Array.isArray(legacy.users) ? legacy.users : [];
  const valid = new Set(users.map(u => String(u && u.id)));
  // стартуем со старых light-полей (только для существующих в реестре)
  const agg = { users, results: [], examAttempts: [], examIssued: [], feedback: [], daily: {}, dictMarks: [], prizes: [] };
  for (const f of STUDENT_FIELDS) {
    if (f === 'daily') {
      if (legacy.daily && typeof legacy.daily === 'object') {
        for (const uid of Object.keys(legacy.daily)) { if (valid.has(uid)) agg.daily[uid] = legacy.daily[uid]; }
      }
    } else if (Array.isArray(legacy[f])) {
      agg[f] = agg[f].concat(legacy[f].filter(x => x && valid.has(String(x.userId))));
    }
  }
  // 2) слоты всех студентов
  const slotsRes = await httpReq({
    host: 'sjubroxjvtvsmtncxand.supabase.co',
    path: '/rest/v1/app_state?key=like.stu:*&select=key,value',
    method: 'GET', timeout: 25000,
    headers: { apikey: KEY, 'Cache-Control': 'no-cache' }
  });
  if (!slotsRes.error) {
    try {
      const rows = JSON.parse(slotsRes.body);
      for (const row of rows) {
        const uid = String(row.key || '').replace(/^stu:/, '');
        if (!valid.has(uid)) continue;
        const v = row.value || {};
        for (const f of STUDENT_FIELDS) {
          if (f === 'daily') { if (v.daily && typeof v.daily === 'object') Object.assign(agg.daily, v.daily); }
          else if (Array.isArray(v[f])) agg[f] = agg[f].concat(v[f]);
        }
      }
    } catch (e) {}
  }
  // дедупликация по id
  const dedup = (arr) => {
    const seen = new Set(); const out = [];
    for (const x of arr) { const k = (x && x.id !== undefined) ? 'id:' + x.id : JSON.stringify(x); if (seen.has(k)) continue; seen.add(k); out.push(x); }
    return out;
  };
  for (const f of STUDENT_FIELDS) if (f !== 'daily') agg[f] = dedup(agg[f]);
  return agg;
}

// Подпись (сигнатура) значения строки — по ней понимаем, изменилось ли то,
// что нам важно для публикации (список групп или студенческие данные).
function valueSig(key, value) {
  if (key === 'groups') {
    const g = (value && Array.isArray(value.groups))
      ? value.groups.map(x => String(x).trim()).filter(Boolean)
      : [];
    return JSON.stringify(g) + '@' + (Number(value && value.at || 0));
  }
  // students: только поля данных (без метки at), в фиксированном порядке. Это даёт
  // стабильную сигнатуру: публикуем students.json только когда реально изменились
  // данные, а не метка времени.
  const v = value || {};
  const pick = {};
  for (const f of ['users', 'results', 'examAttempts', 'examIssued', 'feedback', 'daily', 'dictMarks', 'prizes']) {
    pick[f] = v[f] !== undefined ? v[f] : (f === 'daily' ? {} : []);
  }
  return JSON.stringify(pick);
}

function normalizeForFile(key, value) {
  if (key === 'groups') {
    const groups = (value && Array.isArray(value.groups))
      ? value.groups.map(x => String(x).trim()).filter(Boolean)
      : [];
    return { groups, at: Number(value && value.at || 0) };
  }
  // students: сохраняем все поля как есть (без at внутри, метку кладём отдельно)
  const v = value || {};
  const out = {};
  for (const f of ['users', 'results', 'examAttempts', 'examIssued', 'feedback', 'daily', 'dictMarks', 'prizes']) {
    out[f] = v[f] !== undefined ? v[f] : (f === 'daily' ? {} : []);
  }
  // Свежесть резерва — по времени публикации: телефон сравнивает именно её,
  // чтобы понять, какую копию брать (raw с CDN-кэшем или свежий Contents API).
  out.at = Date.now();
  return out;
}

function gh(method, apiPath, body) {
  return httpReq({
    host: 'api.github.com', path: apiPath, method, timeout: 30000,
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'svarka-groups-watcher',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    }
  }, body ? JSON.stringify(body) : null);
}

async function publish(file, content, label) {
  // 1) текущий sha (для обновления существующего файла)
  const getR = await gh('GET', `/repos/${OWNER}/${REPO}/contents/${file}?ref=main`);
  let sha = null;
  try { sha = JSON.parse(getR.body).sha; } catch (e) {}

  const body = {
    message: 'sync ' + label + ': ' + file,
    content: Buffer.from(content, 'utf8').toString('base64'),
    branch: 'main'
  };
  if (sha) body.sha = sha;

  const put = await gh('PUT', `/repos/${OWNER}/${REPO}/contents/${file}`, body);
  return (put.status >= 200 && put.status < 300);
}

const lastSigs = {};   // key -> последняя опубликованная сигнатура

async function tickRow(key) {
  let value;
  if (key === 'students') {
    value = await readStudentsAggregate();
    if (!value) return;
  } else {
    value = await supabaseRow(key);
    if (!value) return; // сеть/база недоступны — просто ждём следующий тик
  }
  const sig = valueSig(key, value);
  if (sig === lastSigs[key]) return; // ничего не поменялось

  const file = key === 'groups' ? 'groups.json' : 'students.json';
  const normalized = normalizeForFile(key, value);
  const content = JSON.stringify(normalized);
  const localPath = path.join(process.cwd(), file);
  try { fs.writeFileSync(localPath, content); } catch (e) {}

  if (!TOKEN) { log('нет GitHub-токена в .git/config — только локально обновил ' + file); lastSigs[key] = sig; return; }

  const ok = await publish(file, content, key);
  if (ok) {
    lastSigs[key] = sig;
    log('опубликовано ' + file + ':', sig.slice(0, 120));
  } else {
    log('публикация ' + file + ' не удалась, повторю через интервал');
  }
}

log('watcher запущен. токен:', TOKEN ? ('есть, ' + TOKEN.length + ' симв.') : 'НЕТ');
let tickBusy = false;
let lastTickAt = Date.now();
async function tick() {
  // Не наслаиваем тики: публикация groups+students (GET sha + PUT) на медленной
  // сети занимает 2–4 с, а интервал 2 с — из-за этого раньше два тика шли
  // параллельно и один и тот же файл публиковался дважды.
  if (tickBusy) return;
  tickBusy = true;
  try {
    await tickRow('groups');
    await tickRow('students');
    lastTickAt = Date.now();
  } finally {
    tickBusy = false;
  }
}
if (process.argv.includes('--once')) {
  // Однократный прогон для GitHub Actions: обновляет резерв students.json и
  // groups.json даже когда компьютер преподавателя ВЫКЛЮЧЕН. Выходим с кодом 0
  // при любом исходе сети, чтобы workflow не помечался «упавшим» из-за сбоя.
  tick().then(() => { log('однократный прогон завершён'); process.exit(0); });
} else {
  tick();
  setInterval(() => {
    // Сторож: если цикл «завис» (последний успешный прогон был более 120 с
    // назад — это дольше худшего таймаута двух запросов), выходим с ошибкой.
    // run.cmd перезапустит процесс, и мост восстановится сам.
    if (Date.now() - lastTickAt > 120000) {
      log('сторож: цикл завис более 120 с, завершаю процесс для перезапуска');
      process.exit(1);
    }
    tick();
  }, INTERVAL);
}
