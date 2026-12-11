const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../v3-engine.js');

function fingerprintRows(rows) {
  let hash = 2166136261;
  for (const value of rows) for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}

test('preserves leading zero and validates four-digit front4 codes', () => {
  assert.equal(Engine.normalizeCode('0042'), '0042');
  assert.throws(() => Engine.normalizeCode('42'));
  assert.throws(() => Engine.normalizeCode('12345'));
});

test('rules can be independently disabled and configured', () => {
  const cfg = Engine.createDefaultConfig();
  cfg.rules.sumRange = { enabled:true, min:10, max:10 };
  cfg.rules.oddPatterns.enabled = false;
  cfg.rules.bigPatterns.enabled = false;
  cfg.rules.triples.enabled = false;
  cfg.rules.quads.enabled = false;
  cfg.rules.doublePairs.enabled = false;
  cfg.rules.ascendingRun.enabled = false;
  cfg.rules.descendingRun.enabled = false;
  cfg.rules.positionalClash.enabled = false;
  cfg.rules.recentExact.enabled = false;
  cfg.rules.transition6.enabled = false;
  cfg.rules.manualPairs.enabled = false;
  assert.equal(Engine.evaluateCode('1234', [], cfg).kept, true);
  assert.equal(Engine.evaluateCode('1111', [], cfg).reasons[0].rule, 'sumRange');
});

test('records all independent exclusion reasons, not only the first match', () => {
  const cfg = Engine.createDefaultConfig();
  cfg.rules.transition6.enabled = false;
  cfg.rules.positionalClash.enabled = false;
  cfg.rules.recentExact.enabled = false;
  cfg.rules.manualPairs.pairs = ['05'];
  const result = Engine.evaluateCode('1505', [], cfg);
  const ids = result.reasons.map(item => item.rule);
  assert.ok(ids.includes('manualPairs'));
  assert.ok(ids.includes('sumRange') === false);
  assert.ok(!ids.some(id => ['triples','quads','doublePairs','ascendingRun','descendingRun'].includes(id)));
});

test('manual pair exclusion is position-independent', () => {
  const cfg = Engine.createDefaultConfig();
  cfg.rules.manualPairs.pairs = ['05'];
  cfg.rules.transition6.enabled = false;
  assert.equal(Engine.evaluateCode('5012', [], cfg).reasons.some(x => x.rule === 'manualPairs'), true);
  assert.equal(Engine.evaluateCode('5501', [], cfg).reasons.some(x => x.rule === 'manualPairs'), true);
  assert.equal(Engine.evaluateCode('5555', [], cfg).reasons.some(x => x.rule === 'manualPairs'), false);
});

test('recent exclusion takes the window first and compares exact four-digit strings', () => {
  const cfg = Engine.createDefaultConfig();
  cfg.rules.recentExact = { enabled:true, periods:2 };
  cfg.rules.sumRange.enabled = false;
  cfg.rules.oddPatterns.enabled = false;
  cfg.rules.bigPatterns.enabled = false;
  cfg.rules.triples.enabled = false;
  cfg.rules.quads.enabled = false;
  cfg.rules.doublePairs.enabled = false;
  cfg.rules.ascendingRun.enabled = false;
  cfg.rules.descendingRun.enabled = false;
  cfg.rules.positionalClash.enabled = false;
  cfg.rules.transition6.enabled = false;
  cfg.rules.manualPairs.enabled = false;
  assert.equal(Engine.evaluateCode('0007', ['0007','1234','0007'], cfg).kept, false);
  assert.equal(Engine.evaluateCode('0007', ['0007','1234','5678'], cfg).kept, true);
});

test('positional clash and transition rules use history passed to the engine only', () => {
  const cfg = Engine.createDefaultConfig();
  cfg.rules.recentExact.enabled = false;
  cfg.rules.sumRange.enabled = false;
  cfg.rules.oddPatterns.enabled = false;
  cfg.rules.bigPatterns.enabled = false;
  cfg.rules.triples.enabled = false;
  cfg.rules.quads.enabled = false;
  cfg.rules.doublePairs.enabled = false;
  cfg.rules.ascendingRun.enabled = false;
  cfg.rules.descendingRun.enabled = false;
  cfg.rules.manualPairs.enabled = false;
  cfg.rules.positionalClash = { enabled:true, periods:1, matches:3 };
  cfg.rules.transition6.enabled = false;
  assert.equal(Engine.evaluateCode('1239', ['1234'], cfg).reasons.some(x => x.rule === 'positionalClash'), true);
  assert.equal(Engine.evaluateCode('1239', [], cfg).reasons.length, 0);
});

