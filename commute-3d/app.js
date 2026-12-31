/* 서수원 ↔ 인천공항 T1 · 실제 지도 출퇴근 비교 툴 — calculator + chart (2026-12-31 기준) */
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
  var state = {
    days: DEFAULTS.days, mpg: DEFAULTS.mpg, fuelPrice: DEFAULTS.fuelPrice,
    tollRT: DEFAULTS.tollRT, wearPerKm: DEFAULTS.wearPerKm, wearOn: DEFAULTS.wearOn
  };

  var BAR_META = [
    { id: 'free', name: '자차', sub: '무료 정기권', color: '#38bdf8' },
    { id: 'paid', name: '자차', sub: '유료 정기권 (월 5만원)', color: '#2e8fe8' },
    { id: 'long50', name: '자차', sub: '장기 50% (저공해 2종 · 4,500원/일)', color: '#2775cc' },
    { id: 'longFull', name: '자차', sub: '장기 정가 (9,000원/일)', color: '#1f5ab0' },
    { id: 'total', name: '자차 총기회비용', sub: '유료 정기권 + 감가·소모품', color: '#94a3b8' },
    { id: 'busRegular', name: '4100번 버스', sub: '일반 (16,400원 · 편도)', color: '#f9735b' },
    { id: 'busResident', name: '4100번 버스', sub: '상주 20% 할인 이론가 (13,120원 · 편도)', color: '#fb923c' }
  ];

  /* ── formatting ─────────────────────────────────────── */
  function won(n) { return Math.round(n).toLocaleString('ko-KR') + '원'; }
  function manWon(v) {
    var m = v / 10000;
    if (m >= 100) return Math.round(m).toLocaleString('ko-KR') + '만원';
    if (m >= 1) { var r = Math.round(m * 10) / 10; return (r % 1 === 0 ? r.toFixed(0) : r.toFixed(1)) + '만원'; }
    return won(v);
  }
  function manShort(v) { return manWon(v).replace('만원', '만').replace('원', ''); }
  function num(v) { return (Math.round(v * 100) / 100).toLocaleString('ko-KR'); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function niceCeil(v) {
    if (!(v > 0)) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v)));
    var n = v / p;
    var m;
    if (n <= 1) m = 1;
    else if (n <= 2) m = 2;
    else if (n <= 2.5) m = 2.5;
    else if (n <= 5) m = 5;
    else m = 10;
    return m * p;
  }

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
        id: m.id, name: m.name, sub: m.sub, color: m.color,
        value: v, diff: diff, isBest: diff < 0.5,
        totalText: won(v),
        dailyText: won(v / days),
        daysText: days + '일',
        diffText: diff < 0.5 ? '최저' : '+' + won(diff)
      };
    });
    return {
      days: days, kmTotal: kmTotal, fuelDay: fuelDay, fuelTotal: fuelDay * days, wearTotal: wearTotal,
      raw: raw, values: values, bars: bars, minV: minV, maxV: maxV,
      cashCarPaid: raw[1], cashCarFree: raw[0], carTotal: raw[4],
      busRegular: raw[5], busResident: raw[6]
    };
  }

  /* ── DOM refs / state ───────────────────────────────── */
  var rowEls = [];
  var lastModel = null;
  var lastNice = 0;
  var tipShownIndex = -1;
  var tipPinned = false;
  var pinnedIndex = -1;

  function init() {
    var rowsRoot = $('costRows');
    BAR_META.forEach(function (m, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'bar-row';
      b.dataset.i = String(i);
      b.style.setProperty('--c', m.color);
      b.setAttribute('aria-label', m.name + ' ' + m.sub + ' 비용 상세');
      b.innerHTML =
        '<span class="br-head">' +
          '<span class="sw"></span>' +
          '<span class="br-name"><b>' + m.name + '<span class="tags"></span></b><small>' + m.sub + '</small></span>' +
          '<span class="br-val"><b></b><small></small></span>' +
        '</span>' +
        '<span class="br-track" aria-hidden="true"><i class="br-fill"></i></span>';
      b.addEventListener('pointerenter', function (ev) { showTip(i, false, ev); });
      b.addEventListener('pointermove', function (ev) { if (tipShownIndex === i && !tipPinned) positionTip(i, ev.clientX, ev.clientY); });
      b.addEventListener('pointerleave', function () { if (!(tipPinned && pinnedIndex === i)) hideTip(); });
      b.addEventListener('focus', function () { showTip(i, false, null); });
      b.addEventListener('blur', function () { if (!(tipPinned && pinnedIndex === i)) hideTip(); });
      b.addEventListener('click', function (ev) {
        selectRow(i, ev);
      });
      rowsRoot.appendChild(b);
      rowEls.push({
        el: b,
        tags: b.querySelector('.tags'),
        total: b.querySelector('.br-val b'),
        daily: b.querySelector('.br-val small'),
        fill: b.querySelector('.br-fill')
      });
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
      pinnedIndex = -1; tipPinned = false; hideTip(); highlightRow(-1); renderDetail(-1);
      update();
    });

    $('jumpCost').addEventListener('click', function () {
      $('calc').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Kakao Map link builders (verified coordinates)
    var O = encodeURIComponent('서수원버스터미널') + ',37.282533,126.970760';
    var D = encodeURIComponent('인천국제공항 제1여객터미널') + ',37.449692,126.452404';
    [['kakaoCarLink', 'car'], ['kakaoCarLink2', 'car'], ['kakaoTransitLink', 'traffic']].forEach(function (pair) {
      var el = $(pair[0]);
      if (el) el.href = 'https://map.kakao.com/link/by/' + pair[1] + '/' + O + '/' + D;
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

  /* ── tooltip & selection ────────────────────────────── */
  function showTip(i, fromClick, ev) {
    if (!lastModel) return;
    var d = lastModel.bars[i];
    if (!d) return;
    var tip = $('chartTip');
    tipShownIndex = i;
    tip.innerHTML =
      '<div class="ct-name" style="--c:' + d.color + '"><i></i>' + d.name + '</div>' +
      '<div class="ct-sub">' + d.sub + '</div>' +
      '<div class="ct-row"><span>1일 일할</span><b>' + d.dailyText + '</b></div>' +
      '<div class="ct-row"><span>' + d.daysText + ' 합계</span><b>' + d.totalText + '</b></div>' +
      '<div class="ct-diff' + (d.diff > 0.5 ? ' plus' : '') + '"><span>최저 대비</span><b>' + d.diffText + '</b></div>';
    tip.style.setProperty('--c', d.color);
    tip.classList.add('show');
    var x = ev && typeof ev.clientX === 'number' ? ev.clientX : null;
    var y = ev && typeof ev.clientY === 'number' ? ev.clientY : null;
    positionTip(i, fromClick ? x : null, fromClick ? y : null);
  }

  function positionTip(i, clientX, clientY) {
    var panel = $('chartPanel'), tip = $('chartTip'), row = rowEls[i].el;
    if (!panel || !tip) return;
    var pr = panel.getBoundingClientRect(), rr = row.getBoundingClientRect();
    var tw = tip.offsetWidth || 220, th = tip.offsetHeight || 120;
    var left, top;
    if (typeof clientX === 'number' && typeof clientY === 'number' && !isNaN(clientX) && !isNaN(clientY)) {
      left = clientX - pr.left + 14;
      top = clientY - pr.top - th - 12;
      if (top < 8) top = clientY - pr.top + 18;
    } else {
      left = rr.left - pr.left + 8;
      top = rr.top - pr.top - th - 8;
      if (top < 8) top = rr.bottom - pr.top + 8;
    }
    left = clamp(left, 8, Math.max(8, panel.clientWidth - tw - 8));
    top = clamp(top, 8, Math.max(8, panel.clientHeight - th - 8));
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  function hideTip() {
    var tip = $('chartTip');
    if (tip) tip.classList.remove('show');
    tipShownIndex = -1;
  }

  function highlightRow(i) {
    rowEls.forEach(function (r, k) { r.el.classList.toggle('is-sel', k === i); });
  }

  function renderDetail(i) {
    var el = $('chartDetail');
    if (!el) return;
    if (i < 0 || !lastModel || !lastModel.bars[i]) {
      el.innerHTML = '<span class="cd-hint">막대를 누르면 선택한 시나리오의 <b>1일 일할 · N일 합계 · 최저 대비</b>가 여기에 고정됩니다.</span>';
      return;
    }
    var d = lastModel.bars[i];
    el.innerHTML =
      '<div class="cd-title" style="--c:' + d.color + '"><i></i>' + d.name + ' · ' + d.sub + '</div>' +
      '<div class="cd-metrics">' +
        '<span><b>1일 일할</b> ' + d.dailyText + '</span>' +
        '<span><b>' + d.daysText + ' 합계</b> ' + d.totalText + '</span>' +
        '<span><b>최저 대비</b> ' + (d.isBest ? '최저 (0원)' : d.diffText) + '</span>' +
      '</div>';
  }

  function selectRow(i, ev) {
    pinnedIndex = i;
    tipPinned = true;
    highlightRow(i);
    renderDetail(i);
    showTip(i, true, ev);
  }

  /* ── update everything ──────────────────────────────── */
  function update() {
    var m = compute(state);
    lastModel = m;
    var days = m.days;

    $('toggleWearTxt').textContent = num(state.wearPerKm) + '원/km';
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
    var kdM = manWon(diffAbs);
    var kdSmall = kdM.slice(-1) === '원' ? '원' : '';
    var kdNum = kdM.slice(0, kdM.length - kdSmall.length);
    kd.innerHTML = (dTotal <= 0 ? '−' : '+') + kdNum + '<small>' + kdSmall + '</small>';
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

    // chart scale
    var nice = niceCeil(m.maxV);
    lastNice = nice;
    var axis = $('chartAxis');
    if (axis) {
      axis.innerHTML = [0, 0.25, 0.5, 0.75, 1].map(function (f) {
        var v = nice * f;
        var mw = manWon(v);
        var txt = v === 0 ? '0원' : (mw.indexOf('만원') >= 0 ? mw.replace('만원', '만') : mw);
        return '<span style="left:' + (f * 100) + '%">' + txt + '</span>';
      }).join('');
    }

    // rows
    rowEls.forEach(function (r, i) {
      var d = m.bars[i];
      var tags = '';
      if (d.isBest) tags += '<span class="best">최저</span>';
      if (state.wearOn && i < 4) tags += '<span class="ttag">감가 포함</span>';
      if (r.tags.innerHTML !== tags) r.tags.innerHTML = tags;
      r.total.textContent = manWon(d.value);
      r.total.title = won(d.value);
      r.daily.textContent = '일 ' + won(d.value / days);
      r.fill.style.width = Math.max(0.8, (d.value / nice) * 100).toFixed(1) + '%';
    });

    $('costFoot').innerHTML = state.wearOn
      ? '감가·소모품 <b>포함 ON</b> — 자차 4개 막대에 km당 ' + num(state.wearPerKm) + '원(총 ' + won(m.wearTotal) + ')을 더했습니다. <b>총기회비용</b> 막대는 항상 유료 정기권 + 감가 기준(ON일 때 2번과 같은 값) · 4100번 상주 20% 할인은 이론가'
      : '유료 정기권은 월 50,000원 고정(출근 일수 무관) · <b>자차 총기회비용</b>은 유료 정기권 + 감가·소모품 기준 · 4100번 상주 20% 할인은 이론가';

    // refresh pinned detail/tip text with new values
    if (pinnedIndex >= 0) {
      renderDetail(pinnedIndex);
      if (tipPinned && tipShownIndex === pinnedIndex) showTip(pinnedIndex, false, null);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
