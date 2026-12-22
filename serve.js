// Мини-сервер локального запуска + прокси для ИИ (MASS AI / DeepSeek).
// Запуск:  node serve.js   →  открой http://localhost:8090
//
// Токен MASS AI берётся из $DSH_HOME\.credentials.yaml (или переменной
// окружения MASSAI_TOKEN) и НИКОГДА не попадает в браузер — приложение
// обращается к этому серверу через POST /api/ai.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');
const crypto = require('crypto');
const { execFile } = require('child_process');

const ROOT = __dirname;
const PORT = process.env.PORT || 8090;
const AI_BASE = 'https://dsh.mass-ai.ru/api/llm/anthropic/v1/messages';
const AI_MODEL = 'deepseek-flash';
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const ALLOWED_EXT = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.rtf'];

// Поиск LibreOffice (для конвертации .doc → .docx и .ppt → .pptx)
function findSoffice() {
  const names = ['soffice', 'soffice.exe', 'libreoffice', 'libreoffice.exe'];
  const dirs = [
    'C:\\Program Files\\LibreOffice\\program',
    'C:\\Program Files (x86)\\LibreOffice\\program',
    'C:\\Program Files\\LibreOffice',
    'C:\\Program Files (x86)\\LibreOffice'
  ];
  for (const d of dirs) {
    for (const n of names) {
      const p = path.join(d, n);
      if (fs.existsSync(p)) return p;
    }
  }
  // системный PATH
  const PATHEXT = (process.env.PATHEXT || '.EXE;.COM;.BAT;.CMD').split(';');
  const PATH = (process.env.PATH || '').split(';');
  for (const d of PATH) {
    for (const n of names) {
      if (fs.existsSync(path.join(d, n))) return path.join(d, n);
    }
  }
  return null;
}
const SOFFICE = findSoffice();

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.rtf': 'application/rtf'
};

/* ---------- token resolution ---------- */
function resolveToken() {
  if (process.env.MASSAI_TOKEN) return process.env.MASSAI_TOKEN;
  const candidates = [];
  if (process.env.DSH_HOME) candidates.push(path.join(process.env.DSH_HOME, '.credentials.yaml'));
  candidates.push(path.join(os.homedir(), 'AppData', 'Local', 'MASS AI', 'dsh', '.credentials.yaml'));
  for (const p of candidates) {
    try {
      const txt = fs.readFileSync(p, 'utf8');
      const m = txt.match(/MASSAI_TOKEN["']?\s*[:=]\s*["']?([A-Za-z0-9_.\-]+)/);
      if (m && m[1]) return m[1];
    } catch (e) { /* try next */ }
  }
  return null;
}

/* ---------- AI ---------- */
const SYS_ASSISTANT = 'Ты — виртуальный помощник по сварочным технологиям для студентов колледжа. Отвечай по-русски, кратко и по делу (2–6 предложений). Область: виды дуговой сварки (ММА/РДС, TIG/аргонодуговая, MIG/MAG), сила сварочного тока, полярность, ГОСТы (5264-80, 14771-76 и др.), дефекты швов, металлы и сплавы, техника безопасности. Если вопрос не по теме — вежливо верни разговор к сварке.';
const SYS_GENERATE = 'Ты — преподаватель сварочного дела. На основе приведённого учебного материала составь 4–6 открытых вопросов, проверяющих понимание (не простой пересказ). Верни СТРОГО JSON-массив без пояснений: [{"q":"текст вопроса","a":"эталонный краткий ответ"}]';
const SYS_GRADE = 'Ты — преподаватель, проверяющий ответ студента по сварочному делу. Оцени точность ответа числом от 0 до 1 (0 — неверно, 1 — полностью верно). Верни СТРОГО JSON без пояснений: {"score": число, "feedback": "краткий комментарий 1–2 предложения по-русски"}';

async function callAI(system, user) {
  const token = resolveToken();
  if (!token) { const e = new Error('Токен MASS AI не найден'); e.status = 401; throw e; }
  const res = await fetch(AI_BASE, {
    method: 'POST',
    headers: { 'x-api-key': token, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 1400,
      system,
      messages: [{ role: 'user', content: user }]
    })
  });
  if (!res.ok) { const e = new Error('MASS AI: ' + res.status); e.status = 502; throw e; }
  const data = await res.json();
  const text = (data.content || []).map((b) => b.text || '').join('').trim();
  if (!text) { const e = new Error('MASS AI вернул пустой ответ'); e.status = 502; throw e; }
  return text;
}

// Распознавание текста с изображения (OCR) через MASS AI (deepseek-flash, vision)
async function callOCR(imageBase64, mediaType) {
  const token = resolveToken();
  if (!token) { const e = new Error('Токен MASS AI не найден'); e.status = 401; throw e; }
  const res = await fetch(AI_BASE, {
    method: 'POST',
    headers: { 'x-api-key': token, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 4000,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: 'Распознай весь текст на этом изображении. Верни только распознанный текст по-русски, без пояснений и без markdown-разметки.' },
          { type: 'image', source: { type: 'base64', media_type: mediaType || 'image/jpeg', data: imageBase64 } }
        ]
      }]
    })
  });
  if (!res.ok) { const e = new Error('OCR MASS AI: ' + res.status); e.status = 502; throw e; }
  const data = await res.json();
  const text = (data.content || []).map((b) => b.text || '').join('').trim();
  return text;
}

