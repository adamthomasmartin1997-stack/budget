const TP = window.TallyParser;
const CATS = TP.CATEGORIES;
const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));
const SPEND_CATS = CATS.filter((c) => !c.income && !c.save);
const OUT_CATS = CATS.filter((c) => !c.income);
const isSave = (id) => !!(CAT[id] && CAT[id].save);
const saveWord = (id) => (id === 'invest' ? 'invested' : 'saved');
const KEY = 'tally.v1';

const $ = (s, el) => (el || document).querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GBP = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const GBP0 = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const money = (p) => GBP.format((p || 0) / 100);
// Summaries round to the pound from £10 up (£511, not £511.09); individual entries keep their pence via money().
const moneyR = (p) => (Math.abs(p) % 100 === 0 || Math.abs(p) >= 1000 ? GBP0.format(Math.round(p / 100)) : GBP.format(p / 100));
const iso = TP.iso;
const todayISO = () => iso(new Date());
const fromISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (s, n) => { const d = fromISO(s); d.setDate(d.getDate() + n); return iso(d); };
const monthOf = (s) => s.slice(0, 7);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const catStyle = (id) => `style="--h:${(CAT[id] || CAT.other).hue}"`;
// Category line icons, drawn for this app on a 24px grid
const CAT_ICONS = {
  groceries: '<path d="M4 9h16l-1.6 10.2a1 1 0 0 1-1 .8H6.6a1 1 0 0 1-1-.8zM8.5 9 11 4.5M15.5 9 13 4.5M9.5 13v3.5M14.5 13v3.5"/>',
  eating: '<path d="M7 3v7a2 2 0 0 0 2-2V3M7 10a2 2 0 0 1-2-2V3M7 10v11M17 21V3c-2.2 1-3.4 3.8-3.4 7.2V12H17"/>',
  transport: '<path d="M4 15.5 5.8 9a2 2 0 0 1 2-1.5h8.4a2 2 0 0 1 2 1.5l1.8 6.5v3h-16zM4 15.5h16M7 18.5v2M17 18.5v2"/><circle cx="7.6" cy="15.5" r=".2"/><circle cx="16.4" cy="15.5" r=".2"/>',
  bills: '<path d="M6 3h12v18l-2.4-1.6L13.2 21 12 20l-1.2 1-2.4-1.6L6 21zM9 8h6M9 11.5h6M9 15h3.5"/>',
  home: '<path d="M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H14v-5.5h-4V20H4.5a.5.5 0 0 1-.5-.5z"/>',
  shopping: '<path d="M5.5 8h13l-1 12.2a1 1 0 0 1-1 .8h-9a1 1 0 0 1-1-.8zM9 10V7a3 3 0 0 1 6 0v3"/>',
  fun: '<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14.5 7v2M14.5 11v2M14.5 15v2"/>',
  subs: '<path d="M17 3l3 3-3 3M20 6H8.5A4.5 4.5 0 0 0 4 10.5V11M7 21l-3-3 3-3M4 18h11.5a4.5 4.5 0 0 0 4.5-4.5V13"/>',
  health: '<path d="M12 20.5s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.6c0 5.7-7.5 10.3-7.5 10.3z"/>',
  personal: '<circle cx="6.5" cy="6.5" r="2.6"/><circle cx="6.5" cy="17.5" r="2.6"/><path d="M8.6 8.2 20 18M8.6 15.8 20 6"/>',
  travel: '<path d="M21 3.5 3 10.8l7 2.6 2.7 7.1zM10 13.4l4.3-4.3"/>',
  gifts: '<path d="M4.5 11h15v9h-15zM3.5 7.5h17V11h-17zM12 7.5V20M12 7.5C11 4 7 4 7.5 6.2 8 7.5 12 7.5 12 7.5zM12 7.5c1-3.5 5-3.5 4.5-1.3-.5 1.3-4.5 1.3-4.5 1.3z"/>',
  kids: '<path d="M12 3.5a5 5 0 0 1 5 5c0 4.3-5 7.5-5 7.5s-5-3.2-5-7.5a5 5 0 0 1 5-5zM12 16c-.8 1.6.8 2.4 0 4.5"/>',
  pets: '<circle cx="6.5" cy="10" r="1.7"/><circle cx="10" cy="6" r="1.7"/><circle cx="14.5" cy="6" r="1.7"/><circle cx="18" cy="10" r="1.7"/><path d="M8 17.2C8 14.3 10 12 12.2 12s4.2 2.3 4.2 5.2c0 2-2 2.8-4.2 2.1-2.2.7-4.2-.1-4.2-2.1z"/>',
  other: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
  savings: '<path d="M8 3.5h8M9 3.5v2.3C6.8 7 5.5 9 5.5 11.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-7.5c0-2.5-1.3-4.5-3.5-5.7V3.5M9.5 13.5h5"/>',
  invest: '<path d="M4 18.5l5.5-6.5 4 3.2L20 7.5M15 7.5h5v5"/>',
  income: '<path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4 19.5h16"/>',
};
const catIcon = (id, cls) => `<svg class="${cls || 'cico'}" viewBox="0 0 24 24" aria-hidden="true" ${catStyle(id)}>${CAT_ICONS[id] || CAT_ICONS.other}</svg>`;
// Categories are shown by icon; their colours are kept for charts only
const dot = (id) => catIcon(id);

function dateLabel(s, long) {
  const t = todayISO();
  if (s === t) return 'Today';
  if (s === addDays(t, -1)) return 'Yesterday';
  const d = fromISO(s);
  const diff = Math.round((fromISO(t) - d) / 864e5);
  if (diff > 1 && diff < 7) return d.toLocaleDateString('en-GB', { weekday: long ? 'long' : 'short' }) + (long ? '' : ' ' + d.getDate());
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-GB', Object.assign({ day: 'numeric', month: 'short' }, sameYear ? {} : { year: 'numeric' }, long ? { weekday: 'short' } : {}));
}
const monthName = (ym, withYear) => fromISO(ym + '-01').toLocaleDateString('en-GB', withYear ? { month: 'long', year: 'numeric' } : { month: 'long' });
