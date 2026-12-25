import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeLink, deadlineLabel, dueLabel, employmentLabel, referenceLabel } from '../dist/labels.mjs';

test('links must be https and carry no credentials', () => {
  assert.equal(safeLink('https://example.org/a'), 'https://example.org/a');
  for (const bad of ['http://example.org/', 'javascript:alert(1)', 'https://user:pw@example.org/', '', null]) assert.equal(safeLink(bad), '');
});

test('the margin says when a post closes and flags the near ones', () => {
  assert.deepEqual(deadlineLabel('2026-12-24', '2026-12-24'), { text: '今日截止', near: true, past: false });
  assert.deepEqual(deadlineLabel('2026-12-25', '2026-12-24'), { text: '聽日截止', near: true, past: false });
  assert.deepEqual(deadlineLabel('2026-12-27', '2026-12-24'), { text: '12月27日截止', near: true, past: false });
  assert.deepEqual(deadlineLabel('2027-01-08', '2026-12-24'), { text: '1月8日截止', near: false, past: false });
  assert.equal(deadlineLabel('2026-12-20', '2026-12-24').past, true);
});

test('only a closing date is printed as a deadline', () => {
  const today = '2026-12-24';
  assert.deepEqual(dueLabel({ deadline_type: 'closing', deadline: '2026-12-26' }, today), { text: '12月26日截止', near: true, kind: 'closing' });
  assert.deepEqual(dueLabel({ deadline_type: 'closing', deadline: '2027-02-01' }, today), { text: '2月1日截止', near: false, kind: 'closing' });
  // The day a panel starts reading is not a deadline, however near it is.
  assert.deepEqual(dueLabel({ deadline_type: 'review', deadline: '2026-12-25' }, today), { text: '12月25日起審閱', near: false, kind: 'open' });
  assert.deepEqual(dueLabel({ deadline_type: 'review', deadline: null }, today), { text: '持續審閱', near: false, kind: 'open' });
  assert.deepEqual(dueLabel({ deadline_type: 'until-filled', deadline: null }, today), { text: '招滿即止', near: false, kind: 'open' });
  for (const job of [{ deadline_type: 'unknown', deadline: null }, { deadline_type: 'closing', deadline: null }, { deadline_type: 'closing', deadline: 'soon' }, {}, null]) {
    assert.deepEqual(dueLabel(job, today), { text: '未列截止日', near: false, kind: 'none' });
  }
});

test('employment types read in Chinese and an unknown type prints nothing', () => {
  assert.deepEqual(['part-time', 'hourly', 'mixed', 'full-time', 'unknown', undefined].map(employmentLabel), ['兼職', '時薪', '全職或兼職', '全職', '', '']);
});

test('a reference is printed only when it is the institution\'s own number', () => {
  assert.equal(referenceLabel({ title: 'Part-time Lecturer', reference: '2026/27-PT-116-JDB' }), '2026/27-PT-116-JDB');
  assert.equal(referenceLabel({ title: 'Lecturer', reference: 'uad-r41026' }), 'uad-r41026');
  // A web address slug, a reference the title already shows, or an overlong one adds nothing.
  assert.equal(referenceLabel({ title: 'CPD Coordinator', reference: 'cpd-coordinator' }), '');
  assert.equal(referenceLabel({ title: 'Lecturer (Ref 26002LT)', reference: '26002LT' }), '');
  assert.equal(referenceLabel({ title: 'Instructor', reference: 'x'.repeat(31) }), '');
  assert.equal(referenceLabel({ title: 'Instructor', reference: '' }), '');
  assert.equal(referenceLabel({ title: 'Instructor' }), '');
});
