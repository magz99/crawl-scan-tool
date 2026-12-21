const { test } = require('node:test');
const assert = require('node:assert/strict');
const axeCore = require('axe-core');
const { tagsForLevel, LEVELS } = require('../levels');

const AXE_TAGS = ['wcag2a', 'wcag21a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'wcag2aaa', 'best-practice', 'cat.color', 'section508'];

test('level a runs WCAG A rules and best practices', () => {
  assert.deepEqual(tagsForLevel('a', AXE_TAGS), ['wcag2a', 'wcag21a', 'best-practice']);
});

test('level aa adds the AA rules', () => {
  assert.deepEqual(tagsForLevel('aa', AXE_TAGS), ['wcag2a', 'wcag21a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']);
});

test('level aaa adds the AAA rules', () => {
  assert.deepEqual(tagsForLevel('aaa', AXE_TAGS), [
    'wcag2a', 'wcag21a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'wcag2aaa', 'best-practice',
  ]);
});

test('picks up WCAG versions that a newer axe-core adds', () => {
  assert.deepEqual(tagsForLevel('a', ['wcag2a', 'wcag22a', 'wcag30a', 'best-practice']), [
    'wcag2a', 'wcag22a', 'wcag30a', 'best-practice',
  ]);
});

test('throws for an unknown level', () => {
  assert.throws(() => tagsForLevel('aaaa', AXE_TAGS), /level/);
});

test('works against the installed axe-core: aa runs fewer rules than everything', () => {
  const allTags = [...new Set(axeCore.getRules().flatMap((r) => r.tags))];
  const tags = tagsForLevel('aa', allTags);
  const aaRules = axeCore.getRules(tags);
  assert.ok(aaRules.length > 50);
  assert.ok(aaRules.length < axeCore.getRules().length);
  assert.ok(!aaRules.some((r) => r.ruleId === 'color-contrast-enhanced'), 'AAA contrast should not run at aa');
});

test('LEVELS lists the accepted values', () => {
  assert.deepEqual(LEVELS, ['a', 'aa', 'aaa']);
});
