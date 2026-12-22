export const categories = [
  'Food',
  'Transport',
  'Shopping',
  'Bills',
  'Study',
  'Health',
  'Entertainment',
  'Other',
];
export function validDate(s) {
  return (
    typeof s === 'string' &&
    validMonth(s.slice(0, 7)) &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    !isNaN(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function expense(v) {
  if (!v || typeof v.description !== 'string' || !v.description.trim() || v.description.length > 160)
    throw Error('Enter a description (1–160 characters).');
  const n = amountInRupees(v.amount);
  if (!categories.includes(v.category) || !validDate(v.date))
    throw Error('Choose a valid category and date.');
  return {
    description: v.description.trim(),
    amount: n,
    category: v.category,
    date: v.date,
  };
}
export const money = (n) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);
export function summarize(rows) {
  const total = rows.reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0) / 100;
  const groups = Object.fromEntries(
    categories.map((c) => [
      c,
      rows.filter((r) => r.category === c).reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0) / 100,
    ]),
  );
  return {
    total,
    count: rows.length,
    groups,
    largest: rows.reduce((a, b) => (!a || Number(b.amount) > Number(a.amount) ? b : a), null),
  };
}
const expenseCount = n => n + (n === 1 ? ' expense' : ' expenses');

export function answer(rows, plan) {
  if (!['total', 'largest', 'breakdown', 'compare'].includes(plan.operation))
    throw Error('Please ask for a total, largest expense, category breakdown or a period comparison.');
  if (
    !validDate(plan.start) ||
    !validDate(plan.end) ||
    plan.start > plan.end ||
    !['All', ...categories].includes(plan.category)
  )
    throw Error('Please specify a valid category and date range.');
  const select = (a, b) =>
    rows.filter(
      (r) => r.date >= a && r.date <= b && (plan.category === 'All' || r.category === plan.category),
    );
  const s = summarize(select(plan.start, plan.end));
  const scope = `${plan.category === 'All' ? 'All categories' : plan.category} · ${plan.start} to ${plan.end}`;
  if (plan.operation === 'compare') {
    if (!validDate(plan.compareStart) || !validDate(plan.compareEnd) || plan.compareStart > plan.compareEnd)
      throw Error('Please specify both comparison periods.');
    const before = summarize(select(plan.compareStart, plan.compareEnd));
    return `${scope}\nRecorded spending: ${money(s.total)} (${expenseCount(s.count)}).\nCompared with ${money(before.total)} (${expenseCount(before.count)}) from ${plan.compareStart} to ${plan.compareEnd}.\nDifference: ${money(s.total - before.total)}. This compares recorded spending; missing entries are not included.`;
  }
  if (!s.count)
    return `No saved expenses match ${scope}. This does not mean you spent nothing; only recorded expenses are available.`;
  if (plan.operation === 'largest')
    return `${scope}\nLargest recorded expense: ${s.largest.description}, ${money(s.largest.amount)}, on ${s.largest.date}.`;
  if (plan.operation === 'breakdown')
    return `${scope}\n${Object.entries(s.groups)
      .filter(([, n]) => n)
      .map(([c, n]) => `${c}: ${money(n)}`)
      .join('\n')}\nTotal: ${money(s.total)} across ${expenseCount(s.count)}.`;
  return `${scope}\nYou recorded ${money(s.total)} across ${expenseCount(s.count)}.`;
}
export function parseReceipt(raw) {
  const lines = raw
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  // "Total (incl. tax)" is still a final total, so drop that wording before filtering.
  const clean = (s) =>
    s.replace(/\([^)]*\bincl[^)]*\)/gi, '').replace(/\bincl(?:usive|uding|\.)?\s*(?:of\s*)?(?:all\s*)?tax(?:es)?\b/gi, '');
  const nums = (s) =>
    [...s.matchAll(/(?:₹|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?![.\d,])\b/g)].map((m) =>
      Number(m[1].replaceAll(',', '')),
    );
  const onlyAmount = /^(?:₹|Rs\.?|INR)?\s*\d[\d,]*(?:\.\d{1,2})?\s*(?:\/-)?$/i;
  const found = lines.flatMap((line, i) => {
    const s = clean(line);
    if (!/\b(total|amount due|net payable|grand total)\b/i.test(s)) return [];
    if (/subtotal|sub total|items|qty|quantity|savings|discount|tax/i.test(s)) return [];
    const same = nums(s);
    // Some receipts print the figure on the line below the word TOTAL.
    return same.length ? same : onlyAmount.test(lines[i + 1] || '') ? nums(lines[i + 1]) : [];
  });
  const amount = found.at(-1) || '';
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const numeric = raw.match(/\b(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})\b/);
  const named = raw.match(
    /\b(\d{1,2})[ -](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?[ -](\d{4}|\d{2})\b/i,
  );
  const iso = (d, m, y) =>
    `${y.length === 2 ? '20' + y : y}-${String(m).padStart(2, '0')}-${d.padStart(2, '0')}`;
  let date = numeric
    ? iso(numeric[1], numeric[3], numeric[4])
    : named
      ? iso(named[1], months.indexOf(named[2].toLowerCase()) + 1, named[3])
      : '';
  if (!validDate(date)) date = '';
  return {
    description: (lines.find((s) => /[a-z]{3}/i.test(s)) || '').slice(0, 160),
    amount,
    date,
    category: 'Other',
  };
}