function parseJSON(text) {
  const attempt = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
  let t = text.trim();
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

async function handleAI(body) {
  const action = body.action;
  const p = body.payload || {};
  if (action === 'assistant') {
    const text = await callAI(SYS_ASSISTANT, String(p.query || '').slice(0, 600));
    return { text };
  }
  if (action === 'generate') {
    const text = await callAI(SYS_GENERATE, String(p.text || '').slice(0, 8000));
    const parsed = parseJSON(text);
    const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.tasks) ? parsed.tasks : null);
    if (!arr) return { tasks: [] };
    const tasks = arr
      .map((x) => ({ q: String(x.q || '').trim(), a: String(x.a || x.expected || '').trim() }))
      .filter((x) => x.q);
    return { tasks };
  }
  if (action === 'grade') {
    const text = await callAI(SYS_GRADE, JSON.stringify({ question: p.question, expected: p.expected, answer: p.answer }));
    const parsed = parseJSON(text) || {};
    let score = Number(parsed.score);
    if (!Number.isFinite(score)) score = 0;
    score = Math.max(0, Math.min(1, score));
    return { score, feedback: String(parsed.feedback || '') };
  }
  if (action === 'ocr') {
    const text = await callOCR(String(p.imageBase64 || ''), String(p.mediaType || 'image/jpeg'));
    return { text };
  }
  return { error: 'unknown action' };
}

