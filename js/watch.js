/* Watch — the terminal pane: the listener's event tape and the watch list, for the market in view and the whole desk.
 * The observe-and-notice half of a surfer's cycle, made visible: what is, when, and why it woke the listener.
 * Never "you should". A quiet tape is a reading ("still water"), not a fault.
 *
 * Source: /live/events.json, served by scripts/serve-live.py on 127.0.0.1 only and built in memory from the Perps
 * listener's private daily log; there is no such endpoint on the public preview, which says so. Contract (version 1):
 *   {version, epoch, stale_after, source, mode: full|sanitized, window_h, listener: {t, every_s, ticks, stalled},
 *    events: [{t, kind, level: default|high|urgent, market|null, source|null, text?, setup?}], problem}
 * Read only. Nothing here can place, cancel or change an order. */
import {LIVE_EVENTS} from './data.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const hhmm = (t) => new Date(t).toLocaleString('en-US', {timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit'});
const day = (t) => new Date(t).toLocaleString('en-US', {timeZone: 'America/New_York', month: 'short', day: 'numeric'});
export const KIND_LABEL = {zone_touch: 'zone touch', zone_exit: 'zone exit', armed_trigger: 'armed: trigger', armed_void: 'armed: void', armed_expired: 'armed: expired', target_hit: 'target', liq_distance: 'liq distance', funding_flip: 'funding flip', move_1h: '1h move', stall: 'feed stalled', recovered: 'feed back', desk_silent: 'desk silent'};
const KIND_MARK = {zone_touch: 'Z', zone_exit: 'z', armed_trigger: 'A!', armed_void: 'A×', armed_expired: 'A·', target_hit: 'T', liq_distance: 'L!', funding_flip: 'F', move_1h: '1h'};
const LEVEL_COLOR = {urgent: '#ff5c7a', high: '#f2b94b', default: '#8a94a6'};

export const W = {data: null, err: null, at: 0, filter: null, seen: new Set(), primed: false, timer: null};

/** Fetch the tape. Returns true when something new arrived. */
export async function poll() {
  if (!LIVE_EVENTS) return false;
  try {
    const r = await fetch(LIVE_EVENTS, {cache: 'no-store'}); if (!r.ok) throw new Error('events ' + r.status);
    const d = await r.json(); if (d.version !== 1) throw new Error('unknown events version ' + d.version);
    const before = W.data ? W.data.events.length + ':' + (W.data.events[0] || {}).t : ''; W.data = d; W.err = null; W.at = Date.now();
    return before !== d.events.length + ':' + (d.events[0] || {}).t;
  } catch (e) { W.err = e.message; return false; }
}

/** Events not seen before this page load, for a browser notification (urgent and high only; history never notifies). */
export function fresh() {
  if (!W.data) return []; const key = (e) => e.t + '|' + e.kind + '|' + (e.market || e.source || '');
  const out = W.primed ? W.data.events.filter(e => !W.seen.has(key(e)) && (e.level === 'urgent' || e.level === 'high')) : [];
  W.data.events.forEach(e => W.seen.add(key(e))); W.primed = true; return out;
}

export function heartbeatState() {
  if (!LIVE_EVENTS) return {state: 'public', text: 'no live feed here (public view): the tape runs only on the live desk, 127.0.0.1'};
  if (W.err && !W.data) return {state: 'down', text: 'the live desk did not answer: ' + W.err};
  const L = W.data.listener || {}; const t = Date.parse(L.t); const age = Date.now() - t;
  const stale = !(t > 0) || age > (W.data.stale_after || 180) * 1e3;
  return {state: stale ? 'stale' : 'ok', age, text: stale ? `the listener's heartbeat is ${t > 0 ? Math.round(age / 60e3) + ' min' : 'not'} old: it may be stopped (trading-assistant fortuna-heartbeat.sh --check)` : `listening · heartbeat ${Math.round(age / 1e3)} s ago · every ${L.every_s || 60} s · ${W.data.mode} detail · last ${W.data.window_h} h`};
}

/** Chart marks for one market: each event a short code above its bar, tinted by level (observations, not signals). */
export function marksFor(market, bars, candleAt) {
  if (!W.data || !bars.length) return []; const first = bars[0].t; const out = [];
  W.data.events.forEach(e => { if (e.market !== market || !KIND_MARK[e.kind]) return; const t = Date.parse(e.t); if (t < first) return; const j = candleAt(bars, t); if (j < 0) return;
    out.push({t: bars[j].t / 1000, price: bars[j].h, side: 'high', text: KIND_MARK[e.kind], color: LEVEL_COLOR[e.level] || LEVEL_COLOR.default}); });
  return out;
}

