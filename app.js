import {
  categories,
  money,
  summarize,
  expense,
  parseReceipt,
  validMonth,
  monthRange,
  amountInRupees,
  budgetStatus,
  localAnswer,
  csv,
} from './lib/domain.js';
const $ = (s) => document.querySelector(s),
  esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c],
    );
// Demo IDs also work on an HTTP development preview. Cloud IDs come from Postgres.
const newId = () =>
  crypto.randomUUID?.() ||
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16),
  );
const date = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
  }).format(new Date());
const bundle = window.pocketwiseBundle;
const monthName = (m) =>
  new Date(m + '-01T00:00:00Z').toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
const colors = ['#305e4d', '#a4bc73', '#dfc695', '#9dbcb9', '#8b9a78', '#d5947c', '#b2a1c1', '#d1d8cc'];
const icons = {
  Overview:
    '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  Expenses: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/>',
  Budgets: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  'Scan receipt': '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 8h10M7 12h10M7 16h6"/>',
  'AI assistant': '<path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>',
  Settings:
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10l2 2M5 19l2-2M17 7l2-2"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[n] || icons.Expenses}</svg>`;
let config = {},
  session = null,
  demo = false,
  rows = [],
  budgets = [],
  page = 'Overview',
  month = date().slice(0, 7),
  query = '',
  filter = 'All',
  busy = false,
  messages = [],
  ocrDraft = null,
  receiptUrl = '',
  ocrText = '',
  progress = '',
  scanBusy = false;
function toast(s) {
  $('#toast').textContent = s;
  $('#toast').style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($('#toast').style.display = 'none'), 2600);
}
let temporary = false;
function persist() {
  if (!demo) return;
  try {
    localStorage.setItem('pocketwise-demo', JSON.stringify({ rows, budgets, month }));
  } catch {
    temporary = true;
  }
}
function clearScan() {
  if (receiptUrl) URL.revokeObjectURL(receiptUrl);
  receiptUrl = ocrText = progress = '';
  ocrDraft = null;
}
function resetView() {
  clearScan();
  messages = [];
  page = 'Overview';
  month = date().slice(0, 7);
  query = '';
  filter = 'All';
  rows = [];
  budgets = [];
  $('#modal').close();
}
async function openDemo() {
  resetView();
  demo = true;
  session = null;
  await load();
  render();
}
async function token() {
  if (session?.expires_at < Date.now() / 1000 + 60) {
    const r = await fetch(`${config.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: config.supabaseKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        refresh_token: session.refresh_token,
      }),
    });
    const v = await r.json();
    if (!r.ok) {
      resetView();
      session = null;
      sessionStorage.removeItem('pw-session');
      render();
      throw Error('Session expired. Sign in again.');
    }
    session = v;
    sessionStorage.setItem('pw-session', JSON.stringify(v));
  }
  return session?.access_token;
}
async function api(path, method = 'GET', data) {
  const r = await fetch(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${await token()}`,
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  const v = await r.json();
  if (!r.ok) throw Error(v.error || 'Request failed');
  return v;
}
async function load() {
  if (demo) {
    try {
      const data = JSON.parse(localStorage.getItem('pocketwise-demo') || 'null');
      if (data) {
        rows = data.rows.map((r) => ({
          ...expense(r),
          id: r.id,
        }));
        budgets = (data.budgets || [])
          .filter((b) => validMonth(b.month))
          .map((b) => ({ month: b.month, amount: amountInRupees(b.amount) }));
        if (validMonth(data.month)) month = data.month;
        return;
      }
    } catch {
      toast('Demo data could not be loaded. Starting a new demo.');
    }
    seed();
  } else {
    const data = await api('/api/data');
    rows = data.rows;
    budgets = data.budgets;
  }
}
function seed() {
  rows = [];
  const names = [
    ['Canteen lunch', 'Food', 85],
    ['Auto to college', 'Transport', 60],
    ['Monthly recharge', 'Bills', 299],
    ['Lab manual printout', 'Study', 120],
    ['Weekend dinner', 'Food', 340],
    ['Coffee with friends', 'Food', 140],
    ['Movie night', 'Entertainment', 250],
    ['Stationery', 'Study', 95],
    ['Groceries', 'Shopping', 480],
    ['Bus pass', 'Transport', 220],
  ];
  names.forEach((r, i) =>
    rows.push({
      id: newId(),
      description: r[0],
      category: r[1],
      amount: r[2],
      date: `${month}-${String(Math.min(i * 2 + 1, Number(date().slice(-2)))).padStart(2, '0')}`,
    }),
  );
  const previous = monthRange(month, -1).start.slice(0, 7);
  names.forEach(([description, category, amount], i) =>
    rows.push({
      id: newId(),
      description,
      category,
      amount: amount + 10 * ((i % 3) + 1),
      date: previous + '-' + String(2 * i + 2).padStart(2, '0'),
    }),
  );
  budgets = [
    { month: previous, amount: 5500 },
    {
      month,
      amount: 6000,
    },
  ];
  persist();
}
function current() {
  return rows.filter((r) => r.date.startsWith(month));
}
function budget() {
  return Number(budgets.find((b) => b.month === month)?.amount) || 0;
}
function table(list, filtered = false) {
  return list.length
    ? `<div class="table-wrap"><table><thead><tr><th>EXPENSE</th><th>CATEGORY</th><th>DATE</th><th class="amount">AMOUNT</th><th></th></tr></thead><tbody>${list.map((r) => `<tr><td>${esc(r.description)}</td><td><span class="tag">${esc(r.category)}</span></td><td>${esc(r.date)}</td><td class="amount">${money(r.amount)}</td><td class="row-actions"><button data-edit="${esc(r.id)}" aria-label="Edit ${esc(r.description)}">Edit</button><button data-delete="${esc(r.id)}" aria-label="Delete ${esc(r.description)}">Delete</button></td></tr>`).join('')}</tbody></table></div>`
    : filtered
      ? '<div class="empty">No expenses match these filters. Try a different search or category.</div>'
      : `<div class="empty">No expenses here yet.<br>Add your first expense or scan a receipt to get started.</div>`;
}
function chart() {
  const days = Number(monthRange(month).end.slice(-2));
  const vals = Array(days).fill(0);
  for (const r of current()) vals[Number(r.date.slice(-2)) - 1] += Math.round(Number(r.amount) * 100);
  const max = Math.max(...vals, 10000);
  const x = (i) => 55 + (i * 490) / (days - 1);
  const points = vals.map((v, i) => `${x(i)},${182 - (v / max) * 156}`).join(' ');
  return `<svg class="chart" viewBox="0 0 565 220" role="img" aria-label="Daily spending for ${month}">
  ${[0, 1, 2, 3].map((i) => `<path d="M55 ${26 + i * 52}H545" stroke="#e9ede3"/><text x="44" text-anchor="end" y="${30 + i * 52}">${Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format((max * (1 - i / 3)) / 100)}</text>`).join('')}
  <polygon points="55,182 ${points} 545,182" fill="#eaf1dd"/><polyline points="${points}" fill="none" stroke="#52794c" stroke-linejoin="round" stroke-width="2.5"/>
  ${vals.map((v, i) => (v ? `<circle cx="${x(i)}" cy="${182 - (v / max) * 156}" r="4" fill="#52794c" stroke="white"><title>Day ${i + 1} · ${money(v / 100)}</title></circle>` : '')).join('')}
  ${[1, 8, 15, 22, days].map((d) => `<text x="${x(d - 1)}" y="210" text-anchor="middle">${d}</text>`).join('')}</svg>`;
}
function overview() {
  const s = summarize(current()),
    b = budget();
  const { percent, remaining, notice } = budgetStatus(s.total, b);
  const days = Number((month === date().slice(0, 7) ? date() : monthRange(month).end).slice(-2));
  const groups = Object.entries(s.groups)
    .filter(([, n]) => n)
    .sort((a, b) => b[1] - a[1]);
  let angle = 0;
  const stops = groups
    .map(([c, n]) => {
      const old = angle;
      angle += (n / s.total) * 100;
      return `${colors[categories.indexOf(c)]} ${old}% ${angle}%`;
    })
    .join(',');
  return `<section class="hero">
    <div class="balance"><div class="eyebrow">TOTAL SPENT · ${monthName(month).toUpperCase()}</div>
      <strong>${money(s.total)}</strong>
      <div class="progress"><span style="width:${Math.min(percent, 100)}%"></span></div>
      <p>${notice || (b ? percent + '% of budget used' : 'No budget set')} · ${s.count} ${s.count === 1 ? 'expense' : 'expenses'}</p>
    </div>
    <div class="stats">${[
      ['Monthly budget', b ? money(b) : 'Not set'],
      [remaining < 0 ? 'Over budget' : 'Left to spend', b ? money(Math.abs(remaining)) : '—'],
      ['Daily average', money(s.total / days)],
    ]
      .map(([label, value]) => `<div><p>${label}</p><strong>${value}</strong></div>`)
      .join('')}</div>
  </section>
  <div class="grid">
    <section class="panel rhythm"><div class="panel-head"><div><h2>Spending rhythm</h2><small>Daily expenses in rupees</small></div><span class="tag">${monthName(month)}</span></div>
    ${chart()}<div class="legend"><span><span class="dot" style="background:#52794c"></span>Daily spending</span><small>${s.largest ? 'Largest expense · ' + money(s.largest.amount) : 'No expenses yet'}</small></div></section>
    <section class="panel"><h2>Where it went</h2><div class="composition"><div class="donut" style="background:${s.total ? `conic-gradient(${stops})` : '#edf0e7'}"><div class="donut-inner"><strong>${groups.length}</strong><small>${groups.length === 1 ? 'category' : 'categories'}</small></div></div><div class="categories">
    ${groups.map(([c, n]) => `<div class="legend"><span><span class="dot" style="background:${colors[categories.indexOf(c)]}"></span>${c}</span><b>${money(n)}</b></div>`).join('') || '<div class="empty">No expenses this month.</div>'}</div></div></section>
  </div>
  <section class="panel transactions"><div class="panel-head"><h2>Recent expenses</h2><button class="btn ghost" data-nav="Expenses">View all →</button></div>${table(
    current()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5),
  )}</section>`;
}
function filteredExpenses() {
  return current()
    .filter(
      (r) =>
        (filter === 'All' || r.category === filter) &&
        r.description.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}
function expenses() {
  const list = filteredExpenses();
  return `<section class="panel"><div class="filters"><input id="search" placeholder="Search expenses…" aria-label="Search expenses" value="${esc(query)}"><select id="categoryFilter" aria-label="Filter category">${['All', ...categories].map((c) => `<option ${c === filter ? 'selected' : ''}>${c}</option>`).join('')}</select><button class="btn secondary" id="export" ${list.length ? '' : 'disabled'}>Export CSV</button></div><div id="expenseTable">${table(list, !!query || filter !== 'All')}</div></section>`;
}
function budgetView() {
  const b = budget(),
    s = summarize(current()),
    { percent: used, notice, remaining } = budgetStatus(s.total, b);
  return `<div class="grid"><section class="panel"><span class="badge">MONTHLY PLAN</span><div class="budget-big">${b ? money(b) : 'Set your pace.'}</div><p class="muted">${b ? 'Your spending limit for ' + esc(month) : 'Give your money a plan for this month.'}</p><div class="progress"><span style="width:${Math.min(100, used)}%;background:${used >= 100 ? '#bb573d' : '#a4bc73'}"></span></div><div class="legend"><span>${money(s.total)} spent</span><b>${b ? Math.round(used) + '%' : 'No limit yet'}</b></div><form id="budgetForm"><label for="budgetAmount">Monthly budget (₹)</label><input id="budgetAmount" type="number" min=".01" max="10000000" step=".01" value="${b || 6000}" required><button class="btn" style="margin-top:18px">Save budget</button></form></section><section class="panel"><h2>Budget summary</h2><div class="notice">${notice ? notice + '. ' : ''}${!b ? 'Set a limit to track your remaining budget.' : remaining >= 0 ? money(remaining) + ' left to spend this month.' : ''}</div><button class="btn secondary" data-nav="Expenses">Review expenses →</button></section></div>`;
}
function scanView() {
  return `<div class="grid"><section class="panel"><div class="panel-head"><div><h2>Scan a printed receipt</h2><small>The image stays in your browser.</small></div><span class="badge">OCR</span></div><label class="drop"><span class="big-icon">${icon('Scan receipt')}</span><h2>Choose a receipt photo</h2><p>Choose a clear JPG, PNG or WebP · up to 8 MB</p><input type="file" id="receipt" accept="image/jpeg,image/png,image/webp" ${scanBusy ? 'disabled' : ''}></label>${demo ? `<button id="sample" class="btn secondary" ${scanBusy ? 'disabled' : ''}>Try sample receipt · Campus Cafe</button>` : ''}<div role="status" class="notice" id="ocrProgress">${esc(progress || 'Receipt text is processed in your browser. Review every extracted field before saving.')}</div>${receiptUrl ? `<img class="receipt-preview" src="${receiptUrl}" alt="Your uploaded receipt">` : ''}${ocrText ? `<details><summary>View detected text</summary><textarea class="ocr-text" readonly>${esc(ocrText)}</textarea></details>` : ''}</section><section class="panel"><h2>Review before you save</h2><p class="muted" style="margin:12px 0;line-height:1.7">OCR can make mistakes. Check the final total, date and merchant. Choose the category yourself.</p>${ocrDraft ? expenseForm(ocrDraft, 'ocrForm') : '<div class="empty">Your extracted details will appear here.<br>You can also enter an expense manually.</div><button class="btn secondary" id="manual">Enter manually</button>'}</section></div>`;
}
function useCalculator() {
  return demo || !config.ai;
}
function chatView() {
  return `<div class="chat-layout"><section class="panel chatbox"><div class="panel-head"><div><h2>Spending questions</h2><small>${useCalculator() ? 'Calculated from your records for ' + monthName(month) + '. Choose a question or type your own.' : 'AI understands the question. The server calculates the numbers.'}</small></div><span class="badge">${useCalculator() ? 'OFFLINE' : 'AI'}</span></div><div class="messages">${messages.length ? messages.map((m) => `<div class="message ${m.role === 'user' ? 'user' : ''}">${esc(m.text)}${m.source ? `<small>${esc(m.source)}</small>` : ''}</div>`).join('') : '<div class="empty"><h2>Let’s make sense of your spending.</h2><p>Ask for totals, category breakdowns or your biggest expense.</p></div>'}</div><form class="chat-form" id="chatForm"><input id="question" aria-label="Ask about expenses" placeholder="Food spending this month?" maxlength="500" required ${busy ? 'disabled' : ''}><button class="btn" ${busy ? 'disabled' : ''}>${busy ? 'Thinking…' : 'Send ↑'}</button></form></section><aside class="panel"><h2>A place to start</h2>${['How much did I spend this month?', 'Show a category breakdown this month', 'What was my biggest expense this month?', 'How much did I spend on food this month?', 'Compare this month with last month', ...(useCalculator() ? ['How much do I have left?'] : [])].map((t) => `<button class="suggestion" data-ask="${t}">${t} ↗</button>`).join('')}<div class="notice">Answers cover recorded expenses only. The assistant cannot predict spending or provide investment advice.</div></aside></div>`;
}
function settings() {
  const items = [
    ['Storage', demo ? (temporary ? 'Temporary session' : 'This browser') : 'Supabase'],
    ['Receipt scanner', 'On device'],
    ['Spending questions', useCalculator() ? 'Offline calculator' : 'Gemini'],
  ];
  return `<section class="panel" style="max-width:700px"><h2>${demo ? 'Demo workspace' : 'Your account'}</h2>
    <div class="notice">${demo ? 'Resetting restores sample expenses and budgets for this month and last month. It replaces all changes to the demo. Export any records you need first.' : 'Receipt images stay in your browser. ' + (config.ai ? 'Questions are sent to Gemini.' : 'The calculator runs on your device.')}</div>
    ${items.map(([label, value]) => `<div class="legend"><span>${label}</span><b>${value}</b></div>`).join('')}
    <div class="actions">${demo ? '<button class="btn secondary" id="resetDemo">Reset demo</button>' + (config.cloud ? '<button class="btn" id="leaveDemo">Sign in</button>' : '') : '<button class="btn secondary" id="logout">Sign out</button>'}</div></section>`;
}
function monthPicker() {
  const choices = new Set([
    month,
    date().slice(0, 7),
    ...rows.map((r) => r.date.slice(0, 7)),
    ...budgets.map((b) => b.month),
  ]);
  for (let i = -12; i <= 12; i++) choices.add(monthRange(month, i).start.slice(0, 7));
  return `<div class="month-picker">
    <button data-step="-1" aria-label="Previous month">‹</button>
    <select id="month" aria-label="Selected month">${[...choices]
      .filter(validMonth)
      .sort()
      .reverse()
      .map((m) => `<option value="${m}" ${month === m ? 'selected' : ''}>${monthName(m)}</option>`)
      .join('')}</select>
    <button data-step="1" aria-label="Next month">›</button></div>`;
}
function changeMonth(value) {
  if (!validMonth(value)) return;
  month = value;
  query = '';
  filter = 'All';
  messages = [];
  persist();
  render();
}
function pageName(n) {
  return n === 'AI assistant' && useCalculator() ? 'Ask Pocketwise' : n;
}
function render() {
  if (!demo && !session) return login();
  const titles = {
    Overview: ['Your money, in focus.', 'Track your expenses and monthly budget.'],
    Expenses: ['Expenses', 'Search, edit or export your monthly records.'],
    Budgets: ['Monthly budget', 'Set a spending limit for ' + monthName(month) + '.'],
    'Scan receipt': ['Snap it. Check it. Save it.', 'Turn a receipt into an expense in a few simple steps.'],
    'AI assistant': ['Ask. Understand.', 'Get answers from your actual saved expenses.'],
    Settings: ['Settings', 'Manage your workspace.'],
  };
  $('#app').innerHTML =
    `<div class="shell"><aside class="sidebar"><div class="brand"><img src="/favicon.svg" alt="">pocketwise<span style="color:#a4bc73">.</span></div><div><div class="nav-label">YOUR WORKSPACE</div><nav class="nav">${Object.keys(
      icons,
    )
      .map(
        (n) =>
          `<button data-nav="${n}" class="${page === n ? 'active' : ''}">${icon(n)}${pageName(n)}</button>`,
      )
      .join(
        '',
      )}</nav></div><div class="profile"><div class="avatar">${demo ? 'D' : esc((session.user?.email || 'U')[0].toUpperCase())}</div><div><b>${demo ? 'Demo workspace' : 'Personal workspace'}</b><br><small>${demo ? 'Sample data · browser only' : esc(session.user?.email || 'Signed in')}</small></div></div></aside><main class="main"><div class="topbar"><span>Workspace / <b>${pageName(page)}</b></span><span class="mobile-brand">pocketwise.</span><div class="actions"><span class="badge">${demo ? 'DEMO WORKSPACE' : 'PRIVATE ACCOUNT'}</span>${monthPicker()}</div></div><header class="heading"><div><h1>${titles[page][0]}</h1><p>${titles[page][1]}</p></div><div class="actions">${page === 'Scan receipt' ? '' : '<button class="btn secondary" data-nav="Scan receipt">Scan receipt</button>'}<button class="btn" id="add">＋ Add expense</button></div></header>${demo && temporary ? '<div class="notice">Storage unavailable. Changes will last until this tab reloads.</div>' : ''}${{
      Overview: overview,
      Expenses: expenses,
      Budgets: budgetView,
      'Scan receipt': scanView,
      'AI assistant': chatView,
      Settings: settings,
    }[
      page
    ]()}<footer class="footer"><span>POCKETWISE · A LITTLE MORE IN CONTROL</span><span>Made for student life.</span></footer></main></div>`;
  bind();
}
function login() {
  $('#app').innerHTML =
    `<main class="login panel"><div class="brand"><img src="/favicon.svg" alt="">pocketwise.</div><span class="badge">YOUR MONEY, IN FOCUS</span><h1 style="margin-top:22px">A little more in control.</h1><p>Track the small things. Scan your receipts. Understand your spending.</p><form id="authForm"><label for="email">Email address</label><input type="email" id="email" required autocomplete="email"><label for="password">Password</label><input id="password" type="password" required minlength="8" autocomplete="current-password"><div class="error" id="authError"></div><button class="btn" name="action" value="login" ${config.cloud ? '' : 'disabled'}>Sign in</button><button class="btn secondary" name="action" value="signup" ${config.cloud ? '' : 'disabled'}>Create an account</button></form><button class="btn light" id="demo">Explore offline demo →</button>${config.cloud ? '' : '<p><small>Cloud sign-in needs setup. The demo works immediately; see README to connect your database.</small></p>'}<button class="btn ghost" id="forgot" ${config.cloud ? '' : 'disabled'}>Forgot password? Send reset email</button></main>`;
  $('#demo').onclick = openDemo;
  $('#authForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.submitter || e.target.querySelector('button');
    const controls = document.querySelectorAll('.login button');
    controls.forEach((b) => (b.disabled = true));
    try {
      const signup = btn.value === 'signup';
      const r = await fetch(
        `${config.supabaseUrl}/auth/v1/${signup ? 'signup?redirect_to=' + encodeURIComponent(location.origin) : 'token?grant_type=password'}`,
        {
          method: 'POST',
          headers: {
            apikey: config.supabaseKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: $('#email').value,
            password: $('#password').value,
          }),
        },
      );
      const v = await r.json();
      if (!r.ok) throw Error(v.msg || v.error_description || v.message || 'Sign-in failed');
      if (!v.access_token) {
        $('#authError').style.color = 'var(--green)';
        $('#authError').textContent =
          'Check your email on this computer and follow the confirmation link. Keep Pocketwise running.';
        return;
      }
      session = v;
      sessionStorage.setItem('pw-session', JSON.stringify(v));
      await load();
      render();
    } catch (e) {
      session = null;
      sessionStorage.removeItem('pw-session');
      $('#authError').style.color = '';
      $('#authError').textContent = e.message;
    } finally {
      controls.forEach((b) => (b.disabled = false));
    }
  };
  $('#forgot').onclick = async () => {
    if (!$('#email').validity.valid || !$('#email').value) return toast('Enter your email address first.');
    try {
      const r = await fetch(
        `${config.supabaseUrl}/auth/v1/recover?redirect_to=${encodeURIComponent(location.origin)}`,
        {
          method: 'POST',
          headers: {
            apikey: config.supabaseKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: $('#email').value,
          }),
        },
      );
      if (!r.ok) throw Error('Could not request a reset. Try again later.');
      toast('If the account exists, a reset link will arrive by email.');
    } catch (e) {
      toast(e.message);
    }
  };
}
function expenseForm(v = {}, id = 'expenseForm') {
  return `<form id="${id}"><label for="${id}-description">Description / merchant</label><input id="${id}-description" name="description" maxlength="160" value="${esc(v.description || '')}" placeholder="e.g. Lunch at college canteen" required><div class="split"><div><label for="${id}-amount">Amount (₹)</label><input name="amount" id="${id}-amount" type="number" min=".01" max="10000000" step=".01" value="${esc(v.amount || '')}" required></div><div><label for="${id}-date">Date</label><input name="date" id="${id}-date" type="date" value="${esc(v.date || (date().startsWith(month) ? date() : month + '-01'))}" required></div></div><label for="${id}-category">Category</label><select name="category" id="${id}-category">${categories.map((c) => `<option ${c === (v.category || 'Food') ? 'selected' : ''}>${c}</option>`).join('')}</select><div class="error" role="alert"></div><button class="btn" style="margin-top:18px;width:100%">${v.id ? 'Save changes' : 'Save expense'}</button></form>`;
}
function openExpense(v = {}) {
  const m = $('#modal');
  m.innerHTML = `<div class="dialog-head"><h2>${v.id ? 'Edit expense' : 'Add an expense'}</h2><button class="close" aria-label="Close dialog">×</button></div>${expenseForm(v)}`;
  m.showModal();
  m.onclose = () => m.replaceChildren();
  m.querySelector('.close').onclick = () => m.close();
  $('#expenseForm').onsubmit = (e) => saveExpense(e, v.id);
}
async function saveExpense(e, id) {
  e.preventDefault();
  const f = e.target,
    b = f.querySelector('button');
  b.disabled = true;
  try {
    const v = expense(Object.fromEntries(new FormData(f)));
    let savedId = id;
    if (demo) {
      if (id)
        rows = rows.map((r) =>
          r.id === id
            ? {
                ...v,
                id,
              }
            : r,
        );
      else {
        savedId = newId();
        rows.unshift({ ...v, id: savedId });
      }
    } else {
      const [stored] = await api('/api/data', id ? 'PATCH' : 'POST', { ...v, ...(id ? { id } : {}) });
      if (!stored) throw Error('This expense could not be saved. Refresh and try again.');
      savedId = stored.id;
      rows = [stored, ...rows.filter((r) => r.id !== savedId)];
    }
    $('#modal').close();
    const fromScan = f.id === 'ocrForm';
    const moved = month !== v.date.slice(0, 7);
    if (fromScan) clearScan();
    if (fromScan || moved || !['Overview', 'Expenses'].includes(page)) page = 'Expenses';
    if (page === 'Expenses') {
      query = '';
      filter = 'All';
    }
    month = v.date.slice(0, 7);
    messages = [];
    persist();
    toast('Expense saved · ' + monthName(month));
    render();
    if (page === 'Expenses') {
      const saved = [...document.querySelectorAll('[data-edit]')]
        .find((btn) => btn.dataset.edit === savedId)
        ?.closest('tr');
      saved?.classList.add('saved');
      saved?.scrollIntoView({ block: 'center' });
    }
  } catch (err) {
    f.querySelector('.error').textContent = err.message;
  } finally {
    b.disabled = false;
  }
}
async function scan(file) {
  if (!file || scanBusy) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024)
    return toast('Choose a JPG, PNG or WebP smaller than 8 MB.');
  scanBusy = true;
  clearScan();
  const url = (receiptUrl = URL.createObjectURL(file));
  progress = 'Loading receipt scanner…';
  render();
  let worker, workerUrl, timer;
  try {
    const bitmap = await createImageBitmap(file);
    const pixels = bitmap.width * bitmap.height;
    bitmap.close();
    if (pixels > 24000000) throw Error('Resize the image to under 24 megapixels.');
    if (!window.Tesseract)
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = '/vendor/tesseract.min.js';
        s.onload = resolve;
        s.onerror = () => reject(Error('The receipt scanner could not load.'));
        document.head.append(s);
      });
    const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    if (bundle)
      workerUrl = URL.createObjectURL(new Blob([decode(bundle.worker)], { type: 'application/javascript' }));
    const lang = bundle ? [{ code: 'eng', data: decode(bundle.english) }] : 'eng';
    let fail;
    const failed = new Promise((_, reject) => {
      fail = reject;
      timer = setTimeout(() => reject(Error('The scan timed out.')), 45000);
    });
    worker = await Promise.race([
      failed,
      window.Tesseract.createWorker(lang, 1, {
        workerPath: workerUrl || '/vendor/worker.min.js',
        workerBlobURL: false,
        langPath: '/vendor',
        corePath: '/vendor/tesseract-core-lstm.wasm.js',
        cacheMethod: 'none',
        errorHandler: () => fail(Error('Could not read this receipt.')),
        logger: (m) => {
          if (url !== receiptUrl) return;
          progress =
            m.status === 'recognizing text'
              ? `Reading receipt… ${Math.round(m.progress * 100)}%`
              : 'Preparing scanner…';
          if ($('#ocrProgress')) $('#ocrProgress').textContent = progress;
        },
      }),
    ]);
    const { data } = await Promise.race([failed, worker.recognize(file)]);
    if (url !== receiptUrl) return;
    ocrText = data.text;
    ocrDraft = parseReceipt(ocrText);
    progress = ocrDraft.date
      ? 'Review the total, date and category before saving.'
      : 'No date detected. Check the date before saving.';
    if (!ocrDraft.date) ocrDraft.date = date();
  } catch (e) {
    if (url !== receiptUrl) return;
    progress = (e.message || 'Could not read this image.') + ' You can enter the expense manually.';
    toast('Receipt scan could not complete.');
  } finally {
    clearTimeout(timer);
    await worker?.terminate();
    if (workerUrl) URL.revokeObjectURL(workerUrl);
    scanBusy = false;
    if (page === 'Scan receipt') {
      render();
      if (ocrDraft && matchMedia('(max-width:940px)').matches)
        $('#ocrForm').scrollIntoView({ block: 'center' });
    }
  }
}
async function ask(q) {
  if (busy) return;
  const historyForQuestion = messages;
  messages.push({
    role: 'user',
    text: q,
  });
  busy = true;
  render();
  try {
    let v;
    if (useCalculator()) {
      v = { answer: localAnswer(rows, q, month, budget()), source: 'Offline calculator · selected month' };
    } else
      v = await api('/api/chat', 'POST', {
        question: q,
      });
    historyForQuestion.push({
      role: 'assistant',
      text: v.answer,
      source: v.source,
    });
  } catch (e) {
    historyForQuestion.push({
      role: 'assistant',
      text: e.message,
      source: 'Request could not complete',
    });
  } finally {
    busy = false;
    if (page === 'AI assistant') {
      render();
      $('.messages')?.scrollTo(0, 99999);
      if (matchMedia('(max-width:1100px)').matches) $('.messages')?.scrollIntoView({ block: 'center' });
    }
  }
}
function exportCSV() {
  const text = csv(filteredExpenses());
  const url = URL.createObjectURL(
    new Blob([text], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `pocketwise-${month}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function bind() {
  document.querySelectorAll('[data-nav]').forEach(
    (b) =>
      (b.onclick = () => {
        if (page !== b.dataset.nav) {
          query = '';
          filter = 'All';
        }
        page = b.dataset.nav;
        window.scrollTo(0, 0);
        render();
      }),
  );
  $('#add').onclick = () => openExpense();
  $('#month').onchange = (e) => changeMonth(e.target.value);
  document
    .querySelectorAll('[data-step]')
    .forEach(
      (b) => (b.onclick = () => changeMonth(monthRange(month, Number(b.dataset.step)).start.slice(0, 7))),
    );
  document
    .querySelectorAll('[data-edit]')
    .forEach((b) => (b.onclick = () => openExpense(rows.find((r) => r.id === b.dataset.edit))));
  document.querySelectorAll('[data-delete]').forEach(
    (b) =>
      (b.onclick = async () => {
        if (!confirm('Delete this expense? This cannot be undone.')) return;
        b.disabled = true;
        try {
          if (demo) {
            rows = rows.filter((r) => r.id !== b.dataset.delete);
            persist();
          } else {
            await api('/api/data', 'DELETE', { id: b.dataset.delete });
            rows = rows.filter((r) => r.id !== b.dataset.delete);
          }
          messages = [];
          render();
          toast('Expense deleted.');
        } catch (e) {
          toast(e.message);
          b.disabled = false;
        }
      }),
  );
  if ($('#search'))
    $('#search').oninput = (e) => {
      query = e.target.value;
      const position = e.target.selectionStart;
      render();
      $('#search').focus();
      $('#search').setSelectionRange(position, position);
    };
  if ($('#categoryFilter'))
    $('#categoryFilter').onchange = (e) => {
      filter = e.target.value;
      render();
    };
  if ($('#export')) $('#export').onclick = exportCSV;
  if ($('#budgetForm'))
    $('#budgetForm').onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button');
      btn.disabled = true;
      try {
        const amount = amountInRupees($('#budgetAmount').value);
        messages = [];
        const targetMonth = month;
        if (!demo) await api('/api/data', 'POST', { kind: 'budget', month: targetMonth, amount });
        budgets = budgets.filter((b) => b.month !== targetMonth).concat({ month: targetMonth, amount });
        persist();
        toast('Budget updated.');
        render();
      } catch (e) {
        toast(e.message);
        btn.disabled = false;
      }
    };
  if ($('#sample'))
    $('#sample').onclick = async (e) => {
      e.target.disabled = true;
      try {
        const r = await fetch(bundle?.sample || '/examples/sample-receipt.png');
        if (!r.ok) throw Error();
        const image = await r.blob();
        if (e.target.isConnected) await scan(image);
      } catch {
        toast('Could not open the sample. Choose a receipt photo.');
      } finally {
        e.target.disabled = false;
      }
    };
  if ($('#receipt')) $('#receipt').onchange = (e) => scan(e.target.files[0]);
  if ($('#manual')) $('#manual').onclick = () => openExpense();
  if ($('#ocrForm')) {
    $('#ocrForm').onsubmit = (e) => saveExpense(e);
    $('#ocrForm').oninput = (e) => (ocrDraft = Object.fromEntries(new FormData(e.currentTarget)));
  }
  if ($('#chatForm'))
    $('#chatForm').onsubmit = (e) => {
      e.preventDefault();
      const q = $('#question').value.trim();
      if (q) ask(q);
    };
  document.querySelectorAll('[data-ask]').forEach((b) => (b.onclick = () => ask(b.dataset.ask)));
  if ($('#leaveDemo'))
    $('#leaveDemo').onclick = () => {
      demo = false;
      resetView();
      render();
    };
  if ($('#resetDemo'))
    $('#resetDemo').onclick = () => {
      if (confirm('Replace demo data with fresh samples?')) {
        resetView();
        seed();
        render();
        toast('Demo reset.');
      }
    };
  if ($('#logout'))
    $('#logout').onclick = async () => {
      try {
        await fetch(`${config.supabaseUrl}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            apikey: config.supabaseKey,
            Authorization: `Bearer ${await token()}`,
          },
        });
      } catch {
        toast('Signed out on this device.');
      } finally {
        session = null;
        sessionStorage.removeItem('pw-session');
        resetView();
        render();
      }
    };
}
async function init() {
  try {
    if (bundle) return await openDemo();
    config = await (await fetch('/api/config')).json();
    if (!config.cloud) return await openDemo();
    const hash = new URLSearchParams(location.hash.slice(1));
    if (hash.has('error')) {
      history.replaceState(null, '', location.pathname);
      toast('The email link is invalid or expired. Request a new link.');
    }
    if (hash.has('access_token')) {
      session = {
        access_token: hash.get('access_token'),
        refresh_token: hash.get('refresh_token'),
        expires_at: Date.now() / 1000 + Number(hash.get('expires_in') || 3600),
      };
      history.replaceState(null, '', location.pathname);
      sessionStorage.setItem('pw-session', JSON.stringify(session));
      if (hash.get('type') === 'recovery') {
        login();
        const m = $('#modal');
        m.innerHTML =
          '<h2>Choose a new password</h2><form id="resetPassword"><div class="error" role="alert"></div><label for="newPassword">New password</label><input id="newPassword" type="password" minlength="8" required><button class="btn" style="margin-top:20px">Update password</button></form>';
        m.showModal();
        m.oncancel = () => {
          session = null;
          sessionStorage.removeItem('pw-session');
        };
        $('#resetPassword').onsubmit = async (e) => {
          e.preventDefault();
          try {
            const r = await fetch(`${config.supabaseUrl}/auth/v1/user`, {
              method: 'PUT',
              headers: {
                apikey: config.supabaseKey,
                Authorization: `Bearer ${session.access_token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                password: $('#newPassword').value,
              }),
            });
            if (!r.ok) throw Error('Could not update password. Request a new reset link.');
            m.close();
            session = null;
            sessionStorage.removeItem('pw-session');
            login();
            toast('Password updated. Sign in with your new password.');
          } catch (error) {
            m.querySelector('.error').textContent = error.message;
          }
        };
        return;
      }
    } else
      try {
        session = JSON.parse(sessionStorage.getItem('pw-session') || 'null');
      } catch {
        session = null;
      }
    if (session) await load();
    render();
  } catch (e) {
    session = null;
    render();
    toast(e.message || 'Connection failed. Try again.');
  }
}
init();