/* ---------- read JSON body ---------- */
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 40e6) { reject(new Error('body too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

/* ---------- uploads & document text extraction ---------- */
function ensureUploadDir() { fs.mkdirSync(UPLOAD_DIR, { recursive: true }); }

// Мини-парсер ZIP (для .docx и .pptx, которые являются ZIP-архивами XML)
function zipEntries(buf) {
  const EOCD = 0x06054b50;
  let e = -1;
  for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === EOCD) { e = i; break; }
  if (e < 0) return [];
  const off = buf.readUInt32LE(e + 16);
  const total = buf.readUInt16LE(e + 10);
  const out = []; let p = off;
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const cm = buf.readUInt16LE(p + 10), cs = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    const lo = buf.readUInt32LE(p + 42);
    out.push({ name: buf.slice(p + 46, p + 46 + nl).toString('utf8'), cm, cs, lo });
    p += 46 + nl + el + cl;
  }
  return out;
}
function zipRead(buf, en) {
  let p = en.lo;
  if (buf.readUInt32LE(p) !== 0x04034b50) return Buffer.alloc(0);
  const nl = buf.readUInt16LE(p + 26), el = buf.readUInt16LE(p + 28);
  const s = p + 30 + nl + el;
  const raw = buf.slice(s, s + en.cs);
  return en.cm === 0 ? raw : zlib.inflateRawSync(raw);
}
function xmlText(xml, tagRe) {
  // собирает текст из тегов <w:t>…</w:t> или <a:t>…</a:t> по абзацам
  const paras = xml.split(/<\/w:p>|<\/a:p>/);
  const lines = [];
  for (const para of paras) {
    const matches = para.matchAll(tagRe);
    const t = [];
    for (const m of matches) t.push(m[1]);
    const line = t.join('').trim();
    if (line) lines.push(line);
  }
  return lines.join('\n');
}
function extractText(buf, ext) {
  ext = (ext || '').toLowerCase();
  if (ext === '.docx' || ext === '.doc') {
    // .docx — zip; .doc (бинарный) — не парсим, вернём подсказку
    try {
      const entries = zipEntries(buf);
      const docEntry = entries.find(x => x.name === 'word/document.xml');
      if (!docEntry) return (ext === '.doc')
        ? 'Формат .doc является бинарным. Загрузите его — сервер сконвертирует в .docx при наличии LibreOffice.'
        : 'Не удалось извлечь текст документа.';
      const xml = zipRead(buf, docEntry).toString('utf8');
      return xmlText(xml, /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g);
    } catch (e) {
      return (ext === '.doc') ? 'Формат .doc является бинарным. Загрузите его — сервер сконвертирует в .docx при наличии LibreOffice.' : 'Ошибка чтения файла.';
    }
  }
  if (ext === '.pptx' || ext === '.ppt') {
    try {
      const entries = zipEntries(buf);
      const slides = entries.filter(x => /^ppt\/slides\/slide\d+\.xml$/.test(x.name)).sort();
      if (!slides.length) return (ext === '.ppt')
        ? 'Формат .ppt является бинарным. Загрузите его — сервер сконвертирует в .pptx при наличии LibreOffice.'
        : 'Не удалось извлечь текст презентации.';
      const out = [];
      slides.forEach((s, i) => {
        const xml = zipRead(buf, s).toString('utf8');
        const t = xmlText(xml, /<a:t>([\s\S]*?)<\/a:t>/g);
        if (t.trim()) out.push('Слайд ' + (i + 1) + '\n' + t.trim());
      });
      return out.join('\n\n');
    } catch (e) {
      return (ext === '.ppt') ? 'Формат .ppt является бинарным. Загрузите его — сервер сконвертирует в .pptx при наличии LibreOffice.' : 'Ошибка чтения файла.';
    }
  }
  if (ext === '.pdf') {
    return extractPdfText(buf);
  }
  if (ext === '.rtf') {
    const s = buf.toString('latin1');
    return s.replace(/\\par[d]?/g, '\n').replace(/\\[a-z0-9\-]+ ?/gi, '').replace(/[{}]/g, '').replace(/\n{3,}/g, '\n\n').trim();
  }
  return '';
}

/* ---------- PDF text extraction (без внешних зависимостей) ---------- */
function pdfDecodeString(latin1) {
  // снять экранирование: \n \r \t \( \) \\ \ooo
  const unesc = latin1.replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)))
    .replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\\/g, '\\');
  const bytes = [];
  for (let i = 0; i < unesc.length; i++) bytes.push(unesc.charCodeAt(i) & 0xff);
  // UTF-16: BOM
  if (bytes.length >= 2) {
    let lead = null;
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) lead = 'be';
    else if (bytes[0] === 0xFF && bytes[1] === 0xFE) lead = 'le';
    if (lead) {
      let out = '';
      for (let i = 2; i + 1 < bytes.length; i += 2) {
        const c = lead === 'be' ? (bytes[i] << 8) | bytes[i + 1] : bytes[i] | (bytes[i + 1] << 8);
        if (c) out += String.fromCharCode(c);
      }
      return out;
    }
  }
  // UTF-16BE без BOM: пары (0x00, ASCII) или (0x04, кириллица X)
  let bePairs = 0, asciiSingles = 0;
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const hi = bytes[i], lo = bytes[i + 1];
    if (hi === 0x00 || hi === 0x04 || hi === 0x05) bePairs++;
    else asciiSingles++;
  }
  if (bePairs >= 2 && bePairs > asciiSingles) {
    let out = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const c = (bytes[i] << 8) | bytes[i + 1];
      if (c) out += String.fromCharCode(c);
    }
    return out;
  }
  return unesc;
}
function pdfDecodeHex(hex) {
  const clean = hex.replace(/\s+/g, '');
  if (!clean.length) return '';
  if (clean.length % 2 !== 0) return '';
  const bytes = [];
  for (let i = 0; i < clean.length; i += 2) bytes.push(parseInt(clean.slice(i, i + 2), 16));
  // UTF-16BE: первый байт 0
  if (bytes.length && bytes[0] === 0) {
    let out = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const code = (bytes[i] << 8) | bytes[i + 1];
      if (code) out += String.fromCharCode(code);
    }
    return out;
  }
  return String.fromCharCode.apply(null, bytes);
}
function extractTextFromContent(content) {
  const s = content.toString('latin1');
  const out = [];
  // (строка) Tj
  const tjRe = /\(((?:[^()\\]|\\.)*)\)\s*Tj/g;
  let m;
  while ((m = tjRe.exec(s)) !== null) { const v = pdfDecodeString(m[1]); if (v.trim()) out.push(v); }
  // <hex> Tj
  const hexRe = /<([0-9A-Fa-f\s]+)>\s*Tj/g;
  while ((m = hexRe.exec(s)) !== null) { const v = pdfDecodeHex(m[1]); if (v.trim()) out.push(v); }
  // [ ... ] TJ (массивы)
  const tjArrRe = /\[((?:[^\[\]])*)\]\s*TJ/g;
  while ((m = tjArrRe.exec(s)) !== null) {
    const inner = m[1];
    const strRe = /\(((?:[^()\\]|\\.)*)\)/g;
    let sm;
    while ((sm = strRe.exec(inner)) !== null) { const v = pdfDecodeString(sm[1]); if (v.trim()) out.push(v); }
    const hexInArr = /<([0-9A-Fa-f\s]+)>/g;
    while ((sm = hexInArr.exec(inner)) !== null) { const v = pdfDecodeHex(sm[1]); if (v.trim()) out.push(v); }
  }
  return out.join(' ');
}
function extractPdfText(buf) {
  const str = buf.toString('latin1');
  const chunks = [];
  const streamRe = /stream\r?\n/g;
  let m;
  while ((m = streamRe.exec(str)) !== null) {
    const end = str.indexOf('endstream', m.index);
    if (end < 0) continue;
    let sIdx = m.index + 6;
    while (sIdx < str.length && (str[sIdx] === '\r' || str[sIdx] === '\n')) sIdx++;
    const raw = buf.slice(sIdx, end);
    const before = str.slice(Math.max(0, m.index - 300), m.index);
    let content = raw;
    if (/FlateDecode/i.test(before)) {
      try { content = zlib.inflateSync(raw); } catch (e) { content = raw; }
    }
    const text = extractTextFromContent(content);
    if (text.trim()) chunks.push(text);
  }
  return chunks.join('\n');
}

