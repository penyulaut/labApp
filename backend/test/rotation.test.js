import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  countWeekdayOffset,
  eachDateInRange,
  expandHolidayDates,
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
  assert.equal(pickRotationUserId('2026-12-14', order, anchor), 10);
  assert.equal(pickRotationUserId('2026-12-15', order, anchor), 20);
  assert.equal(pickRotationUserId('2026-12-16', order, anchor), 30);
  assert.equal(pickRotationUserId('2026-12-17', order, anchor), 10);
  assert.equal(pickRotationUserId('2026-12-18', order, anchor), 20);
  assert.equal(pickRotationUserId('2026-12-19', order, anchor), null);
  assert.equal(pickRotationUserId('2026-12-20', order, anchor), null);
  assert.equal(pickRotationUserId('2026-12-21', order, anchor), 30);
  assert.equal(pickRotationUserId('2026-12-22', order, anchor), 10);
  assert.equal(pickRotationUserId('2026-12-23', order, anchor), 20);
});

test('pickRotationUserId pauses on holiday dates and resumes smoothly afterward', () => {
  const order = [10, 20, 30];
  const anchor = '2026-12-14'; // Mon=10
  const holidays = expandHolidayDates([
    { start_date: '2026-12-15', end_date: '2026-12-16' }, // Tue & Wed holiday
  ]);
  assert.equal(pickRotationUserId('2026-12-14', order, anchor, holidays), 10);
  assert.equal(pickRotationUserId('2026-12-15', order, anchor, holidays), null);
  assert.equal(pickRotationUserId('2026-12-16', order, anchor, holidays), null);
  // Thu Dec 17 is next active weekday -> gets #2 (20), Fri Dec 18 -> #3 (30)
  assert.equal(pickRotationUserId('2026-12-17', order, anchor, holidays), 20);
  assert.equal(pickRotationUserId('2026-12-18', order, anchor, holidays), 30);
  assert.equal(pickRotationUserId('2026-12-21', order, anchor, holidays), 10);
});

test('pickRotationUserId steps backwards cleanly before anchor date', () => {
  const order = [10, 20, 30, 40];
  const anchor = '2026-12-14';
  assert.equal(countWeekdayOffset(anchor, '2026-12-11'), -1);
  assert.equal(pickRotationUserId('2026-12-11', order, anchor), 40);
  assert.equal(countWeekdayOffset(anchor, '2026-12-07'), -5);
  assert.equal(pickRotationUserId('2026-12-07', order, anchor), 40);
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

  const aug = getMonthGridRange('2026-08');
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
