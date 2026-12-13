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

  if (!(await page.locator('#v3lab').evaluate(el => el.classList.contains('active') && getComputedStyle(el).display !== 'none'))) {
    throw new Error('V3统一引擎必须作为默认主工作台显示');
  }
  if (!(await page.locator('[data-page="v3lab"]').evaluate(el => el.classList.contains('active')))) {
    throw new Error('默认导航没有选中V3主工作台');
  }
  if (!(await page.locator('#strategy789').evaluate(el => getComputedStyle(el).display === 'none'))) {
    throw new Error('V2旧版排码页面应保留但默认隐藏');
  }
  const count = await page.locator('#overviewCount').innerText();
  const expectedHistory = await page.evaluate(async () => {
    const response = await fetch('./data/history-index.json');
    if (!response.ok) throw new Error('无法读取当前历史索引');
    const payload = await response.json();
    const latest = payload.draws[payload.draws.length - 1];
    return {
      count: payload.count,
      firstIssue: payload.draws[0]?.issue,
      latestIssue: latest?.issue,
      latestDate: latest?.date,
      latestNumber: latest?.number
    };
  });
  if (count !== expectedHistory.count.toLocaleString('zh-CN')) {
    throw new Error('历史索引期数不正确：页面='+count+'，数据='+expectedHistory.count);
  }
  const strayEscape = await page.evaluate(() => document.body.innerText.includes(String.fromCharCode(92) + 'n'));
  if (strayEscape) throw new Error('页面出现未处理的转义字符');
  const indexCheck = await page.evaluate(() => ({
    count: window.__GS_HISTORY_INDEX?.length,
    first: window.__GS_HISTORY_INDEX?.[0]?.issue,
    latest: window.__GS_HISTORY_INDEX?.at(-1)?.issue,
    lastNumber: window.__GS_HISTORY_INDEX?.at(-1)?.number
  }));
  if (indexCheck.count !== expectedHistory.count || indexCheck.first !== expectedHistory.firstIssue ||
      indexCheck.latest !== expectedHistory.latestIssue || indexCheck.lastNumber !== expectedHistory.latestNumber) {
    throw new Error('完整历史期号索引核验失败：' + JSON.stringify({indexCheck,expectedHistory}));
  }
  if (await page.locator('#s789PairGrid').count() !== 1) throw new Error('排码主面板缺失');

  if (!(await page.locator('#strategy789').evaluate(el => getComputedStyle(el).display === 'none'))) {
    throw new Error('默认导航状态异常：排码页应在切换前隐藏');
  }
  await page.locator('[data-page="strategy789"]').click();
  if (!(await page.locator('#strategy789').evaluate(el => el.classList.contains('active') && getComputedStyle(el).display !== 'none'))) {
    throw new Error('排码页面无法显示');
  }
  if (await page.locator('.page.active').count() !== 1) throw new Error('主导航必须且只能显示一个页面');
  const patternCount = await page.locator('.s789-pattern-option').count();
  const patternStyle = await page.locator('.s789-pattern-option').first().evaluate(el => ({
    labelDisplay: getComputedStyle(el).display,
    checkboxWidth: getComputedStyle(el.querySelector('input')).width,
    checkboxHeight: getComputedStyle(el.querySelector('input')).height,
    stylesheet: document.querySelector('link[href*="strategy789.css"]')?.getAttribute('href')
  }));
  console.log('Filter controls:', JSON.stringify({ patternCount, patternStyle }));
  if (patternCount !== 32 || patternStyle.labelDisplay !== 'flex' || patternStyle.checkboxWidth !== '16px' || patternStyle.checkboxHeight !== '16px') {
    throw new Error('筛选复选框布局未应用预期样式：' + JSON.stringify({ patternCount, patternStyle }));
  }
  await page.screenshot({ path: 'artifacts/strategy-mobile.png', fullPage: true });

  for (let pos = 0; pos < 4; pos++) {
    await page.locator('.s789-position-input[data-set="0"][data-pos="' + pos + '"]').fill('0123456789');
  }
  await page.locator('#s789Digit0').selectOption('0');
  await page.locator('#s789Digit1').selectOption('5');
  await page.locator('#s789Digit2').selectOption('1');
  await page.locator('#s789Digit3').selectOption('6');
  await page.locator('#s789Preview').click();
  await page.waitForFunction(() => document.querySelector('#s789Status')?.textContent?.includes('预览已完成'));
  const parity = await page.evaluate(() => window.Strategy789.runEngineSelfTest());
  if (parity.failures.length || parity.checks !== 24) throw new Error('优化回测引擎与原始算法不一致：' + JSON.stringify(parity));
  console.log('Backtest engine parity:', JSON.stringify(parity));
  const engineBenchmark = await page.evaluate(() => window.Strategy789.runEngineBenchmark(200));
  if (!engineBenchmark.parity || engineBenchmark.periods !== 200) throw new Error('回测引擎性能基准未通过：' + JSON.stringify(engineBenchmark));
  console.log('Legacy vs fused engine benchmark:', JSON.stringify(engineBenchmark));

  await page.locator('[data-page="backtest"]').click();
  await page.locator('#s789BackN').selectOption('200');
  await page.locator('#s789BackMode').selectOption('simulation');
  const benchmarkStart = await page.evaluate(() => performance.now());
  await page.locator('#s789RunBack').click();
  await page.waitForFunction(() => document.querySelector('#s789BackStatus')?.textContent === '回测完成。', { timeout: 60000 });
  const benchmarkMs = await page.evaluate(start => performance.now() - start, benchmarkStart);
  if (!(await page.locator('#s789BackTitle').innerText()).includes('最近200期')) throw new Error('正常逐期回测没有生成结果');
  console.log('200-period simulation benchmark ms:', Math.round(benchmarkMs));

  await page.locator('#s789BackN').selectOption('30');
  await page.locator('#s789BackMode').selectOption('safe-random');
  await page.locator('#s789RunBack').click();
  await page.waitForFunction(() => document.querySelector('#s789BackStatus')?.textContent === '回测完成。', { timeout: 60000 });
  if (!(await page.locator('#s789BackTitle').innerText()).includes('事后安全随机')) throw new Error('事后条件模拟没有生成结果');

  await page.locator('[data-page="strategy789"]').click();
  const saveButton = page.locator('#s789Save');
  await saveButton.click();
  if (!(await page.locator('#s789RecordRows').innerText()).includes('待开奖')) throw new Error('本机记录保存失败');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#s789Export').click();
  const backup = await downloadPromise;
  if (!backup.suggestedFilename().endsWith('.json')) throw new Error('记录备份导出失败');

  await page.locator('[data-page="backtest"]').click();
  if (!(await page.locator('#backtest').evaluate(el => el.classList.contains('active')))) {
    throw new Error('回测页面导航失败');
  }

  await page.locator('[data-page="history"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#historyList .history-item').length > 0);
  const latestHistoryLabel = await page.locator('#historyList .history-item').first().locator('small').innerText();
  if (latestHistoryLabel !== expectedHistory.latestIssue+' · '+expectedHistory.latestDate) throw new Error('历史页面期号标签不准确：' + latestHistoryLabel);
  await page.screenshot({ path: 'artifacts/history-mobile.png', fullPage: true });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('[data-page="strategy789"]').click();
  await page.screenshot({ path: 'artifacts/strategy-desktop.png', fullPage: true });

  await page.locator('[data-page="v3lab"]').click();
  await page.waitForFunction(() => document.querySelector('#v3Remaining')?.textContent?.trim() !== '—', { timeout: 30000 });
  if (await page.locator('#v3RuleList .v3-rule').count() !== 12) throw new Error('V3规则面板数量不正确');
  await page.locator('[data-page="oddBigLab"]').click();
  await page.waitForFunction(() => document.querySelector('#obCount')?.textContent?.trim() !== '—');
  if (await page.locator('#obOddPicks .ob-pick').count() !== 3 ||
      await page.locator('#obBigPicks .ob-pick').count() !== 3 ||
      await page.locator('#obJointPicks .ob-pick').count() !== 3) {
    throw new Error('单双大小结构推荐没有生成三组结果');
  }
  if (await page.locator('#obOddTable tbody tr').count() !== 16 ||
      await page.locator('#obBigTable tbody tr').count() !== 16 ||
      await page.locator('#obJointTable tbody tr').count() !== 16) {
    throw new Error('单双、大小或交叉组合统计表结构异常');
  }
  if (await page.locator('#obExcludedPatterns .ob-excluded-pattern').count() !== 30 ||
      await page.locator('#obExcludedCount').innerText() !== '30' ||
      await page.locator('#obRemainingCount').innerText() !== '226') {
    throw new Error('每期30组排除模式数量或剩余数量异常');
  }
  const exclusionAudit = await page.evaluate(() => {
    const rows = window.__GS_HISTORY_INDEX.map(row => row.front4);
    const picks = window.GSZWPatternExclusion.rank(rows.slice(0, -1), 200);
    return { count: picks.length, unique: new Set(picks.map(x => x.key)).size,
      valid: picks.every(x => x.key.split('|').length === 4) };
  });
  if (exclusionAudit.count !== 30 || exclusionAudit.unique !== 30 || !exclusionAudit.valid) {
    throw new Error('30组模式筛选结果不是30个唯一四位模式：' + JSON.stringify(exclusionAudit));
  }
  await page.locator('#obRunExcludeBacktest').click();
  if (!(await page.locator('#obExcludeHits').innerText()).includes('/')) {
    throw new Error('30组严格逐期回测没有生成命中结果');
  }
  await page.locator('#obRunBacktest').click();
  await page.waitForFunction(() => document.querySelectorAll('#obBackResults .ob-result').length === 3);
  await page.locator('[data-page="v3lab"]').click();
  if (await page.locator('#v3Sets .v3-set').count() < 1) throw new Error('V3动态方案面板缺失');
  await page.locator('#v3InspectCode').fill('9701');
  await page.locator('#v3Inspect').click();
  if (!(await page.locator('#v3InspectResult').innerText()).trim()) throw new Error('V3单号排除原因查询无结果');
  for (let pos = 0; pos < 4; pos++) {
    await page.locator('#v3Sets .v3-set:first-child [data-position="' + pos + '"]').fill('0123456789');
  }
  await page.locator('#v3Apply').click();
  await page.waitForFunction(() => {
    const value = document.querySelector('#v3SetResults textarea')?.value || '';
    return value.length > 0;
  }, { timeout: 30000 });
  if (await page.locator('#v3SetResults [data-copy-set]').count() !== 1) throw new Error('V3候选号码复制控件缺失');

  await page.locator('#v3BackPeriods').selectOption('200');
  const v3BackStart = await page.evaluate(() => performance.now());
  await page.locator('#v3RunBacktest').click();
  await page.waitForFunction(() => document.querySelector('#v3BackStatus')?.textContent?.startsWith('逐期回测完成'), { timeout: 120000 });
  const v3BackElapsed = await page.evaluate(start => performance.now() - start, v3BackStart);
  console.log('V3 200-period walk-forward backtest ms:', Math.round(v3BackElapsed));
  if (await page.locator('#v3BackTable tbody tr').count() < 1) throw new Error('V3逐期回测没有生成明细');
  if (await page.locator('#v3BackSetStats tr').count() !== 1) throw new Error('V3各套累计候选注数统计缺失');
  const v3MetricText = await page.locator('#v3BackMetrics').innerText();
  if (!v3MetricText.includes('累计候选注数') || !v3MetricText.includes('模拟投入') || !v3MetricText.includes('模拟返奖')) {
    throw new Error('V3回测成本、候选注数或返奖指标缺失');
  }
  if (await page.locator('#v3BackExport').isDisabled()) throw new Error('V3回测JSON导出未启用');
  await page.evaluate(() => {
    const rows = window.__GS_HISTORY_INDEX.map(row => row.front4);
    const index = rows.length - 1;
    let hash = 2166136261;
    for (const value of rows.slice(0,index)) for (let i=0;i<value.length;i++) hash = Math.imul(hash ^ value.charCodeAt(i),16777619);
    const baseFingerprint = (hash >>> 0).toString(16);
    localStorage.setItem('gszw-strategy789-picks-v1', JSON.stringify([{
      asOfIndex:index-1, baseLast:rows[index-2], baseFingerprint:(()=>{let h=2166136261;for(const value of rows.slice(0,index-1))for(let i=0;i<value.length;i++)h=Math.imul(h^value.charCodeAt(i),16777619);return (h>>>0).toString(16)})(), pairs:['27']
    }]));
  });
  await page.locator('[data-page="overview"]').click();
  await page.locator('[data-page="v3lab"]').click();
  await page.locator('.v3-rule[data-rule="sumRange"] [data-enabled]').uncheck();
  await page.locator('#v3CurrentPairs').fill('05,16');
  await page.locator('#v3SaveCurrentPairs').click();
  if (!(await page.locator('#v3CurrentPairs').isDisabled())) throw new Error('V3本期对数保存后没有锁定');
  const pairStoreCounts = await page.evaluate(() => ({
    v2: JSON.parse(localStorage.getItem('gszw-strategy789-picks-v1') || '[]').length,
    v3: JSON.parse(localStorage.getItem('gszw-v3-pair-snapshots-v1') || '[]').length
  }));
  if (pairStoreCounts.v2 !== 1 || pairStoreCounts.v3 !== 1) throw new Error('V3保存时覆盖或复制了V2旧对数存档：' + JSON.stringify(pairStoreCounts));
  if (!(await page.locator('#v3RecordedPairInfo').innerText()).includes('待开奖锁定 1 条')) throw new Error('V3待开奖对数没有被正确标记为锁定存档');
  if (await page.locator('#v3ExportPairs').isDisabled()) throw new Error('V3待开奖锁定对数不能导出备份');
  const pendingPairBackupPromise = page.waitForEvent('download');
  await page.locator('#v3ExportPairs').click();
  const pendingPairBackup = await pendingPairBackupPromise;
  if (!pendingPairBackup.suggestedFilename().endsWith('.json')) throw new Error('V3待开奖对数备份导出失败');
  const pendingSnapshotCheck = await page.evaluate(() => ({
    snapshot: JSON.parse(localStorage.getItem('gszw-v3-pair-snapshots-v1') || '[]').at(-1),
    historyCount: window.__GS_HISTORY_INDEX.length,
    fingerprint: window.GSZWV3Engine.historyFingerprint(window.__GS_HISTORY_INDEX.map(row => row.front4))
  }));
  const pendingSnapshot = pendingSnapshotCheck.snapshot;
  console.log('V3 pending snapshot audit:', JSON.stringify(pendingSnapshotCheck));
  if (!pendingSnapshot || pendingSnapshot.asOfIndex !== pendingSnapshotCheck.historyCount ||
      pendingSnapshot.baseFingerprint !== pendingSnapshotCheck.fingerprint ||
      !pendingSnapshot.configSnapshot || !pendingSnapshot.configSnapshot.rules || pendingSnapshot.configSnapshot.rules.sumRange.enabled !== false) {
    throw new Error('V3本期对数没有绑定当前历史指纹');
  }
  const extendedHistory = await page.evaluate(() => window.__GS_HISTORY_INDEX.map(row => row.front4).concat('0000'));
  await page.evaluate(rows => window.dispatchEvent(new CustomEvent('p5-history-update', { detail: { rows, meta: {} } })), extendedHistory);
  if (!(await page.locator('#v3RecordedPairInfo').innerText()).includes('已核验 2 条')) throw new Error('新期开奖后V2/V3对数存档没有通过历史指纹核验');
  if (await page.locator('#v3CurrentPairs').isDisabled()) throw new Error('新一期对数输入没有重新开放');
  if (!(await page.locator('#v3BackUseRecordedPairs').isChecked())) throw new Error('V3没有自动启用已核验的开奖前对数');
  await page.locator('#v3BackPeriods').selectOption('10');
  await page.locator('#v3RunBacktest').click();
  await page.waitForFunction(() => document.querySelector('#v3BackStatus')?.textContent?.startsWith('逐期回测完成'), { timeout: 60000 });
  if (!(await page.locator('#v3BackMetrics').innerText()).includes('使用存档对数')) throw new Error('V3新保存的对数没有计入回测');
  const migrationPage = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  migrationPage.on('pageerror', error => errors.push('migration pageerror: ' + error.message));
  await migrationPage.addInitScript(() => {
    localStorage.setItem('gszw-s789-variable-filters-v2', JSON.stringify({
      recentN: 200, sumMin: 9, sumMax: 30, odd: ['1111'], big: ['1001']
    }));
    localStorage.setItem('gszw-s789-transition6-enabled-v1', '0');
    localStorage.setItem('gszw-strategy789-custom-sets-v1', JSON.stringify(
      Array.from({length:10}, (_,i) => ({digits:i===0?['012','34','56','78']:['','','','']}))
    ));
  });
  await migrationPage.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle', timeout: 30000 });
  await migrationPage.waitForFunction(() => document.querySelector('#overviewCount')?.textContent?.trim() !== '读取中');
  await migrationPage.locator('[data-page="v3lab"]').click();
  await migrationPage.waitForFunction(() => document.querySelector('#v3HistoryInfo')?.textContent?.includes('已载入'));
  if (await migrationPage.locator('#v3Sets .v3-set').count() !== 10) throw new Error('V2旧10套配置迁移失败');
  if (await migrationPage.locator('.v3-rule[data-rule="recentExact"] [data-param="periods"]').inputValue() !== '200') throw new Error('V2最近排除期数迁移失败');
  if (await migrationPage.locator('.v3-rule[data-rule="sumRange"] [data-param="min"]').inputValue() !== '9') throw new Error('V2和值下限迁移失败');
  if (await migrationPage.locator('.v3-rule[data-rule="transition6"] [data-enabled]').isChecked()) throw new Error('V2六位置转移开关迁移失败');
  await migrationPage.evaluate(() => {
    const rows = window.__GS_HISTORY_INDEX.map(row => row.front4);
    let target = rows.length - 1;
    while (target > Math.max(1, rows.length - 10) && new Set(rows[target].split('')).size < 2) target--;
    const unique = [...new Set(rows[target].split(''))];
    const pairs = [unique.slice(0,2).join('')];
    let hash = 2166136261;
    const prefix = rows.slice(0,target);
    for (const value of prefix) for (let i=0;i<value.length;i++) hash = Math.imul(hash ^ value.charCodeAt(i),16777619);
    const fingerprint = (hash >>> 0).toString(16);
    localStorage.setItem('gszw-strategy789-picks-v1', JSON.stringify([{
      asOfIndex:target, baseLast:rows[target-1], baseFingerprint:fingerprint, pairs
    }]));
  });
  await migrationPage.locator('[data-page="overview"]').click();
  await migrationPage.locator('[data-page="v3lab"]').click();
  if (!(await migrationPage.locator('#v3BackUseRecordedPairs').isChecked())) throw new Error('V2逐期对数存档没有被V3读取');
  if (!(await migrationPage.locator('#v3RecordedPairInfo').innerText()).includes('已核验 1 条')) throw new Error('V3开奖前对数存档核验统计不正确');
  if (await migrationPage.locator('#v3ExportPairs').isDisabled()) throw new Error('V3已核验对数存档导出未启用');
  const pairArchiveDownload = migrationPage.waitForEvent('download');
  await migrationPage.locator('#v3ExportPairs').click();
  const pairArchive = await pairArchiveDownload;
  if (!pairArchive.suggestedFilename().endsWith('.json')) throw new Error('V3已核验对数存档导出失败');
  await migrationPage.locator('#v3BackPeriods').selectOption('10');
  await migrationPage.locator('#v3RunBacktest').click();
  await migrationPage.waitForFunction(() => document.querySelector('#v3BackStatus')?.textContent?.startsWith('逐期回测完成'), { timeout: 60000 });
  if (!(await migrationPage.locator('#v3BackMetrics').innerText()).includes('使用存档对数')) throw new Error('V3逐期对数回测统计缺失');

  await migrationPage.close();
  if (errors.length) throw new Error('浏览器运行时错误：\n' + errors.join('\n'));
  console.log('Browser smoke test passed. Loaded history rows: ' + count);
} finally {
  await browser.close();
}