/* ---------- извлечение изображений для OCR ---------- */
// PPTX: картинки хранятся в ppt/media/*.jpg|png|…
function extractPptxImages(buf) {
  try {
    const entries = zipEntries(buf);
    const imgs = [];
    const re = /^ppt\/media\//;
    for (const en of entries) {
      if (re.test(en.name)) {
        const data = zipRead(buf, en);
        if (data.length < 200) continue;
        const ext = path.extname(en.name).toLowerCase();
        const mt = ext === '.png' ? 'image/png' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
        imgs.push({ data, mediaType: mt });
      }
    }
    return imgs;
  } catch (e) { return []; }
}
// PDF: извлекаем JPEG (DCTDecode) и FlateDecode-изображения по магическим байтам
function extractPdfImages(buf) {
  const str = buf.toString('latin1');
  const imgs = [];
  const streamRe = /stream\r?\n/g;
  let m;
  while ((m = streamRe.exec(str)) !== null) {
    const end = str.indexOf('endstream', m.index);
    if (end < 0) continue;
    let sIdx = m.index + 6;
    while (sIdx < str.length && (str[sIdx] === '\r' || str[sIdx] === '\n')) sIdx++;
    const raw = buf.slice(sIdx, end);
    const before = str.slice(Math.max(0, m.index - 500), m.index);
    const isImage = /\/Subtype\s*\/Image/i.test(before);
    if (!isImage && raw.length < 5000) continue;

    let data = raw;
    // DCTDecode = JPEG (уже сжатый)
    if (/DCTDecode/i.test(before)) {
      if (data[0] === 0xFF && data[1] === 0xD8) imgs.push({ data, mediaType: 'image/jpeg' });
      continue;
    }
    // FlateDecode — распаковать, затем проверить магические байты
    if (/FlateDecode/i.test(before)) {
      try { data = zlib.inflateSync(raw); } catch (e) { continue; }
    }
    if (data.length < 100) continue;
    if (data[0] === 0xFF && data[1] === 0xD8) imgs.push({ data, mediaType: 'image/jpeg' });
    else if (data[0] === 0x89 && data[1] === 0x50) imgs.push({ data, mediaType: 'image/png' });
  }
  return imgs;
}
function extractImages(absPath, ext) {
  let buf;
  try { buf = fs.readFileSync(absPath); } catch (e) { return []; }
  ext = (ext || '').toLowerCase();
  if (ext === '.pptx' || ext === '.ppt') return extractPptxImages(buf);
  if (ext === '.pdf') return extractPdfImages(buf);
  return [];
}

