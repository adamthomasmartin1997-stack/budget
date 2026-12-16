// ---------- Laptop dashboard ----------
// A wide view of the same household data: any date range, any person, trends, tables and bulk edits.
ui.dash = { range: '3m', from: null, to: null, who: 'all', catSort: 'total', merchSort: 'total', txSort: 'date', q: '', sel: new Set(), limit: 25 };
const DASH_RANGES = [['month', 'This month'], ['last', 'Last month'], ['3m', 'Last 3 months'], ['12m', 'Last 12 months'], ['ytd', 'This year'], ['tax', 'This tax year'], ['all', 'All time'], ['custom', 'Custom dates']];

function dashRange() {
  const t = todayISO(), ym = monthOf(t), d = ui.dash;
  const back = (n) => { let m = ym; for (let i = 0; i < n; i++) m = prevMonth(m); return m + '-01'; };
  switch (d.range) {
    case 'month': return [ym + '-01', t];
    case 'last': { const pm = prevMonth(ym); return [pm + '-01', `${pm}-${daysIn(pm)}`]; }
    case '12m': return [back(11), t];
    case 'ytd': return [t.slice(0, 4) + '-01-01', t];
    case 'tax': { const y = +t.slice(0, 4); return [t >= `${y}-04-06` ? `${y}-04-06` : `${y - 1}-04-06`, t]; } // UK tax year starts 6 April
    case 'all': return [S.txns.reduce((m, x) => (x.date < m ? x.date : m), t), t];
    case 'custom': return [d.from || ym + '-01', d.to || t];
    default: return [back(2), t];
  }
}
const dayDiff = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 864e5);
function monthsIn(from, to) { const out = []; for (let m = monthOf(from); m <= monthOf(to); m = nextMonth(m)) out.push(m); return out; }
function dashTx(from, to) {
  const who = ui.dash.who;
  return S.txns.filter((t) => t.date >= from && t.date <= to && (who === 'all' || !isPair() || whoOf(t) === who));
}
const sumType = (list, type) => list.reduce((a, t) => a + (t.type === type ? t.amt : 0), 0);
function changeText(now, before) {
  if (!before) return '<span class="muted">no earlier data</span>';
  const d = now - before, pct = Math.round((d / before) * 100);
  if (Math.abs(pct) < 1) return '<span class="muted">same as before</span>';
  return `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(pct)}%</span> <span class="muted">vs previous</span>`;
}