/** The pane. ctx: {state, market, mid(market) → feed-terms price, toFeed(v, market), atr(market), jump(market)} */
export function render(el, ctx) {
  if (!el) return; const hb = heartbeatState(); const S = ctx.state || {};
  const ev = W.data ? W.data.events : []; const kinds = [...new Set(ev.map(e => e.kind))];
  const shown = ev.filter(e => !W.filter || e.kind === W.filter);
  const here = ev.filter(e => e.market === ctx.market).length;
  let lastDay = '';
  const tape = shown.slice(0, 120).map(e => { const t = Date.parse(e.t); const d = day(t); const sep = d !== lastDay ? `<div class="tday">${esc(d)}</div>` : ''; lastDay = d;
    return `${sep}<div class="ev ${esc(e.level)}${e.market === ctx.market ? ' here' : ''}" ${e.market ? `data-m="${esc(e.market)}" role="button" tabindex="0"` : ''}><span class="tt">${hhmm(t)}</span><span class="k">${esc(KIND_LABEL[e.kind] || e.kind)}</span><b>${esc(e.market || e.source || '')}</b>${e.text ? `<span class="tx">${esc(e.text)}</span>` : ''}${e.setup ? `<small class="muted mono">${esc(e.setup)}</small>` : ''}</div>`; }).join('');
  const quiet = hb.state === 'ok' ? `<p class="still">Still water: no listener events in the last ${W.data.window_h} h. Quiet is a reading, not a fault; no wave is sometimes the right wave.</p>` : '';
  const WL = (S.watchlist || []).map(w => { const mid = ctx.mid(w.market); const atr = ctx.atr(w.market); const lo = ctx.toFeed(w.zone_lo, w.market), hi = ctx.toFeed(w.zone_hi, w.market);
    let dist = '—', cl = ''; if (mid != null && lo != null && hi != null) { if (mid >= Math.min(lo, hi) && mid <= Math.max(lo, hi)) { dist = 'inside'; cl = 'in'; } else { const edge = mid < Math.min(lo, hi) ? Math.min(lo, hi) : Math.max(lo, hi); const k = (edge - mid) / (atr || mid * .01); dist = `${k >= 0 ? '+' : ''}${k.toFixed(1)} ATR`; cl = Math.abs(k) < 1 ? 'near' : ''; } }
    return `<tr class="${w.market === ctx.market ? 'on' : ''}" data-m="${esc(w.market)}"><td><b>${esc(w.market)}</b> <span class="st ${esc(w.status)}">${esc(w.status)}</span></td><td>${esc(w.direction || '')}</td><td class="n ${cl}">${dist}</td></tr>`; }).join('');
  el.innerHTML = `<div class="hb ${hb.state}"><i></i>${esc(hb.text)}</div>
    ${W.data && W.data.problem ? `<p class="down">${esc(W.data.problem)}</p>` : ''}
    <h4>Watch list · distance to zone, live</h4>${WL ? `<table class="tb wl"><tr><th>market</th><th>side</th><th class="n">to zone</th></tr>${WL}</table>` : '<p>Nothing on Fortuna\'s watchlist right now.</p>'}
    ${LIVE_EVENTS ? `<h4>Event tape · ${ev.length} in ${W.data ? W.data.window_h : 24} h${here ? ` · ${here} on ${esc(ctx.market)}` : ''}</h4>
    ${kinds.length > 1 ? `<div class="chips"><button type="button" data-k="" class="${W.filter ? '' : 'on'}">all</button>${kinds.map(k => `<button type="button" data-k="${esc(k)}" class="${W.filter === k ? 'on' : ''}">${esc(KIND_LABEL[k] || k)}</button>`).join('')}</div>` : ''}
    ${W.filter && !shown.length ? `<p class="still">No ${esc(KIND_LABEL[W.filter] || W.filter)} events in the last ${W.data ? W.data.window_h : 24} h. <code>tape</code> shows every kind.</p>` : ''}${W.filter && kinds.length < 2 && shown.length ? `<p><small class="muted">showing ${esc(KIND_LABEL[W.filter] || W.filter)} only · <code>tape</code> shows every kind</small></p>` : ''}
    <div class="tape">${tape || (W.filter ? '' : quiet)}</div>` : ''}
    <p><small class="muted">The Perps listener's events, read from its private log by the live desk on this Mac and kept in this tab only. Zones are in MFP terms, shown against the feed's live mid with the venue offset. Read only: nothing here sends an order. <code>tape</code> · <code>tape move_1h</code> · <code>live</code></small></p>`;
  el.querySelectorAll('.chips button').forEach(b => b.addEventListener('click', () => { W.filter = b.dataset.k || null; render(el, ctx); }));
  el.querySelectorAll('[data-m]').forEach(r => { const go = () => ctx.jump(r.dataset.m); r.addEventListener('click', go); r.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); });
}
