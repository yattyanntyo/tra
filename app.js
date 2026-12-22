"use strict";
/*
 * 三枚橋〜獨協大学前〈草加松原〉〜草加 経路案内 (えれサイト4 ライブデータ版)
 *
 * 旧版は時刻表を静的データ (timetable.json 約5.4MB) として埋め込んでいたが、
 * 本版は検索のたびにえれサイト4のAPIから取得する。
 *  - ダイヤ改正・祝日ダイヤは自動で追従する (get_today_dia_pattern)
 *  - 番線・車両形式/両数・運休情報を表示・反映できる
 *  - 直通列車 (列番が変わる区間) は乗換なしとして扱う
 * 注意: えれサイトは時刻表ベースのため、遅延・運転見合わせ等の
 *       リアルタイム運行情報は反映されない。
 */
const API = "https://www.elesite-next.com/fastapi";
const ROSEN = "tobu_isesaki_nikko";

// 収録駅 (order は旧版と同じ並び。分岐区間は小数で表現)
// routes: 駅時刻表APIに渡す route_id (44=伊勢崎線, 49=小泉線 館林〜西小泉,
//         51=桐生線・小泉線 東小泉〜太田)。複数路線が乗り入れる駅は両方引く。
const STATIONS = [
  { id: "sanmaibashi", name: "三枚橋", ele: "三枚橋", order: 0, routes: [51] },
  { id: "ota", name: "太田", ele: "太田", order: 1, routes: [44, 51] },
  { id: "nikkawa", name: "韮川", ele: "韮川", order: 2, routes: [44] },
  { id: "noshu-yamabe", name: "野州山辺", ele: "野州山辺", order: 3, routes: [44] },
  { id: "ashikagashi", name: "足利市", ele: "足利市", order: 4, routes: [44] },
  { id: "tobu-izumi", name: "東武和泉", ele: "東武和泉", order: 5, routes: [44] },
  { id: "fukui", name: "福居", ele: "福居", order: 6, routes: [44] },
  { id: "agata", name: "県", ele: "県", order: 7, routes: [44] },
  { id: "tatara", name: "多々良", ele: "多々良", order: 8, routes: [44] },
  { id: "tatebayashi", name: "館林", ele: "館林", order: 9, routes: [44, 49] },
  { id: "narushima", name: "成島", ele: "成島", order: 8.8, routes: [49] },
  { id: "hon-nakano", name: "本中野", ele: "本中野", order: 8.6, routes: [49] },
  { id: "shinozuka", name: "篠塚", ele: "篠塚", order: 8.4, routes: [49] },
  { id: "higashi-koizumi", name: "東小泉", ele: "東小泉", order: 8.0, routes: [49, 51] },
  { id: "koizumimachi", name: "小泉町", ele: "小泉町", order: 7.9, routes: [49] },
  { id: "nishi-koizumi", name: "西小泉", ele: "西小泉", order: 7.8, routes: [49] },
  { id: "ryumai", name: "竜舞", ele: "竜舞", order: 7.7, routes: [51] },
  { id: "morinjimae", name: "茂林寺前", ele: "茂林寺前", order: 10, routes: [44] },
  { id: "kawamata", name: "川俣", ele: "川俣", order: 11, routes: [44] },
  { id: "hanyu", name: "羽生", ele: "羽生", order: 12, routes: [44] },
  { id: "minami-hanyu", name: "南羽生", ele: "南羽生", order: 13, routes: [44] },
  { id: "kazo", name: "加須", ele: "加須", order: 14, routes: [44] },
  { id: "hanasaki", name: "花崎", ele: "花崎", order: 15, routes: [44] },
  { id: "washinomiya", name: "鷲宮", ele: "鷲宮", order: 16, routes: [44] },
  { id: "kuki", name: "久喜", ele: "久喜", order: 17, routes: [44] },
  { id: "wado", name: "和戸", ele: "和戸", order: 18, routes: [44] },
  { id: "tobu-dobutsukoen", name: "東武動物公園", ele: "東武動物公園", order: 19, routes: [44] },
  { id: "himemiya", name: "姫宮", ele: "姫宮", order: 20, routes: [44] },
  { id: "kita-kasukabe", name: "北春日部", ele: "北春日部", order: 21, routes: [44] },
  { id: "kasukabe", name: "春日部", ele: "春日部", order: 22, routes: [44] },
  { id: "ichinowari", name: "一ノ割", ele: "一ノ割", order: 23, routes: [44] },
  { id: "takesato", name: "武里", ele: "武里", order: 24, routes: [44] },
  { id: "sengendai", name: "せんげん台", ele: "せんげん台", order: 25, routes: [44] },
  { id: "obukuro", name: "大袋", ele: "大袋", order: 26, routes: [44] },
  { id: "kita-koshigaya", name: "北越谷", ele: "北越谷", order: 27, routes: [44] },
  { id: "koshigaya", name: "越谷", ele: "越谷", order: 28, routes: [44] },
  { id: "shin-koshigaya", name: "新越谷", ele: "新越谷", order: 29, routes: [44] },
  { id: "gamou", name: "蒲生", ele: "蒲生", order: 30, routes: [44] },
  { id: "shinden", name: "新田", ele: "新田", order: 31, routes: [44] },
  { id: "dokkyo", name: "獨協大学前〈草加松原〉", ele: "獨協大学前", order: 32, routes: [44] },
  { id: "soka", name: "草加", ele: "草加", order: 33, routes: [44] },
];
const ST_BY_ID = Object.fromEntries(STATIONS.map(s => [s.id, s]));
const ID_BY_ELE = Object.fromEntries(STATIONS.map(s => [s.ele, s.id]));

