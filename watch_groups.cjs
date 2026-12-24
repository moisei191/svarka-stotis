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
const FILE = 'groups.json';
const INTERVAL = 2000;

// Токен GitHub берём из .git/config (тот, что уже настроен для push).
let TOKEN = '';
try {
  const cfg = fs.readFileSync('.git/config', 'utf8');
  const m = cfg.match(/https:\/\/moisei191:([^@]+)@/);
  if (m) TOKEN = m[1];
} catch (e) {}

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

async function supabaseGroups() {
  const r = await httpReq({
    host: 'sjubroxjvtvsmtncxand.supabase.co',
    path: '/rest/v1/app_state?key=eq.groups&select=value',
    method: 'GET', timeout: 25000,
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Cache-Control': 'no-cache' }
  });
  if (r.error) return null;
  try {
    const v = JSON.parse(r.body)[0].value;
    if (!v || !Array.isArray(v.groups)) return null;
    return { groups: v.groups.map((g) => String(g).trim()).filter(Boolean), at: Number(v.at || 0) };
  } catch (e) { return null; }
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

async function publish(content) {
  // 1) текущий sha (для обновления существующего файла)
  const getR = await gh('GET', `/repos/${OWNER}/${REPO}/contents/${FILE}?ref=main`);
  let sha = null;
  try { sha = JSON.parse(getR.body).sha; } catch (e) {}

  const body = {
    message: 'sync groups: ' + JSON.parse(content).groups.join(', '),
    content: Buffer.from(content, 'utf8').toString('base64'),
    branch: 'main'
  };
  if (sha) body.sha = sha;

  const put = await gh('PUT', `/repos/${OWNER}/${REPO}/contents/${FILE}`, body);
  return (put.status >= 200 && put.status < 300);
}

let lastSig = '';

async function tick() {
  const g = await supabaseGroups();
  if (!g) return; // сеть/база недоступны — просто ждём следующий тик
  const sig = JSON.stringify(g.groups) + '@' + g.at;
  if (sig === lastSig) return; // ничего не поменялось

  const content = JSON.stringify(g);
  const localPath = path.join(process.cwd(), FILE);
  try { fs.writeFileSync(localPath, content); } catch (e) {}

  if (!TOKEN) { log('нет GitHub-токена в .git/config — только локально обновил groups.json'); lastSig = sig; return; }

  const ok = await publish(content);
  if (ok) {
    lastSig = sig;
    log('опубликовано:', g.groups.join(', '), '| at:', g.at);
  } else {
    log('публикация не удалась, повторю через интервал');
  }
}

log('watcher запущен. токен:', TOKEN ? ('есть, ' + TOKEN.length + ' симв.') : 'НЕТ');
tick();
setInterval(tick, INTERVAL);