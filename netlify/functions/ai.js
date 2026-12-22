// Netlify Function: единый ИИ-прокси к MASS AI.
// Токен хранится в Netlify → Environment Variables → MASSAI_TOKEN.
// Доступна по адресу /.netlify/functions/ai (или /api/ai через redirect в netlify.toml).
const AI_BASE = 'https://dsh.mass-ai.ru/api/llm/anthropic/v1/messages';
const AI_MODEL = process.env.AI_MODEL || 'deepseek-flash';

const SYS_ASSISTANT = 'Ты — виртуальный помощник по сварочным технологиям для студентов колледжа. Отвечай по-русски, кратко и по делу (2–6 предложений). Область: виды дуговой сварки (ММА/РДС, TIG/аргонодуговая, MIG/MAG), сила сварочного тока, полярность, ГОСТы (5264-80, 14771-76 и др.), дефекты швов, металлы и сплавы, техника безопасности. Если вопрос не по теме — вежливо верни разговор к сварке.';
const SYS_GENERATE = 'Ты — преподаватель сварочного дела. На основе приведённого учебного материала составь 4–6 открытых вопросов, проверяющих понимание (не простой пересказ). Верни СТРОГО JSON-массив без пояснений: [{"q":"текст вопроса","a":"эталонный краткий ответ"}]';
const SYS_GRADE = 'Ты — преподаватель, проверяющий ответ студента по сварочному делу. Оцени точность ответа числом от 0 до 1 (0 — неверно, 1 — полностью верно). Верни СТРОГО JSON без пояснений: {"score": число, "feedback": "краткий комментарий 1–2 предложения по-русски"}';

async function callAI(system, user, maxTokens) {
  const token = process.env.MASSAI_TOKEN;
  if (!token) { const e = new Error('Токен MASS AI не настроен на сервере'); e.status = 401; throw e; }
  const res = await fetch(AI_BASE, {
    method: 'POST',
    headers: { 'x-api-key': token, 'content-type': 'application/json' },
    body: JSON.stringify({ model: AI_MODEL, max_tokens: maxTokens || 1400, system, messages: [{ role: 'user', content: user }] })
  });
  if (!res.ok) { const e = new Error('MASS AI: ' + res.status); e.status = 502; throw e; }
  const data = await res.json();
  const text = (data.content || []).map((b) => b.text || '').join('').trim();
  if (!text) { const e = new Error('MASS AI вернул пустой ответ'); e.status = 502; throw e; }
  return text;
}

async function callOCR(imageBase64, mediaType) {
  const token = process.env.MASSAI_TOKEN;
  if (!token) { const e = new Error('Токен MASS AI не настроен на сервере'); e.status = 401; throw e; }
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
  if (!res.ok) { const e = new Error('OCR MASS AI: ' + res.status); e.status = 502; throw e; }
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

exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json'
  };
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }
  try {
    const body = JSON.parse(event.body || '{}');
    const action = body.action;
    const p = body.payload || {};
    let result;

    if (action === 'assistant') {
      result = { text: await callAI(SYS_ASSISTANT, String(p.query || '').slice(0, 600)) };
    } else if (action === 'generate') {
      const text = await callAI(SYS_GENERATE, String(p.text || '').slice(0, 8000));
      const parsed = parseJSON(text);
      const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.tasks) ? parsed.tasks : null);
      result = { tasks: (arr || []).map((x) => ({ q: String(x.q || '').trim(), a: String(x.a || x.expected || '').trim() })).filter((x) => x.q) };
    } else if (action === 'grade') {
      const text = await callAI(SYS_GRADE, JSON.stringify({ question: p.question, expected: p.expected, answer: p.answer }));
      const parsed = parseJSON(text) || {};
      let score = Number(parsed.score);
      if (!Number.isFinite(score)) score = 0;
      score = Math.max(0, Math.min(1, score));
      result = { score, feedback: String(parsed.feedback || '') };
    } else if (action === 'ocr') {
      result = { text: await callOCR(String(p.imageBase64 || ''), String(p.mediaType || 'image/jpeg')) };
    } else {
      result = { error: 'unknown action' };
    }

    return { statusCode: 200, headers, body: JSON.stringify(result) };
  } catch (e) {
    return { statusCode: e.status || 500, headers, body: JSON.stringify({ error: e.message || 'AI error' }) };
  }
};