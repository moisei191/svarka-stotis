const pw = require('C:\\Users\\moisei191\\AppData\\Local\\Programs\\DeepSeek Harness MASS AI\\resources\\profile\\node_modules\\playwright-core');
async function ev(page, fn, arg) { for (let i = 0; i < 40; i++) { try { return await page.evaluate(fn, arg); } catch (e) { await page.waitForTimeout(500); } } return { error: 'ctx' }; }
const EXE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'C:\\Users\\moisei191\\Desktop\\ПРИЛОЖЕНИЕ ПО СВАРКЕ\\';
(async () => {
  // --- СТУДЕНТ ---
  const cst = await pw.chromium.launchPersistentContext(BASE + '.pw_s1', { executablePath: EXE, headless: true, serviceWorkers: 'block', args: ['--no-sandbox','--disable-gpu'], viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ru-RU' });
  const pst = cst.pages()[0];
  await pst.goto('https://moisei191.github.io/svarka-stotis/index.html?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await pst.waitForTimeout(9000);
  const vSt = await ev(pst, () => window.APP_VERSION);
  const name = 'Студент Скорый ' + Math.random().toString(36).slice(2,5);
  await pst.fill('#stName', name);
  await pst.selectOption('#stGroup', { label: 'СП1-23' }).catch(() => pst.fill('#stGroup', 'СП1-23'));
  await pst.click('button:has-text("Продолжить как студент")');
  await pst.waitForTimeout(2000);
  // сообщение через «Обратная связь»
  await ev(pst, () => { const b = [...document.querySelectorAll('#bottomNav button')].find(x => x.textContent.includes('Обратная связь')); if (b) b.click(); });
  await pst.waitForTimeout(800);
  const msg = 'Скорый ответ ' + Date.now();
  await pst.fill('#fbSubject', 'Тест скорости');
  await pst.fill('#fbBody', msg);
  const t0 = Date.now();
  await pst.click('button:has-text("Отправить преподавателю")');
  await pst.waitForTimeout(6000);
  await cst.close();
  console.log('СТУДЕНТ v' + vSt, '| студент:', name);

  // --- ПРЕПОДАВАТЕЛЬ (чистое устройство) ---
  const cadm = await pw.chromium.launchPersistentContext(BASE + '.pw_a1', { executablePath: EXE, headless: true, serviceWorkers: 'block', args: ['--no-sandbox','--disable-gpu'], viewport: { width: 1400, height: 950 } });
  const padm = cadm.pages()[0];
  await padm.goto('https://moisei191.github.io/svarka-stotis/index.html?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await padm.waitForTimeout(9000);
  const vAdm = await ev(padm, () => window.APP_VERSION);
  await padm.fill('#lLogin', 'admin'); await padm.fill('#lPass', 'admin123');
  await padm.click('button:has-text("Войти")');
  await padm.waitForTimeout(2500);
  // открыть Анализ — мгновенная подтяжка
  await ev(padm, () => { const b = [...document.querySelectorAll('#bottomNav button')].find(x => x.textContent.includes('Анализ студентов')); if (b) b.click(); });
  await padm.waitForTimeout(4000);
  const res = await ev(padm, () => {
    const s = JSON.parse(localStorage.getItem('stotis_app')||'{}');
    const t = document.querySelector('#app').textContent;
    return { hasStudent: t.includes('Студент Скорый'), feedbackCount: (s.feedback||[]).length, hasMsg: t.includes('Скорый ответ') };
  });
  await cadm.close();
  console.log('ПРЕПОДАВАТЕЛЬ v' + vAdm, ':', JSON.stringify(res));
})();