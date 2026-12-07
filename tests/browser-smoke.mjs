import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push('console: ' + message.text());
  });
  const response = await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle', timeout: 30000 });
  if (!response || !response.ok()) throw new Error('主页 HTTP 响应异常');
  await page.waitForFunction(() => {
    const value = document.querySelector('#overviewCount')?.textContent?.trim();
    return value && value !== '读取中' && value !== '加载失败';
  }, { timeout: 30000 });

  const count = await page.locator('#overviewCount').innerText();
  if (!/^\d[\d,]*$/.test(count)) throw new Error('历史记录计数未正常显示：' + count);
  if (await page.locator('#s789PairGrid').count() !== 1) throw new Error('排码主面板缺失');

  if (!(await page.locator('#strategy789').evaluate(el => getComputedStyle(el).display === 'none'))) {
    throw new Error('默认导航状态异常：排码页应在切换前隐藏');
  }
  await page.locator('[data-page="strategy789"]').click();
  if (!(await page.locator('#strategy789').evaluate(el => el.classList.contains('active') && getComputedStyle(el).display !== 'none'))) {
    throw new Error('排码页面无法显示');
  }
  if (await page.locator('.page.active').count() !== 1) throw new Error('主导航必须且只能显示一个页面');
  await page.screenshot({ path: 'artifacts/strategy-mobile.png', fullPage: true });

  await page.locator('[data-page="backtest"]').click();
  if (!(await page.locator('#backtest').evaluate(el => el.classList.contains('active')))) {
    throw new Error('回测页面导航失败');
  }

  await page.locator('[data-page="history"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#historyList .history-item').length > 0);
  await page.screenshot({ path: 'artifacts/history-mobile.png', fullPage: true });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('[data-page="strategy789"]').click();
  await page.screenshot({ path: 'artifacts/strategy-desktop.png', fullPage: true });

  if (errors.length) throw new Error('浏览器运行时错误：\n' + errors.join('\n'));
  console.log('Browser smoke test passed. Loaded history rows: ' + count);
} finally {
  await browser.close();
}
