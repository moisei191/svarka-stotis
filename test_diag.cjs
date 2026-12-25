const pw = require('C:\\Users\\moisei191\\AppData\\Local\\Programs\\DeepSeek Harness MASS AI\\resources\\profile\\node_modules\\playwright-core');
async function ev(page, fn, arg) { for (let i = 0; i < 40; i++) { try { return await page.evaluate(fn, arg); } catch (e) { await page.waitForTimeout(500); } } return { error: 'ctx' }; }
const EXE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'C:\\Users\\moisei191\\Desktop\\ПРИЛОЖЕНИЕ ПО СВАРКЕ\\';
(async () => {
  const ctx = await pw.chromium.launchPersistentContext(BASE + '.pw_d1', { executablePath: EXE, headless: true, serviceWorkers: 'block', args: ['--no-sandbox','--disable-gpu'], viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ru-RU' });
  const page = ctx.pages()[0];
  page.on('console', m => { if (m.type()==='error') console.log('[err]', m.text().slice(0,150)); });
  await page.goto('https://moisei191.github.io/svarka-stotis/index.html?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(9000);
  console.log('версия:', await ev(page, () => window.APP_VERSION));
  console.log('статус сети:', await ev(page, () => document.getElementById('authGroupsInfo')?.textContent));
  // вход студентом
  const name = 'Диагност ' + Math.random().toString(36).slice(2,5);
  await page.fill('#stName', name);
  await page.selectOption('#stGroup', { label: 'СП1-23' }).catch(() => page.fill('#stGroup', 'СП1-23'));
  await page.click('button:has-text("Продолжить как студент")');
  await page.waitForTimeout(2000);
  await ev(page, () => { const b = [...document.querySelectorAll('#bottomNav button')].find(x => x.textContent.includes('Обратная связь')); if (b) b.click(); });
  await page.waitForTimeout(800);
  const msg = 'Диагностика ' + Date.now();
  await page.fill('#fbSubject', 'Проверка');
  await page.fill('#fbBody', msg);
  await page.click('button:has-text("Отправить преподавателю")');
  // ЖДЁМ ПОДОЛЬШЕ — до 25 секунд — и наблюдаем результат записи напрямую
  await page.waitForTimeout(3000);
  const w1 = await ev(page, async () => {
    const A = window.SupabaseAdapter;
    const local = JSON.parse(localStorage.getItem('stotis_app')||'{}');
    // пробуем вручную записать студенческую строку, чтобы отделить «приложение» от «сети»
    const t0 = Date.now();
    let wr;
    try {
      const slice = { users: local.users || [], results: local.results || [], examAttempts: local.examAttempts || [], examIssued: local.examIssued || [], feedback: local.feedback || [], daily: local.daily || {}, dictMarks: local.dictMarks || [], prizes: local.prizes || [] };
      wr = await A.writeStudents(slice);
    } catch (e) { wr = 'err:' + e.message; }
    const t1 = Date.now();
    let rd;
    try { rd = await A.readStudents(); } catch (e) { rd = 'err:' + e.message; }
    return { writeStudents: wr, ms: t1-t0, readBackFeedback: (rd && rd.feedback ? rd.feedback.length : 'нет'), localFeedback: (local.feedback||[]).length, syncInfo: document.getElementById('syncInfo')?.textContent || '' };
  });
  console.log('диагностика после 3с:', JSON.stringify(w1));
  await page.waitForTimeout(20000);
  const w2 = await ev(page, async () => {
    const A = window.SupabaseAdapter;
    let rd; try { rd = await A.readStudents(); } catch(e) { rd = 'err:'+e.message; }
    return { readBackFeedback: (rd && rd.feedback ? rd.feedback.length : 'нет'), readBackUsers: (rd && rd.users ? rd.users.map(u=>u.name) : 'нет') };
  });
  console.log('через 23с readBack:', JSON.stringify(w2));
  await ctx.close();
})();