// えれサイトの行先略称を正式名称に展開
const DEST_EXPAND = {
  "動物公園": "東武動物公園", "鬼怒温": "鬼怒川温泉", "宇都宮": "東武宇都宮",
  "元・中": "元町・中華街", "日光/鬼温": "東武日光・鬼怒川温泉",
  "日光/田島": "東武日光・会津田島",
};
const expandDest = d => DEST_EXPAND[String(d || "").trim()] || String(d || "").trim();

// 特急料金・座席指定が必要な種別 (既定では除外し、チェック時のみ含める)
// 乗換候補として展開する駅 (急行停車駅・分岐駅)。終着駅では常に展開する。
// 全駅で展開すると取得列車数が膨大になるための絞り込みで、
// 同方向の普通同士の乗換が有利になる場面は終着接続以外ほぼない。
const TRANSFER_STATIONS = new Set([
  "soka", "shin-koshigaya", "kita-koshigaya", "kasukabe",
  "tobu-dobutsukoen", "kuki", "tatebayashi", "ota", "higashi-koizumi",
]);
const LIMITED_RE = /りょうもう|スペーシア|リバティ|きぬ|けごん|しもつけ|あかぎ|きりふり|ゆのさと|ライナー|THライナー/;

function toMin(t) { if (!t) return null; const p = String(t).split(":"); return (+p[0]) * 60 + (+p[1]); }
function toStr(m) { return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }

// ---- API取得 (同時実行数を絞り、検索内キャッシュ付き) ----
const cache = new Map();
let inflight = 0; const waiters = [];
async function limited(fn) {
  if (inflight >= 16) await new Promise(r => waiters.push(r));
  inflight++;
  try { return await fn(); }
  finally { inflight--; const w = waiters.shift(); if (w) w(); }
}
// 取得結果はURL単位でブラウザにも保存し、同じ日の再検索を速くする。
// URLに日付とダイヤIDが含まれるため、運休情報が古いまま残ることはない。
const LS_PREFIX = "tg1:";
function lsGet(url) {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(LS_PREFIX + url);
    return raw ? JSON.parse(raw).v : null;
  } catch (e) { return null; }
}
function lsSet(url, v) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(LS_PREFIX + url, JSON.stringify({ t: Date.now(), v }));
    const keys = Object.keys(localStorage).filter(k => k.startsWith(LS_PREFIX));
    if (keys.length > 400) {
      keys.map(k => [k, (JSON.parse(localStorage.getItem(k)) || {}).t || 0])
        .sort((a, b) => a[1] - b[1])
        .slice(0, keys.length - 400)
        .forEach(([k]) => localStorage.removeItem(k));
    }
  } catch (e) { /* 容量不足などは無視 */ }
}
async function fetchJson(path, params) {
  const q = new URLSearchParams(params).toString();
  const url = `${API}/${path}?${q}`;
  if (cache.has(url)) return cache.get(url);
  const saved = lsGet(url);
  if (saved !== null) { cache.set(url, Promise.resolve(saved)); return saved; }
  const p = limited(async () => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`API ${r.status}`);
    return r.json();
  });
  cache.set(url, p);
  try { const v = await p; lsSet(url, v); return v; }
  catch (e) { cache.delete(url); throw e; }
}

