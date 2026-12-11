/* 观数知微 V3 · 统一规则引擎
 * 仅处理排列五前四位；候选空间 0000–9999；历史必须按最旧到最新传入。
 * 纯函数模块：不读 DOM / localStorage，便于浏览器、回测和单元测试共用。
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GSZWV3Engine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const POSITIONS = [[0,1,'万千'],[0,2,'万百'],[0,3,'万十'],[1,2,'千百'],[1,3,'千十'],[2,3,'百十']];
  const ALL_CODES = 10000;
  const DEFAULT_CONFIG = Object.freeze({
    version: 3,
    rules: {
      recentExact: { enabled: true, periods: 750 },
      sumRange: { enabled: true, min: 8, max: 28 },
      oddPatterns: { enabled: true, excluded: ['1111'] },
      bigPatterns: { enabled: true, excluded: ['1001'] },
      triples: { enabled: true },
      quads: { enabled: true },
      doublePairs: { enabled: true },
      ascendingRun: { enabled: true },
      descendingRun: { enabled: true },
      positionalClash: { enabled: true, periods: 10, matches: 3 },
      manualPairs: { enabled: true, pairs: [] },
      transition6: { enabled: true }
    }
  });

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function normalizeCode(value) {
    const code = String(value == null ? '' : value);
    if (!/^\d{4}$/.test(code)) throw new TypeError('号码必须是保留前导零的四位数字');
    return code;
  }
  function normalizeHistory(history) {
    if (!Array.isArray(history)) throw new TypeError('历史数据必须是数组');
    return history.map(normalizeCode);
  }
  function createDefaultConfig() { return clone(DEFAULT_CONFIG); }
  function mergeConfig(input) {
    const base = createDefaultConfig();
    if (!input || typeof input !== 'object') return base;
    const incoming = input.rules && typeof input.rules === 'object' ? input.rules : input;
    Object.keys(base.rules).forEach(id => {
      const value = incoming[id];
      if (value && typeof value === 'object') base.rules[id] = Object.assign({}, base.rules[id], clone(value));
    });
    // Migrate the previous grouped V3 schema without losing the user's individual shape choices.
    if (incoming.repeatShapes && typeof incoming.repeatShapes === 'object') {
      const old = incoming.repeatShapes;
      const excluded = Array.isArray(old.excluded) ? old.excluded : [];
      if (!incoming.triples) base.rules.triples.enabled = !!old.enabled && excluded.includes('3,1');
      if (!incoming.quads) base.rules.quads.enabled = !!old.enabled && excluded.includes('4');
      if (!incoming.doublePairs) base.rules.doublePairs.enabled = !!old.enabled && excluded.includes('2,2');
    }
    if (incoming.straightRuns && typeof incoming.straightRuns === 'object') {
      const old = incoming.straightRuns;
      if (!incoming.ascendingRun) base.rules.ascendingRun.enabled = !!old.enabled && !!old.ascending;
      if (!incoming.descendingRun) base.rules.descendingRun.enabled = !!old.enabled && !!old.descending;
    }
    base.version = 3;
    return base;
  }
  function pattern(code, fn) { return code.split('').map((digit, index) => fn(Number(digit), index) ? '1' : '0').join(''); }
  function repeatShape(code) {
    const counts = Object.create(null);
    for (const digit of code) counts[digit] = (counts[digit] || 0) + 1;
    return Object.values(counts).sort((a,b) => b-a).join(',');
  }
  function hasStraight(code, direction) {
    const digits = code.split('').map(Number);
    for (let start=0; start<=1; start++) {
      if (digits[start+1] === digits[start] + direction &&
          digits[start+2] === digits[start+1] + direction) return true;
    }
    return false;
  }
  function transitionBans(history) {
    if (history.length < 2) return null;
    return POSITIONS.map(([a,b]) => {
      const counts = new Uint32Array(100);
      const state = Number(history[history.length-1][a] + history[history.length-1][b]);
      for (let i=1; i<history.length; i++) {
        const from = Number(history[i-1][a] + history[i-1][b]);
        if (from === state) counts[Number(history[i][a] + history[i][b])]++;
      }
      let lowest = 0;
      for (let i=1; i<100; i++) if (counts[i] < counts[lowest]) lowest = i;
      return String(lowest).padStart(2, '0');
    });
  }
  function buildContext(rawHistory, rawConfig) {
    const history = normalizeHistory(rawHistory || []);
    const config = mergeConfig(rawConfig);
    const rules = config.rules;
    const recentN = Math.max(0, Math.floor(Number(rules.recentExact.periods) || 0));
    const positionalN = Math.max(0, Math.floor(Number(rules.positionalClash.periods) || 0));
    return {
      history, config, rules,
      recentSet: rules.recentExact.enabled && recentN > 0 ? new Set(history.slice(-recentN)) : null,
      positionalRows: rules.positionalClash.enabled && positionalN > 0 ? history.slice(-positionalN) : [],
      transitionBans: rules.transition6.enabled ? transitionBans(history) : null
    };
  }
  function evaluateWithContext(code, context) {
    const rules = context.rules;
    const reasons = [];
    const sum = code.split('').reduce((total, digit) => total + Number(digit), 0);
    if (context.recentSet && context.recentSet.has(code)) {
      reasons.push({ rule:'recentExact', label:'最近历史号码', detail:'最近'+rules.recentExact.periods+'期出现过完全相同号码' });
    }
    if (rules.sumRange.enabled && (sum < Number(rules.sumRange.min) || sum > Number(rules.sumRange.max))) {
      reasons.push({ rule:'sumRange', label:'和值范围', detail:'和值'+sum+'不在'+rules.sumRange.min+'–'+rules.sumRange.max+'范围内' });
    }
    const odd = pattern(code, digit => digit % 2 === 1);
    if (rules.oddPatterns.enabled && (rules.oddPatterns.excluded || []).includes(odd)) {
      reasons.push({ rule:'oddPatterns', label:'单双组合', detail:'单双模式'+odd+'在排除列表中' });
    }
    const big = pattern(code, digit => digit >= 5);
    if (rules.bigPatterns.enabled && (rules.bigPatterns.excluded || []).includes(big)) {
      reasons.push({ rule:'bigPatterns', label:'大小组合', detail:'大小模式'+big+'在排除列表中' });
    }
    const shape = repeatShape(code);
    if (rules.triples.enabled && shape === '3,1') reasons.push({ rule:'triples', label:'三重', detail:'号码含三位相同数字' });
    if (rules.quads.enabled && shape === '4') reasons.push({ rule:'quads', label:'四重', detail:'号码四位数字完全相同' });
    if (rules.doublePairs.enabled && shape === '2,2') reasons.push({ rule:'doublePairs', label:'双对子', detail:'号码含两组对子' });
    if (rules.ascendingRun.enabled && hasStraight(code, 1)) reasons.push({ rule:'ascendingRun', label:'三顺', detail:'号码含连续三位递增' });
    if (rules.descendingRun.enabled && hasStraight(code, -1)) reasons.push({ rule:'descendingRun', label:'三倒顺', detail:'号码含连续三位递减' });
    if (context.positionalRows.length) {
      const required = Math.max(1, Math.min(4, Math.floor(Number(rules.positionalClash.matches) || 3)));
      const clash = context.positionalRows.some(previous => {
        let same = 0;
        for (let i=0; i<4; i++) if (previous[i] === code[i]) same++;
        return same >= required;
      });
      if (clash) reasons.push({ rule:'positionalClash', label:'近期同位', detail:'最近'+rules.positionalClash.periods+'期内有至少'+required+'位同位置相同' });
    }
    if (rules.manualPairs.enabled) {
      const pairs = (rules.manualPairs.pairs || []).map(pair => String(pair));
      const hit = pairs.find(pair => /^\d{2}$/.test(pair) && pair[0] !== pair[1] && code.includes(pair[0]) && code.includes(pair[1]));
      if (hit) reasons.push({ rule:'manualPairs', label:'人工对数', detail:'号码同时包含对数'+hit });
    }
    if (context.transitionBans) {
      const hit = POSITIONS.findIndex(([a,b], index) => code[a]+code[b] === context.transitionBans[index]);
      if (hit >= 0) reasons.push({ rule:'transition6', label:'六位置低频转移', detail:POSITIONS[hit][2]+'位置对低频后继为'+context.transitionBans[hit] });
    }
    return { code, kept: reasons.length === 0, reasons, sum, oddPattern:odd, bigPattern:big, repeatShape:shape };
  }
  function evaluateCode(rawCode, rawHistory, rawConfig) {
    return evaluateWithContext(normalizeCode(rawCode), buildContext(rawHistory, rawConfig));
  }
  function evaluateSet(code, set) {
    if (!set || !Array.isArray(set.digits) || set.digits.length !== 4) return false;
    return code.split('').every((digit, position) => String(set.digits[position] || '').includes(digit));
  }
  function generate(rawHistory, rawConfig, sets) {
    const context = buildContext(rawHistory || [], rawConfig);
    const selectedSets = Array.isArray(sets) ? sets : [];
    const kept = [];
    const excludedByRule = Object.create(null);
    let uniqueExcluded = 0;
    for (let n=0; n<ALL_CODES; n++) {
      const code = String(n).padStart(4, '0');
      const result = evaluateWithContext(code, context);
      if (result.reasons.length) {
        uniqueExcluded++;
        result.reasons.forEach(reason => { excludedByRule[reason.rule] = (excludedByRule[reason.rule] || 0) + 1; });
      } else {
        const matchedSets = selectedSets.map((set, index) => evaluateSet(code, set) ? index : -1).filter(index => index >= 0);
        kept.push({ code, matchedSets });
      }
    }
    return {
      total: ALL_CODES, keptCount: kept.length, excludedCount: uniqueExcluded,
      kept, excludedByRule, config: context.config
    };
  }
  function backtest(rawHistory, rawConfig, sets, options) {
    const history = normalizeHistory(rawHistory || []);
    if (!history.length) throw new Error('历史数据为空，无法回测');
    const selectedSets = Array.isArray(sets) ? sets : [];
    const opts = options || {};
    const windowSize = Math.max(1, Math.min(history.length, Math.floor(Number(opts.periods) || 200)));
    const start = Math.max(0, history.length - windowSize);
    const setCandidateTotals = selectedSets.map(() => 0);
    const ruleTotals = Object.create(null);
    let totalRulePool = 0, totalUniqueCovered = 0, totalExcluded = 0;
    let ruleRetainedPeriods = 0, setHitPeriods = 0, oneSetHitPeriods = 0, multiSetHitPeriods = 0;
    let totalSetHits = 0, maxSetsHitPerDraw = 0, noHitStreak = 0, maxNoHitStreak = 0, recordedPairPeriods = 0;
    const draws = [];

    for (let index = start; index < history.length; index++) {
      // Strict walk-forward: the current draw and all later draws are never in this training slice.
      const prior = history.slice(0, index);
      const recordedPairs = opts.pairsByIndex && opts.pairsByIndex[index];
      const savedConfig = opts.configByIndex && opts.configByIndex[index];
      let periodConfig = savedConfig ? mergeConfig(savedConfig) : rawConfig;
      if (Array.isArray(recordedPairs) && recordedPairs.length) {
        periodConfig = mergeConfig(periodConfig);
        periodConfig.rules.manualPairs = { enabled:true, pairs:recordedPairs.slice() };
        recordedPairPeriods++;
      }
      const context = buildContext(prior, periodConfig);
      const actual = history[index];
      const actualResult = evaluateWithContext(actual, context);
      const counts = selectedSets.map(() => 0);
      let rulePoolCount = 0, uniqueCovered = 0, excludedCount = 0;
      const perRule = Object.create(null);

      for (let n = 0; n < ALL_CODES; n++) {
        const code = String(n).padStart(4, '0');
        const result = evaluateWithContext(code, context);
        if (result.reasons.length) {
          excludedCount++;
          result.reasons.forEach(reason => { perRule[reason.rule] = (perRule[reason.rule] || 0) + 1; });
          continue;
        }
        rulePoolCount++;
        let covered = false;
        for (let setIndex = 0; setIndex < selectedSets.length; setIndex++) {
          if (evaluateSet(code, selectedSets[setIndex])) {
            counts[setIndex]++;
            covered = true;
          }
        }
        if (covered) uniqueCovered++;
      }

      const hitSetIndices = actualResult.kept
        ? selectedSets.map((set, setIndex) => evaluateSet(actual, set) ? setIndex : -1).filter(setIndex => setIndex >= 0)
        : [];
      const setsHit = hitSetIndices.length;
      const hit = setsHit > 0;
      // perRule already includes the actual draw because it is one of the 10,000 candidates.
      Object.keys(perRule).forEach(id => { ruleTotals[id] = (ruleTotals[id] || 0) + perRule[id]; });
      counts.forEach((count, setIndex) => { setCandidateTotals[setIndex] += count; });
      totalRulePool += rulePoolCount;
      totalUniqueCovered += uniqueCovered;
      totalExcluded += excludedCount;
      if (actualResult.kept) ruleRetainedPeriods++;
      if (hit) {
        setHitPeriods++;
        totalSetHits += setsHit;
        if (setsHit === 1) oneSetHitPeriods++;
        if (setsHit > 1) multiSetHitPeriods++;
        noHitStreak = 0;
      } else {
        noHitStreak++;
        maxNoHitStreak = Math.max(maxNoHitStreak, noHitStreak);
      }
      maxSetsHitPerDraw = Math.max(maxSetsHitPerDraw, setsHit);
      draws.push({
        index, trainLength:prior.length, trainLast:prior.length ? prior[prior.length-1] : null,
        actual, ruleRetained:actualResult.kept, hit, setsHit, hitSetIndices,
        candidateCount:rulePoolCount, coveredCandidateCount:uniqueCovered,
        candidateCountBySet:counts, excludedCount, excludedByRule:perRule,
        pairsUsed:Array.isArray(recordedPairs)&&recordedPairs.length?recordedPairs.slice():(periodConfig.rules.manualPairs.enabled?periodConfig.rules.manualPairs.pairs.slice():[]),
        pairSource:Array.isArray(recordedPairs)&&recordedPairs.length?'recorded':'config',
        missReasons:actualResult.reasons,
        missType:hit ? 'hit' : (actualResult.kept ? 'not-covered-by-sets' : 'rule-excluded')
      });
      if (typeof opts.onProgress === 'function' && (draws.length === 1 || draws.length % 10 === 0 || draws.length === windowSize)) {
        opts.onProgress(draws.length, windowSize);
      }
    }

    const periods = draws.length;
    const stake = Number.isFinite(Number(opts.stake)) && Number(opts.stake) >= 0 ? Number(opts.stake) : 0.1;
    const prize = Number.isFinite(Number(opts.prize)) && Number(opts.prize) >= 0 ? Number(opts.prize) : 980;
    const totalCandidates = setCandidateTotals.reduce((sum, value) => sum + value, 0);
    const investment = totalCandidates * stake;
    const payout = totalSetHits * prize;
    return {
      periods, windowSize, startIndex:start, draws,
      ruleRetainedPeriods, ruleRetentionRate:periods ? ruleRetainedPeriods/periods : 0,
      setHitPeriods, setHitRate:periods ? setHitPeriods/periods : 0,
      noHitPeriods:periods-setHitPeriods, maxNoHitStreak,
      oneSetHitPeriods, multiSetHitPeriods, totalSetHits, maxSetsHitPerDraw, recordedPairPeriods,
      averageRulePool:periods ? totalRulePool/periods : 0,
      averageUniqueCovered:periods ? totalUniqueCovered/periods : 0,
      averageExcluded:periods ? totalExcluded/periods : 0,
      candidateTotalsBySet:setCandidateTotals,
      excludedByRule:ruleTotals,
      stake, prize, investment, payout, netProfit:payout-investment
    };
  }
  function historyFingerprint(rows) {
    let hash = 2166136261;
    for (let i=0; i<rows.length; i++) {
      const value = String(rows[i]);
      for (let j=0; j<value.length; j++) hash = Math.imul(hash ^ value.charCodeAt(j), 16777619);
    }
    return (hash >>> 0).toString(16);
  }
  function validatePairSnapshots(rawHistory, rawRecords) {
    const history = normalizeHistory(rawHistory || []);
    const records = Array.isArray(rawRecords) ? rawRecords : [];
    const pairsByIndex = Object.create(null);
    const acceptedRecords = [];
    const rejectedByReason = Object.create(null);
    function reject(reason) { rejectedByReason[reason] = (rejectedByReason[reason] || 0) + 1; }
    records.forEach(record => {
      if (!record || typeof record !== 'object') { reject('invalid-record'); return; }
      const index = Number(record.asOfIndex);
      if (!Number.isInteger(index) || index < 1 || index >= history.length) { reject('invalid-index'); return; }
      if (history[index - 1] !== String(record.baseLast || '')) { reject('base-last-mismatch'); return; }
      if (!record.baseFingerprint) { reject('fingerprint-missing'); return; }
      if (historyFingerprint(history.slice(0, index)) !== String(record.baseFingerprint)) { reject('fingerprint-mismatch'); return; }
      const pairs = Array.isArray(record.pairs) ? record.pairs : [record.pairA, record.pairB].filter(Boolean);
      if (!pairs.length || pairs.length > 5 || !pairs.every(pair => typeof pair === 'string' && /^\d{2}$/.test(pair) && pair[0] !== pair[1])) { reject('invalid-pairs'); return; }
      const canonicalPairs = pairs.map(pair => pair.split('').sort().join(''));
      if (new Set(canonicalPairs).size !== canonicalPairs.length) { reject('duplicate-pairs'); return; }
      if (pairsByIndex[index]) { reject('duplicate-index'); return; }
      pairsByIndex[index] = pairs.slice();
      const configSnapshot = record.configSnapshot && typeof record.configSnapshot === 'object' ? mergeConfig(record.configSnapshot) : null;
      acceptedRecords.push({ index, pairs:pairs.slice(), configSnapshot, issue:String(record.issue || ''), createdAt:String(record.createdAt || ''), sourceRecord:clone(record) });
    });
    return {
      pairsByIndex, acceptedRecords, totalCount:records.length,
      acceptedCount:acceptedRecords.length,
      rejectedCount:records.length-acceptedRecords.length,
      rejectedByReason
    };
  }
  function analyzeActual(code, history, config) { return evaluateCode(code, history, config); }

  return {
    version:3, positions:POSITIONS.map(item => item.slice()), allCodes:ALL_CODES,
    createDefaultConfig, mergeConfig, normalizeCode, normalizeHistory,
    repeatShape, transitionBans, historyFingerprint, evaluateCode, evaluateSet, generate, backtest, validatePairSnapshots, analyzeActual
  };
});
