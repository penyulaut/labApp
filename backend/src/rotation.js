const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const MS_PER_DAY = 86400000;

export function toUtcDateString(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseUtcDate(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_RE.test(dateStr)) {
    throw new Error(`Invalid calendar date: ${String(dateStr)}`);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (toUtcDateString(dt) !== dateStr) {
    throw new Error(`Non-existent calendar date: ${dateStr}`);
  }
  return dt;
}

export function getWeekdayNumber(dateStr) {
  return parseUtcDate(dateStr).getUTCDay();
}

export function isWeekday(dateStr) {
  const dow = getWeekdayNumber(dateStr);
  return dow >= 1 && dow <= 5;
}

export function addDays(dateStr, days) {
  const dt = parseUtcDate(dateStr);
  return toUtcDateString(new Date(dt.getTime() + days * MS_PER_DAY));
}

export function eachDateInRange(startDateStr, endDateStr) {
  const startDt = parseUtcDate(startDateStr);
  const endDt = parseUtcDate(endDateStr);
  if (endDt.getTime() < startDt.getTime()) {
    return [];
  }
  const result = [];
  for (let ms = startDt.getTime(); ms <= endDt.getTime(); ms += MS_PER_DAY) {
    result.push(toUtcDateString(new Date(ms)));
  }
  return result;
}

export function expandHolidayDates(holidays = []) {
  const set = new Set();
  for (const item of holidays) {
    const startStr = item?.start_date || item?.startDate;
    const endStr = item?.end_date || item?.endDate || startStr;
    if (!startStr || !endStr) continue;
    for (const dateStr of eachDateInRange(startStr, endStr)) {
      set.add(dateStr);
    }
  }
  return set;
}

function countWeekdaysHalfOpen(startStr, endStr, holidaySet = null) {
  const startDt = parseUtcDate(startStr);
  const endDt = parseUtcDate(endStr);
  const totalDays = Math.round((endDt.getTime() - startDt.getTime()) / MS_PER_DAY);
  const fullWeeks = Math.floor(totalDays / 7);
  let weekdays = fullWeeks * 5;
  const remainder = totalDays % 7;
  const startDow = startDt.getUTCDay();
  for (let i = 0; i < remainder; i += 1) {
    const dow = (startDow + i) % 7;
    if (dow >= 1 && dow <= 5) {
      weekdays += 1;
    }
  }
  if (holidaySet && holidaySet.size > 0) {
    for (const holidayDate of holidaySet) {
      if (holidayDate >= startStr && holidayDate < endStr && isWeekday(holidayDate)) {
        weekdays -= 1;
      }
    }
  }
  return weekdays;
}

export function countWeekdayOffset(startDateStr, targetDateStr, holidaySet = null) {
  const startDt = parseUtcDate(startDateStr);
  const targetDt = parseUtcDate(targetDateStr);
  if (targetDt.getTime() === startDt.getTime()) return 0;
  if (targetDt.getTime() > startDt.getTime()) {
    return countWeekdaysHalfOpen(startDateStr, targetDateStr, holidaySet);
  }
  return -countWeekdaysHalfOpen(targetDateStr, startDateStr, holidaySet);
}

export function pickRotationUserId(dateStr, memberOrder, startDateStr, holidaySet = null) {
  if (
    !isWeekday(dateStr) ||
    (holidaySet && holidaySet.has(dateStr)) ||
    !Array.isArray(memberOrder) ||
    memberOrder.length === 0
  ) {
    return null;
  }
  const offset = countWeekdayOffset(startDateStr, dateStr, holidaySet);
  const len = memberOrder.length;
  const index = ((offset % len) + len) % len;
  return Number(memberOrder[index]);
}

export function getMonthGridRange(yearMonth) {
  if (typeof yearMonth !== 'string' || !MONTH_RE.test(yearMonth)) {
    throw new Error(`Invalid month format (expected YYYY-MM): ${String(yearMonth)}`);
  }
  const [year, month] = yearMonth.split('-').map(Number);
  if (month < 1 || month > 12) {
    throw new Error(`Invalid month number: ${yearMonth}`);
  }
  const monthStart = `${yearMonth}-01`;
  const monthEndDt = new Date(Date.UTC(year, month, 0));
  const monthEnd = toUtcDateString(monthEndDt);

  const startDow = parseUtcDate(monthStart).getUTCDay();
  let gridStart;
  if (startDow === 0) {
    gridStart = addDays(monthStart, 1);
  } else if (startDow === 6) {
    gridStart = addDays(monthStart, 2);
  } else {
    gridStart = addDays(monthStart, -(startDow - 1));
  }

  const endDow = monthEndDt.getUTCDay();
  let gridEnd;
  if (endDow === 0) {
    gridEnd = addDays(monthEnd, -2);
  } else if (endDow === 6) {
    gridEnd = addDays(monthEnd, -1);
  } else {
    gridEnd = addDays(monthEnd, 5 - endDow);
  }

  return { monthStart, monthEnd, gridStart, gridEnd };
}