/** Grouped columns, one group per month, for up to three measures on one £ axis. */
function groupedBars(months, series) {
  const W = 760, H = 230, L = 52, R = 8, T = 12, B = 26, n = months.length;
  const max = Math.max(100, ...series.flatMap((s) => s.values));
  const pounds = max / 100, mag = Math.pow(10, Math.floor(Math.log10(pounds)));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((v) => pounds / v <= 4) * 100, top = Math.ceil(max / step) * step;
  const y = (v) => T + (H - T - B) * (1 - v / top), gw = (W - L - R) / n, bw = Math.max(3, Math.min(18, (gw - 10) / series.length - 2));
  let g = '', bars = '', hits = '', ticks = '';
  for (let v = 0; v <= top; v += step) g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="ax" x="${L - 8}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end">${GBP0.format(v / 100)}</text>`;
  const every = Math.ceil(n / 12);
  months.forEach((m, i) => {
    const x0 = L + i * gw + (gw - series.length * (bw + 2)) / 2;
    series.forEach((s, j) => {
      const v = s.values[i];
      if (v > 0) {
        const h = Math.max(2, y(0) - y(v)), r = Math.min(3, bw / 2, h), x = x0 + j * (bw + 2);
        bars += `<path class="bar-m" data-i="${i}" fill="var(${s.color})" d="M${x.toFixed(1)},${y(0)}v${-(h - r).toFixed(1)}q0,${-r} ${r},${-r}h${(bw - 2 * r).toFixed(1)}q${r},0 ${r},${r}v${(h - r).toFixed(1)}z"/>`;
      }
    });
    const label = fromISO(m + '-01').toLocaleDateString('en-GB', { month: 'short' }) + (m.slice(5) === '01' || i === 0 ? ' ' + m.slice(2, 4) : '');
    if (i % every === 0) ticks += `<text class="ax" x="${(L + (i + 0.5) * gw).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(label)}</text>`;
    const tip = `${monthName(m, true)} · ` + series.map((s) => `${s.name} ${moneyR(s.values[i])}`).join(' · ');
    hits += `<rect class="hit" data-i="${i}" data-tip="${esc(tip)}" x="${(L + i * gw).toFixed(1)}" y="${T}" width="${gw.toFixed(2)}" height="${H - T}"/>`;
  });
  return `<div class="chart" data-chart><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map((s) => s.name).join(', '))} per month">${g}${bars}${ticks}${hits}</svg><div class="tip" hidden></div></div>`;
}
/** Tiny trend line with a soft fill and the last point marked. */
function sparkline(values, id) {
  const W = 120, H = 34, max = Math.max(...values, 1), n = values.length;
  const pts = values.map((v, i) => [n === 1 ? W / 2 : (i / (n - 1)) * (W - 6) + 3, H - 4 - (v / max) * (H - 8)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  const last = pts[pts.length - 1];
  // stretches to the card's width; the line keeps its thickness, and the latest month is the right-hand end
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" ${catStyle(id)}><path d="${line}L${last[0].toFixed(1)},${H}L${pts[0][0].toFixed(1)},${H}Z" class="spark-a"/><path d="${line}" class="spark-l"/></svg>`;
}
const sortHead = (key, label, cur, attr, cls) => `<th class="${cls || ''}"><button type="button" class="th-sort${cur === key ? ' on' : ''}" ${attr}="${key}">${label}${cur === key ? ' ↓' : ''}</button></th>`;

function renderDashboard() {
  const el = $('#view-dashboard'), d = ui.dash, pair = isPair();
  const [from, to] = dashRange();
  const len = Math.max(1, dayDiff(from, to) + 1);
  const pTo = addDays(from, -1), pFrom = addDays(pTo, -(len - 1));
  const list = dashTx(from, to), prev = dashTx(pFrom, pTo);
  const spent = sumType(list, 'out'), saved = sumType(list, 'save');
  const inc = sumType(list, 'in'), pSpent = sumType(prev, 'out'), pSaved = sumType(prev, 'save'), pInc = sumType(prev, 'in');
  const months = monthsIn(from, to), fullMonths = Math.max(1, len / 30.44);
  const left = inc - spent - saved;
  const people = pair ? S.people.concat('shared') : [];

  // --- headline figures
  const kpi = (label, val, change, cls) => `<div class="kpi"><span class="kpi-l">${label}</span><b class="kpi-v ${cls || ''}">${val}</b><span class="kpi-c">${change}</span></div>`;
  const kpis = `<div class="kpis">
    ${kpi('Spent', moneyR(spent), changeText(spent, pSpent))}
    ${kpi('Money in', moneyR(inc), changeText(inc, pInc), 'pos')}
    ${kpi('Saved &amp; invested', moneyR(saved), changeText(saved, pSaved), 'sv')}
    ${kpi('Left over', (left < 0 ? '−' : '') + moneyR(Math.abs(left)), inc ? `<span class="muted">${Math.round((Math.max(0, left) / inc) * 100)}% of money in</span>` : '<span class="muted">no money in yet</span>', left < 0 ? 'neg' : '')}
    ${kpi('Average month', moneyR(Math.round(spent / fullMonths)), '<span class="muted">spent</span>')}
  </div>`;

  // --- month by month
  const per = (type) => months.map((m) => list.filter((t) => t.type === type && monthOf(t.date) === m).reduce((a, t) => a + t.amt, 0));
  const trend = months.length > 1
    ? `<div class="legend dlegend"><span><i class="sw" style="background:var(--c-spent)"></i>Spent</span><span><i class="sw" style="background:var(--c-save)"></i>Saved</span><span><i class="sw" style="background:var(--c-in)"></i>Money in</span></div>
       ${groupedBars(months, [{ name: 'Spent', color: '--c-spent', values: per('out') }, { name: 'Saved', color: '--c-save', values: per('save') }, { name: 'Money in', color: '--c-in', values: per('in') }])}`
    : (() => {
      const days = Array.from({ length: len }, (_, i) => addDays(from, i));
      const vals = days.map((x) => list.filter((t) => t.type === 'out' && t.date === x).reduce((a, t) => a + t.amt, 0));
      return barChart({ values: vals, color: 'c-spent', ticks: [0, 7, 14, 21, len - 1].filter((v, i, a) => v < len && a.indexOf(v) === i), labels: days.map((x) => String(+x.slice(8))),
        tips: days.map((x, i) => `${dateLabel(x, true)} · ${money(vals[i])}`), aria: 'Spending per day', h: 200 });
    })();

  // --- categories × people
  const cats = byKey(list.filter((t) => t.type === 'out'), (t) => t.cat);
  const prevCat = Object.fromEntries(byKey(prev.filter((t) => t.type === 'out'), (t) => t.cat).map((g) => [g.k, g.v]));
  const cell = (c, w) => list.filter((t) => t.type === 'out' && t.cat === c && whoOf(t) === w).reduce((a, t) => a + t.amt, 0);
  const catRowsData = cats.map((g) => ({ id: g.k, total: g.v, prev: prevCat[g.k] || 0, by: Object.fromEntries(people.map((w) => [w, cell(g.k, w)])) }));
  const cs = d.catSort;
  catRowsData.sort((a, b) => (cs === 'name' ? CAT[a.id].name.localeCompare(CAT[b.id].name) : cs === 'change' ? (b.total - b.prev) - (a.total - a.prev) : people.includes(cs) ? b.by[cs] - a.by[cs] : b.total - a.total));
  const maxCat = Math.max(1, ...catRowsData.map((r) => r.total));
  const catTable = catRowsData.length ? `<div class="tscroll"><table class="dt">
    <thead><tr>${sortHead('name', 'Category', cs, 'data-cat-sort')}${people.map((w) => sortHead(w, esc(whoLabel(w)), cs, 'data-cat-sort', 'num')).join('')}${sortHead('total', 'Total', cs, 'data-cat-sort', 'num')}<th class="shr">Share</th>${sortHead('change', 'vs previous', cs, 'data-cat-sort', 'num')}</tr></thead>
    <tbody>${catRowsData.map((r) => {
      const ch = r.total - r.prev;
      return `<tr><td><span class="catname">${catIcon(r.id)}<span>${esc(CAT[r.id].name)}</span></span></td>${people.map((w) => `<td class="num">${r.by[w] ? moneyR(r.by[w]) : '<span class="muted">–</span>'}</td>`).join('')}
        <td class="num"><b>${moneyR(r.total)}</b></td><td class="shr"><span class="mini"><i style="width:${((r.total / maxCat) * 100).toFixed(1)}%"></i></span><span class="muted">${Math.round((r.total / Math.max(1, spent)) * 100)}%</span></td>
        <td class="num">${!r.prev ? '<span class="muted">new</span>' : Math.abs(ch) < 100 ? '<span class="muted">same</span>' : `<span class="${ch > 0 ? 'up' : 'down'}">${ch > 0 ? '+' : '−'}${moneyR(Math.abs(ch))}</span>`}</td></tr>`;
    }).join('')}</tbody></table></div>` : '<p class="empty">Nothing spent in this period.</p>';

  // --- category trends
  const topCats = catRowsData.slice().sort((a, b) => b.total - a.total).slice(0, 8);
  const sparks = months.length > 1 && topCats.length ? `<div class="sparks">${topCats.map((r) => {
    const vals = months.map((m) => list.filter((t) => t.type === 'out' && t.cat === r.id && monthOf(t.date) === m).reduce((a, t) => a + t.amt, 0));
    return `<div class="sparkc"><span class="catname">${catIcon(r.id)}<span>${esc(CAT[r.id].name)}</span></span>${sparkline(vals, r.id)}<span class="spark-v"><b>${moneyR(vals[vals.length - 1])}</b> <span class="muted">this month</span></span></div>`;
  }).join('')}</div>` : '';

  // --- shops
  const q = d.q.trim().toLowerCase();
  const mm = new Map();
  for (const t of list) {
    if (t.type !== 'out') continue;
    const k = t.mkey || TP.normKey(t.desc);
    const g = mm.get(k) || { desc: t.desc, cat: t.cat, n: 0, v: 0, last: '' };
    g.n++; g.v += t.amt; if (t.date > g.last) { g.last = t.date; g.desc = t.desc; g.cat = t.cat; }
    mm.set(k, g);
  }
  const ms = d.merchSort;
  const merch = [...mm.values()].filter((g) => !q || g.desc.toLowerCase().includes(q) || CAT[g.cat].name.toLowerCase().includes(q))
    .sort((a, b) => (ms === 'visits' ? b.n - a.n : ms === 'avg' ? b.v / b.n - a.v / a.n : ms === 'last' ? b.last.localeCompare(a.last) : ms === 'name' ? a.desc.localeCompare(b.desc) : b.v - a.v)).slice(0, 20);
  const merchTable = merch.length ? `<div class="tscroll"><table class="dt">
    <thead><tr>${sortHead('name', 'Shop', ms, 'data-merch-sort')}<th>Category</th>${sortHead('visits', 'Visits', ms, 'data-merch-sort', 'num')}${sortHead('total', 'Total', ms, 'data-merch-sort', 'num')}${sortHead('avg', 'Average', ms, 'data-merch-sort', 'num')}${sortHead('last', 'Last', ms, 'data-merch-sort', 'num')}</tr></thead>
    <tbody>${merch.map((g) => `<tr><td><b>${esc(g.desc)}</b></td><td><span class="catname">${catIcon(g.cat)}<span>${esc(CAT[g.cat].name)}</span></span></td><td class="num">${g.n}</td><td class="num"><b>${money(g.v)}</b></td><td class="num">${money(Math.round(g.v / g.n))}</td><td class="num muted">${esc(shortDate(g.last))}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="empty">No shops match.</p>';

  // --- budgets this month, fixed costs, goals
  const ym = monthOf(todayISO()), mt = monthTx(ym).filter((t) => t.type === 'out' && (d.who === 'all' || !pair || whoOf(t) === d.who));
  const bud = Object.entries(S.budgets).filter(([, b]) => b > 0).map(([id, b]) => ({ id, b, v: mt.filter((t) => t.cat === id).reduce((a, t) => a + t.amt, 0) })).sort((a, b) => b.v / b.b - a.v / a.b);
  const budgets = bud.length ? `<ul class="dlist">${bud.map((r) => { const over = r.v - r.b; return `<li><span class="catname">${catIcon(r.id)}<span>${esc(CAT[r.id].name)}</span></span>
      <span class="dl-v ${over > 0 ? 'neg' : ''}">${over > 0 ? `${moneyR(over)} over` : `${moneyR(-over)} left`}</span><span class="bar thin${over > 0 ? ' over' : r.v / r.b > 0.85 ? ' warn' : ''}"><i style="width:${Math.min(100, (r.v / r.b) * 100).toFixed(1)}%"></i></span>
      <small class="muted">${moneyR(r.v)} of ${moneyR(r.b)}</small></li>`; }).join('')}</ul>` : '<p class="empty">No budgets set. <a href="#budget">Set some</a></p>';
  const fixedOut = total(S.fixed.filter((f) => f.active && f.cat !== 'income' && !isSave(f.cat)));
  const avgIn = inc / fullMonths;
  const goals = (S.goals || []).map((g) => { const p = goalProgress(g); return `<li><span><b>${esc(g.name)}</b></span><span class="dl-v sv">${moneyR(p.saved)} <span class="muted">of ${moneyR(g.target)}</span></span>
      <span class="bar thin goalbar"><i style="width:${Math.min(100, (p.saved / g.target) * 100).toFixed(1)}%"></i></span><small class="muted">${Math.round((p.saved / g.target) * 100)}%${p.perMonth ? ` · about ${moneyR(p.perMonth)} a month` : ''}</small></li>`; }).join('');

  // --- entries
  const ts = d.txSort;
  const entries = list.filter((t) => !q || (t.desc + ' ' + CAT[t.cat].name + ' ' + whoLabel(whoOf(t))).toLowerCase().includes(q))
    .sort((a, b) => (ts === 'amount' ? b.amt - a.amt : ts === 'name' ? a.desc.localeCompare(b.desc) : sortTx(a, b)));
  const shown = entries.slice(0, d.limit);
  for (const id of [...d.sel]) if (!S.txns.some((t) => t.id === id)) d.sel.delete(id);
  const nSel = d.sel.size;
  const entryTable = `<div class="bulk${nSel ? ' on' : ''}" aria-live="polite">${nSel ? `<b>${nSel} selected</b>
      <label>Category <select id="bulkCat" class="input"><option value="">Change to…</option>${OUT_CATS.concat(CAT.income).map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
      ${pair ? `<label>Whose <select id="bulkWho" class="input"><option value="">Change to…</option>${S.people.concat('shared').map((w) => `<option value="${esc(w)}">${esc(whoLabel(w))}</option>`).join('')}</select></label>` : ''}
      <button type="button" class="btn danger" data-bulk-del>Delete</button><button type="button" class="link" data-bulk-clear>Clear selection</button>`
      : '<span class="muted">Tick entries to change their category or whose they are in one go.</span>'}</div>
    <div class="tscroll"><table class="dt entries">
    <thead><tr><th class="ck"><input type="checkbox" data-sel-all aria-label="Select all shown" ${shown.length && shown.every((t) => d.sel.has(t.id)) ? 'checked' : ''}></th>${sortHead('date', 'Date', ts, 'data-tx-sort')}${sortHead('name', 'Description', ts, 'data-tx-sort')}<th>Category</th>${pair ? '<th>Whose</th>' : ''}${sortHead('amount', 'Amount', ts, 'data-tx-sort', 'num')}</tr></thead>
    <tbody>${shown.map((t) => `<tr class="${d.sel.has(t.id) ? 'sel' : ''}"><td class="ck"><input type="checkbox" data-sel="${t.id}" ${d.sel.has(t.id) ? 'checked' : ''} aria-label="Select ${esc(t.desc)}"></td>
      <td class="muted nowrap">${esc(fromISO(t.date).toLocaleDateString('en-GB'))}</td><td><button type="button" class="link-row" data-tx="${t.id}">${esc(t.desc)}</button>${t.example ? ' <span class="tag">example</span>' : ''}</td>
      <td><span class="catname">${catIcon(t.cat)}<span>${esc(CAT[t.cat].name)}</span></span></td>${pair ? `<td><span class="sw ${whoClass(whoOf(t))}"></span> ${esc(whoLabel(whoOf(t)))}</td>` : ''}
      <td class="num ${t.type === 'in' ? 'pos' : t.type === 'save' ? 'sv' : ''}"><b>${t.type === 'in' ? '+' : ''}${money(t.amt)}</b></td></tr>`).join('')}</tbody></table></div>
    ${entries.length > shown.length ? `<button type="button" class="btn more" data-more>Show ${Math.min(100, entries.length - shown.length)} more of ${entries.length - shown.length}</button>` : ''}`;

  const searchHad = document.activeElement && document.activeElement.id === 'dashQ';
  el.innerHTML = `<div class="dash">
    <div class="dash-head">
      <div><h1>Dashboard</h1><p class="muted">${esc(fromISO(from).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))} – ${esc(fromISO(to).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))} · ${list.length} entr${list.length === 1 ? 'y' : 'ies'}</p></div>
      <div class="dash-ctl">
        <label class="sr" for="dashRange">Period</label><select id="dashRange" class="input">${DASH_RANGES.map(([v, l]) => `<option value="${v}" ${d.range === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        ${d.range === 'custom' ? `<input type="date" id="dashFrom" class="input" value="${from}" aria-label="From"><input type="date" id="dashTo" class="input" value="${to}" aria-label="To">` : ''}
        ${pair ? `<div class="pills" role="group" aria-label="Whose">${['all'].concat(S.people, 'shared').map((w) => `<button type="button" class="pill" data-dash-who="${esc(w)}" aria-pressed="${d.who === w}">${w === 'all' ? 'Everyone' : `<span class="sw ${whoClass(w)}" style="margin-right:6px"></span>${esc(whoLabel(w))}`}</button>`).join('')}</div>` : ''}
        <button type="button" class="btn primary" data-dash-add>Add an entry</button>
        <button type="button" class="btn" data-export-csv>${window.TALLY_PWA ? 'Download CSV' : 'Copy as CSV'}</button>
      </div>
    </div>
    ${kpis}
    <div class="dgrid">
      <section class="dcard wide"><div class="sec-h"><h2>${months.length > 1 ? 'Month by month' : 'Day by day'}</h2><span class="hint">Hover or tap for figures</span></div>${trend}</section>
      <section class="dcard wide"><div class="sec-h"><h2>Where it goes${pair && d.who === 'all' ? ', by person' : ''}</h2><span class="hint">Click a heading to sort</span></div>${catTable}</section>
      ${sparks ? `<section class="dcard wide"><div class="sec-h"><h2>Category trends</h2><span class="hint">Top categories, month by month</span></div>${sparks}</section>` : ''}
      <section class="dcard"><div class="sec-h"><h2>Budgets this month</h2><a href="#budget">Edit</a></div>${budgets}</section>
      <section class="dcard"><div class="sec-h"><h2>Fixed costs and goals</h2><a href="#fixed">Fixed</a></div>
        <p class="dstat"><b>${moneyR(fixedOut)}</b> a month in bills and subscriptions${avgIn ? ` · <b>${Math.round((fixedOut / avgIn) * 100)}%</b> of average monthly income` : ''}</p>
        ${goals ? `<ul class="dlist">${goals}</ul>` : '<p class="muted">No savings goals yet. <a href="#budget">Add one</a></p>'}</section>
      <section class="dcard wide"><div class="sec-h"><h2>Shops</h2><span class="hint">Top 20 by your sort</span></div>
        <input class="search" id="dashQ" type="search" placeholder="Search shops, categories and entries" value="${esc(d.q)}" aria-label="Search">${merchTable}</section>
      <section class="dcard wide"><div class="sec-h"><h2>Entries</h2><span class="hint">${entries.length} in this period${q ? ' matching your search' : ''}</span></div>${entryTable}</section>
    </div>
  </div>`;
  if (searchHad) { const i = $('#dashQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

function dashCSV() {
  const [from, to] = dashRange(), q = ui.dash.q.trim().toLowerCase();
  const rows = dashTx(from, to).filter((t) => !q || (t.desc + ' ' + CAT[t.cat].name).toLowerCase().includes(q)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return ['Date,Description,Category,Type,Whose,Amount (GBP)'].concat(rows.map((t) => [fromISO(t.date).toLocaleDateString('en-GB'), t.desc, CAT[t.cat].name,
    t.type === 'in' ? 'Money in' : t.type === 'save' ? 'Saved' : 'Spent', isPair() ? whoLabel(whoOf(t)) : '', (t.type === 'in' ? '' : '-') + (t.amt / 100).toFixed(2)].map(cell).join(','))).join('\n');
}

document.addEventListener('click', (e) => {
  if (ui.tab !== 'dashboard') return;
  const t = e.target, d = ui.dash;
  let b;
  if ((b = t.closest('[data-dash-who]'))) { d.who = b.dataset.dashWho; d.sel.clear(); return renderDashboard(); }
  if ((b = t.closest('[data-cat-sort]'))) { d.catSort = b.dataset.catSort; return renderDashboard(); }
  if ((b = t.closest('[data-merch-sort]'))) { d.merchSort = b.dataset.merchSort; return renderDashboard(); }
  if ((b = t.closest('[data-tx-sort]'))) { d.txSort = b.dataset.txSort; return renderDashboard(); }
  if (t.closest('[data-more]')) { d.limit += 100; return renderDashboard(); }
  if (t.closest('[data-dash-add]')) return openQuickSheet();
  if (t.closest('[data-bulk-clear]')) { d.sel.clear(); return renderDashboard(); }
  if (t.closest('[data-bulk-del]')) {
    const ids = new Set(d.sel), removed = S.txns.filter((x) => ids.has(x.id));
    S.txns = S.txns.filter((x) => !ids.has(x.id)); d.sel.clear(); save(); refresh();
    return toast(`Deleted ${removed.length} entr${removed.length === 1 ? 'y' : 'ies'}`, () => { S.txns = S.txns.concat(removed); save(); refresh(); });
  }
  if (t.closest('[data-export-csv]')) {
    const csv = dashCSV();
    if (window.TALLY_PWA) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `budget-${dashRange().join('-to-')}.csv`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(csv).then(() => toast('Copied. Paste it into a spreadsheet.'), () => toast('Copy was blocked here'));
    return;
  }
});
document.addEventListener('change', (e) => {
  if (ui.tab !== 'dashboard') return;
  const t = e.target, d = ui.dash;
  if (t.id === 'dashRange') { d.range = t.value; d.sel.clear(); d.limit = 25; return renderDashboard(); }
  if (t.id === 'dashFrom' || t.id === 'dashTo') { d.from = $('#dashFrom').value || null; d.to = $('#dashTo').value || null; return renderDashboard(); }
  if (t.matches('[data-sel]')) { if (t.checked) d.sel.add(t.dataset.sel); else d.sel.delete(t.dataset.sel); return renderDashboard(); }
  if (t.matches('[data-sel-all]')) {
    const ids = [...document.querySelectorAll('[data-sel]')].map((x) => x.dataset.sel);
    ids.forEach((id) => (t.checked ? d.sel.add(id) : d.sel.delete(id)));
    return renderDashboard();
  }
  if ((t.id === 'bulkCat' || t.id === 'bulkWho') && t.value) {
    const ids = new Set(d.sel), before = S.txns.filter((x) => ids.has(x.id)).map((x) => Object.assign({}, x)), learnedBefore = Object.assign({}, S.learned);
    for (const x of S.txns) {
      if (!ids.has(x.id)) continue;
      if (t.id === 'bulkWho') { x.who = t.value; continue; }
      x.cat = t.value;
      x.type = t.value === 'income' ? 'in' : isSave(t.value) ? 'save' : 'out';
      if (x.mkey && x.type !== 'in') S.learned[x.mkey] = t.value; // remembered for those shops next time
    }
    save(); refresh();
    const label = t.id === 'bulkWho' ? whoLabel(t.value) : CAT[t.value].name;
    return toast(`${ids.size} entr${ids.size === 1 ? 'y' : 'ies'} changed to ${label}`, () => {
      const map = new Map(before.map((x) => [x.id, x]));
      S.txns = S.txns.map((x) => map.get(x.id) || x); S.learned = learnedBefore; save(); refresh();
    });
  }
});
document.addEventListener('input', (e) => { if (e.target.id === 'dashQ') { ui.dash.q = e.target.value; ui.dash.limit = 25; renderDashboard(); } });