async function diaPattern(dateStr) {
  const j = await fetchJson("get_today_dia_pattern", { rosen_code: ROSEN, select_date: dateStr });
  return { dayId: j.day_id, name: String(j.name || "") };
}

// 駅の発車一覧 (指定した時間帯の各時について、両方向分をまとめて返す)
async function stationDepartures(stationId, dateStr, dayId, fromMin, toMinLimit) {
  const st = ST_BY_ID[stationId];
  const hours = [];
  for (let h = Math.floor(fromMin / 60); h <= Math.floor(toMinLimit / 60); h++) hours.push(h);
  const jobs = [];
  for (const routeId of st.routes) {
    for (const h of hours) {
      jobs.push(fetchJson("get_st_timetable", {
        rosen_code: ROSEN, station: st.ele, select_hour: h,
        select_date: dateStr, day_id: dayId, route_id: routeId,
      }).catch(() => null));
    }
  }
  const seen = new Set(); const out = [];
  for (const j of await Promise.all(jobs)) {
    if (!j) continue;
    for (const key of ["nobori_timetable", "kudari_timetable"]) {
      for (const t of j[key] || []) {
        if (!t || t.is_unkyu || t.shubetsu === "回送") continue;
        const dep = toMin(t.train_time);
        if (dep === null || dep < fromMin || dep > toMinLimit) continue;
        const sig = `${t.retsuban_id}@${t.train_time}`;
        if (seen.has(sig)) continue;
        seen.add(sig);
        out.push({ ...t, depMin: dep, _dir: key });
      }
    }
  }
  out.sort((a, b) => a.depMin - b.depMin);
  return out;
}