// Конвертация бинарных .doc/.ppt в .docx/.pptx через LibreOffice.
// Возвращает { text, converted: boolean, convertedExt }
function convertAndExtract(absPath, ext) {
  return new Promise((resolve) => {
    const NEED_CONVERT = (ext === '.doc' || ext === '.ppt');
    if (!NEED_CONVERT) {
      // уже новый формат — пробуем извлечь напрямую
      let buf;
      try { buf = fs.readFileSync(absPath); } catch (e) { resolve({ text: '', converted: false }); return; }
      resolve({ text: extractText(buf, ext), converted: false });
      return;
    }
    if (!SOFFICE) {
      resolve({ text: '', converted: false, noOffice: true });
      return;
    }
    // Конвертируем в temp-файл рядом с загруженным
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stotis-'));
    const targetExt = ext === '.doc' ? '.docx' : '.pptx';
    const inTmp = path.join(outDir, 'input' + ext);
    try { fs.writeFileSync(inTmp, fs.readFileSync(absPath)); } catch (e) { resolve({ text: '', converted: false, noOffice: true }); return; }

    execFile(SOFFICE, ['--headless', '--convert-to', targetExt.slice(1), '--outdir', outDir, inTmp], { timeout: 60000 }, (err, stdout, stderr) => {
      const convertedPath = path.join(outDir, 'input' + targetExt);
      if (err || !fs.existsSync(convertedPath)) {
        try { fs.rmSync(outDir, { recursive: true, force: true }); } catch (e) {}
        resolve({ text: '', converted: false, noOffice: true });
        return;
      }
      try {
        const convertedBuf = fs.readFileSync(convertedPath);
        const text = extractText(convertedBuf, targetExt);
        try { fs.rmSync(outDir, { recursive: true, force: true }); } catch (e) {}
        resolve({ text, converted: true, convertedExt: targetExt.slice(1) });
      } catch (e) {
        try { fs.rmSync(outDir, { recursive: true, force: true }); } catch (e2) {}
        resolve({ text: '', converted: false });
      }
    });
  });
}

function sendFile(path, res, type) {
  fs.readFile(path, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': type || 'application/octet-stream' });
    res.end(data);
  });
}

