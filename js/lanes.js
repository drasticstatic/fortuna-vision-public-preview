/* Lanes — the strip at the top of Treasury mode's Desk tab: is each of Fortuna's desks awake, and when did it last speak?
 * Public, costume-safe sources only (PENDING-TASKS, round four, item 1):
 *  - the Perps listener's TRIMMED heartbeat, listener.json beside the terminal's data: time, cadence, counts, stalled
 *    sources, the last event's kind. Never `feeds`, never a price (trading-assistant scripts/listener.py, trim_heartbeat).
 *  - the ARB lane's nightly public snapshot (js/dexarb.js load(), shared, so it is fetched once).
 *  - the lane notes Fortuna keeps in the terminal's state.json (`lanes`).
 * Staleness is the strip's only judgement, as in my-template's runbook tray: age against an expected cadence. */
import {json} from './data.js';
import {load as arbSnapshot} from './dexarb.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const when = (t) => t ? new Date(t).toLocaleString('en-US', {timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) + ' ET' : '—';
const ago = (ms) => ms == null ? '—' : ms < 90e3 ? Math.round(ms / 1e3) + ' s ago' : ms < 90 * 60e3 ? Math.round(ms / 60e3) + ' min ago' : ms < 48 * 36e5 ? (ms / 36e5).toFixed(1) + ' h ago' : Math.round(ms / 864e5) + ' days ago';
export const MONITOR = 'https://drasticstatic.github.io/monitoring-outputs-thef-public/';
let HB = null, HB_AT = 0;

async function heartbeat() {
  if (HB && Date.now() - HB_AT < 30e3) return HB;
  HB = await json('listener.json'); HB_AT = Date.now(); return HB;
}

/** One row: a mark (● awake, ◐ stale, ○ unknown), a name, what it says, and how old the word is. */
function row(mark, tint, name, line, age, link) {
  return `<div class="lane ${tint}"><span class="mk" aria-hidden="true">${mark}</span><b>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${esc(name)}</a>` : esc(name)}</b><small class="age">${esc(age)}</small><span class="ln">${line}</span></div>`;
}

export async function lanesHtml(state) {
  const now = Date.now(); const rows = [];
  // 1. the Perps listener
  try {
    const h = await heartbeat(); const t = Date.parse(h.t); const every = (h.every_s || 60) * 1e3; const stale = !(t > 0) || now - t > Math.max(180e3, every * 3);
    const stalled = (h.stalled || []).length;
    rows.push(row(stale ? '◐' : stalled ? '◐' : '●', stale ? 'stale' : stalled ? 'warn' : 'ok', 'Perps listener',
      `${stale ? 'quiet longer than its cadence: it may be stopped' : 'listening'} · every ${Math.round(every / 1e3)} s · ${h.ticks ?? '—'} ticks · ${h.events ?? 0} event${h.events === 1 ? '' : 's'} · ${h.armed ?? 0} armed${stalled ? ` · <span class="down">${stalled} source${stalled > 1 ? 's' : ''} stalled</span>` : ''}${h.last_event ? ` · last: ${esc(String(h.last_event).split(' ')[0])}` : ''}`,
      ago(now - t), MONITOR + 'perps/'));
  } catch (e) { rows.push(row('○', 'stale', 'Perps listener', 'heartbeat unavailable from this data source', '—', MONITOR + 'perps/')); }
  // 2. the ARB lane
  try {
    const d = await arbSnapshot(); const t = Date.parse(d.generatedAt); const e = d.edge || {}; const stale = !(t > 0) || now - t > 30 * 36e5;
    rows.push(row(stale ? '◐' : '●', stale ? 'stale' : 'ok', 'DEX-arb lane', `${esc(d.mode || 'monitor-only')} · ${e.polls ?? '—'} polls · ${e.cleared ?? 0} cleared costs · ${e.wouldFire ?? 0} would fire`, ago(now - t), 'https://drasticstatic.github.io/trading-bot-arbitrage-public/'));
  } catch (e) { rows.push(row('○', 'stale', 'DEX-arb lane', 'snapshot unavailable right now', '—')); }
  // 3. the notes Fortuna keeps about each lane
  (state && state.lanes || []).forEach(l => { const t = Date.parse(l.asof); const old = !(t > 0) || now - t > 7 * 864e5;
    rows.push(row(old ? '○' : '·', old ? 'note old' : 'note', l.name, `${esc(l.status || '')}${l.what ? ' · ' + esc(String(l.what).slice(0, 110)) : ''}`, t > 0 ? 'note of ' + when(t) : '—', l.url || l.repo)); });
  return `<h4>Lanes · is each desk awake?</h4><div class="lanes">${rows.join('')}</div>
    <p><small class="muted">● awake · ◐ quiet longer than its cadence · ○ unknown or an old note. Public sources only: the listener's trimmed heartbeat (counts and kinds, never a feed or a price), the ARB lane's nightly snapshot, the terminal's lane notes. <a href="${MONITOR}" target="_blank" rel="noopener">Monitoring pages</a>.</small></p>`;
}
