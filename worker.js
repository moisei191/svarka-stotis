// Cloudflare Worker: статика приложения + прокси ИИ (/api/ai).
// Переменная окружения: MASSAI_TOKEN (задаётся в настройках Worker).

const AI_BASE = 'https://dsh.mass-ai.ru/api/llm/anthropic/v1/messages';
const AI_MODEL = 'deepseek-flash';

const SYS_ASSISTANT = 'Ты — виртуальный помощник по сварочным технологиям для студентов колледжа. Отвечай по-русски, кратко и по делу (2–6 предложений). Область: виды дуговой сварки (ММА/РДС, TIG/аргонодуговая, MIG/MAG), сила сварочного тока, полярность, ГОСТы (5264-80, 14771-76 и др.), дефекты швов, металлы и сплавы, техника безопасности. Если вопрос не по теме — вежливо верни разговор к сварке.';
const SYS_GENERATE = 'Ты — преподаватель сварочного дела. На основе приведённого учебного материала составь 4–6 открытых вопросов, проверяющих понимание (не простой пересказ). Верни СТРОГО JSON-массив без пояснений: [{"q":"текст вопроса","a":"эталонный краткий ответ"}]';
const SYS_GRADE = 'Ты — преподаватель, проверяющий ответ студента по сварочному делу. Оцени точность ответа числом от 0 до 1 (0 — неверно, 1 — полностью верно). Верни СТРОГО JSON без пояснений: {"score": число, "feedback": "краткий комментарий 1–2 предложения по-русски"}';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json'
};

async function callAI(token, system, user, maxTokens) {
  if (!token) throw new Error('Токен MASS AI не настроен на сервере');
  const res = await fetch(AI_BASE, {
    method: 'POST',
    headers: { 'x-api-key': token, 'content-type': 'application/json' },
    body: JSON.stringify({ model: AI_MODEL, max_tokens: maxTokens || 1400, system, messages: [{ role: 'user', content: user }] })
  });
  if (!res.ok) throw new Error('MASS AI: ' + res.status);
  const data = await res.json();
  const text = (data.content || []).map((b) => b.text || '').join('').trim();
  if (!text) throw new Error('MASS AI вернул пустой ответ');
  return text;
}

async function callOCR(token, imageBase64, mediaType) {
  if (!token) throw new Error('Токен MASS AI не настроен на сервере');
  const res = await fetch(AI_BASE, {
    method: 'POST',
    headers: { 'x-api-key': token, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 4000,
      messages: [{ role: 'user', content: [
        { type: 'text', text: 'Распознай весь текст на этом изображении. Верни только распознанный текст по-русски, без пояснений и без markdown-разметки.' },
        { type: 'image', source: { type: 'base64', media_type: mediaType || 'image/jpeg', data: imageBase64 } }
      ] }]
    })
  });
  if (!res.ok) throw new Error('OCR MASS AI: ' + res.status);
  const data = await res.json();
  return (data.content || []).map((b) => b.text || '').join('').trim();
}

function parseJSON(text) {
  const attempt = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
  let t = String(text || '').trim();
  let r = attempt(t);
  if (r !== null) return r;
  t = t.replace(/^```(?:json)?/i, '').replace(/```\s*$/i, '').trim();
  r = attempt(t);
  if (r !== null) return r;
  const a = t.indexOf('[');
  const b = t.indexOf('{');
  if (a === -1 && b === -1) return null;
  let s, e;
  if (b !== -1 && (a === -1 || b < a)) { s = b; e = t.lastIndexOf('}'); }
  else { s = a; e = t.lastIndexOf(']'); }
  if (s === -1 || e === -1 || e <= s) return null;
  return attempt(t.slice(s, e + 1));
}

async function handleAI(request, env) {
  const token = env.MASSAI_TOKEN || '';
  try {
    const body = await request.json();
    const action = body.action;
    const p = body.payload || {};
    let result;

    if (action === 'assistant') {
      result = { text: await callAI(token, SYS_ASSISTANT, String(p.query || '').slice(0, 600)) };
    } else if (action === 'generate') {
      const text = await callAI(token, SYS_GENERATE, String(p.text || '').slice(0, 8000));
      const parsed = parseJSON(text);
      const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.tasks) ? parsed.tasks : null);
      result = { tasks: (arr || []).map((x) => ({ q: String(x.q || '').trim(), a: String(x.a || x.expected || '').trim() })).filter((x) => x.q) };
    } else if (action === 'grade') {
      const text = await callAI(token, SYS_GRADE, JSON.stringify({ question: p.question, expected: p.expected, answer: p.answer }));
      const parsed = parseJSON(text) || {};
      let score = Number(parsed.score);
      if (!Number.isFinite(score)) score = 0;
      score = Math.max(0, Math.min(1, score));
      result = { score, feedback: String(parsed.feedback || '') };
    } else if (action === 'ocr') {
      result = { text: await callOCR(token, String(p.imageBase64 || ''), String(p.mediaType || 'image/jpeg')) };
    } else {
      result = { error: 'unknown action' };
    }

    return new Response(JSON.stringify(result), { status: 200, headers: cors });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message || 'AI error' }), { status: 500, headers: cors });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    if (path === '/api/ai') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (request.method !== 'POST') return new Response(JSON.stringify({ error: 'method not allowed' }), { status: 405, headers: cors });
      return handleAI(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};
