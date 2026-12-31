/* 서수원 ↔ 인천공항 T1 · 3D 비교 툴 — Three.js r128 scene (diorama + 3D cost bars) */
window.CommuteScene = (function () {
  'use strict';
  var T = window.THREE;
  if (!T) return { init: function () { return null; } };

  /* ── constants ───────────────────────────────────────── */
  var FOV = 38;
  var DIST = 90;
  var LAND_Y = 0.5;
  var BAR_Z = -21;
  var BAR_X = [-9.6, -6.4, -3.2, 0, 3.2, 6.4, 9.6];
  var MAX_H = 6.2;
  var NICE_STEPS = [100000, 200000, 400000, 600000, 800000, 1000000, 1200000, 1600000, 2000000, 2400000, 3000000, 4000000];
  var reduceMotion = false;
  try { reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* ── state ──────────────────────────────────────────── */
  var renderer, scene, camera, canvas, stageEl, labelsRoot, tooltipEl, fallbackEl;
  var W = 1, H = 1, view = 'all';
  var visible = true;
  var lastNow = performance.now(), elapsed = 0;
  var cam = { theta: 0.72, phi: 0.96, size: 8, target: new T.Vector3(0, 0.35, 0) };
  var goal = { theta: 0.72, phi: 0.96, size: 8, target: new T.Vector3(0, 0.35, 0) };
  var dampBoost = 1;

  var dioObjs = [];     // diorama scene objects (hidden in cost view)
  var labels = [];      // diorama labels
  var barLabels = [];   // {el, barIndex, kind:'name'|'val'}
  var tickLabels = [];  // {el, t}
  var gridLines = [];   // meshes
  var bars = [];        // {group, mesh, cap, curH, targetH, colorHex, capMat}
  var barPick = [];
  var barGroup;
  var vehicles = [];
  var pulses = [];
  var routeMats = [];
  var raycaster = new T.Raycaster();
  var pointer = { x: 0, y: 0, inside: false };
  var hoverIdx = -1, selIdx = -1;
  var tooltipAnchorIdx = -1;
  var api = null;

  var tmpV = new T.Vector3();
  var tmpV2 = new T.Vector3();

  /* ── materials helpers ──────────────────────────────── */
  function mat(color, o) {
    o = o || {};
    return new T.MeshStandardMaterial({
      color: color,
      roughness: o.r !== undefined ? o.r : 0.78,
      metalness: o.m !== undefined ? o.m : 0.05,
      emissive: o.e !== undefined ? o.e : 0x000000,
      emissiveIntensity: o.ei !== undefined ? o.ei : 1,
      transparent: !!o.t,
      opacity: o.o !== undefined ? o.o : 1,
      side: o.ds ? T.DoubleSide : T.FrontSide,
      depthWrite: o.dw === false ? false : true
    });
  }
  function addBox(parent, w, h, d, material, x, y, z, o) {
    var m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    if (o && o.ry) m.rotation.y = o.ry;
    if (o && o.rx) m.rotation.x = o.rx;
    if (o && o.rz) m.rotation.z = o.rz;
    if (o && o.cast) m.castShadow = true;
    if (o && o.recv) m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /* ── build: environment ─────────────────────────────── */
  function buildLights() {
    scene.add(new T.HemisphereLight(0xa9c8ff, 0x121c2c, 0.75));
    var key = new T.DirectionalLight(0xfff0dc, 1.05);
    key.position.set(17, 26, 13);
    key.target.position.set(0, 0, -2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -20; key.shadow.camera.right = 20;
    key.shadow.camera.top = 20; key.shadow.camera.bottom = -20;
    key.shadow.camera.near = 2; key.shadow.camera.far = 80;
    key.shadow.bias = -0.0006;
    scene.add(key); scene.add(key.target);
    var rim = new T.DirectionalLight(0x5aa8ff, 0.5);
    rim.position.set(-18, 12, -16);
    scene.add(rim);
    var warm = new T.PointLight(0xffb066, 0.85, 16, 2);
    warm.position.set(-6.9, 1.6, -1.2);
    scene.add(warm);
    var cool = new T.PointLight(0x49a8ff, 0.9, 18, 2);
    cool.position.set(-8.6, 2.4, -2.6);
    scene.add(cool);
    var green = new T.PointLight(0x3ddc97, 0.7, 12, 2);
    green.position.set(10.6, 1.5, 5.0);
    scene.add(green);
  }

  function buildRoute() {
    var P = [
      [10.6, 5.0, 0.56],
      [8.3, 3.9, 0.56],
      [6.2, 2.4, 0.56],
      [4.6, 0.8, 0.58],
      [2.75, -1.0, 0.74],
      [0.0, -1.45, 0.80],
      [-2.75, -1.9, 0.74],
      [-4.9, -2.2, 0.58],
      [-6.9, -2.45, 0.56],
      [-8.7, -2.6, 0.56]
    ];
    var pts = P.map(function (p) { return new T.Vector3(p[0], p[2], p[1]); });
    // dense sampling of the centerline, then offset for two lanes
    var center = new T.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    var N = 160;
    var samples = [], tangents = [];
    for (var i = 0; i <= N; i++) {
      var t = i / N;
      samples.push(center.getPointAt(t));
      tangents.push(center.getTangentAt(t));
    }
    function offsetCurve(side) {
      var out = [];
      for (var i = 0; i <= N; i += 4) {
        var p = samples[i], tg = tangents[i];
        var nx = tg.z, nz = -tg.x;
        var l = Math.hypot(nx, nz) || 1;
        out.push(new T.Vector3(p.x + (nx / l) * side, p.y, p.z + (nz / l) * side));
      }
      return new T.CatmullRomCurve3(out, false, 'centripetal', 0.5);
    }
    var carCurve = offsetCurve(0.17);
    var busCurve = offsetCurve(-0.17);

    // road ribbon (centerline)
    var pos = [], idx = [], nor = [];
    for (var k = 0; k <= N; k++) {
      var p = samples[k], tg = tangents[k];
      var nx = tg.z, nz = -tg.x, l = Math.hypot(nx, nz) || 1;
      var ox = (nx / l) * 0.5, oz = (nz / l) * 0.5;
      var yy = p.y - 0.035;
      pos.push(p.x + ox, yy, p.z + oz, p.x - ox, yy, p.z - oz);
      nor.push(0, 1, 0, 0, 1, 0);
    }
    for (var q = 0; q < N; q++) {
      var a = q * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    var rg = new T.BufferGeometry();
    rg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    rg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    rg.setIndex(idx);
    var road = new T.Mesh(rg, mat(0x1d2636, { r: 0.9, m: 0.05, ds: true }));
    road.receiveShadow = true;
    scene.add(road);

    // dashed center line
    var dashMat = mat(0x50627d, { e: 0x3d4e66, ei: 0.6 });
    for (var d = 0.02; d < 0.98; d += 0.028) {
      var dp = center.getPointAt(d), dt = center.getTangentAt(d);
      var dg = new T.Mesh(new T.BoxGeometry(0.05, 0.012, 0.28), dashMat);
      dg.position.set(dp.x, dp.y - 0.018, dp.z);
      dg.rotation.y = Math.atan2(dt.x, dt.z);
      scene.add(dg);
    }

    // route lines (animated glow tubes)
    function routeTube(curve, color) {
      var m = mat(color, { r: 0.35, m: 0.1, e: color, ei: 0.95 });
      var tube = new T.Mesh(new T.TubeGeometry(curve, 220, 0.055, 6, false), m);
      tube.position.y = 0.045;
      scene.add(tube);
      routeMats.push(m);
      return tube;
    }
    routeTube(carCurve, 0x3ea6ff);
    routeTube(busCurve, 0xff8a3d);

    // ── vehicles ──
    var carMatBody = mat(0x3ea6ff, { r: 0.3, m: 0.35, e: 0x2b8cff, ei: 0.85 });
    var carMatGlass = mat(0xbfe2ff, { r: 0.2, m: 0.2, e: 0x7cc5ff, ei: 0.55 });
    var car = new T.Group();
    var cb = new T.Mesh(new T.BoxGeometry(0.22, 0.12, 0.46), carMatBody); cb.position.y = 0.11; cb.castShadow = true; car.add(cb);
    var cc = new T.Mesh(new T.BoxGeometry(0.19, 0.08, 0.24), carMatGlass); cc.position.set(0, 0.2, -0.02); car.add(cc);
    var ch = new T.Mesh(new T.BoxGeometry(0.16, 0.045, 0.02), mat(0xffffff, { e: 0xffffff, ei: 1.2 })); ch.position.set(0, 0.11, 0.235); car.add(ch);
    scene.add(car);
    vehicles.push({ obj: car, curve: carCurve, speed: 0.052, offset: 0.0, lift: 0.055 });

    var busMatBody = mat(0xff7d3d, { r: 0.35, m: 0.25, e: 0xff5f2a, ei: 0.7 });
    var busMatWin = mat(0x172739, { r: 0.25, m: 0.3, e: 0x2c4f7c, ei: 0.5 });
    var bus = new T.Group();
    var bb = new T.Mesh(new T.BoxGeometry(0.27, 0.22, 0.74), busMatBody); bb.position.y = 0.19; bb.castShadow = true; bus.add(bb);
    var bw = new T.Mesh(new T.BoxGeometry(0.28, 0.075, 0.58), busMatWin); bw.position.set(0, 0.245, 0.0); bus.add(bw);
    var bt = new T.Mesh(new T.BoxGeometry(0.2, 0.035, 0.5), mat(0xffd8bd, { e: 0xffc9a3, ei: 0.4 })); bt.position.set(0, 0.315, 0); bus.add(bt);
    var bh = new T.Mesh(new T.BoxGeometry(0.2, 0.05, 0.02), mat(0xfff3e0, { e: 0xfff3e0, ei: 1.2 })); bh.position.set(0, 0.14, 0.375); bus.add(bh);
    scene.add(bus);
    vehicles.push({ obj: bus, curve: busCurve, speed: 0.043, offset: 0.34, lift: 0.055 });

    // start / end pulse rings
    var ringGeo = new T.RingGeometry(0.34, 0.46, 44);
    var rStart = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: 0x3ddc97, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false }));
    rStart.rotation.x = -Math.PI / 2; rStart.position.set(10.6, 0.58, 5.0); scene.add(rStart);
    var rEnd = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: 0x3ea6ff, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false }));
    rEnd.rotation.x = -Math.PI / 2; rEnd.position.set(-8.7, 0.58, -2.6); scene.add(rEnd);
    pulses.push(rStart, rEnd);

    return { center: center, carCurve: carCurve, busCurve: busCurve };
  }

  function buildBridge() {
    var A = new T.Vector3(2.75, 0, -1.0), B = new T.Vector3(-2.75, 0, -1.9);
    var cx = (A.x + B.x) / 2, cz = (A.z + B.z) / 2;
    var dx = B.x - A.x, dz = B.z - A.z;
    var ang = Math.atan2(-dz, dx);
    var g = new T.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = ang;

    var deckMat = mat(0x2a3648, { r: 0.7, m: 0.2 });
    var deck = addBox(g, 5.95, 0.14, 1.08, deckMat, 0, 0.65, 0, { cast: true, recv: true });
    // deck edge glow lines
    var edgeMat = mat(0x8fb6e6, { e: 0x6aa7ff, ei: 0.9 });
    addBox(g, 5.95, 0.025, 0.03, edgeMat, 0, 0.73, 0.55);
    addBox(g, 5.95, 0.025, 0.03, edgeMat, 0, 0.73, -0.55);

    var towerMat = mat(0xd7e2f2, { r: 0.5, m: 0.3, e: 0x8fb6e6, ei: 0.2 });
    [-1.25, 1.25].forEach(function (tx) {
      addBox(g, 0.2, 2.0, 1.12, towerMat, tx, 0.72 + 1.0, 0, { cast: true });
      addBox(g, 0.3, 0.14, 1.2, towerMat, tx, 0.72 + 1.72, 0);
      addBox(g, 0.12, 0.5, 0.12, towerMat, tx, 0.72 + 1.1, 0.0);
      var beacon = new T.Mesh(new T.SphereGeometry(0.055, 10, 10), new T.MeshBasicMaterial({ color: 0xff6a55 }));
      beacon.position.set(tx, 0.72 + 2.08, 0);
      g.add(beacon);
      pulses.push(beacon);
    });

    // main cables
    var cableMat = mat(0xdfe8f5, { r: 0.4, m: 0.3, e: 0x9fc0e8, ei: 0.35 });
    [-0.42, 0.42].forEach(function (zl) {
      var cpts = [
        new T.Vector3(-2.95, 0.13, zl), new T.Vector3(-1.25, 2.06, zl), new T.Vector3(-0.62, 1.62, zl),
        new T.Vector3(0, 1.42, zl), new T.Vector3(0.62, 1.62, zl), new T.Vector3(1.25, 2.06, zl),
        new T.Vector3(2.95, 0.13, zl)
      ];
      var cc = new T.CatmullRomCurve3(cpts, false, 'centripetal', 0.5);
      var cm = new T.Mesh(new T.TubeGeometry(cc, 60, 0.024, 5, false), cableMat);
      g.add(cm);
      // hangers
      function cableY(x) {
        var ax = Math.abs(x);
        if (ax <= 1.25) return 1.42 + (2.06 - 1.42) * Math.pow(ax / 1.25, 2);
        return 2.06 - (2.06 - 0.13) * (ax - 1.25) / (2.95 - 1.25);
      }
      [-2.45, -2.05, -1.65, -1.05, -0.72, -0.36, 0.36, 0.72, 1.05, 1.65, 2.05, 2.45].forEach(function (hx) {
        var top = cableY(hx) - 0.02;
        var h = top - 0.06;
        var hg = new T.CylinderGeometry(0.011, 0.011, h, 5);
        var hm = new T.Mesh(hg, cableMat);
        hm.position.set(hx, 0.06 + h / 2, zl);
        g.add(hm);
      });
    });
    scene.add(g);
  }

  function buildDiorama() {
    // sea base + pedestal
    var seaMat = mat(0x0e2a44, { r: 0.22, m: 0.32, e: 0x082036, ei: 0.55 });
    addBox(scene, 28, 1.2, 16, seaMat, 0, -0.6, 0, { recv: true });
    var pedMat = mat(0x0c1320, { r: 0.6, m: 0.35 });
    addBox(scene, 29.8, 0.75, 17.8, pedMat, 0, -1.58, 0);
    // glowing rim around pedestal top
    var rimGeo = new T.BufferGeometry().setFromPoints([
      new T.Vector3(-14.9, -1.19, -8.9), new T.Vector3(14.9, -1.19, -8.9),
      new T.Vector3(14.9, -1.19, 8.9), new T.Vector3(-14.9, -1.19, 8.9)
    ]);
    var rim = new T.LineLoop(rimGeo, new T.LineBasicMaterial({ color: 0x4e86cf, transparent: true, opacity: 0.55 }));
    scene.add(rim);

    // land masses
    var landMat = mat(0x1b3a35, { r: 0.92, m: 0.02 });
    var airportLand = addBox(scene, 11.6, 0.5, 15.6, landMat, -8.2, 0.25, 0, { recv: true });
    var suwonLand = addBox(scene, 11.6, 0.5, 15.6, landMat, 8.2, 0.25, 0, { recv: true });
    // lighter lawn patches
    var lawnMat = mat(0x21463e, { r: 0.95, m: 0.0 });
    addBox(scene, 3.4, 0.03, 2.4, lawnMat, -11.6, 0.512, 5.0);
    addBox(scene, 2.8, 0.03, 3.0, lawnMat, 4.2, 0.512, 5.6);
    addBox(scene, 2.2, 0.03, 2.6, lawnMat, 12.0, 0.512, -5.9);
    addBox(scene, 2.0, 0.03, 1.4, lawnMat, -11.2, 0.512, -6.6);

    /* ── airport island ── */
    // runway
    var asphalt = mat(0x1c2533, { r: 0.85, m: 0.05 });
    var runway = addBox(scene, 10.4, 0.04, 0.95, asphalt, -8.4, 0.522, 4.0, { ry: 0.055, recv: true });
    var white = mat(0xe8eff8, { e: 0xdfe9f6, ei: 0.7 });
    for (var i = -4; i <= 4; i++) {
      var dash = addBox(scene, 0.46, 0.014, 0.065, white, -8.4 + i * 1.08 * Math.cos(0.055), 0.55, 4.0 - i * 1.08 * Math.sin(0.055), { ry: 0.055 });
    }
    // runway threshold bars
    [-13.3, -3.5].forEach(function (ex) {
      for (var j = -2; j <= 2; j++) {
        addBox(scene, 0.09, 0.014, 0.07, white, ex, 0.55, 4.0 + j * 0.16, {});
      }
    });
    // apron
    addBox(scene, 4.4, 0.035, 2.3, mat(0x26344a, { r: 0.85 }), -8.5, 0.518, 1.15, { recv: true });
    // taxiway connector
    addBox(scene, 0.09, 0.012, 1.5, mat(0x4a5d78, { e: 0x3b4d66, ei: 0.4 }), -8.4, 0.54, 2.75);

    // T1 terminal group
    var t1 = new T.Group();
    t1.position.set(-8.6, LAND_Y, -2.7);
    var t1Mat = mat(0xc9d6e8, { r: 0.55, m: 0.25, e: 0x4d7fbf, ei: 0.16 });
    var t1Hall = addBox(t1, 3.8, 0.62, 1.5, t1Mat, 0, 0.31, 0, { cast: true, recv: true });
    var roofMat = mat(0xe6eef9, { r: 0.45, m: 0.3, e: 0x8fb6e6, ei: 0.18 });
    var arch = new T.Mesh(new T.CylinderGeometry(0.78, 0.78, 3.86, 30, 1, false, 0, Math.PI), roofMat);
    arch.rotation.z = Math.PI / 2;
    arch.scale.set(0.6, 1, 1.12);
    arch.position.set(0, 0.62, 0);
    arch.castShadow = true;
    t1.add(arch);
    // glass front strip (+z side faces the bus drop-off / apron)
    addBox(t1, 3.7, 0.15, 0.03, mat(0x57b0ff, { e: 0x57b0ff, ei: 1.0 }), 0, 0.4, 0.76);
    // concourse piers
    addBox(t1, 0.85, 0.34, 1.8, t1Mat, -1.45, 0.17, 1.55, { ry: -0.42, cast: true });
    addBox(t1, 0.85, 0.34, 1.8, t1Mat, 1.45, 0.17, 1.55, { ry: 0.42, cast: true });
    scene.add(t1);

    // bus drop-off (3F) canopy in front of T1
    var drop = new T.Group();
    drop.position.set(-6.75, LAND_Y, -1.4);
    addBox(drop, 1.15, 0.05, 0.55, mat(0xffb27a, { r: 0.5, m: 0.2, e: 0xff8a3d, ei: 0.5 }), 0, 0.42, 0, { cast: true });
    addBox(drop, 1.0, 0.02, 0.42, mat(0xff8a3d, { e: 0xff8a3d, ei: 0.7 }), 0, 0.03, 0);
    [-0.5, 0.5].forEach(function (px) { addBox(drop, 0.06, 0.42, 0.06, mat(0xd6e2f2, { r: 0.5, m: 0.3 }), px, 0.21, 0.2); });
    scene.add(drop);

    // parking lots
    function parkingLot(x, z, w, d, rows, cols, accentColor) {
      var g = new T.Group();
      g.position.set(x, LAND_Y, z);
      addBox(g, w, 0.05, d, mat(0x263548, { r: 0.85 }), 0, 0.025, 0, { recv: true });
      addBox(g, w, 0.028, 0.07, mat(accentColor, { e: accentColor, ei: 0.85 }), 0, 0.06, d / 2 - 0.03);
      var carCols = [0xe8eef7, 0x8ab4ff, 0xf2c14e, 0xb8c4d4, 0xff9a7a];
      var rng = mulberry32(rows * 97 + cols * 31 + Math.round(x * 10));
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          if (rng() < 0.18) continue;
          var pm = new T.MeshBasicMaterial({ color: carCols[Math.floor(rng() * carCols.length)] });
          var carM = new T.Mesh(new T.BoxGeometry(w / cols * 0.42, 0.055, d / rows * 0.4), pm);
          carM.position.set(-w / 2 + (c + 0.5) * (w / cols), 0.08, -d / 2 + (r + 0.5) * (d / rows));
          g.add(carM);
        }
      }
      scene.add(g);
      return g;
    }
    parkingLot(-12.2, -0.7, 2.6, 1.95, 3, 7, 0x3ddc97);            // P4 상주직원
    parkingLot(-5.3, -5.6, 3.0, 2.0, 3, 8, 0x3ea6ff);              // 장기주차장

    // control tower
    var tower = new T.Group();
    tower.position.set(-11.9, LAND_Y, 2.35);
    var towMat = mat(0xc9d6e8, { r: 0.5, m: 0.25, e: 0x4d7fbf, ei: 0.15 });
    var shaft = new T.Mesh(new T.CylinderGeometry(0.1, 0.14, 1.3, 10), towMat);
    shaft.position.y = 0.65; shaft.castShadow = true; tower.add(shaft);
    var cab = new T.Mesh(new T.CylinderGeometry(0.27, 0.2, 0.22, 12), mat(0x6fb8ff, { r: 0.3, m: 0.3, e: 0x5aa8ff, ei: 0.8 }));
    cab.position.y = 1.4; tower.add(cab);
    var ant = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.36, 5), towMat);
    ant.position.y = 1.68; tower.add(ant);
    scene.add(tower);

    // cargo sheds
    addBox(scene, 1.6, 0.5, 1.1, mat(0x33445c, { r: 0.8 }), -12.6, LAND_Y + 0.25, -4.9, { cast: true });
    addBox(scene, 1.3, 0.4, 1.0, mat(0x2d3d54, { r: 0.8 }), -12.9, LAND_Y + 0.2, -6.3, { cast: true });

    // airplanes on apron
    function makePlane(px, pz, ry, sc) {
      var g = new T.Group();
      g.position.set(px, 0.55, pz);
      g.rotation.y = ry; g.scale.setScalar(sc || 1);
      var pm = mat(0xeef3fa, { r: 0.4, m: 0.25, e: 0x9fb6d4, ei: 0.15 });
      var fus = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.55, 8), pm); fus.rotation.x = Math.PI / 2; fus.position.y = 0.09; g.add(fus);
      var wing = new T.Mesh(new T.BoxGeometry(0.62, 0.025, 0.13), pm); wing.position.set(0, 0.08, 0.02); g.add(wing);
      var tail = new T.Mesh(new T.BoxGeometry(0.24, 0.02, 0.07), pm); tail.position.set(0, 0.1, -0.24); g.add(tail);
      var fin = new T.Mesh(new T.BoxGeometry(0.025, 0.13, 0.07), mat(0x3ea6ff, { e: 0x3ea6ff, ei: 0.5 })); fin.position.set(0, 0.16, -0.25); g.add(fin);
      scene.add(g);
    }
    makePlane(-9.9, 0.55, 0.5, 1.0);
    makePlane(-8.1, 1.85, 2.6, 1.0);
    makePlane(-7.1, 0.35, -0.4, 1.0);
    makePlane(-10.7, 1.75, 1.2, 1.0);

    /* ── suwon island ── */
    // terminal 서수원시외버스터미널
    var sw = new T.Group();
    sw.position.set(11.9, LAND_Y, 5.9);
    var swMat = mat(0xd4dfee, { r: 0.55, m: 0.2, e: 0x3f7a68, ei: 0.14 });
    addBox(sw, 2.6, 0.74, 1.5, swMat, 0, 0.37, 0, { cast: true, recv: true });
    addBox(sw, 2.9, 0.1, 1.8, mat(0x263548, { r: 0.5, m: 0.3 }), 0, 0.8, 0, { cast: true });
    addBox(sw, 2.3, 0.2, 0.03, mat(0x3ddc97, { e: 0x3ddc97, ei: 0.95 }), 0, 0.46, -0.77);
    // bus bay canopy over the stop
    addBox(sw, 2.5, 0.05, 0.75, mat(0x3ddc97, { r: 0.5, m: 0.2, e: 0x2fbf82, ei: 0.45 }), -0.55, 0.8, -1.15, { cast: true });
    [-1.65, 0.55].forEach(function (px) { addBox(sw, 0.07, 0.8, 0.07, mat(0xd6e2f2, { r: 0.5, m: 0.3 }), px, 0.4, -0.85); });
    scene.add(sw);

    // city buildings (hand placed to stay clear of the route corridor)
    var bCols = [0x2c3d55, 0x33475f, 0x3b526e, 0x2e4259, 0x46607e];
    var bMat = bCols.map(function (c) { return mat(c, { r: 0.55, m: 0.2, e: 0x16283e, ei: 0.35 }); });
    var winMat = mat(0x9ad1ff, { e: 0x7cc0ff, ei: 0.9 });
    var winMatWarm = mat(0xffd28a, { e: 0xffc46b, ei: 0.85 });
    var B = [
      [6.6, -5.6, 1.2, 1.2, 1.5], [8.3, -6.3, 1.0, 1.0, 0.9], [8.1, -4.3, 1.4, 1.4, 2.0],
      [10.3, -5.6, 1.1, 1.1, 2.6], [11.9, -4.0, 1.5, 1.3, 1.4], [12.6, -6.2, 1.1, 1.1, 3.0],
      [6.7, -2.9, 1.1, 1.1, 1.1], [8.6, -2.1, 1.5, 1.3, 1.7], [10.7, -2.7, 1.2, 1.2, 2.2],
      [12.4, -1.5, 1.3, 1.3, 1.0], [7.3, -0.7, 1.0, 1.0, 0.8], [9.4, 0.1, 1.3, 1.2, 1.2],
      [11.5, 0.8, 1.2, 1.2, 1.8], [12.9, 2.9, 1.0, 1.0, 0.9], [4.5, 3.6, 1.1, 1.1, 0.8],
      [5.9, 5.3, 1.3, 1.3, 1.1], [3.8, 6.3, 1.3, 1.1, 0.9], [7.4, 6.7, 1.2, 1.2, 1.6],
      [4.3, -6.1, 1.4, 1.2, 1.0], [4.0, -2.9, 1.0, 1.0, 0.7], [9.8, 2.6, 1.2, 1.1, 1.3]
    ];
    var rng = mulberry32(20261231);
    B.forEach(function (b, i) {
      var m = addBox(scene, b[2], b[4], b[3], bMat[i % bMat.length], b[0], LAND_Y + b[4] / 2, b[1], { cast: true, recv: true });
      if (b[4] >= 1.4) {
        var wm = rng() < 0.55 ? winMat : winMatWarm;
        addBox(scene, b[2] + 0.02, 0.07, b[3] + 0.02, wm, b[0], LAND_Y + b[4] * 0.72, b[1]);
        if (b[4] >= 2.0) addBox(scene, b[2] + 0.02, 0.06, b[3] + 0.02, wm, b[0], LAND_Y + b[4] * 0.42, b[1]);
      }
    });
    // decorative city streets
    addBox(scene, 0.45, 0.03, 15.0, mat(0x1d2636, { r: 0.9 }), 5.35, LAND_Y + 0.015, 0);
    addBox(scene, 0.45, 0.03, 15.0, mat(0x1d2636, { r: 0.9 }), 12.05, LAND_Y + 0.015, 0);
    addBox(scene, 11.2, 0.03, 0.45, mat(0x1d2636, { r: 0.9 }), 8.2, LAND_Y + 0.015, -1.2);
    addBox(scene, 11.2, 0.03, 0.45, mat(0x1d2636, { r: 0.9 }), 8.2, LAND_Y + 0.015, 4.3);

    /* ── trees (instanced) ── */
    var route = buildRoute();
    buildBridge();

    var noTree = [
      [-14.2, -2.4, 0.2, 5.1],     // apron + runway + taxiway
      [-11.0, -6.2, -4.0, -1.2],   // T1 + drop-off
      [-13.8, -10.7, -1.9, 0.45],  // P4 lot
      [-7.0, -3.6, -6.8, -4.4],    // long-term lot
      [-12.6, -11.2, 1.9, 2.9],    // control tower
      [-13.7, -11.7, -7.0, -4.0],  // cargo
      [10.4, 13.4, 4.9, 6.9],      // suwon terminal
      [2.4, 14.2, -6.9, -5.0],     // dense bldg row south
    ];
    // add building footprints
    B.forEach(function (b) { noTree.push([b[0] - b[2] / 2 - 0.25, b[0] + b[2] / 2 + 0.25, b[1] - b[3] / 2 - 0.25, b[1] + b[3] / 2 + 0.25]); });
    // route corridor samples
    var routeSamples = [];
    for (var s = 0; s <= 60; s++) routeSamples.push(route.center.getPointAt(s / 60));

    function blocked(x, z) {
      for (var i = 0; i < noTree.length; i++) {
        var r = noTree[i];
        if (x > r[0] && x < r[1] && z > r[2] && z < r[3]) return true;
      }
      for (var k = 0; k < routeSamples.length; k++) {
        var p = routeSamples[k];
        var ddx = p.x - x, ddz = p.z - z;
        if (ddx * ddx + ddz * ddz < 0.62) return true;
      }
      return false;
    }
    var trees = [];
    var attempts = 0;
    var trng = mulberry32(77123);
    while (trees.length < 80 && attempts < 900) {
      attempts++;
      var onAirport = trng() < 0.42;
      var tx = onAirport ? -13.6 + trng() * 10.8 : 2.9 + trng() * 10.7;
      var tz = -7.4 + trng() * 14.8;
      if (blocked(tx, tz)) continue;
      var ok = true;
      for (var t2 = 0; t2 < trees.length; t2++) {
        var dx2 = trees[t2].x - tx, dz2 = trees[t2].z - tz;
        if (dx2 * dx2 + dz2 * dz2 < 0.28) { ok = false; break; }
      }
      if (!ok) continue;
      trees.push({ x: tx, z: tz, s: 0.75 + trng() * 0.6, r: trng() * 6.28, c: trng() });
    }
    var coneGeo = new T.ConeGeometry(0.17, 0.58, 6); coneGeo.translate(0, 0.42, 0);
    var trunkGeo = new T.CylinderGeometry(0.035, 0.045, 0.18, 5); trunkGeo.translate(0, 0.09, 0);
    var coneMat = mat(0xffffff, { r: 0.9, m: 0.0 });
    var trunkMat = mat(0x4a3a2e, { r: 0.95 });
    var coneIM = new T.InstancedMesh(coneGeo, coneMat, trees.length);
    var trunkIM = new T.InstancedMesh(trunkGeo, trunkMat, trees.length);
    coneIM.castShadow = true;
    var dummy = new T.Object3D();
    var cGreen = new T.Color();
    trees.forEach(function (tr, i) {
      dummy.position.set(tr.x, LAND_Y, tr.z);
      dummy.rotation.set(0, tr.r, 0);
      dummy.scale.set(tr.s, tr.s, tr.s);
      dummy.updateMatrix();
      coneIM.setMatrixAt(i, dummy.matrix);
      trunkIM.setMatrixAt(i, dummy.matrix);
      cGreen.setRGB(0.16 + tr.c * 0.09, 0.42 + tr.c * 0.12, 0.33 + tr.c * 0.05);
      coneIM.setColorAt(i, cGreen);
    });
    coneIM.instanceMatrix.needsUpdate = true;
    trunkIM.instanceMatrix.needsUpdate = true;
    scene.add(coneIM); scene.add(trunkIM);

    return route;
  }

  /* ── build: 3D cost bar chart ──────────────────────── */
  function buildBars() {
    barGroup = new T.Group();
    barGroup.visible = false;
    scene.add(barGroup);

    // platform
    var platMat = mat(0x0e1726, { r: 0.4, m: 0.45, e: 0x0a1424, ei: 0.4 });
    addBox(barGroup, 27, 0.5, 6.8, platMat, 0, -0.25, BAR_Z);
    // platform glowing rim
    var rimPts = [
      new T.Vector3(-13.5, 0.01, BAR_Z - 3.4), new T.Vector3(13.5, 0.01, BAR_Z - 3.4),
      new T.Vector3(13.5, 0.01, BAR_Z + 3.4), new T.Vector3(-13.5, 0.01, BAR_Z + 3.4)
    ];
    var rim = new T.LineLoop(new T.BufferGeometry().setFromPoints(rimPts), new T.LineBasicMaterial({ color: 0x4e86cf, transparent: true, opacity: 0.6 }));
    barGroup.add(rim);
    // floor grid strip lines
    var gridMat = new T.MeshBasicMaterial({ color: 0x35527a, transparent: true, opacity: 0.42, depthWrite: false });
    for (var gi = 0; gi < 4; gi++) {
      var gline = new T.Mesh(new T.BoxGeometry(21.6, 0.018, 0.03), gridMat);
      gline.position.set(0, 0, BAR_Z - 1.15);
      barGroup.add(gline);
      gridLines.push(gline);
    }

    // bars
    var geo = new T.BoxGeometry(1.72, 1, 1.72);
    geo.translate(0, 0.5, 0);
    var capGeo = new T.BoxGeometry(1.77, 0.085, 1.77);
    var padGeo = new T.BoxGeometry(2.05, 0.07, 2.05);
    var shGeo = new T.PlaneGeometry(2.45, 2.25);
    shGeo.rotateX(-Math.PI / 2);
    for (var i = 0; i < 7; i++) {
      var g = new T.Group();
      g.position.set(BAR_X[i], 0, BAR_Z);
      var pad = new T.Mesh(padGeo, mat(0x1a2940, { r: 0.5, m: 0.3 }));
      pad.position.y = 0.035;
      g.add(pad);
      var sh = new T.Mesh(shGeo, new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false }));
      sh.position.set(0.12, 0.073, 0.12);
      g.add(sh);
      var m = new T.MeshStandardMaterial({ color: 0x3ea6ff, roughness: 0.28, metalness: 0.2, emissive: 0x3ea6ff, emissiveIntensity: 0.32 });
      var mesh = new T.Mesh(geo, m);
      mesh.scale.y = 0.02;
      g.add(mesh);
      var capMat = new T.MeshBasicMaterial({ color: 0xbfe0ff });
      var cap = new T.Mesh(capGeo, capMat);
      cap.position.y = 0.02;
      g.add(cap);
      barGroup.add(g);
      barPick.push(mesh);
      bars.push({ group: g, mesh: mesh, cap: cap, capMat: capMat, baseMat: m, curH: 0.02, targetH: 0.02, color: new T.Color(0x3ea6ff), hovered: 0 });
      mesh.userData.barIndex = i;
    }

    // labels for bars: name (below), value (above)
    for (var b = 0; b < 7; b++) {
      var nameEl = document.createElement('div');
      nameEl.className = 'blbl bl-name';
      nameEl.innerHTML = '<b></b><small></small>';
      labelsRoot.appendChild(nameEl);
      barLabels.push({ el: nameEl, idx: b, kind: 'name' });
      var valEl = document.createElement('div');
      valEl.className = 'blbl bl-val';
      labelsRoot.appendChild(valEl);
      barLabels.push({ el: valEl, idx: b, kind: 'val' });
    }
    // tick labels + zero + axis title
    [0, 0.25, 0.5, 0.75, 1.0].forEach(function (t, i) {
      var el = document.createElement('div');
      el.className = 'blbl bl-tick';
      labelsRoot.appendChild(el);
      tickLabels.push({ el: el, t: t });
    });
    var axisEl = document.createElement('div');
    axisEl.className = 'blbl bl-axis';
    axisEl.textContent = '총비용 (원)';
    labelsRoot.appendChild(axisEl);
    tickLabels.axis = axisEl;
  }

  /* ── diorama labels ─────────────────────────────────── */
  function buildLabels(route) {
    function mk(o) {
      var el = document.createElement('div');
      el.className = 'lbl ' + (o.cls || '');
      el.style.setProperty('--accent', o.color || '#3ea6ff');
      el.innerHTML = '<div class="t"><span class="dot"></span>' + o.title + '</div>' +
        (o.sub ? '<div class="s">' + o.sub + '</div>' : '');
      labelsRoot.appendChild(el);
      labels.push({ el: el, anchor: new T.Vector3(o.x, o.y, o.z), _w: 0, _h: 0, measure: true });
    }
    mk({ cls: 'big', color: '#3ea6ff', x: -8.6, y: 3.0, z: -2.7, title: '인천공항 T1', sub: '도착 · 버스 3층 직행 · 자차 P4/장기' });
    mk({ cls: 'big', color: '#3ddc97', x: 11.9, y: 2.5, z: 5.9, title: '서수원시외버스터미널', sub: '출발 · 4100번 첫차 04:50' });
    mk({ color: '#8fb6e6', x: 0, y: 2.55, z: -1.45, title: '영종대교', sub: '편도 66.3 km · 왕복 132.6 km' });
    var carP = route.carCurve.getPointAt(0.2);
    mk({ cls: 'route', color: '#3ea6ff', x: carP.x, y: carP.y + 0.62, z: carP.z, title: '자차 · 아이오닉 HEV', sub: '주행 69분 + 주차·셔틀 = 편도 85~95분' });
    var busP = route.busCurve.getPointAt(0.42);
    mk({ cls: 'route', color: '#ff8a3d', x: busP.x, y: busP.y + 0.62, z: busP.z, title: '4100번 공항버스', sub: '주행 65~80분 + 대기 = 편도 75~95분' });
    mk({ cls: 'minor', color: '#3ddc97', x: -13.3, y: 1.05, z: -0.7, title: 'P4 상주직원 주차장', sub: '무료 / 월 5만' });
    mk({ cls: 'minor', color: '#3ea6ff', x: -4.3, y: 1.05, z: -6.5, title: '장기주차장', sub: '9,000원 · 50% 4,500원/일' });
  }

  /* ── camera views ───────────────────────────────────── */
  function fitView(points, theta, phi, target0, mx, my) {
    var sp = Math.sin(phi), cp = Math.cos(phi), st = Math.sin(theta), ct = Math.cos(theta);
    var rx = ct, rz = -st;                    // camera right (world)
    var ux = -st * cp, uy = sp, uz = -ct * cp; // camera up (world)
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      var dx = p.x - target0.x, dy = p.y - target0.y, dz = p.z - target0.z;
      var px = dx * rx + dz * rz;
      var py = dx * ux + dy * uy + dz * uz;
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
    }
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    var t = new T.Vector3(
      target0.x + rx * cx + ux * cy,
      target0.y + uy * cy,
      target0.z + rz * cx + uz * cy
    );
    var halfW = (maxX - minX) / 2, halfH = (maxY - minY) / 2;
    var size = Math.max(halfH / my, halfW / ((W / H) * mx)) * 1.02;
    return { target: t, size: size };
  }
  function v3(a) { return new T.Vector3(a[0], a[1], a[2]); }
  var dioramaPts = [
    [-14.9, -1.95, -8.9], [14.9, -1.95, -8.9], [14.9, -1.95, 8.9], [-14.9, -1.95, 8.9],
    [-14.9, 0, -8.9], [14.9, 0, -8.9], [14.9, 0, 8.9], [-14.9, 0, 8.9],
    [-1.23, 2.9, -1.65], [1.23, 2.9, -1.25], [0, 2.9, -1.45],
    [-8.6, 2.2, -2.7], [-11.9, 2.35, 2.35], [12.6, 3.65, -6.2], [10.3, 3.15, -5.6],
    [11.5, 2.4, 0.8], [11.9, 1.5, 5.9], [7.4, 2.2, 6.7]
  ].map(v3);
  var barPtsMobile = (function () {
    var out = [];
    BAR_X.forEach(function (x) {
      out.push(v3([x - 0.9, 0, BAR_Z + 1.3]), v3([x + 0.9, 0, BAR_Z + 1.3]), v3([x, MAX_H + 0.42, BAR_Z]));
    });
    return out;
  })();
  var barPts = (function () {
    var out = [];
    [-13.5, 13.5].forEach(function (x) {
      [-3.4, 3.4].forEach(function (z) { out.push(v3([x, 0, BAR_Z + z])); });
      out.push(v3([x, MAX_H + 0.45, BAR_Z]));
    });
    BAR_X.forEach(function (x) { out.push(v3([x, MAX_H + 0.45, BAR_Z])); });
    out.push(v3([-13.0, MAX_H + 0.5, BAR_Z]));
    return out;
  })();

  function applyPreset(name, instant) {
    view = name;
    if (stageEl) stageEl.dataset.view = name;
    var mobile = W < 700;
    var th, ph, fit, zoom = 1, tzNudge = 0;
    if (name === 'cost') {
      th = 0.16; ph = mobile ? 1.36 : 1.33;
      if (mobile) {
        fit = fitView(barPtsMobile, th, ph, v3([0, 2.8, BAR_Z]), 0.96, 0.74);
        fit.target.y += 1.9;   // drop the chart below the HUD on narrow screens
      } else {
        fit = fitView(barPts, th, ph, v3([0, 2.8, BAR_Z]), 0.9, 0.8);
      }
    } else if (name === 'time') {
      th = mobile ? 0.9 : 1.0; ph = 1.04;
      fit = fitView(dioramaPts, th, ph, v3([0, 0.3, 0]), mobile ? 0.98 : 0.94, 0.86);
      zoom = mobile ? 0.94 : 0.78; tzNudge = -0.5;
    } else {
      name = 'all';
      view = 'all'; if (stageEl) stageEl.dataset.view = 'all';
      th = mobile ? 0.66 : 0.72; ph = mobile ? 0.97 : 0.98;
      fit = fitView(dioramaPts, th, ph, v3([0, 0.3, 0]), mobile ? 0.96 : 0.92, mobile ? 0.86 : 0.93);
    }
    goal.theta = th; goal.phi = ph; goal.size = fit.size * zoom;
    goal.target.set(fit.target.x, fit.target.y, fit.target.z + tzNudge);
    if (instant) {
      cam.theta = th; cam.phi = ph; cam.size = goal.size; cam.target.copy(goal.target);
    }
    dampBoost = 1;
  }

  /* ── controls ───────────────────────────────────────── */
  var pointers = new Map();
  var pinchPrev = 0, pinchMid = null, moved = 0, dragging = false, panDrag = false;

  function ndcFromEvent(e) {
    var r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1, px: e.clientX - r.left, py: e.clientY - r.top };
  }
  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse' && e.button !== 2) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0; dragging = true;
    panDrag = (e.pointerType === 'mouse' && e.button === 2) || e.shiftKey;
    if (pointers.size === 2) {
      var p = Array.from(pointers.values());
      pinchPrev = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      pinchMid = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
    }
    stageEl.classList.add('is-dragging');
    dampBoost = 4.5;
    if (e.pointerType === 'mouse') e.preventDefault();
  }
  function onPointerMove(e) {
    var nd = ndcFromEvent(e);
    pointer.x = nd.x; pointer.y = nd.y; pointer.px = nd.px; pointer.py = nd.py;
    pointer.inside = (e.pointerType === 'mouse');
    if (!pointers.has(e.pointerId)) return;
    var prev = pointers.get(e.pointerId);
    var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 1) {
      if (panDrag) panByPixels(dx, dy);
      else {
        goal.theta -= dx * 0.0052;
        goal.phi = clamp(goal.phi - dy * 0.0042, 0.3, 1.5);
      }
    } else if (pointers.size === 2) {
      var p = Array.from(pointers.values());
      var dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      var mid = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
      if (pinchPrev > 0 && dist > 0) {
        goal.size = clamp(goal.size * (pinchPrev / dist), 0.8, 80);
      }
      if (pinchMid) panByPixels(mid.x - pinchMid.x, mid.y - pinchMid.y);
      pinchPrev = dist; pinchMid = mid;
    }
  }
  function onPointerUp(e) {
    var wasSingle = pointers.size === 1;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) { pinchPrev = 0; pinchMid = null; }
    if (pointers.size === 0) {
      dragging = false;
      stageEl.classList.remove('is-dragging');
      if (e.pointerType !== 'mouse') { pointer.inside = false; if (hoverIdx !== -1) { hoverIdx = -1; updateHoverState(); } }
      if (wasSingle && moved < 8) handleTap(e);
    }
  }
  function panByPixels(dx, dy) {
    var f = 2 * goal.size / H;
    var th = goal.theta;
    var rx = Math.cos(th), rz = -Math.sin(th);       // camera right (xz)
    var fx = -Math.sin(th), fz = -Math.cos(th);      // into-screen (xz)
    goal.target.x -= rx * dx * f - fx * dy * f;
    goal.target.z -= rz * dx * f - fz * dy * f;
  }
  function onWheel(e) {
    e.preventDefault();
    var k = Math.exp((e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0011);
    goal.size = clamp(goal.size * k, 0.8, 80);
    dampBoost = 3.5;
  }
  function onLeave() { pointer.inside = false; if (hoverIdx !== -1) { hoverIdx = -1; updateHoverState(); } }

  function handleTap(e) {
    if (view !== 'cost') return;
    var nd = ndcFromEvent(e);
    var idx = pickBar(nd.x, nd.y);
    selectBar(idx >= 0 ? idx : -1, true);
  }
  function pickBar(nx, ny) {
    raycaster.setFromCamera({ x: nx, y: ny }, camera);
    var hits = raycaster.intersectObjects(barPick, false);
    return hits.length ? hits[0].object.userData.barIndex : -1;
  }
  function selectBar(i, fromCanvas) {
    selIdx = i;
    if (fromCanvas && api && api.onSelect) api.onSelect(i);
    updateHoverState();
  }

  /* ── tooltip & hover visuals ────────────────────────── */
  var barData = null;   // array of bar model objects
  var niceMaxCur = 1000000;
  function updateHoverState() {
    for (var i = 0; i < bars.length; i++) {
      bars[i].hovered = (i === selIdx || i === hoverIdx) ? 1 : 0;
    }
    var active = hoverIdx >= 0 ? hoverIdx : selIdx;
    tooltipAnchorIdx = active;
    if (active >= 0 && barData && view === 'cost') {
      var d = barData[active];
      tooltipEl.style.setProperty('--c', d.color);
      tooltipEl.innerHTML =
        '<div class="tt-name"><i></i>' + d.name + '</div>' +
        '<div class="tt-sub">' + d.sub + '</div>' +
        '<div class="tt-row"><span>1일 일할</span><b>' + d.dailyText + '</b></div>' +
        '<div class="tt-row"><span>' + d.daysText + ' 합계</span><b>' + d.totalText + '</b></div>' +
        '<div class="tt-diff' + (d.diff > 0 ? ' neg' : '') + '"><span>최저 대비</span><b>' + d.diffText + '</b></div>';
      tooltipEl.classList.add('show');
      tooltipEl._w = tooltipEl.offsetWidth; tooltipEl._h = tooltipEl.offsetHeight;
    } else {
      tooltipEl.classList.remove('show');
    }
  }

  /* ── animation loop ─────────────────────────────────── */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function updateCamera(dt) {
    var k = 1 - Math.exp(-dt * 6.5 * dampBoost);
    dampBoost += (1 - dampBoost) * Math.min(1, dt * 1.8);
    cam.theta += (goal.theta - cam.theta) * k;
    cam.phi += (goal.phi - cam.phi) * k;
    cam.size += (goal.size - cam.size) * k;
    cam.target.lerp(goal.target, k);
    var sp = Math.sin(cam.phi);
    camera.position.set(
      cam.target.x + DIST * sp * Math.sin(cam.theta),
      cam.target.y + DIST * Math.cos(cam.phi),
      cam.target.z + DIST * sp * Math.cos(cam.theta)
    );
    camera.lookAt(cam.target);
    var a = W / H;
    camera.left = -cam.size * a; camera.right = cam.size * a;
    camera.top = cam.size; camera.bottom = -cam.size;
    camera.updateProjectionMatrix();
  }

  function updateLabels() {
    var i, l, v = tmpV, sx, sy;
    // diorama labels (with simple collision avoidance, priority = declaration order)
    var showDiorama = view !== 'cost';
    var placed = [];
    var OFFS = [[0, 0], [0, -1], [0, 1], [0, -2], [0, 2], [0, -3], [-1, -1], [1, -1], [-1, 0], [1, 0], [0, -4], [0, 3], [0, -5], [1, -2], [-1, -2], [0, 4], [0, -6]];
    for (i = 0; i < labels.length; i++) {
      l = labels[i];
      if (!showDiorama) { if (l.el.style.opacity !== '0') l.el.style.opacity = '0'; continue; }
      if (l.el.offsetParent === null) { l.el.style.opacity = '0'; continue; }
      v.copy(l.anchor).project(camera);
      if (v.z > 1) { l.el.style.opacity = '0'; continue; }
      sx = (v.x * 0.5 + 0.5) * W;
      sy = (-v.y * 0.5 + 0.5) * H;
      if (l.measure || !l._w) { l._w = l.el.offsetWidth; l._h = l.el.offsetHeight; l.measure = false; }
      var lw = l._w, lh = l._h, stepY = lh * 0.62 + 4, stepX = Math.min(lw * 0.4, 70);
      var best = null;
      for (var oi = 0; oi < OFFS.length; oi++) {
        var cx = clamp(sx + OFFS[oi][0] * stepX, lw / 2 + 4, W - lw / 2 - 4);
        var cy = clamp(sy + OFFS[oi][1] * stepY, lh + 60, H - 6);
        var rect = { x1: cx - lw / 2 - 4, x2: cx + lw / 2 + 4, y1: cy - lh - 4, y2: cy + 4 };
        var hit = false;
        for (var pi = 0; pi < placed.length; pi++) {
          var pr = placed[pi];
          if (rect.x1 < pr.x2 && rect.x2 > pr.x1 && rect.y1 < pr.y2 && rect.y2 > pr.y1) { hit = true; break; }
        }
        if (!hit) { best = { x: cx, y: cy, r: rect }; break; }
        if (!best) best = { x: cx, y: cy, r: rect };
      }
      placed.push(best.r);
      l.el.style.transform = 'translate(' + (best.x - lw / 2).toFixed(1) + 'px,' + (best.y - lh).toFixed(1) + 'px)';
      l.el.style.opacity = '1';
    }
    if (view !== 'cost') return;

    // bar labels + ticks
    var maxBarY = H;
    for (i = 0; i < bars.length; i++) {
      var b = bars[i];
      var bx = BAR_X[i];
      // name label under bar
      for (var j = 0; j < barLabels.length; j++) {
        var bl = barLabels[j];
        if (bl.idx !== i) continue;
        if (bl.kind === 'name') {
          v.set(bx, 0.05, BAR_Z + 1.15).project(camera);
          sx = (v.x * 0.5 + 0.5) * W; sy = (-v.y * 0.5 + 0.5) * H;
          if (!bl._w) { bl._w = bl.el.offsetWidth; bl._h = bl.el.offsetHeight; }
          bl.el.style.transform = 'translate(' + (sx - bl._w / 2).toFixed(1) + 'px,' + (sy + 2).toFixed(1) + 'px)';
        } else {
          v.set(bx, b.curH + 0.3, BAR_Z).project(camera);
          sx = (v.x * 0.5 + 0.5) * W; sy = (-v.y * 0.5 + 0.5) * H;
          if (!bl._w) { bl._w = bl.el.offsetWidth; bl._h = bl.el.offsetHeight; }
          var lx2 = clamp(sx, bl._w / 2 + 4, W - bl._w / 2 - 4);
          var ly2 = clamp(sy, bl._h + 118, H - 4);
          bl.el.style.transform = 'translate(' + (lx2 - bl._w / 2).toFixed(1) + 'px,' + (ly2 - bl._h).toFixed(1) + 'px)';
        }
      }
    }
    // tick labels
    var yScale = MAX_H / niceMaxCur;
    for (i = 0; i < tickLabels.length; i++) {
      var tk = tickLabels[i];
      v.set(-10.9, tk.t * niceMaxCur * yScale, BAR_Z - 1.0).project(camera);
      sx = (v.x * 0.5 + 0.5) * W; sy = (-v.y * 0.5 + 0.5) * H;
      tk.el.style.transform = 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) translate(-100%,-50%)';
    }
    var axisEl = tickLabels.axis;
    if (axisEl) {
      v.set(-10.9, MAX_H + 0.75, BAR_Z - 1.0).project(camera);
      axisEl.style.transform = 'translate(' + ((v.x * 0.5 + 0.5) * W).toFixed(1) + 'px,' + ((-v.y * 0.5 + 0.5) * H).toFixed(1) + 'px) translate(-100%,-50%)';
    }

    // tooltip anchor
    if (tooltipAnchorIdx >= 0 && tooltipEl.classList.contains('show')) {
      var tb = bars[tooltipAnchorIdx];
      v.set(BAR_X[tooltipAnchorIdx], tb.curH + 0.55, BAR_Z).project(camera);
      sx = (v.x * 0.5 + 0.5) * W; sy = (-v.y * 0.5 + 0.5) * H;
      var tw = tooltipEl._w || 180, th2 = (tooltipEl._h || 120) + 12;
      var tx = clamp(sx, tw / 2 + 6, W - tw / 2 - 6);
      var ty = Math.max(sy, th2 + 62);
      tooltipEl.style.transform = 'translate(' + (tx - tw / 2).toFixed(1) + 'px,' + (ty - (tooltipEl._h || 120) - 10).toFixed(1) + 'px)';
    }
  }

  function animate(now) {
    requestAnimationFrame(animate);
    var dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    if (!visible || document.hidden) return;
    elapsed += dt;

    updateCamera(dt);

    // vehicles
    var t = reduceMotion ? 0.0 : elapsed;
    for (var i = 0; i < vehicles.length; i++) {
      var ve = vehicles[i];
      var u = (t * ve.speed + ve.offset) % 1;
      var p = ve.curve.getPointAt(u);
      var tg = ve.curve.getTangentAt(u);
      ve.obj.position.set(p.x, p.y + ve.lift, p.z);
      tmpV2.set(p.x + tg.x, p.y + ve.lift + tg.y * 0.3, p.z + tg.z);
      ve.obj.lookAt(tmpV2);
    }
    // pulses
    for (var k = 0; k < pulses.length; k++) {
      var pu = pulses[k];
      if (pu.isMesh && pu.geometry && pu.geometry.type === 'SphereGeometry') {
        var s = 1 + (reduceMotion ? 0 : Math.sin(elapsed * 3 + k) * 0.25);
        pu.scale.setScalar(s);
      } else if (pu.isMesh && pu.geometry && pu.geometry.type === 'RingGeometry') {
        var ph = reduceMotion ? 0.5 : (elapsed * 0.55 + k * 0.5) % 1;
        pu.scale.setScalar(0.8 + ph * 0.9);
        pu.material.opacity = 0.95 * (1 - ph);
      }
    }
    // route glow
    for (var r = 0; r < routeMats.length; r++) {
      routeMats[r].emissiveIntensity = reduceMotion ? 0.9 : 0.78 + 0.26 * Math.sin(elapsed * 2.2 + r * 1.7);
    }

    // diorama visibility (cost view shows only the 3D bars)
    var showDio = view !== 'cost';
    for (var di = 0; di < dioObjs.length; di++) { if (dioObjs[di].visible !== showDio) dioObjs[di].visible = showDio; }

    // bars visibility + height animation
    var showBars = view === 'cost';
    if (barGroup) {
      if (showBars && !barGroup.visible) barGroup.visible = true;
      if (!showBars && barGroup.visible) barGroup.visible = false;
    }
    if (barGroup && barGroup.visible) {
      var bk = 1 - Math.exp(-dt * 7);
      for (var b = 0; b < bars.length; b++) {
        var bar = bars[b];
        bar.curH += (bar.targetH - bar.curH) * bk;
        if (Math.abs(bar.targetH - bar.curH) < 0.002) bar.curH = bar.targetH;
        bar.mesh.scale.y = Math.max(0.02, bar.curH);
        bar.cap.position.y = bar.curH + 0.042;
        var targetEm = bar.hovered ? 0.46 : 0.28;
        bar.baseMat.emissiveIntensity += (targetEm - bar.baseMat.emissiveIntensity) * Math.min(1, dt * 10);
      }
    }

    // hover raycast (cost view)
    if (view === 'cost' && pointer.inside && !dragging) {
      var hi = pickBar(pointer.x, pointer.y);
      if (hi !== hoverIdx) { hoverIdx = hi; updateHoverState(); }
    } else if (hoverIdx !== -1 && !dragging) {
      hoverIdx = -1; updateHoverState();
    }

    updateLabels();
    renderer.render(scene, camera);
  }

  /* ── resize ─────────────────────────────────────────── */
  function resize(keepPreset) {
    var r = stageEl.getBoundingClientRect();
    var nw = Math.max(1, Math.round(r.width)), nh = Math.max(1, Math.round(r.height));
    if (nw === W && nh === H) return;
    W = nw; H = nh;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    labels.forEach(function (l) { l.measure = true; });
    barLabels.forEach(function (l) { l._w = 0; l._h = 0; });
    if (keepPreset !== false) applyPreset(view, true);
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ── public API ─────────────────────────────────────── */
  function fmtMan(v) {
    var man = v / 10000;
    if (man >= 100) return Math.round(man) + '만';
    if (man >= 1) { var r = Math.round(man * 10) / 10; return (r % 1 === 0 ? r.toFixed(0) : r.toFixed(1)) + '만'; }
    return Math.round(v).toLocaleString('ko-KR') + '원';
  }

  function setBars(model) {
    barData = model.bars;
    var maxV = 0, i;
    for (i = 0; i < model.bars.length; i++) maxV = Math.max(maxV, model.bars[i].value);
    var niceMax = NICE_STEPS[NICE_STEPS.length - 1];
    for (i = 0; i < NICE_STEPS.length; i++) { if (NICE_STEPS[i] >= maxV * 1.06) { niceMax = NICE_STEPS[i]; break; } }
    model.niceMax = niceMax;
    niceMaxCur = niceMax;
    var scale = MAX_H / niceMax;
    for (i = 0; i < bars.length; i++) {
      var d = model.bars[i], bar = bars[i];
      bar.targetH = Math.max(0.03, d.value * scale);
      var col = new T.Color(d.color);
      bar.baseMat.color.copy(col);
      bar.baseMat.emissive.copy(col);
      bar.capMat.color.copy(col).lerp(new T.Color(0xffffff), 0.45);
      bar.color.copy(col);
    }
    // grid lines and ticks
    for (i = 0; i < gridLines.length; i++) {
      gridLines[i].position.y = (i + 1) * 0.25 * MAX_H + 0.004;
    }
    for (i = 0; i < tickLabels.length; i++) {
      var tk = tickLabels[i];
      var val = tk.t * niceMax;
      tk.el.textContent = tk.t === 0 ? '0' : fmtMan(val) + '원';
    }
    // bar labels
    for (i = 0; i < barLabels.length; i++) {
      var bl = barLabels[i], d2 = model.bars[bl.idx];
      if (bl.kind === 'name') {
        var bs = bl.el.children;
        bs[0].textContent = d2.shortName;
        bs[1].textContent = d2.shortSub;
      } else {
        bl.el.textContent = fmtMan(d2.value);
        bl.el.style.color = d2.color;
      }
      bl._w = 0; bl._h = 0;
    }
    updateHoverState();
    return niceMax;
  }

  function init(opts) {
    canvas = opts.canvas; stageEl = opts.stage; labelsRoot = opts.labels; tooltipEl = opts.tooltip; fallbackEl = opts.fallback;
    try {
      renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      if (fallbackEl) fallbackEl.hidden = false;
      return null;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;

    scene = new T.Scene();
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);

    buildLights();
    var route = buildDiorama();
    dioObjs = scene.children.filter(function (o) { return !o.isLight; });
    buildBars();
    buildLabels(route);

    // events
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    if (window.ResizeObserver) {
      new ResizeObserver(function () { resize(true); }).observe(stageEl);
    } else {
      window.addEventListener('resize', function () { resize(true); });
    }
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (ents) { visible = ents[0].isIntersecting; }, { threshold: 0.02 }).observe(stageEl);
    }

    resize(false);
    applyPreset('all', true);
    requestAnimationFrame(function (now) { lastNow = now; requestAnimationFrame(animate); });

    api = {
      setView: function (name) { applyPreset(name, false); if (name === 'cost' && selIdx < 0) { /* keep none */ } updateHoverState(); },
      setBars: setBars,
      selectBar: function (i) { selectBar(i, false); },
      getSelected: function () { return selIdx; },
      zoomBy: function (f) { goal.size = clamp(goal.size * f, 0.8, 80); dampBoost = 3.5; },
      resetView: function () { applyPreset(view, false); },
      onSelect: null,
      _dbg: function () { return { W: W, H: H, cam: cam, goal: goal, view: view } }
    };
    return api;
  }

  return { init: init };
})();