test('set matching supports a caller-defined number of sets', () => {
  const sets = [
    { name:'A', digits:['01','23','45','67'] },
    { name:'B', digits:['9','8','7','6'] },
    { name:'C', digits:['0','0','0','0'] }
  ];
  assert.equal(Engine.evaluateSet('0246', sets[0]), true);
  assert.equal(Engine.evaluateSet('9876', sets[1]), true);
  assert.equal(Engine.evaluateSet('0000', sets[2]), true);
  assert.equal(Engine.evaluateSet('9999', sets[0]), false);
});

test('transition tie-breaking is deterministic and six position pairs are returned', () => {
  const bans = Engine.transitionBans(['1234','5678']);
  assert.equal(bans.length, 6);
  assert.ok(bans.every(value => /^\d{2}$/.test(value)));
});

test('generation reports unique excluded count separately from overlapping rule counts', () => {
  const cfg = Engine.createDefaultConfig();
  Object.keys(cfg.rules).forEach(id => { cfg.rules[id].enabled = false; });
  cfg.rules.manualPairs = { enabled:true, pairs:['05'] };
  const result = Engine.generate([], cfg);
  assert.equal(result.total, 10000);
  assert.ok(result.excludedCount > 0);
  assert.ok(result.excludedByRule.manualPairs > 0);
  assert.equal(result.excludedCount, result.excludedByRule.manualPairs);
});


test('walk-forward backtest never trains on the current or future draw', () => {
  const cfg = Engine.createDefaultConfig();
  Object.keys(cfg.rules).forEach(id => { cfg.rules[id].enabled = false; });
  const allDigits = { name:'全覆盖', digits:['0123456789','0123456789','0123456789','0123456789'] };
  const exact = { name:'指定码', digits:['1','2','3','4'] };
  const progress = [];
  const result = Engine.backtest(['1234','2345'], cfg, [allDigits,exact], { periods:2, stake:0.1, prize:980, onProgress:(done,total)=>progress.push([done,total]) });
  assert.equal(result.periods, 2);
  assert.equal(result.draws[0].trainLength, 0);
  assert.equal(result.draws[1].trainLength, 1);
  assert.equal(result.draws[1].trainLast, '1234');
  assert.equal(result.ruleRetainedPeriods, 2);
  assert.equal(result.setHitPeriods, 2);
  assert.equal(result.oneSetHitPeriods, 1);
  assert.equal(result.multiSetHitPeriods, 1);
  assert.equal(result.totalSetHits, 3);
  assert.equal(result.maxSetsHitPerDraw, 2);
  assert.deepEqual(result.candidateTotalsBySet, [20000,2]);
  assert.deepEqual(progress, [[1,2],[2,2]]);
});

test('walk-forward backtest applies recent exact exclusion only from prior draws', () => {
  const cfg = Engine.createDefaultConfig();
  Object.keys(cfg.rules).forEach(id => { cfg.rules[id].enabled = false; });
  cfg.rules.recentExact = { enabled:true, periods:1 };
  const allDigits = { name:'全覆盖', digits:['0123456789','0123456789','0123456789','0123456789'] };
  const result = Engine.backtest(['1234','5678','5678'], cfg, [allDigits], { periods:2 });
  assert.equal(result.draws[0].actual, '5678');
  assert.equal(result.draws[0].ruleRetained, true);
  assert.equal(result.draws[1].actual, '5678');
  assert.equal(result.draws[1].ruleRetained, false);
  assert.equal(result.draws[1].missType, 'rule-excluded');
  assert.equal(result.draws[1].missReasons[0].rule, 'recentExact');
  assert.equal(result.setHitPeriods, 1);
  assert.equal(result.noHitPeriods, 1);
  assert.equal(result.excludedByRule.recentExact, 2);
});


