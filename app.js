(function (root) {
  'use strict';
  const dash = '—';
  function ago(fromMs, nowMs) {
    const delta = Number(nowMs) - Number(fromMs);
    if (!Number.isFinite(delta) || delta < 60000) return 'щойно';
    const mins = Math.floor(delta / 60000);
    if (mins < 60) return mins + ' хв';
    const hours = Math.floor(mins / 60), rest = mins % 60;
    if (hours < 24) return hours + ' год' + (rest ? ' ' + rest + ' хв' : '');
    return Math.floor(hours / 24) + ' дн';
  }
  function validDate(x) { const n = typeof x === 'number' ? x : Date.parse(x); return Number.isFinite(n) ? n : null; }
  function timeOf(x) { const n = validDate(x); return n === null ? dash : new Date(n).toLocaleTimeString('uk-UA', {hour:'2-digit', minute:'2-digit', hour12:false}); }
  // «Сьогодні 08:05», «Вчора 19:30», «27.11 07:00» (місцевий час телефона).
  function dayTime(x, nowMs, today) {
    const n = validDate(x); if (n === null) return dash;
    const z = v => String(v).padStart(2, '0'), d = new Date(n), now = new Date(nowMs);
    const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    const day = days === 0 ? today : days === 1 ? 'Вчора' : z(d.getDate()) + '.' + z(d.getMonth() + 1);
    return (day ? day + ' ' : '') + timeOf(n);
  }
  function view(s, nowMs) {
    s = s && typeof s === 'object' ? s : {};
    const p = s.place && typeof s.place === 'object' ? s.place : null;
    const updated = validDate(s.updated), driving = s.driving === true;
    let title;
    const stopped = driving && s.handbrake === true;
    if (!p) title = 'Місце ще невідоме';
    else if (stopped) title = 'Зупинилось о ' + timeOf(p.at || s.updated);
    else if (driving && updated !== null && Math.abs(nowMs - updated) <= 600000) title = 'Авто в дорозі';
    else if (driving) title = 'Авто ще їхало';
    else title = 'Припарковано о ' + timeOf(p.at || s.updated);
    const parts = [];
    if (p && typeof p.town === 'string' && p.town.trim()) parts.push(p.town.trim());
    if (p && p.approx === true) parts.push('приблизно');
    if (p && stopped) parts.push('запалювання увімкнене');
    if (p && (!driving || stopped)) { const at = validDate(p.at || s.updated); if (at !== null && nowMs - at >= 60000) parts.push('стоїть ' + ago(at, nowMs)); }
    if (p && driving && title === 'Авто ще їхало') parts.push('остання точка о ' + timeOf(p.at || s.updated));
    const num = x => typeof x === 'number' && Number.isFinite(x);
    const tiles = [
      {label:'Запас ходу', value:num(s.range)?String(Math.round(s.range)):dash, unit:num(s.range)?'км':''},
      {label:'Пробіг', value:num(s.total)?new Intl.NumberFormat('uk-UA',{maximumFractionDigits:0}).format(s.total):dash, unit:num(s.total)?'км':''},
      {label:'Надворі', value:num(s.outTemp)?(s.outTemp < 0 ? '−' : '+')+Math.round(Math.abs(s.outTemp)):dash, unit:num(s.outTemp)?'°C':''},
      {label:'Ручник', value:typeof s.handbrake==='boolean'?(s.handbrake?'увімкнений':'знятий'):dash, unit:''}
    ];
    const trips = Array.isArray(s.trips) ? s.trips.slice(0,10).filter(t=>t&&typeof t==='object').map(t=>{
      const km = num(t.km) ? String(t.km).replace('.', ',') : dash;
      const min = num(t.min) ? String(Math.round(t.min)) : dash;
      const speed = num(t.km) && num(t.min) && t.min > 0 ? Math.round(t.km / t.min * 60) + ' км/год' : '';
      return {when:dayTime(t.start, nowMs, 'Сьогодні'), what:km+' км · '+min+' хв', speed};
    }) : [];
    // За тиждень: лише поїздки, що почалися в останні 7 діб.
    const recent = Array.isArray(s.trips) ? s.trips.filter(t => t && num(t.km) && validDate(t.start) !== null &&
      nowMs - validDate(t.start) >= 0 && nowMs - validDate(t.start) <= 7 * 864e5) : [];
    const n = recent.length, sum = Math.round(recent.reduce((a, t) => a + t.km, 0) * 10) / 10;
    const word = n % 10 === 1 && n % 100 !== 11 ? 'поїздка' : [2,3,4].includes(n % 10) && ![12,13,14].includes(n % 100) ? 'поїздки' : 'поїздок';
    const week = n ? String(sum).replace('.', ',') + ' км · ' + n + ' ' + word + ' за тиждень' : '';
    // Запас ходу смужкою: повний бак — близько 650 км.
    const range = num(s.range) ? {pct: Math.max(0, Math.min(100, Math.round(s.range / 650 * 100))),
      level: s.range < 50 ? 'critical' : s.range < 100 ? 'low' : 'ok'} : null;
    return {title, sub:parts.join(' · '), updated: updated === null ? '' : 'дані від ' + dayTime(updated, nowMs, '').replace('Вчора', 'вчора'), tiles, trips, week, range, state: !p ? 'none' : stopped ? 'stop' : driving ? 'drive' : 'park'};
  }
  function destFile(lat, lon, date) {
    const z=n=>String(n).padStart(2,'0');
    const path='inbox/'+date.getFullYear()+z(date.getMonth()+1)+z(date.getDate())+'-'+z(date.getHours())+z(date.getMinutes())+z(date.getSeconds())+'.json';
    return {path, json:JSON.stringify({v:1,text:null,lat,lon,name:null,sent:date.toISOString()})};
  }
  function walkUrl(lat,lon) { return 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(String(lat))+','+encodeURIComponent(String(lon))+'&travelmode=walking'; }
  function errorText(status) { if(status===401||status===403)return 'Ключ не підходить'; if(status===404)return 'Даних ще немає'; if(status===0)return 'Немає інтернету'; return 'Помилка GitHub '+String(status); }
  // Чому зараз не можна надіслати точку: немає налаштувань, попередня ще летить, або '' — можна.
  function shareText(p) { return 'Моє авто тут: https://maps.google.com/?q=' + p.lat + ',' + p.lon; }
  function sendProblem(repo, token, busy) { return !repo || !token ? 'setup' : busy ? 'busy' : ''; }
  root.MA={ago,view,destFile,walkUrl,errorText,sendProblem,shareText};
  if (typeof document !== 'undefined') init();
  function init() {
    const $ = id => document.getElementById(id);
    const safeGet = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
    const safeSet = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (_) {} };
    const api = (repo, path) => 'https://api.github.com/repos/' + repo.split('/').map(encodeURIComponent).join('/') + '/contents/' +
      path.split('/').map(encodeURIComponent).join('/');
    let map, parkMarker, destMarker, centered = '', destination = null, sending = false, current = null, place = null, toastTimer = 0;

    function setText(el, v) { el.textContent = typeof v === 'string' ? v : dash; }
    function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
    function showSetup(open) { $('setup').hidden = !open; $('settings').hidden = true; }
    function toast(text, bad) {
      const t = $('toast'); t.textContent = text; t.className = 'toast show' + (bad ? ' bad' : '');
      clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = 'toast'; }, 3500);
    }
    function problem(text) { setText($('status'), text); $('status').hidden = !text; }

    function render(s) {
      current = s;
      const v = view(s, Date.now());
      setText($('title'), v.title); setText($('sub'), v.sub); setText($('updated'), v.updated);
      const p = s && s.place && typeof s.place === 'object' && Number.isFinite(s.place.lat) && Number.isFinite(s.place.lon) &&
        Math.abs(s.place.lat) <= 90 && Math.abs(s.place.lon) <= 180 && !(s.place.lat === 0 && s.place.lon === 0) ? s.place : null;
      place = p;
      $('chip').className = 'chip ' + v.state;
      setText($('chip-text'), {none: 'немає даних', stop: 'зупинилось', drive: 'в дорозі', park: 'припарковано'}[v.state]);

      const tiles = $('tiles'); tiles.replaceChildren();
      v.tiles.forEach((t, i) => {
        const a = el('article', 'tile glass' + (i === 0 ? ' wide' : i === 3 ? ' wide row' : ''));
        const head = el('div', 'tile-head');
        head.append(el('span', 'ico ico-' + ['fuel', 'odo', 'temp', 'brake'][i]), el('span', 'tile-label', t.label));
        const val = el('div', 'tile-value', t.value);
        if (t.unit) val.append(el('small', '', ' ' + t.unit));
        a.append(head, val);
        if (i === 0 && v.range) {
          const bar = el('div', 'bar ' + v.range.level), fill = el('i');
          fill.style.width = v.range.pct + '%'; bar.append(fill); a.append(bar);
          if (v.range.level !== 'ok') a.append(el('div', 'tile-note', v.range.level === 'critical' ? 'Терміново заправитись' : 'Час заправитись'));
        }
        tiles.append(a);
      });

      setText($('week'), v.week); $('week').hidden = !v.week;
      const trips = $('trips'); trips.replaceChildren();
      if (!v.trips.length) trips.append(el('div', 'empty', 'Поїздок ще немає'));
      v.trips.forEach(t => {
        const row = el('div', 'trip'), right = el('div', 'trip-what', t.what);
        if (t.speed) right.append(el('span', 'trip-speed', t.speed));
        row.append(el('div', 'trip-when', t.when), right); trips.append(row);
      });

      showMap();
      if (parkMarker) { map.removeLayer(parkMarker); parkMarker = null; }
      $('actions').hidden = !p;
      if (p) {
        parkMarker = L.marker([p.lat, p.lon], {icon: pin('parking-marker', 'P')}).addTo(map);
        const at = p.lat + ',' + p.lon;
        if (at !== centered) { centered = at; map.setView([p.lat, p.lon], 16); }
        $('route').href = walkUrl(p.lat, p.lon);
      }
    }
    function pin(className, html) { return L.divIcon({className, html, iconSize: [36, 36], iconAnchor: [18, 18]}); }
    function showMap() {
      if (map) return;
      map = L.map($('map'), {zoomControl: false, tapHold: true}).setView([48.5, 31.2], 5);
      map.attributionControl.setPrefix(false);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution: '© OpenStreetMap', maxZoom: 19}).addTo(map);
      map.on('contextmenu', e => {
        destination = e.latlng;
        if (destMarker) map.removeLayer(destMarker);
        destMarker = L.marker(destination, {icon: pin('dest-marker', '')}).addTo(map);
        $('dest-actions').hidden = false;
      });
    }

    async function refresh() {
      const repo = safeGet('ma.repo'), token = safeGet('ma.token');
      if (!repo || !token) { showSetup(true); return; }
      $('refresh').classList.add('spin');
      try {
        const r = await fetch(api(repo, 'state.json'), {headers: {Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.raw+json'}, cache: 'no-store'});
        if (!r.ok) throw {status: r.status};
        const data = await r.json();
        if (!data || typeof data !== 'object') throw {status: 0};
        safeSet('ma.last', JSON.stringify(data)); render(data); problem('');
      } catch (e) {
        const last = safeGet('ma.last');
        if (last) { try { render(JSON.parse(last)); } catch (_) {} }
        problem(errorText(e && e.status || 0));
      } finally { $('refresh').classList.remove('spin'); }
    }

    $('setup-form').addEventListener('submit', e => {
      e.preventDefault();
      const repo = $('repo').value.trim(), token = $('token').value.trim();
      if (!repo || !token) return;
      safeSet('ma.repo', repo); safeSet('ma.token', token); showSetup(false); refresh();
    });
    $('open-settings').addEventListener('click', () => {
      $('settings').hidden = false; $('repo-edit').value = safeGet('ma.repo') || ''; $('token-edit').value = '';
      $('settings').scrollIntoView({behavior: 'smooth'});
    });
    $('settings-form').addEventListener('submit', e => {
      e.preventDefault();
      const repo = $('repo-edit').value.trim() || null;
      if (repo !== safeGet('ma.repo')) { safeSet('ma.last', null); centered = ''; render(null); }
      safeSet('ma.repo', repo);
      if ($('token-edit').value.trim()) safeSet('ma.token', $('token-edit').value.trim());
      $('settings').hidden = true; refresh();
    });
    $('clear-key').addEventListener('click', () => { safeSet('ma.token', null); safeSet('ma.last', null); centered = ''; render(null); showSetup(true); });
    $('refresh').addEventListener('click', refresh);
    $('share').addEventListener('click', async () => {
      if (!place) return;
      const text = shareText(place);
      try {
        if (navigator.share) await navigator.share({text});
        else { await navigator.clipboard.writeText(text); toast('Посилання скопійовано'); }
      } catch (_) {}
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    setInterval(() => { if (!document.hidden && current) render(current); }, 60000); // «стоїть …» оновлюється саме
    $('cancel-dest').addEventListener('click', () => {
      destination = null; $('dest-actions').hidden = true;
      if (destMarker) { map.removeLayer(destMarker); destMarker = null; }
    });
    $('send-dest').addEventListener('click', async () => {
      if (!destination) return;
      const repo = safeGet('ma.repo'), token = safeGet('ma.token'), why = sendProblem(repo, token, sending);
      if (why) { if (why === 'setup') showSetup(true); return; }
      sending = true; $('send-dest').disabled = true;
      const d = destFile(destination.lat, destination.lng, new Date());
      try {
        const bytes = new TextEncoder().encode(d.json); let binary = '';
        bytes.forEach(b => binary += String.fromCharCode(b));
        const r = await fetch(api(repo, d.path), {method: 'PUT',
          headers: {Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json'},
          body: JSON.stringify({message: 'dest', content: btoa(binary)})});
        if (!r.ok) throw {status: r.status};
        toast('Надіслано в авто'); $('dest-actions').hidden = true;
        map.removeLayer(destMarker); destMarker = null; destination = null;
      } catch (e) { toast(errorText(e && e.status || 0), true); }
      finally { sending = false; $('send-dest').disabled = false; }
    });
    render(null);
    const last = safeGet('ma.last');
    if (last) { try { render(JSON.parse(last)); } catch (_) {} }
    refresh();
  }
})(typeof window!=='undefined'?window:globalThis);