export function validMonth(month) {
  return typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && !month.startsWith('0000');
}

export function monthRange(month, offset = 0) {
  if (!validMonth(month)) throw Error('Choose a valid month.');
  const first = new Date(month + '-01T00:00:00Z');
  first.setUTCMonth(first.getUTCMonth() + offset);
  const start = first.toISOString().slice(0, 10);
  first.setUTCMonth(first.getUTCMonth() + 1, 0);
  return { start, end: first.toISOString().slice(0, 10) };
}

export function amountInRupees(value) {
  if (
    !['number', 'string'].includes(typeof value) ||
    !/^\d+(?:\.\d{1,2})?$/.test(String(value)) ||
    Number(value) <= 0 ||
    Number(value) > 10000000
  )
    throw Error('Enter an amount from ₹0.01 to ₹1,00,00,000 with up to two decimal places.');
  return Math.round(Number(value) * 100) / 100;
}

export function budgetStatus(total, limit) {
  if (!limit) return { remaining: null, percent: 0, notice: '' };
  const spent = Math.round(total * 100),
    cap = Math.round(limit * 100);
  const remaining = (cap - spent) / 100;
  const percent =
    spent < cap ? Math.min(99, Math.round((spent * 100) / cap)) : Math.round((spent * 100) / cap);
  const notice =
    spent > cap
      ? 'Over budget by ' + money(-remaining)
      : spent === cap
        ? 'You’ve reached your budget'
        : spent * 5 >= cap * 4
          ? 'You’ve used at least 80% of your budget'
          : '';
  return { remaining, percent, notice };
}

const indiaToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

// Day and week ranges count from today. Weeks run Monday to Sunday.
function dayRange(period, today) {
  const day = new Date(today + 'T00:00:00Z');
  const shift = (n) => new Date(day.getTime() + n * 86400000).toISOString().slice(0, 10);
  if (period === 'today') return { start: today, end: today };
  if (period === 'yesterday') return { start: shift(-1), end: shift(-1) };
  const monday = -((day.getUTCDay() + 6) % 7) - (period === 'last week' ? 7 : 0);
  return { start: shift(monday), end: shift(monday + 6) };
}

// Only accept requests we can interpret completely. Never guess the period or category.
export function localAnswer(rows, question, month, limit, today = indiaToday()) {
  const q = question
    .toLowerCase()
    .trim()
    .replace(/[?.!]+$/, '')
    .replace(/\s+/g, ' ');
  const category = categories.find((c) => new RegExp('\\b' + c + '\\b', 'i').test(q)) || 'All';
  const normalized = category === 'All' ? q : q.replace(category.toLowerCase(), 'CATEGORY');
  const period = monthRange(month);
  const compare = monthRange(month, -1);
  let operation;
  if (
    /^(how much (?:did i spend|have i spent)|total(?: spend(?:ing)?| expenses?)?|CATEGORY (?:spending|expenses?))(?: on CATEGORY)?(?: (?:today|yesterday|(?:this|last) (?:week|month)))?$/.test(
      normalized,
    )
  )
    operation = 'total';
  if (
    /^(?:show (?:me )?(?:a )?)?(?:category breakdown|spending by category)(?: (?:today|yesterday|(?:this|last) (?:week|month)))?$/.test(q)
  )
    operation = 'breakdown';
  if (
    /^(?:what (?:was|is) my |my )?(?:biggest|largest|highest) (?:CATEGORY )?expense(?: (?:today|yesterday|(?:this|last) (?:week|month)))?$/.test(
      normalized,
    )
  )
    operation = 'largest';
  if (
    /^compare (?:my )?(?:CATEGORY )?(?:spending )?this month (?:with |to |vs )?last month$/.test(normalized)
  )
    operation = 'compare';
  if (/^(?:how much (?:do i have left|is left)(?: to spend)?|remaining budget)(?: this month)?$/.test(q)) {
    const spent = summarize(rows.filter((r) => r.date.startsWith(month))).total;
    const { remaining } = budgetStatus(spent, limit);
    if (!limit) return 'Set a budget for ' + month + ' in Budgets first.';
    return (
      month +
      ' · ' +
      money(spent) +
      ' spent of ' +
      money(limit) +
      '. ' +
      money(Math.abs(remaining)) +
      (remaining < 0 ? ' over budget.' : ' remaining.')
    );
  }
  if (!operation)
    return 'Try a suggested question, or ask “How much did I spend on food last month?” You can replace food with any one category.';
  const short = q.match(/(today|yesterday|(?:this|last) week)$/)?.[1];
  const range =
    operation === 'compare'
      ? period
      : short
        ? dayRange(short, today)
        : q.endsWith('last month')
          ? compare
          : period;
  return answer(rows, {
    operation,
    category,
    ...range,
    compareStart: compare.start,
    compareEnd: compare.end,
  });
}

export function csv(list) {
  const safe = (v) =>
    '"' +
    String(v)
      .replaceAll('"', '""')
      .replace(/^\s*[=+@-]/, "'$&") +
    '"';
  return [
    ['Description', 'Amount', 'Category', 'Date'],
    ...list.map((r) => [r.description, Number(r.amount).toFixed(2), r.category, r.date]),
  ]
    .map((row) => row.map(safe).join(','))
    .join('\r\n');
}
