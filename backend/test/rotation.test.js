import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  countWeekdayOffset,
  eachDateInRange,
  getMonthGridRange,
  isWeekday,
  pickRotationUserId,
} from '../src/rotation.js';

test('isWeekday identifies Mon-Fri as weekdays and Sat-Sun as weekends', () => {
  assert.equal(isWeekday('2026-12-14'), true); // Monday
  assert.equal(isWeekday('2026-12-18'), true); // Friday
  assert.equal(isWeekday('2026-12-19'), false); // Saturday
  assert.equal(isWeekday('2026-12-20'), false); // Sunday
});

test('pickRotationUserId wraps Mon-Fri round-robin across weeks', () => {
  const order = [10, 20, 30];
  const anchor = '2026-12-14'; // Monday
  // Week 1: Mon=10, Tue=20, Wed=30, Thu=10, Fri=20
  assert.equal(pickRotationUserId('2026-12-14', order, anchor), 10);
  assert.equal(pickRotationUserId('2026-12-15', order, anchor), 20);
  assert.equal(pickRotationUserId('2026-12-16', order, anchor), 30);
  assert.equal(pickRotationUserId('2026-12-17', order, anchor), 10);
  assert.equal(pickRotationUserId('2026-12-18', order, anchor), 20);
  // Weekend: null
  assert.equal(pickRotationUserId('2026-12-19', order, anchor), null);
  assert.equal(pickRotationUserId('2026-12-20', order, anchor), null);
  // Week 2: Mon=30, Tue=10, Wed=20
  assert.equal(pickRotationUserId('2026-12-21', order, anchor), 30);
  assert.equal(pickRotationUserId('2026-12-22', order, anchor), 10);
  assert.equal(pickRotationUserId('2026-12-23', order, anchor), 20);
});

test('pickRotationUserId steps backwards cleanly before anchor date', () => {
  const order = [10, 20, 30, 40];
  const anchor = '2026-12-14'; // Monday (offset 0 -> 10)
  // Friday Dec 11 is 1 weekday earlier -> offset -1 -> 40
  assert.equal(countWeekdayOffset(anchor, '2026-12-11'), -1);
  assert.equal(pickRotationUserId('2026-12-11', order, anchor), 40);
  // Monday Dec 7 is 5 weekdays earlier -> offset -5 -> 40? Wait: -5 mod 4 = 3 -> 40
  assert.equal(countWeekdayOffset(anchor, '2026-12-07'), -5);
  assert.equal(pickRotationUserId('2026-12-07', order, anchor), 40);
  // Thu Dec 10 is offset -2 -> 30
  assert.equal(pickRotationUserId('2026-12-10', order, anchor), 30);
});

test('pickRotationUserId returns null when memberOrder is empty', () => {
  assert.equal(pickRotationUserId('2026-12-14', [], '2026-12-14'), null);
});

test('getMonthGridRange aligns Mon-Fri weeks for normal and weekend-start months', () => {
  const dec = getMonthGridRange('2026-12');
  assert.deepEqual(dec, {
    monthStart: '2026-12-01',
    monthEnd: '2026-12-31',
    gridStart: '2026-11-30',
    gridEnd: '2027-01-01',
  });

  const aug = getMonthGridRange('2026-08'); // Aug 1 2026 is Saturday, Aug 31 is Monday
  assert.deepEqual(aug, {
    monthStart: '2026-08-01',
    monthEnd: '2026-08-31',
    gridStart: '2026-08-03',
    gridEnd: '2026-09-04',
  });
});

test('addDays and eachDateInRange iterate calendar days accurately', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.deepEqual(eachDateInRange('2026-12-30', '2027-01-01'), [
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
  ]);
});