// 列車の全停車駅 (直通区間は1本に連結するので乗換なしとして扱える)
async function trainStops(retsubanId, dateStr, dayId) {
  const j = await fetchJson("get_retsuban_time_by_id", {
    retsuban_id: retsubanId, rosen_code: ROSEN, select_date: dateStr, day_id: dayId,
  });
  if (!j || j.is_running_today === false) return null;
  const stops = [];
  for (const tl of j.timetable_list || []) {
    for (const s of tl.timetable || []) {
      const prev = stops[stops.length - 1];
      if (prev && prev.station === s.station) {
        // 区間の境目: 着時刻は前区間、発時刻は次区間を採用
        prev.dep = s.dep_time || prev.dep;
        prev.bansen = s.bansen || prev.bansen;
        prev.pass = prev.pass && s.train_type === "通過";
        continue;
      }
      stops.push({
        station: s.station, arr: s.arr_time || "", dep: s.dep_time || "",
        bansen: s.bansen || "", pass: s.train_type === "通過",
        type: String(tl.shubetsu || j.shubetsu || "").replace(/#.*$/, ""),
      });
    }
  }
  return stops.length ? stops : null;
}


/*
 * 経路探索 (旧版の多ラベル探索を、API取得に合わせて非同期化したもの)
 * opts: { from, to, date (YYYY-MM-DD), mode: "depart"|"arrive", time "HH:MM",
 *         includeLimited: boolean }
 * 折り返し (方向転換) は草加での1回のみ許可する (旧版と同じ)。
 */
async function searchRoutes(opts) {
  const { from, to, mode, includeLimited } = opts;
  let dateStr = opts.date;
  let target = toMin(opts.time);
  // 午前4時前は前日のダイヤで 24時台として扱う
  if (target < 4 * 60) {
    const d = new Date(dateStr + "T12:00:00+09:00");
    d.setDate(d.getDate() - 1);
    dateStr = d.toISOString().slice(0, 10);
    target += 24 * 60;
  }
  const dia = await diaPattern(dateStr);
  const winStart = mode === "depart" ? target : Math.max(4 * 60, target - 300);
  const winEnd = mode === "depart" ? target + 120 : target;

  const labels = new Map();
  const keyOf = l => l.station + "|" + (l.turnUsed ? 1 : 0) + "|" + l.dir;
  const dom = (o, l) => o.time <= l.time && o.transfers <= l.transfers && o.wait <= l.wait &&
    (o.firstDep ?? -1) >= (l.firstDep ?? -1) && (!l.termHere || o.termHere);
  function addLabel(l) {
    const k = keyOf(l); let arr = labels.get(k);
    if (!arr) { arr = []; labels.set(k, arr); }
    if (arr.some(o => dom(o, l))) return false;
    for (let i = arr.length - 1; i >= 0; i--) if (dom(l, arr[i])) arr.splice(i, 1);
    if (arr.length >= 60) return false;
    arr.push(l); return true;
  }
  const heap = [];
  const less = (a, b) => a.time !== b.time ? a.time < b.time :
    (a.transfers !== b.transfers ? a.transfers < b.transfers : a.wait < b.wait);
  function hpush(x) {
    heap.push(x); let i = heap.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (!less(heap[i], heap[p])) break;[heap[i], heap[p]] = [heap[p], heap[i]]; i = p; }
  }
  function hpop() {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < heap.length && less(heap[l], heap[m])) m = l;
        if (r < heap.length && less(heap[r], heap[m])) m = r;
        if (m === i) break;[heap[i], heap[m]] = [heap[m], heap[i]]; i = m;
      }
    }
    return top;
  }

  const start = { station: from, time: winStart, transfers: 0, wait: 0, firstDep: null, turnUsed: false, dir: 0, parent: null, leg: null, termHere: false };
  addLabel(start); hpush(start);
  const found = []; let bestArr = Infinity, pops = 0;
  const expanded = new Set(); // 同じ駅・同じ到着時刻帯の再展開を避ける

  while (heap.length) {
    const cur = hpop();
    const arr = labels.get(keyOf(cur));
    if (!arr || !arr.includes(cur)) continue;
    if (cur.station === to && cur.firstDep !== null) {
      if (mode === "depart" || cur.time <= target) {
        found.push(cur);
        if (cur.time < bestArr) bestArr = cur.time;
        if (found.length >= 25) break;
      }
      continue;
    }
    if (mode === "depart" && cur.time > bestArr + 60) break;
    if (mode === "arrive" && cur.time > target) continue;
    if (++pops > 6000) break;
    if (cur.firstDep !== null && !cur.termHere && !TRANSFER_STATIONS.has(cur.station)) continue;

    const isStart = cur.firstDep === null;
    // 乗換に必要な時間: 同方向60秒、終着駅での接続列車(2分以内発)は0秒、
    // 方向転換(折り返し)は180秒。時刻が分単位のため分に切り上げる。
    const depFrom = isStart ? winStart : cur.time;
    const depTo = isStart ? winEnd : Math.min(winEnd + 120, cur.time + 90);
    const expKey = `${cur.station}|${Math.floor(depFrom / 30)}|${cur.dir}|${cur.turnUsed ? 1 : 0}`;
    if (!isStart && expanded.has(expKey)) continue;
    expanded.add(expKey);

    let deps = await stationDepartures(cur.station, dateStr, dia.dayId, depFrom, depTo);
    if (!includeLimited) deps = deps.filter(t => !LIMITED_RE.test(String(t.shubetsu || "")));
    {
      // 方向・路線・種別系統ごとに候補を絞る (取得量の抑制)。
      // 到着指定の出発駅では、時間帯全体に散らして拾う
      // (直近だけだと到着に間に合う列車が漏れるため)。
      const cap = isStart ? (mode === "arrive" ? 16 : 8) : 2;
      const groupOf = t => (t._dir || "") + "|" + (t.route_ids || []).join(",") +
        "|" + (/普通|各駅/.test(t.shubetsu || "") ? "local" : "exp");
      const groups = new Map();
      for (const t of deps) {
        const k = groupOf(t);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(t);
      }
      const keep = new Set();
      for (const arr of groups.values()) {
        if (arr.length <= cap) { arr.forEach(t => keep.add(t)); continue; }
        if (isStart && mode === "arrive") {
          for (let i = 0; i < cap; i++) keep.add(arr[Math.round(i * (arr.length - 1) / (cap - 1))]);
        } else {
          arr.slice(0, cap).forEach(t => keep.add(t));
        }
      }
      deps = deps.filter(t => keep.has(t));
    }

    // 候補列車の全停車駅を並行取得
    const trains = await Promise.all(deps.map(async t => {
      const stops = await trainStops(t.retsuban_id, dateStr, dia.dayId).catch(() => null);
      return stops ? { t, stops } : null;
    }));

    for (const item of trains) {
      if (!item) continue;
      const { t, stops } = item;
      const boardEle = ST_BY_ID[cur.station].ele;
      const idx = stops.findIndex(s => s.station === boardEle && !s.pass && toMin(s.dep) === t.depMin);
      if (idx < 0 || idx >= stops.length - 1) continue;
      const dep = t.depMin;
      let wait = 0, transfers = cur.transfers;
      if (!isStart) {
        const nxt = stops.slice(idx + 1).find(s => ID_BY_ELE[s.station]);
        const dirB = nxt ? Math.sign(ST_BY_ID[ID_BY_ELE[nxt.station]].order - ST_BY_ID[cur.station].order) : 0;
        let needMin = 3; // 方向転換 180秒
        if (cur.dir !== 0 && dirB === cur.dir) needMin = (cur.termHere && dep - cur.time <= 2) ? 0 : 1;
        if (dep < cur.time + needMin) continue;
        wait = dep - cur.time; transfers++;
        if (transfers > 4) continue;
      }
      for (let j = idx + 1; j < stops.length; j++) {
        const s = stops[j];
        const sid = ID_BY_ELE[s.station];
        if (!sid || s.pass) continue;
        if (sid !== to && j !== stops.length - 1 && !TRANSFER_STATIONS.has(sid)) continue;
        const arrT = toMin(s.arr || s.dep);
        if (arrT === null) continue;
        if (mode === "arrive" && arrT > target && sid !== to) continue;
        const dirSign = Math.sign(ST_BY_ID[sid].order - ST_BY_ID[cur.station].order);
        let turnUsed = cur.turnUsed;
        if (cur.dir !== 0 && dirSign !== cur.dir) {
          if (cur.station !== "soka" || turnUsed) continue;
          turnUsed = true;
        }
        const leg = {
          type: stops[idx].type || String(t.shubetsu || "").replace(/#.*$/, ""),
          destination: expandDest(t.ikisaki),
          from: cur.station, to: sid,
          dep: toStr(dep), arr: toStr(arrT), depMin: dep, arrMin: arrT,
          depBansen: stops[idx].bansen || t.bansen || "",
          arrBansen: s.bansen || "",
          shotei: t.shotei || "",
          limited: LIMITED_RE.test(String(t.shubetsu || "")),
        };
        const nl = {
          station: sid, time: arrT, transfers, wait: cur.wait + wait,
          firstDep: cur.firstDep ?? dep, turnUsed, dir: dirSign,
          parent: cur, leg,
          termHere: j === stops.length - 1,
        };
        if (addLabel(nl)) hpush(nl);
      }
    }
  }

  function toResult(l) {
    const legs = []; let c = l;
    while (c && c.leg) { legs.unshift(c.leg); c = c.parent; }
    let wait = 0;
    for (let i = 1; i < legs.length; i++) wait += legs[i].depMin - legs[i - 1].arrMin;
    return {
      departure: toStr(l.firstDep), arrival: toStr(l.time),
      duration: l.time - l.firstDep,
      transfers: legs.length ? legs.length - 1 : 0,
      turnback: l.turnUsed, wait, legs, firstDep: l.firstDep,
    };
  }
  let results = found.map(toResult);
  const seen = new Set();
  results = results.filter(r => {
    const sig = r.legs.map(l => `${l.dep}@${l.from}>${l.to}`).join("|");
    if (seen.has(sig)) return false; seen.add(sig); return true;
  });
  if (mode === "arrive") results = results.filter(r => toMin(r.arrival) <= target);
  const rank = (a, b) => (toMin(a.arrival) - toMin(b.arrival)) || (a.transfers - b.transfers) ||
    (a.wait - b.wait) || (b.firstDep - a.firstDep) || ((a.turnback ? 1 : 0) - (b.turnback ? 1 : 0));
  if (mode === "depart") results.sort(rank);
  else results.sort((a, b) => (b.firstDep - a.firstDep) || rank(a, b));
  return { results: results.slice(0, 10), diaName: dia.name, serviceDate: dateStr };
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    const $ = id => document.getElementById(id);
    const fromSel = $("from"), toSel = $("to");
    STATIONS.forEach(s => { fromSel.add(new Option(s.name, s.id)); toSel.add(new Option(s.name, s.id)); });
    fromSel.value = "dokkyo"; toSel.value = "sanmaibashi";
    const nowJst = () => new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Tokyo" }));
    const setNow = () => {
      const n = nowJst();
      $("date").value = n.toISOString().slice(0, 10);
      $("time").value = String(n.getHours()).padStart(2, "0") + ":" + String(n.getMinutes()).padStart(2, "0");
    };
    setNow();
    $("meta").textContent = "時刻表データ: えれサイト4 (検索時に取得)。遅延等のリアルタイム運行情報は反映されません。折り返し乗車の可否・区間外運賃は利用者確認済みを前提とします。";
    $("swapBtn").addEventListener("click", () => { const v = fromSel.value; fromSel.value = toSel.value; toSel.value = v; });
    $("nowBtn").addEventListener("click", () => { setNow(); $("mode").value = "depart"; });
    $("searchBtn").addEventListener("click", async () => {
      const box = $("results"); box.innerHTML = "";
      if (fromSel.value === toSel.value) { $("status").textContent = "出発駅と到着駅が同じです。"; return; }
      $("searchBtn").disabled = true;
      $("status").textContent = "えれサイトから時刻表を取得して検索中…";
      try {
        const { results, diaName } = await searchRoutes({
          from: fromSel.value, to: toSel.value,
          date: $("date").value, time: $("time").value,
          mode: $("mode").value, includeLimited: $("limited").checked,
        });
        if (!results.length) {
          $("status").textContent = "該当する経路がありません。終電後、または接続列車が見つからない可能性があります。";
          return;
        }
        const diaLabel = diaName.replace(/#(\d{4})(\d{2})(\d{2})/, "（$1-$2-$3改正）");
        $("status").textContent = `${results.length}件見つかりました（${diaLabel}）`;
        const normal = results.find(r => !r.turnback);
        results.forEach((r, i) => {
          const div = document.createElement("article"); div.className = "card";
          const diff = (r.turnback && normal && normal !== r)
            ? `<p>通常経路との差: ${r.duration - normal.duration > 0 ? "+" : ""}${r.duration - normal.duration}分</p>` : "";
          const legs = r.legs.map((l, li) => {
            const fn = ST_BY_ID[l.from].name, tn = ST_BY_ID[l.to].name;
            const depB = l.depBansen ? ` ${l.depBansen}番線` : "";
            const arrB = l.arrBansen ? ` ${l.arrBansen}番線` : "";
            const car = l.shotei ? `・${l.shotei}` : "";
            const lim = l.limited ? "【特急料金別途】" : "";
            let transfer = "";
            if (li > 0) {
              const prev = r.legs[li - 1];
              const same = prev.arrBansen && l.depBansen && prev.arrBansen === l.depBansen;
              transfer = `<div class="transfer">${fn}で乗換 ${l.depMin - prev.arrMin}分${same ? "（同じホーム）" : ""}</div>`;
            }
            return `${transfer}<li>${l.dep} ${fn}${depB} → ${l.arr} ${tn}${arrB}（${l.type} ${l.destination}行${car}）${lim}</li>`;
          }).join("");
          div.innerHTML = `<h3>${i + 1}. ${r.departure} → ${r.arrival}（${r.duration}分） ${r.turnback ? "【折り返し経路】" : "【通常経路】"}</h3>
            <p>乗換 ${r.transfers}回 ／ 待ち時間合計 ${r.wait}分</p>${diff}
            <ul>${legs}</ul>`;
          box.appendChild(div);
        });
      } catch (e) {
        $("status").textContent = "時刻表を取得できませんでした。通信環境を確認して、もう一度検索してください。";
      } finally {
        $("searchBtn").disabled = false;
      }
    });
  });
}
if (typeof module !== "undefined") module.exports = { searchRoutes, STATIONS, toMin, toStr };
// テスト用 (ブラウザでは使わない)
if (typeof module !== "undefined") module.exports._internals = { stationDepartures, trainStops, diaPattern, cache };
