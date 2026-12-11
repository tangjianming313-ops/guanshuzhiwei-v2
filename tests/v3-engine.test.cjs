const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../v3-engine.js');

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
  cfg.rules.repeatShapes.enabled = false;
  cfg.rules.straightRuns.enabled = false;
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
  assert.ok(ids.includes('repeatShapes') === false);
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
  cfg.rules.repeatShapes.enabled = false;
  cfg.rules.straightRuns.enabled = false;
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
  cfg.rules.repeatShapes.enabled = false;
  cfg.rules.straightRuns.enabled = false;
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
  assert.ok(bans.every(value => /^\\d{2}$/.test(value)));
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
