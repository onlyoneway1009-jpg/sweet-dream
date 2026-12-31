/* 서수원 ↔ 인천공항 T1 · 3D 비교 툴 — calculator + UI binding (2026-12-31 기준) */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  /* ── 검증 기준 데이터 (2026-12-31) ─────────────────── */
  var BASE = {
    oneWayKm: 66.3,
    roundTripKm: 132.6,
    paidMonthly: 50000,   // 유료 정기권 월 50,000원 (월 고정)
    long50: 4500,         // 장기 50% (저공해 2종) 원/일
    longFull: 9000,       // 장기 정가 원/일
    busRegular: 16400,    // 4100번 일반 편도
    busResident: 13120,   // 4100번 상주 20% 할인 이론가 편도
    carMin: 85, carMax: 95,
    busMin: 75, busMax: 95
  };

  var DEFAULTS = { days: 20, mpg: 21, fuelPrice: 1796.25, tollRT: 11400, wearPerKm: 110, wearOn: false };
  var state = { days: DEFAULTS.days, mpg: DEFAULTS.mpg, fuelPrice: DEFAULTS.fuelPrice, tollRT: DEFAULTS.tollRT, wearPerKm: DEFAULTS.wearPerKm, wearOn: DEFAULTS.wearOn };

  var BAR_META = [
    { id: 'free', name: '자차', sub: '무료 정기권', shortName: '자차', shortSub: '무료 정기권', color: '#3ea6ff' },
    { id: 'paid', name: '자차', sub: '유료 정기권 (월 5만원)', shortName: '자차', shortSub: '유료 정기권', color: '#2e85f2' },
    { id: 'long50', name: '자차', sub: '장기 50% (저공해 2종 · 4,500원/일)', shortName: '자차', shortSub: '장기 50%', color: '#2a6edb' },
    { id: 'longFull', name: '자차', sub: '장기 정가 (9,000원/일)', shortName: '자차', shortSub: '장기 정가', color: '#2a59bf' },
    { id: 'total', name: '자차 총기회비용', sub: '유료 정기권 + 감가·소모품', shortName: '총기회비용', shortSub: '감가·소모품 포함', color: '#94a3b8' },
    { id: 'busRegular', name: '4100번 버스', sub: '일반 (16,400원 · 편도)', shortName: '4100번', shortSub: '일반', color: '#ff5f4a' },
    { id: 'busResident', name: '4100번 버스', sub: '상주 20% 할인 이론가 (13,120원 · 편도)', shortName: '4100번', shortSub: '상주 20%', color: '#ff9a3d' }
  ];

  /* ── formatting ─────────────────────────────────────── */
  function won(n) { return Math.round(n).toLocaleString('ko-KR') + '원'; }
  function manWon(v) {
    var m = v / 10000;
    if (m >= 100) return Math.round(m).toLocaleString('ko-KR') + '만원';
    if (m >= 1) { var r = Math.round(m * 10) / 10; return (r % 1 === 0 ? r.toFixed(0) : r.toFixed(1)) + '만원'; }
    return won(v);
  }
  function manShort(v) { return manWon(v).replace('원', ''); }
  function num(v) { return (Math.round(v * 100) / 100).toLocaleString('ko-KR'); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* ── model ──────────────────────────────────────────── */
  function compute(s) {
    var days = s.days;
    var kmTotal = BASE.roundTripKm * days;
    var fuelDay = BASE.roundTripKm / s.mpg * s.fuelPrice;
    var wearTotal = s.wearPerKm * kmTotal;
    var baseDay = fuelDay + s.tollRT;

    function cash(perDay, fixed) { return (baseDay + perDay) * days + fixed; }
    var raw = [
      cash(0, 0),
      cash(0, BASE.paidMonthly),
      cash(BASE.long50, 0),
      cash(BASE.longFull, 0),
      cash(0, BASE.paidMonthly) + wearTotal,
      BASE.busRegular * 2 * days,
      BASE.busResident * 2 * days
    ];
    var values = raw.slice();
    if (s.wearOn) { values[0] += wearTotal; values[1] += wearTotal; values[2] += wearTotal; values[3] += wearTotal; }
    var minV = Math.min.apply(null, values);
    var maxV = Math.max.apply(null, values);
    var bars = values.map(function (v, i) {
      var m = BAR_META[i];
      var diff = v - minV;
      return {
        id: m.id, name: m.name, sub: m.sub, shortName: m.shortName, shortSub: m.shortSub, color: m.color,
        value: v, diff: diff,
        totalText: won(v), dailyText: won(v / days), daysText: days + '일',
        diffText: diff < 0.5 ? '최저' : '+' + manWon(diff),
        isBest: diff < 0.5
      };
    });
    return {
      days: days, kmTotal: kmTotal, fuelDay: fuelDay, fuelTotal: fuelDay * days, wearTotal: wearTotal,
      raw: raw, values: values, bars: bars, minV: minV, maxV: maxV,
      cashCarPaid: raw[1], cashCarFree: raw[0], carTotal: raw[4],
      busRegular: raw[5], busResident: raw[6]
    };
  }

  /* ── DOM refs ───────────────────────────────────────── */
  var SC = null;
  var rowEls = [];
  var activeView = 'all';

  function init() {
    // rows (7 scenarios)
    var rowsRoot = $('costRows');
    BAR_META.forEach(function (m, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cost-row';
      b.dataset.i = String(i);
      b.style.setProperty('--c', m.color);
      b.innerHTML =
        '<span class="sw"></span>' +
        '<span class="cname"><b>' + m.name + '<span class="tags"></span></b><small>' + m.sub + '</small></span>' +
        '<span class="cval"><b></b><small></small></span>' +
        '<span class="meter"><i></i></span>';
      b.addEventListener('click', function () {
        showCostView();
        if (SC) SC.selectBar(i);
        highlightRow(i);
      });
      rowsRoot.appendChild(b);
      rowEls.push({
        el: b, tags: b.querySelector('.tags'), total: b.querySelector('.cval b'), daily: b.querySelector('.cval small'), meter: b.querySelector('.meter i')
      });
    });

    // scene
    if (window.CommuteScene) {
      SC = window.CommuteScene.init({
        canvas: $('gl'), stage: $('stage'), labels: $('labels'), tooltip: $('tooltip'), fallback: $('stageFallback')
      });
      if (SC) {
        SC.onSelect = function (i) { highlightRow(i); };
      } else {
        $('stageFallback').hidden = false;
      }
    }

    // preset tabs
    Array.prototype.forEach.call(document.querySelectorAll('.preset'), function (btn) {
      btn.addEventListener('click', function () {
        setView(btn.dataset.view);
      });
    });

    // zoom buttons
    $('zoomIn').addEventListener('click', function () { if (SC) SC.zoomBy(0.84); });
    $('zoomOut').addEventListener('click', function () { if (SC) SC.zoomBy(1.19); });
    $('resetView').addEventListener('click', function () { if (SC) SC.resetView(); });

    // jump to cost view
    $('jumpCost').addEventListener('click', function () {
      showCostView();
      $('stage').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    // sliders
    bindCtl('days', 'days', 'daysNum', { min: 1, max: 30, step: 1 });
    bindCtl('mpg', 'mpg', 'mpgNum', { min: 8, max: 30, step: 0.5 });
    bindCtl('fuelPrice', 'fuelPrice', 'fuelPriceNum', { min: 1200, max: 2600, step: 0.25 });
    bindCtl('tollRT', 'tollRT', 'tollRTNum', { min: 0, max: 30000, step: 100 });
    bindCtl('wearPerKm', 'wearPerKm', 'wearPerKmNum', { min: 0, max: 250, step: 5 });

    // toggle
    $('wearToggle').addEventListener('click', function () {
      state.wearOn = !state.wearOn;
      this.setAttribute('aria-checked', String(state.wearOn));
      update();
    });

    // reset
    $('resetCalc').addEventListener('click', function () {
      Object.keys(DEFAULTS).forEach(function (k) { state[k] = DEFAULTS[k]; });
      ['days', 'mpg', 'fuelPrice', 'tollRT', 'wearPerKm'].forEach(function (k) {
        var range = $(k), n = $(k + 'Num');
        range.value = state[k]; n.value = state[k]; paintRange(range);
      });
      $('wearToggle').setAttribute('aria-checked', 'false');
      update();
    });

    update();
  }

  function paintRange(range) {
    var min = parseFloat(range.min), max = parseFloat(range.max);
    var p = ((parseFloat(range.value) - min) / (max - min)) * 100;
    range.style.setProperty('--p', clamp(p, 0, 100).toFixed(1) + '%');
  }

  function bindCtl(key, rangeId, numId, o) {
    var range = $(rangeId), n = $(numId);
    range.value = state[key]; n.value = state[key]; paintRange(range);
    range.addEventListener('input', function () {
      state[key] = parseFloat(range.value);
      n.value = state[key];
      paintRange(range);
      update();
    });
    n.addEventListener('input', function () {
      var v = parseFloat(n.value);
      if (!isFinite(v)) return;
      v = clamp(v, o.min, o.max);
      if (o.step) v = Math.round(v / o.step) * o.step;
      state[key] = v;
      range.value = v;
      paintRange(range);
      update();
    });
    n.addEventListener('change', function () {
      var v = parseFloat(n.value);
      if (!isFinite(v)) v = DEFAULTS[key];
      v = clamp(v, o.min, o.max);
      if (o.step) v = Math.round(v / o.step) * o.step;
      state[key] = v;
      n.value = v; range.value = v; paintRange(range);
      update();
    });
  }

  /* ── view presets ───────────────────────────────────── */
  function setView(name) {
    activeView = name;
    Array.prototype.forEach.call(document.querySelectorAll('.preset'), function (b) {
      var on = b.dataset.view === name;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    if (SC) {
      SC.setView(name);
      if (name !== 'cost') { SC.selectBar(-1); highlightRow(-1); }
    }
    $('hudTime').setAttribute('aria-hidden', String(name !== 'time'));
    $('hudCost').setAttribute('aria-hidden', String(name !== 'cost'));
  }
  function showCostView() { setView('cost'); }

  function highlightRow(i) {
    rowEls.forEach(function (r, k) { r.el.classList.toggle('is-sel', k === i); });
  }

  /* ── update everything ──────────────────────────────── */
  function update() {
    var m = compute(state);
    var days = m.days;

    // range/toggle texts
    $('toggleWearTxt').textContent = num(state.wearPerKm) + '원/km';
    $('hudDays').textContent = days + '일';
    $('listDays').textContent = days + '일 기준';
    $('verdictDays').textContent = days + '일';
    $('carHoursDays').textContent = days + '일';
    $('busHoursDays').textContent = days + '일';

    // KPI
    $('kpiKm').textContent = num(m.kmTotal);
    $('kpiKmSub').textContent = '편도 66.3 km · 왕복 132.6 km · ' + days + '일';
    var dTotal = m.busResident - m.carTotal; // <0 → 버스가 저렴
    var diffAbs = Math.abs(dTotal);
    var kd = $('kpiDiff');
    kd.innerHTML = (dTotal <= 0 ? '−' : '+') + manShort(diffAbs).replace('만', '') + '<small>만원</small>';
    kd.style.color = dTotal <= 0 ? '#7ee7b8' : '#ffb27a';
    $('kpiDiffSub').textContent = days + '일 기준 · 자차 유료 정기권 + 감가·소모품 대비 ' + (dTotal <= 0 ? '버스가 저렴' : '버스가 비쌈');
    $('carHours').textContent = (days * 2 * BASE.carMin / 60).toFixed(1) + '~' + (days * 2 * BASE.carMax / 60).toFixed(1) + '시간';
    $('busHours').textContent = (days * 2 * BASE.busMin / 60).toFixed(1) + '~' + (days * 2 * BASE.busMax / 60).toFixed(1) + '시간';

    // verdict
    var dCash = m.busResident - m.cashCarPaid;
    var mainEl = $('verdictMain'), subEl = $('verdictSub');
    if (state.wearOn) {
      if (dTotal <= 0) {
        mainEl.innerHTML = '총비용(감가·소모품 포함)은 <em class="bus">4100번 상주할인</em>이 자차 유료 정기권보다 <em class="bus">' + manWon(diffAbs) + '</em> 저렴';
      } else {
        mainEl.innerHTML = '총비용(감가·소모품 포함)은 <em>자차 유료 정기권</em>이 4100번 상주할인보다 <em>' + manWon(diffAbs) + '</em> 저렴';
      }
      subEl.innerHTML = '현금만 보면 자차 유료 정기권 ' + manWon(m.cashCarPaid) + ' · 4100번 상주할인 ' + manWon(m.busResident) + ' (' + (Math.abs(dCash) < 10000 ? '사실상 비슷' : (dCash > 0 ? '자차가 ' + manWon(Math.abs(dCash)) + ' 저렴' : '버스가 ' + manWon(Math.abs(dCash)) + ' 저렴')) + ')';
    } else {
      var cmp = Math.abs(dCash) < 10000 ? '사실상 비슷' : (dCash > 0 ? '자차가 ' + manWon(Math.abs(dCash)) + ' 저렴' : '버스가 ' + manWon(Math.abs(dCash)) + ' 저렴');
      mainEl.innerHTML = '현금만 보면 <em>자차 유료 정기권 ' + manWon(m.cashCarPaid) + '</em> vs <em class="bus">4100번 상주할인 ' + manWon(m.busResident) + '</em> — ' + cmp;
      subEl.innerHTML = '감가·소모품 포함 시 4100번 상주할인이 자차 유료 정기권 총비용(' + manWon(m.carTotal) + ')보다 ' + (dTotal <= 0 ? manWon(diffAbs) + ' 저렴' : manWon(diffAbs) + ' 비쌈');
    }

    // cost rows
    var maxV = Math.max(m.maxV, 1);
    rowEls.forEach(function (r, i) {
      var d = m.bars[i];
      var tags = '';
      if (d.isBest) tags += '<span class="best">최저</span>';
      if (state.wearOn && i < 4) tags += '<span class="ttag">감가 포함</span>';
      if (r.tags.innerHTML !== tags) r.tags.innerHTML = tags;
      r.total.textContent = manWon(d.value);
      r.total.title = won(d.value);
      r.daily.textContent = '일 ' + won(d.value / days);
      r.meter.style.width = Math.max(1.5, (d.value / maxV) * 100).toFixed(1) + '%';
    });

    $('costFoot').innerHTML = state.wearOn
      ? '감가·소모품 <b>포함 ON</b> — 자차 4개 막대에 km당 ' + num(state.wearPerKm) + '원(총 ' + won(m.wearTotal) + ')을 더했습니다. <b>총기회비용</b> 막대는 항상 유료 정기권 + 감가 기준(ON일 때 2번과 같은 값) · 4100번 상주 20% 할인은 이론가'
      : '유료 정기권은 월 50,000원 고정(출근 일수 무관) · <b>자차 총기회비용</b>은 유료 정기권 + 감가·소모품 기준 · 4100번 상주 20% 할인은 이론가';

    // 3D bars
    if (SC) {
      var niceMax = SC.setBars({ bars: m.bars });
      if (niceMax) $('hudMax').textContent = manWon(niceMax).replace('만원', '만원');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