/* ---------- rebuild exams from folder ---------- */
const EXAMS_SRC = path.join(ROOT, 'Электронные экзамены СП');
const EXAMS_IMG = path.join(ROOT, 'exam_images');
const EXAMS_OUT = path.join(ROOT, 'exams.js');

function examZipEntries(buf) {
  const EOCD = 0x06054b50; let e = -1;
  for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === EOCD) { e = i; break; }
  if (e < 0) return [];
  const off = buf.readUInt32LE(e + 16), total = buf.readUInt16LE(e + 10);
  const out = []; let p = off;
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const cm = buf.readUInt16LE(p + 10), cs = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    const lo = buf.readUInt32LE(p + 42);
    out.push({ name: buf.slice(p + 46, p + 46 + nl).toString('utf8'), cm, cs, lo });
    p += 46 + nl + el + cl;
  }
  return out;
}
function examZipRead(buf, en) {
  let p = en.lo;
  if (buf.readUInt32LE(p) !== 0x04034b50) return Buffer.alloc(0);
  const nl = buf.readUInt16LE(p + 26), el = buf.readUInt16LE(p + 28);
  const s = p + 30 + nl + el;
  const raw = buf.slice(s, s + en.cs);
  return en.cm === 0 ? raw : zlib.inflateRawSync(raw);
}
const EXAM_NOISE = [/ГБПОУ/i, /Сахалинский техникум/i, /Преподаватель/i, /^Курс\s*:/i, /^Группа\s*:/i, /^_{3,}$/, /Задания для оценки/i, /^По дисциплине\s*:/i];
function examIsNoise(s) { return EXAM_NOISE.some(r => r.test(s)); }

