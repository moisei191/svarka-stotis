const https = require('https');
const fs = require('fs');

const KEY = 'sb_publishable_Qf74QhJbbWwCyedRTTlaoA_ywtOXu1E';
const OWNER = 'moisei191', REPO = 'svarka-stotis';

let TOKEN = '';
try { TOKEN = fs.readFileSync('.git/config', 'utf8').match(/https:\/\/moisei191:([^@]+)@/)[1]; } catch (e) {}

function httpReq(opts, body) {
  return new Promise((resolve) => {
    const r = https.request(opts, (res) => { let d = ''; res.on('data', c => d += c); res.on('end', () => resolve({ status: res.statusCode, body: d })); });
    r.on('error', e => resolve({ error: e.code || e.message })); r.on('timeout', () => { r.destroy(); resolve({ error: 'timeout' }); });
    if (body) r.write(body); r.end();
  });
}
function supabaseGroups() {
  return httpReq({ host: 'sjubroxjvtvsmtncxand.supabase.co', path: '/rest/v1/app_state?key=eq.groups&select=value', method: 'GET', timeout: 25000, headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } }).then(r => { try { return JSON.parse(r.body)[0].value; } catch (e) { return null; } });
}
function gh(method, p, body) {
  return httpReq({ host: 'api.github.com', path: p, method, timeout: 30000, headers: { Authorization: 'Bearer ' + TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'svarka-latency-test', 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) } }, body ? JSON.stringify(body) : null);
}
function getRaw(n) { return httpReq({ host: 'raw.githubusercontent.com', path: `/moisei191/svarka-stotis/main/groups.json?r=${n}`, method: 'GET', timeout: 15000, headers: { 'Cache-Control': 'no-cache' } }); }
function getPages(n) { return httpReq({ host: 'moisei191.github.io', path: `/svarka-stotis/groups.json?p=${n}`, method: 'GET', timeout: 15000, headers: { 'Cache-Control': 'no-cache' } }); }
function getApi(n) { return httpReq({ host: 'api.github.com', path: `/repos/${OWNER}/${REPO}/contents/groups.json?c=${n}`, method: 'GET', timeout: 15000, headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'svarka-latency-test' } }); }

async function publish(content) {
  const gr = await gh('GET', `/repos/${OWNER}/${REPO}/contents/groups.json?ref=main`);
  const sha = JSON.parse(gr.body).sha;
  const body = { message: 'latency test', content: Buffer.from(content, 'utf8').toString('base64'), branch: 'main', sha };
  const pr = await gh('PUT', `/repos/${OWNER}/${REPO}/contents/groups.json`, body);
  return pr.status >= 200 && pr.status < 300;
}

function bodiesHaveMarker(b, marker) { return b && b.indexOf(marker) >= 0; }
function apiDecoded(b, marker) { try { return Buffer.from(JSON.parse(b).content, 'base64').toString('utf8').indexOf(marker) >= 0; } catch (e) { return false; } }

(async () => {
  const g0 = await supabaseGroups();
  const orig = g0 ? g0.groups : [];
  const marker = 'ТЕСТ-ЛАТЕНТНОСТЬ';
  const newList = orig.concat([marker]);
  const content = JSON.stringify({ groups: newList, at: Date.now() });

  console.log('исходный список:', JSON.stringify(orig));
  console.log('публикую новый список (с ' + marker + ')...');
  const ok = await publish(content);
  console.log('публикация через Contents API:', ok);
  if (!ok) { console.log('не удалось опубликовать, выхожу'); return; }
  const t0 = Date.now();

  const seen = { raw: null, pages: null, api: null };
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const sec = ((Date.now() - t0) / 1000).toFixed(0);
    const [raw, pages, api] = await Promise.all([getRaw(i), getPages(i), getApi(i)]);
    if (seen.raw === null && bodiesHaveMarker(raw.body, marker)) seen.raw = sec;
    if (seen.pages === null && bodiesHaveMarker(pages.body, marker)) seen.pages = sec;
    if (seen.api === null && apiDecoded(api.body, marker)) seen.api = sec;
    console.log('+', sec, 's | raw:', seen.raw, '| pages:', seen.pages, '| api:', seen.api);
    if (seen.raw !== null && seen.pages !== null && seen.api !== null) break;
  }

  console.log('\nИТОГ задержек (сек до появления новой группы):');
  console.log('  raw.githubusercontent.com:', seen.raw, 'с');
  console.log('  github.io (Pages):        ', seen.pages, 'с');
  console.log('  api.github.com Contents:  ', seen.api, 'с');

  // вернуть исходное
  const back = JSON.stringify({ groups: orig, at: Date.now() });
  await publish(back);
  console.log('\nвосстановил исходный список:', JSON.stringify(orig));
})();