test('walk-forward backtest can apply distinct saved manual pairs for each target draw', () => {
  const cfg = Engine.createDefaultConfig();
  Object.keys(cfg.rules).forEach(id => { cfg.rules[id].enabled = false; });
  const allDigits = { name:'全覆盖', digits:['0123456789','0123456789','0123456789','0123456789'] };
  const result = Engine.backtest(
    ['1234','5012','6123'], cfg, [allDigits],
    { periods:2, pairsByIndex:{1:['05'],2:['16']} }
  );
  assert.equal(result.recordedPairPeriods, 2);
  assert.equal(result.draws[0].pairsUsed[0], '05');
  assert.equal(result.draws[1].pairsUsed[0], '16');
  assert.equal(result.draws[0].missReasons[0].rule, 'manualPairs');
  assert.equal(result.draws[1].missReasons[0].rule, 'manualPairs');
  assert.equal(result.setHitPeriods, 0);
});


test('migrates legacy grouped shape and straight settings into independent rules', () => {
  const migrated = Engine.mergeConfig({
    rules: {
      repeatShapes: { enabled:true, excluded:['3,1','4'] },
      straightRuns: { enabled:true, ascending:true, descending:false }
    }
  });
  assert.equal(migrated.rules.triples.enabled, true);
  assert.equal(migrated.rules.quads.enabled, true);
  assert.equal(migrated.rules.doublePairs.enabled, false);
  assert.equal(migrated.rules.ascendingRun.enabled, true);
  assert.equal(migrated.rules.descendingRun.enabled, false);
});


test('validates saved per-draw pair snapshots against the exact pre-draw history', () => {
  const history = ['1234','5678','9012','3456'];
  const records = [
    { asOfIndex:1, baseLast:'1234', baseFingerprint:fingerprintRows(history.slice(0,1)), pairs:['05','16'], issue:'I1' },
    { asOfIndex:2, baseLast:'9999', pairs:['05','16'] },
    { asOfIndex:3, baseLast:'9012', baseFingerprint:fingerprintRows(history.slice(0,3)), pairs:['05','16'] },
    { asOfIndex:4, baseLast:'3456', pairs:['05','16'] },
    { asOfIndex:1, baseLast:'1234', baseFingerprint:fingerprintRows(history.slice(0,1)), pairs:['27'] },
    { asOfIndex:2, baseLast:'5678', baseFingerprint:fingerprintRows(history.slice(0,2)), pairs:['55'] },
    { asOfIndex:2, baseLast:'5678', pairs:['05'] }
  ];
  const result = Engine.validatePairSnapshots(history, records);
  assert.equal(result.totalCount, 7);
  assert.equal(result.acceptedCount, 2);
  assert.equal(result.rejectedCount, 5);
  assert.deepEqual(result.pairsByIndex[1], ['05','16']);
  assert.deepEqual(result.pairsByIndex[3], ['05','16']);
  assert.equal(result.rejectedByReason['base-last-mismatch'], 1);
  assert.equal(result.rejectedByReason['invalid-index'], 1);
  assert.equal(result.rejectedByReason['duplicate-index'], 1);
  assert.equal(result.rejectedByReason['invalid-pairs'], 1);
  assert.equal(result.rejectedByReason['fingerprint-missing'], 1);
});

test('rejects a saved pair snapshot when its historical prefix fingerprint changed', () => {
  const history = ['1234','5678','9012'];
  const result = Engine.validatePairSnapshots(history, [{
    asOfIndex:2, baseLast:'5678', baseFingerprint:'not-the-current-prefix', pairs:['05']
  }]);
  assert.equal(result.acceptedCount, 0);
  assert.equal(result.rejectedByReason['fingerprint-mismatch'], 1);
});


test('rejects repeated manual pairs even when their digit order is reversed', () => {
  const history = ['1234','5678'];
  const result = Engine.validatePairSnapshots(history, [{
    asOfIndex:1,
    baseLast:'1234',
    baseFingerprint:fingerprintRows(history.slice(0,1)),
    pairs:['05','50']
  }]);
  assert.equal(result.acceptedCount, 0);
  assert.equal(result.rejectedByReason['duplicate-pairs'], 1);
});


test('walk-forward backtest replays the saved per-draw rule configuration', () => {
  const base = Engine.createDefaultConfig();
  const saved = Engine.createDefaultConfig();
  Object.keys(saved.rules).forEach(id => { saved.rules[id].enabled = false; });
  const allDigits = { name:'全覆盖', digits:['0123456789','0123456789','0123456789','0123456789'] };
  const result = Engine.backtest(['0000','9999'], base, [allDigits], {
    periods:1,
    configByIndex:{1:saved}
  });
  assert.equal(result.draws[0].actual, '9999');
  assert.equal(result.draws[0].ruleRetained, true);
  assert.equal(result.draws[0].missType, 'hit');
});
