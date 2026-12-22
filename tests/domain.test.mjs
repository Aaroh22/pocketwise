import test from 'node:test';
import assert from 'node:assert/strict';
import { expense, validDate, summarize, answer, parseReceipt } from '../lib/domain.js';
const rows = [
  {
    description: 'Lunch',
    amount: 0.1,
    category: 'Food',
    date: '2026-11-01',
  },
  {
    description: 'Tea',
    amount: 0.2,
    category: 'Food',
    date: '2026-11-02',
  },
  {
    description: 'Bus',
    amount: 80,
    category: 'Transport',
    date: '2026-10-01',
  },
];
test('money sums in paise', () => assert.equal(summarize(rows.slice(0, 2)).total, 0.3));
test('invalid dates rejected', () => {
  assert.equal(validDate('2026-02-30'), false);
  assert.equal(validDate('2024-02-29'), true);
});
test('invalid input cannot be stored', () => {
  for (const amount of [-1, 0, NaN, Infinity, 1.001, 10000001])
    assert.throws(() =>
      expense({
        description: 'x',
        amount,
        category: 'Food',
        date: '2026-11-01',
      }),
    );
  assert.throws(() =>
    expense({
      description: '',
      amount: 10,
      category: 'Food',
      date: '2026-11-01',
    }),
  );
});
test('date and category filters constrain totals', () => {
  const r = answer(rows, {
    operation: 'total',
    category: 'Food',
    start: '2026-11-01',
    end: '2026-11-30',
  });
  assert.match(r, /0.30/);
  assert.match(r, /2 expenses/);
  assert.doesNotMatch(r, /80/);
});
test('untrusted model output is validated', () => {
  assert.throws(() =>
    answer(rows, {
      operation: 'sql',
    }),
  );
  assert.throws(() =>
    answer(rows, {
      operation: 'total',
      category: 'All',
      start: '2026-12-01',
      end: '2026-01-01',
    }),
  );
});
test('missing data explicit', () =>
  assert.match(
    answer(rows, {
      operation: 'total',
      category: 'Study',
      start: '2026-11-01',
      end: '2026-11-30',
    }),
    /No saved expenses/,
  ));
test('OCR ignores subtotal and extracts final total', () =>
  assert.deepEqual(
    parseReceipt('COLLEGE STORE\n05/11/2026\nSubtotal 200.00\nTax 10.00\nGrand Total INR 210.00'),
    {
      description: 'COLLEGE STORE',
      date: '2026-11-05',
      amount: 210,
      category: 'Other',
    },
  ));
test('comparison uses both ranges', () =>
  assert.match(
    answer(rows, {
      operation: 'compare',
      category: 'All',
      start: '2026-11-01',
      end: '2026-11-30',
      compareStart: '2026-10-01',
      compareEnd: '2026-10-31',
    }),
    /80.00/,
  ));

import { monthRange, validMonth, budgetStatus, localAnswer, csv, amountInRupees } from '../lib/domain.js';

test('months roll across years and include leap days', () => {
  assert.deepEqual(monthRange('2024-03', -1), { start: '2024-02-01', end: '2024-02-29' });
  assert.deepEqual(monthRange('2027-01', -1), { start: '2026-12-01', end: '2026-12-31' });
  for (const m of ['0000-01', '2026-13', '2026-1', '2026-00', '2026-12"', '2026-12-01'])
    assert.equal(validMonth(m), false);
});

test('budget status distinguishes near, exact and over limit to one paisa', () => {
  assert.equal(budgetStatus(79.99, 100).notice, '');
  assert.match(budgetStatus(80, 100).notice, /80%/);
  assert.equal(budgetStatus(99.99, 100).percent, 99);
  assert.match(budgetStatus(100, 100).notice, /reached/);
  assert.match(budgetStatus(100.01, 100).notice, /Over budget by ₹0.01/);
  assert.equal(budgetStatus(0, 0).remaining, null);
});

test('reject invalid amounts in both budgets and expenses', () => {
  for (const value of [1e-9, 0.001, 1.001, '1e2', true, [], null, 10000001]) {
    assert.throws(() => amountInRupees(value));
    assert.throws(() => expense({ ...rows[0], amount: value }));
  }
  assert.equal(amountInRupees('0.01'), 0.01);
  assert.equal(amountInRupees('10000000'), 10000000);
});

test('offline questions use the selected month and current ledger', () => {
  const ask = (q) => localAnswer(rows, q, '2026-11', 100);
  assert.match(ask('How much did I spend this month?'), /₹0.30/);
  assert.match(ask('Show a category breakdown this month'), /Food: ₹0.30/);
  assert.match(ask('What was my biggest expense this month?'), /Tea, ₹0.20/);
  assert.match(ask('How much did I spend on transport last month?'), /₹80.00/);
  assert.match(ask('Compare this month with last month'), /Difference: -₹79.70/);
  assert.match(ask('How much do I have left?'), /₹99.70 remaining/);
  assert.match(ask('How much did I spend on food and transport?'), /Try a suggested question/);
});

test('CSV escapes quotes and formula-like descriptions', () => {
  const text = csv([{ ...rows[0], description: '=SUM(1,2)"' }]);
  assert.equal(text.split('\r\n')[1], `"'=SUM(1,2)""","0.10","Food","2026-11-01"`);
});

test('receipt accepts integer totals, ignores item counts and rejects impossible dates', () => {
  const r = parseReceipt('CAMPUS CAFE\n5/1/2026\nSubtotal 1,000\nGrand Total INR 1,130\nTotal items 2');
  assert.equal(r.date, '2026-01-05');
  assert.equal(r.amount, 1130);
  assert.equal(parseReceipt('Cafe\n31/02/2026\nTotal 100').date, '');
});

test('offline questions understand days, weeks and category expenses', () => {
  // 2 November 2026 is a Monday.
  const ask = (q) => localAnswer(rows, q, '2026-11', 100, '2026-11-02');
  assert.match(ask('How much did I spend today?'), /2026-11-02 to 2026-11-02[\s\S]*₹0.20/);
  assert.match(ask('How much did I spend on food yesterday?'), /₹0.10/);
  assert.match(ask('How much did I spend on food this week?'), /2026-11-02 to 2026-11-08/);
  assert.match(ask('How much did I spend on food last week?'), /2026-10-26 to 2026-11-01[\s\S]*₹0.10/);
  assert.match(ask('Food expenses this month'), /₹0.30/);
});

test('receipt reads more date and total layouts', () => {
  for (const d of ['05.11.2026', '05/11/26', '05 Nov 2026', '5-November-2026'])
    assert.equal(parseReceipt(`Cafe\n${d}\nTotal 130`).date, '2026-11-05', d);
  for (const total of ['TOTAL\n130.00', 'TOTAL (incl. tax) 130.00', 'Total incl. of all taxes Rs. 130/-'])
    assert.equal(parseReceipt(`Cafe\n${total}`).amount, 130, total);
});