function examParseParagraphs(buf) {
  const entries = examZipEntries(buf);
  const doc = entries.find(x => x.name === 'word/document.xml');
  const rels = entries.find(x => x.name === 'word/_rels/document.xml.rels');
  const media = entries.filter(x => /^word\/media\//.test(x.name));
  const rIdToMedia = {};
  if (rels) {
    const r = examZipRead(buf, rels).toString('utf8');
    const re = /Id="([^"]+)"[^>]*Target="([^"]+?)"/g;
    let m;
    while ((m = re.exec(r)) !== null) rIdToMedia[m[1]] = m[2].replace(/^media\//, '');
  }
  const mediaBuf = {};
  for (const me of media) mediaBuf[me.name.replace(/^word\/media\//, '')] = examZipRead(buf, me);
  const xml = examZipRead(buf, doc).toString('utf8');
  const paras = xml.split(/<\/w:p>/);
  const result = [];
  paras.forEach((para, idx) => {
    const rIds = [];
    const emb = para.match(/r:embed="([^"]+)"/g) || [];
    for (const ee of emb) rIds.push((ee.match(/r:embed="([^"]+)"/) || [])[1]);
    const texts = [];
    const re = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
    let m;
    while ((m = re.exec(para)) !== null) texts.push(m[1]);
    result.push({ idx, text: texts.join('').trim(), rIds });
  });
  return { result, rIdToMedia, mediaBuf };
}
function examDisciplineName(lines) {
  for (const l of lines) {
    const m = l.match(/МДК\s*[\d.,\s]+\s*[«"\s]*([^«"]{3,})/i);
    if (m && m[1]) return 'МДК ' + m[1].trim();
  }
  for (const l of lines) {
    const m = l.match(/По дисциплине\s*:\s*(.+)/i);
    if (m) return m[1].trim();
  }
  return '';
}
function examProcessDocx(filePath, folder, file) {
  const buf = fs.readFileSync(filePath);
  const { result, rIdToMedia, mediaBuf } = examParseParagraphs(buf);
  const starts = [];
  result.forEach((p, i) => {
    if (/ЭКЗАМЕНАЦИОННЫЙ БИЛЕТ\s*№\s*(\d+)/i.test(p.text)) starts.push({ i, num: parseInt(RegExp.$1, 10) });
  });
  if (!starts.length) return null;
  const tickets = [];
  for (let k = 0; k < starts.length; k++) {
    const s = starts[k].i + 1;
    const e = (k + 1 < starts.length) ? starts[k + 1].i : result.length;
    const questions = [];
    const images = [];
    for (let i = s; i < e; i++) {
      const p = result[i];
      if (p.text && !examIsNoise(p.text)) questions.push(p.text);
      for (const rId of p.rIds) {
        const mn = rIdToMedia[rId];
        if (mn) images.push(mn);
      }
    }
    tickets.push({ number: starts[k].num, questions, images });
  }
  const title = examDisciplineName(result.map(p => p.text).filter(Boolean)) || (folder + ' / ' + file);
  return { title, folder, file, tickets, mediaBuf };
}
function rebuildExams() {
  if (!fs.existsSync(EXAMS_SRC)) { throw new Error('Папка «Электронные экзамены СП» не найдена'); }
  fs.mkdirSync(EXAMS_IMG, { recursive: true });
  // очистить старые exam_*.png/jpeg
  for (const f of fs.readdirSync(EXAMS_IMG)) {
    if (/^exam_\d+\.(png|jpe?g|webp|gif)$/i.test(f)) {
      try { fs.unlinkSync(path.join(EXAMS_IMG, f)); } catch (e) {}
    }
  }
  const exams = [];
  let imgCounter = 0;
  const dirs = fs.readdirSync(EXAMS_SRC, { withFileTypes: true }).filter(d => d.isDirectory());
  for (const d of dirs) {
    const files = fs.readdirSync(path.join(EXAMS_SRC, d.name)).filter(f => f.toLowerCase().endsWith('.docx'));
    for (const f of files) {
      const res = examProcessDocx(path.join(EXAMS_SRC, d.name, f), d.name, f);
      if (!res) continue;
      const usedMedia = new Map();
      for (const t of res.tickets) {
        const paths = [];
        for (const mn of t.images) {
          if (!mn || !res.mediaBuf[mn]) continue;
          if (!usedMedia.has(mn)) {
            const ext = path.extname(mn).toLowerCase() || '.png';
            const outName = 'exam_' + (++imgCounter) + ext;
            fs.writeFileSync(path.join(EXAMS_IMG, outName), res.mediaBuf[mn]);
            usedMedia.set(mn, outName);
          }
          paths.push('exam_images/' + usedMedia.get(mn));
        }
        t.images = paths;
      }
      exams.push({ id: 'ex' + exams.length + 1, title: res.title, folder: res.folder, file: res.file, tickets: res.tickets });
    }
  }
  const out = '// Экзаменационные билеты (сгенерировано из папки «Электронные экзамены СП»)\nwindow.EXAM_BANK = ' + JSON.stringify(exams) + ';\n';
  fs.writeFileSync(EXAMS_OUT, out, 'utf8');
  return { exams: exams.length, images: imgCounter };
}

/* ---------- server ---------- */
http.createServer(async (req, res) => {
  const send = (code, obj, type) => {
    res.writeHead(code, { 'Content-Type': type || 'application/json; charset=utf-8' });
    res.end(typeof obj === 'string' ? obj : JSON.stringify(obj));
  };

  // AI proxy
  if (req.method === 'POST' && req.url.split('?')[0] === '/api/ai') {
    try {
      const body = await readBody(req);
      const result = await handleAI(body);
      if (result && result.error && !result.text && !result.tasks && result.score === undefined) {
        send(400, result);
      } else {
        send(200, result);
      }
    } catch (e) {
      send(e.status || 500, { error: e.message || 'AI error' });
    }
    return;
  }

  // Upload file (JSON: { folderId, filename, dataBase64 })
  if (req.method === 'POST' && req.url.split('?')[0] === '/api/upload') {
    try {
      ensureUploadDir();
      const body = await readBody(req);
      const raw = Buffer.from(String(body.dataBase64 || ''), 'base64');
      if (!raw.length) { send(400, { error: 'Пустой файл' }); return; }
      const safeName = String(body.filename || 'doc').replace(/[^\w\-.а-яА-ЯёЁ ()]/g, '_');
      const ext = path.extname(safeName).toLowerCase();
      if (!ALLOWED_EXT.includes(ext)) { send(400, { error: 'Недопустимый формат. Разрешены: PDF, DOC, DOCX, PPT, PPTX, RTF' }); return; }
      const id = crypto.randomBytes(8).toString('hex');
      const stored = id + ext;
      fs.writeFileSync(path.join(UPLOAD_DIR, stored), raw);
      send(200, { id, name: safeName, ext: ext.slice(1), url: '/uploads/' + stored });
    } catch (e) {
      send(500, { error: e.message || 'Upload error' });
    }
    return;
  }

  // Extract text for preview (с конвертацией .doc/.ppt при наличии LibreOffice)
  if (req.method === 'POST' && req.url.split('?')[0] === '/api/preview') {
    try {
      const body = await readBody(req);
      const url = String(body.url || '');
      const abs = path.join(ROOT, decodeURIComponent(url.split('?')[0]));
      if (!abs.startsWith(ROOT)) { send(403, { error: 'Forbidden' }); return; }
      if (!fs.existsSync(abs)) { send(404, { error: 'Файл не найден' }); return; }
      const ext = path.extname(abs).toLowerCase();
      const result = await convertAndExtract(abs, ext);
      send(200, { text: result.text, ext: ext.slice(1), converted: !!result.converted, noOffice: !!result.noOffice });
    } catch (e) {
      send(500, { error: e.message || 'Preview error' });
    }
    return;
  }

  // OCR по изображениям документа (для сканов PDF/PPTX без текстового слоя)
  if (req.method === 'POST' && req.url.split('?')[0] === '/api/ocr') {
    try {
      const body = await readBody(req);
      const url = String(body.url || '');
      const abs = path.join(ROOT, decodeURIComponent(url.split('?')[0]));
      if (!abs.startsWith(ROOT)) { send(403, { error: 'Forbidden' }); return; }
      if (!fs.existsSync(abs)) { send(404, { error: 'Файл не найден' }); return; }
      const ext = path.extname(abs).toLowerCase();
      const images = extractImages(abs, ext);
      const maxPages = Math.min(images.length, 30);
      if (!maxPages) { send(200, { text: '', pages: 0 }); return; }
      const parts = [];
      for (let i = 0; i < maxPages; i++) {
        const img = images[i];
        const b64 = img.data.toString('base64');
        const t = await callOCR(b64, img.mediaType);
        if (t && t.trim()) parts.push(t.trim());
      }
      send(200, { text: parts.join('\n'), pages: maxPages });
    } catch (e) {
      send(e.status || 500, { error: e.message || 'OCR error' });
    }
    return;
  }

  // Перегенерировать билеты и картинки из папки «Электронные экзамены СП»
  if (req.method === 'POST' && req.url.split('?')[0] === '/api/rebuild-exams') {
    try {
      const result = rebuildExams();
      send(200, { ok: true, ...result });
    } catch (e) {
      send(500, { error: e.message || 'Rebuild error' });
    }
    return;
  }

  // static files
  if (req.method !== 'GET') { send(405, 'Method Not Allowed', 'text/plain; charset=utf-8'); return; }
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  let filePath = path.join(ROOT, urlPath);
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end('Forbidden'); return; }
  if (!path.extname(filePath)) filePath += '.html';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(PORT, () => {
  console.log('Сварочные технологии → http://localhost:' + PORT);
  console.log('ИИ (MASS AI): ' + (resolveToken() ? 'токен найден ✔' : 'токен НЕ найден — помощник и открытые вопросы будут в режиме фолбэка'));
  console.log('LibreOffice: ' + (SOFFICE ? ('найден ✔ (' + SOFFICE + ') — конвертация .doc/.ppt включена') : 'НЕ найден — .doc/.ppt будут открываться без конвертации'));
});