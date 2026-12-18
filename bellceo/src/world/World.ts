// @ts-nocheck -- 视觉层是命令式 Three.js 场景搭建，类型契约由 domain/ 与 app/ 负责。
import * as T from 'three';

/*
 * 敲钟吧！CEO — 第一人称店铺场景
 * 全部模型、材质、招牌与粒子由 Three.js + Canvas 程序化生成，离线可用。
 */
export const World = (() => {
  const PI = Math.PI;
  let renderer, scene, camera;
  let handRoot, handPalm, toolScrew, toolCup, toolMop, toolTape, carryBox;
  let pickupSlots = [], shelfAccessories = [], shelfRadios = [], shelfOld = [];
  let puddleGroup, wetSign, mopProp, messyRotations = [], ringLightGroup, ringLightBulb;
  let registerCanvas, registerTex, registerCtx, liveCanvas, liveTex, liveCtx, blueprintSheet, researchNote;
  let rainPoints, rainPositions, rainSpeeds;
  let worldTime = 0;
  let handState = 'idle';
  let working = false;
  let carried = false;
  let focusedMarker = null;
  const markers = {};
  const MARKER_BASE = {};
  let lights = [];

  const cam = {
    pos: new T.Vector3(0.8, 0, 5.8),
    yaw: 0.08,
    pitch: -0.05,
    height: 1.62,
    bob: 0,
    moving: 0
  };
  const BOUNDS = { halfW: 12.48, halfD: 7.48 };
  const PLAYER_R = 0.3;

  // x/z 轴对齐碰撞盒：家具与柜台
  const colliders = [
    { minX: -9.32, maxX: -7.88, minZ: -3.32, maxZ: 1.52 },   // 热饮吧台
    { minX: -3.72, maxX: 0.72, minZ: -7.05, maxZ: -5.78 },  // 返修/装配台
    { minX: -6.36, maxX: -2.04, minZ: 1.02, maxZ: 1.88 },   // 陈列货架
    { minX: 2.76, maxX: 6.64, minZ: 1.14, maxZ: 2.42 },     // 收银台
    { minX: 1.22, maxX: 2.45, minZ: 1.16, maxZ: 1.9 },      // 待取架
    { minX: 9.78, maxX: 11.54, minZ: -4.2, maxZ: -1.0 },    // 直播打包台
    { minX: 4.88, maxX: 6.46, minZ: -6.98, maxZ: -5.84 },   // 后仓货箱
    { minX: -10.86, maxX: -7.56, minZ: 4.02, maxZ: 5.42 },  // 老板桌
    { minX: 10.8, maxX: 12.45, minZ: 1.1, maxZ: 3.2 },      // 绿植与角柜
  ];

  // 场景中的可交互点位（面向测试与动作系统）
  const spots = {
    teaBar: new T.Vector3(-7.7, 1.25, -0.8),
    workbench: new T.Vector3(-1.5, 1.15, -5.95),
    shelf: new T.Vector3(-4.2, 1.15, 1.45),
    crates: new T.Vector3(5.6, 1.1, -6.35),
    counter: new T.Vector3(4.7, 1.1, 2.18),
    packing: new T.Vector3(10.55, 1.15, -2.6),
    puddle: new T.Vector3(1.45, 0.12, 6.36),
    pickup: new T.Vector3(1.84, 1.05, 1.55)
  };
  const queueSpots = [
    new T.Vector3(3.65, 0, 3.42),
    new T.Vector3(2.5, 0, 3.42),
    new T.Vector3(1.35, 0, 3.42),
    new T.Vector3(0.2, 0, 3.42),
    new T.Vector3(-0.95, 0, 3.42)
  ];

  /* ───────────────────────── 工具函数 ───────────────────────── */

  function makeRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function canvasTexture(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    draw(ctx, w, h);
    const tex = new T.CanvasTexture(c);
    tex.encoding = T.sRGBEncoding;
    tex.anisotropy = 4;
    c._ctx = ctx;
    return tex;
  }
  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
  function mat(color, opts = {}) {
    const m = new T.MeshStandardMaterial({
      color,
      roughness: opts.rough == null ? 0.78 : opts.rough,
      metalness: opts.metal == null ? 0.04 : opts.metal,
      emissive: opts.emissive == null ? 0x000000 : opts.emissive,
      emissiveIntensity: opts.ei == null ? 0 : opts.ei,
      transparent: !!opts.transparent,
      opacity: opts.opacity == null ? 1 : opts.opacity,
      map: opts.map || null,
      side: opts.side == null ? T.FrontSide : opts.side,
      depthWrite: opts.depthWrite !== false
    });
    return m;
  }
  function basic(color, opts = {}) {
    return new T.MeshBasicMaterial({
      color,
      map: opts.map || null,
      transparent: !!opts.transparent,
      opacity: opts.opacity == null ? 1 : opts.opacity,
      side: opts.side == null ? T.FrontSide : opts.side,
      depthWrite: opts.depthWrite !== false
    });
  }
  function box(parent, w, h, d, material, x = 0, y = 0, z = 0, opts = {}) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), typeof material === 'object' && material.isMaterial ? material : mat(material, opts));
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = opts.cast !== false && !opts.noCast;
    m.receiveShadow = opts.receive !== false;
    parent.add(m);
    return m;
  }
  function cyl(parent, rTop, rBot, h, material, x = 0, y = 0, z = 0, opts = {}) {
    const m = new T.Mesh(new T.CylinderGeometry(rTop, rBot, h, opts.seg || 16), typeof material === 'object' && material.isMaterial ? material : mat(material, opts));
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = opts.cast !== false && !opts.noCast;
    m.receiveShadow = opts.receive !== false;
    parent.add(m);
    return m;
  }
  function sphere(parent, r, material, x = 0, y = 0, z = 0, opts = {}) {
    const m = new T.Mesh(new T.SphereGeometry(r, opts.seg || 16, opts.ring || 12), typeof material === 'object' && material.isMaterial ? material : mat(material, opts));
    m.position.set(x, y, z);
    if (opts.sx || opts.sy || opts.sz) m.scale.set(opts.sx || 1, opts.sy || 1, opts.sz || 1);
    m.castShadow = opts.cast !== false && !opts.noCast;
    m.receiveShadow = opts.receive !== false;
    parent.add(m);
    return m;
  }
  function plane(parent, w, h, material, x = 0, y = 0, z = 0, opts = {}) {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), material);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    parent.add(m);
    return m;
  }
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    if (parent) parent.add(g);
    return g;
  }
  function addBoard(parent, w, h, texture, x, y, z, rotY = 0, rotX = 0) {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: texture, transparent: true }));
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.rotation.x = rotX;
    parent.add(m);
    return m;
  }

  /* ───────────────────────── 画布纹理 ───────────────────────── */

  function floorTexture() {
    const tex = canvasTexture(512, 512, (c, w, h) => {
      const rnd = makeRng(41);
      c.fillStyle = '#8f6d53'; c.fillRect(0, 0, w, h);
      const rows = 7, rh = h / rows;
      for (let r = 0; r < rows; r++) {
        const base = 126 + Math.floor(rnd() * 22);
        c.fillStyle = `rgb(${base + 30},${base + 3},${base - 19})`;
        c.fillRect(0, Math.round(r * rh), w, Math.ceil(rh));
        c.fillStyle = 'rgba(44,27,22,.38)'; c.fillRect(0, Math.round(r * rh), w, 2);
        c.fillStyle = 'rgba(235,203,158,.15)'; c.fillRect(0, Math.round(r * rh) + 2, w, 1);
        let seam = r % 2 ? 60 : 210;
        while (seam < w) { c.fillStyle = 'rgba(45,29,24,.34)'; c.fillRect(seam, Math.round(r * rh), 2, rh); seam += 150 + Math.floor(rnd() * 45); }
        for (let i = 0; i < 26; i++) {
          c.fillStyle = rnd() > 0.5 ? 'rgba(58,35,27,.12)' : 'rgba(255,226,180,.08)';
          const y = r * rh + 5 + rnd() * (rh - 8), x = rnd() * w, len = 25 + rnd() * 90;
          c.fillRect(x, y, len, 1);
        }
      }
    });
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(3.5, 2.2);
    return tex;
  }
  function rugTexture() {
    return canvasTexture(512, 768, (c, w, h) => {
      c.fillStyle = '#1e4749'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#b99058'; c.lineWidth = 14; c.strokeRect(18, 18, w - 36, h - 36);
      c.strokeStyle = '#e6c58355'; c.lineWidth = 3; c.strokeRect(36, 36, w - 72, h - 72);
      c.fillStyle = '#e6c58388';
      for (let i = 0; i < 11; i++) {
        const y = 70 + i * 58;
        c.beginPath();
        for (let x = 56; x <= w - 56; x += 12) {
          const yy = y + Math.sin(x / 25 + i * 1.2) * 11;
          if (x === 56) c.moveTo(x, yy); else c.lineTo(x, yy);
        }
        c.lineWidth = 3; c.strokeStyle = i % 2 ? 'rgba(233,196,129,.25)' : 'rgba(233,196,129,.12)'; c.stroke();
      }
      c.save(); c.translate(w / 2, h / 2); c.rotate(-PI / 2);
      c.font = '700 52px "Microsoft YaHei", "PingFang SC", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = 'rgba(246,222,173,.34)'; c.fillText('旧 物 时 光 铺', 0, 0);
      c.restore();
    });
  }
  function backdropTexture(south) {
    return canvasTexture(1024, 512, (c, w, h) => {
      const sky = c.createLinearGradient(0, 0, 0, h * 0.62);
      sky.addColorStop(0, '#617b8e'); sky.addColorStop(0.55, '#a6bac2'); sky.addColorStop(1, '#d9d7c9');
      c.fillStyle = sky; c.fillRect(0, 0, w, h);
      const rnd = makeRng(south ? 70 : 18);
      // 雨云
      for (let i = 0; i < 18; i++) {
        const x = rnd() * w, y = 30 + rnd() * 180, rw = 120 + rnd() * 200, rh = 35 + rnd() * 55;
        const g = c.createRadialGradient(x, y, 5, x, y, rw);
        g.addColorStop(0, rnd() > 0.45 ? 'rgba(64,80,94,.36)' : 'rgba(221,225,220,.32)');
        g.addColorStop(1, 'rgba(80,96,108,0)');
        c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rw, rh, 0, 0, PI * 2); c.fill();
      }
      // 海平线 / 远山
      const horizon = h * 0.56;
      c.fillStyle = '#44717c'; c.fillRect(0, horizon, w, h - horizon);
      const sea = c.createLinearGradient(0, horizon, 0, h);
      sea.addColorStop(0, '#7da1aa'); sea.addColorStop(1, '#274e5c'); c.fillStyle = sea; c.fillRect(0, horizon, w, h - horizon);
      c.fillStyle = south ? '#4c5d65' : '#49656d';
      c.beginPath(); c.moveTo(0, horizon);
      for (let x = 0; x <= w; x += 28) c.lineTo(x, horizon - 18 - Math.sin(x / 90) * 22 - (x % 5) * 1.5 - rnd() * 16);
      c.lineTo(w, horizon); c.closePath(); c.fill();
      if (!south) {
        // 灯塔与海岬
        c.fillStyle = '#40525a'; c.beginPath(); c.moveTo(0, horizon + 10); c.lineTo(0, horizon - 45); c.quadraticCurveTo(150, horizon - 80, 280, horizon - 20); c.lineTo(340, horizon + 20); c.closePath(); c.fill();
        c.fillStyle = '#ded3bb'; c.fillRect(196, horizon - 115, 32, 96);
        c.fillStyle = '#a54d43'; c.fillRect(196, horizon - 88, 32, 18); c.fillRect(196, horizon - 54, 32, 18);
        c.fillStyle = '#2f434b'; c.fillRect(192, horizon - 128, 40, 16);
        c.fillStyle = '#f2d996'; c.fillRect(202, horizon - 140, 20, 14);
      } else {
        // 小镇街铺
        const colors = ['#4f626b', '#6a6e6a', '#4a5f68', '#766c64', '#58636f'];
        for (let i = 0; i < 14; i++) {
          const bw = 70 + rnd() * 55, bh = 80 + rnd() * 140, bx = i * 78 - 20, by = horizon + 28 - bh;
          c.fillStyle = colors[i % colors.length]; c.fillRect(bx, by, bw, bh + 150);
          c.fillStyle = '#c9b58c'; for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) if (rnd() > 0.35) c.fillRect(bx + 10 + col * 19, by + 16 + row * 24, 10, 14);
          c.fillStyle = '#36464d'; c.fillRect(bx, by - 6, bw, 8);
          if (i % 3 === 0) { c.fillStyle = '#a86b52'; c.fillRect(bx + 10, horizon + 38, bw - 20, 14); }
        }
        c.fillStyle = '#40555e'; c.fillRect(0, h - 150, w, 26);
        c.fillStyle = '#b9a27d66'; c.fillRect(0, h - 148, w, 2);
        // 雨中街灯
        for (let i = 0; i < 4; i++) {
          const lx = 100 + i * 260; c.fillStyle = '#243d46'; c.fillRect(lx, horizon - 105, 5, 140);
          c.fillStyle = '#ffe4aa'; c.beginPath(); c.arc(lx + 3, horizon - 110, 18, 0, PI * 2); c.fill();
          const glow = c.createRadialGradient(lx + 3, horizon - 110, 2, lx + 3, horizon - 110, 70); glow.addColorStop(0, 'rgba(255,223,156,.52)'); glow.addColorStop(1, 'rgba(255,223,156,0)');
          c.fillStyle = glow; c.beginPath(); c.arc(lx + 3, horizon - 110, 70, 0, PI * 2); c.fill();
        }
      }
      // 海面反光与雨丝
      for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(226,235,231,.16)'; c.fillRect(rnd() * w, horizon + 12 + rnd() * 130, 12 + rnd() * 55, 1.5); }
      c.strokeStyle = 'rgba(225,237,241,.24)'; c.lineWidth = 1.2;
      for (let i = 0; i < 135; i++) { const x = rnd() * w, y = rnd() * h, len = 8 + rnd() * 24; c.beginPath(); c.moveTo(x, y); c.lineTo(x - len * 0.22, y + len); c.stroke(); }
    });
  }
  function glassTexture() {
    const tex = canvasTexture(256, 256, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      const rnd = makeRng(9);
      for (let i = 0; i < 40; i++) {
        const x = rnd() * w, y = rnd() * h, len = 8 + rnd() * 34;
        const g = c.createLinearGradient(x, y, x - 4, y + len);
        g.addColorStop(0, 'rgba(230,242,244,0)'); g.addColorStop(0.5, 'rgba(230,242,244,.45)'); g.addColorStop(1, 'rgba(230,242,244,0)');
        c.strokeStyle = g; c.lineWidth = 1.3; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y + len); c.stroke();
      }
      for (let i = 0; i < 30; i++) { c.fillStyle = 'rgba(235,245,245,.22)'; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 4, 3 + rnd() * 6, 0, 0, PI * 2); c.fill(); }
    });
    tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(2.2, 2.2);
    return tex;
  }
  function signTexture(text, opts = {}) {
    const w = opts.w || 512, h = opts.h || 256;
    return canvasTexture(w, h, (c) => {
      c.fillStyle = opts.bg || '#412e26'; c.fillRect(0, 0, w, h);
      if (opts.border !== false) {
        c.strokeStyle = opts.accent || '#d6a45e'; c.lineWidth = opts.bw || 8; c.strokeRect(12, 12, w - 24, h - 24);
        c.strokeStyle = 'rgba(255,235,190,.25)'; c.lineWidth = 2; c.strokeRect(25, 25, w - 50, h - 50);
      }
      if (opts.draw) opts.draw(c, w, h);
      else {
        const lines = Array.isArray(text) ? text : [text];
        c.textAlign = 'center'; c.textBaseline = 'middle';
        const font = opts.font || '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
        const size = opts.size || Math.floor(h * 0.36 / Math.max(1, lines.length));
        c.font = `700 ${size}px ${font}`; c.fillStyle = opts.fg || '#ffe8b3';
        lines.forEach((line, i) => c.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.36));
      }
    });
  }
  function teaMenuTexture() {
    return signTexture('', { w: 512, h: 256, bg: '#172f31', accent: '#d1a05c', draw: (c, w, h) => {
      c.textBaseline = 'middle'; c.textAlign = 'left';
      c.fillStyle = '#ffd585'; c.font = '700 38px "Microsoft YaHei", sans-serif'; c.fillText('热 饮 吧 台', 42, 56);
      c.fillStyle = 'rgba(255,225,165,.35)'; c.fillRect(42, 86, w - 84, 2);
      c.font = '600 27px "Microsoft YaHei", sans-serif'; c.fillStyle = '#e9dfc6';
      c.fillText('姜茶', 48, 126); c.fillText('桂花热茶', 48, 170); c.fillText('热美式', 48, 214);
      c.textAlign = 'right'; c.fillStyle = '#f4c56d'; c.fillText('¥12', 462, 126); c.fillText('¥13', 462, 170); c.fillText('¥15', 462, 214);
    }});
  }
  function shopSignTexture() {
    return signTexture('', { w: 768, h: 192, bg: '#4b3026', accent: '#e6b463', draw: (c, w, h) => {
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ffe9b8'; c.font = '700 74px "STKaiti", "KaiTi", "Microsoft YaHei", serif';
      c.fillText('旧 物 时 光 铺', w / 2, 76);
      c.fillStyle = '#ddaf68'; c.font = '600 22px "Microsoft YaHei", sans-serif';
      c.fillText('雾屿镇 · 001 号店 · 在白昼的雨里等你', w / 2, 142);
    }});
  }
  function posterTexture(kind) {
    if (kind === 'manifesto') return signTexture('', { w: 512, h: 384, bg: '#ead8b7', accent: '#5d4336', fg: '#3d2e29', draw: (c, w, h) => {
      c.fillStyle = '#d9b675'; c.fillRect(34, 34, 90, 10);
      c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#3a2b28';
      c.font = '700 54px "STKaiti", "KaiTi", "Microsoft YaHei", serif'; c.fillText('从一间旧铺，', 42, 118); c.fillText('到上市钟声。', 42, 188);
      c.font = '500 24px "Microsoft YaHei", sans-serif'; c.fillStyle = '#6d5548';
      c.fillText('把今天修好的每一件旧物，', 44, 274); c.fillText('变成明天敲钟的底气。', 44, 310);
      c.fillStyle = '#b25b44'; c.fillRect(w - 114, h - 94, 58, 58); c.fillStyle = '#f4dea9'; c.font = '700 17px "Microsoft YaHei"'; c.textAlign = 'center'; c.fillText('CEO', w - 85, h - 64);
    }});
    if (kind === 'live') return signTexture('', { w: 768, h: 256, bg: '#101b2a', accent: '#ec6e62', draw: (c, w, h) => {
      c.fillStyle = '#152e3d'; c.fillRect(24, 24, w - 48, h - 48);
      const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#235a6d'); g.addColorStop(1, '#422c55'); c.fillStyle = g; c.fillRect(26, 26, w - 52, h - 52);
      c.fillStyle = '#ff685e'; c.beginPath(); c.arc(76, 76, 11, 0, PI * 2); c.fill();
      c.fillStyle = '#fff1dc'; c.font = '700 28px "Microsoft YaHei"'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('ON AIR', 100, 77);
      c.font = '800 62px "Microsoft YaHei", sans-serif'; c.fillText('晴空直播间', 50, 152);
      c.fillStyle = '#ffd273'; c.font = '600 23px "Microsoft YaHei"'; c.fillText('把旧铺的声音，送给更远的人', 54, 206);
    }});
    if (kind === 'blueprint') return signTexture('', { w: 512, h: 384, bg: '#203d4b', accent: '#e8c886', draw: (c, w, h) => {
      c.strokeStyle = 'rgba(232,205,144,.25)'; c.lineWidth = 1; for (let x = 30; x < w; x += 28) { c.beginPath(); c.moveTo(x, 24); c.lineTo(x, h - 24); c.stroke(); } for (let y = 30; y < h; y += 28) { c.beginPath(); c.moveTo(24, y); c.lineTo(w - 24, y); c.stroke(); }
      c.strokeStyle = '#ffd88e'; c.lineWidth = 4; c.strokeRect(86, 116, 190, 124); c.strokeRect(112, 138, 72, 78); c.beginPath(); c.arc(226, 178, 32, 0, PI * 2); c.stroke(); c.beginPath(); c.moveTo(300, 154); c.lineTo(370, 128); c.stroke();
      c.fillStyle = '#ffe7b1'; c.font = '700 34px "Microsoft YaHei"'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('晴空 01 · 手调收音机', 48, 64);
      c.fillStyle = '#cfdfdc'; c.font = '500 20px "Microsoft YaHei"'; c.fillText('93.7 MHz  /  便携  /  木纹外壳', 48, 302); c.fillText('研发立项：老板的小本子', 48, 334);
    }});
    if (kind === 'research') return signTexture('', { w: 512, h: 384, bg: '#e7d5b6', accent: '#7b5b45', draw: (c, w, h) => {
      c.fillStyle = '#47382f'; c.font = '700 39px "STKaiti", "KaiTi", "Microsoft YaHei", serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('先把今天的手艺练好', w / 2, 120);
      c.font = '500 25px "Microsoft YaHei"'; c.fillStyle = '#72594b'; c.fillText('每一件修好的旧物，', w / 2, 190); c.fillText('都在为第一款自研产品攒灵感。', w / 2, 230);
      c.fillStyle = '#bd674e'; c.fillRect(38, 294, w - 76, 2); c.font = '500 20px "Microsoft YaHei"'; c.fillText('—— 一个还没敲钟的 CEO', w / 2, 328);
    }});
    return null;
  }
  function drawRegister(c) {
    c.fillStyle = '#123338'; c.fillRect(0, 0, 512, 288);
    c.fillStyle = '#1e6669'; c.fillRect(18, 18, 476, 252);
    c.fillStyle = '#ffda86'; c.font = '700 30px "Microsoft YaHei"'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('旧物时光铺 · 收银台', 34, 56);
    c.fillStyle = '#d7f1e8'; c.font = '600 23px "Microsoft YaHei"'; c.fillText('欢迎光临，慢慢挑。', 34, 102);
    c.fillStyle = '#b8d8d0'; c.font = '500 21px "Microsoft YaHei"'; c.fillText('营业时间  09:00 — 18:00', 34, 142);
    c.fillStyle = '#ffd16e'; c.font = '700 29px "Microsoft YaHei"'; c.fillText('上一位：' + (World._lastRegisterText || '等待客人…'), 34, 198);
    c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(34, 232, 444, 2); c.fillStyle = '#bfe2d9'; c.font = '500 19px "Microsoft YaHei"'; c.fillText('现金 / 刷卡 · 每一笔都算数', 34, 254);
  }
  function drawLiveScreen(c) {
    c.fillStyle = '#1b1320'; c.fillRect(0, 0, 256, 160);
    const live = World._liveState || 'off';
    c.fillStyle = live === 'off' ? '#263849' : '#5e2635'; c.fillRect(8, 8, 240, 144);
    if (live === 'off') {
      c.fillStyle = '#91b8b5'; c.font = '600 22px "Microsoft YaHei"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('晴空直播间', 128, 62); c.font = '500 18px "Microsoft YaHei"'; c.fillText('待机中 · 打烊后选品', 128, 100);
    } else {
      c.fillStyle = '#ff7b69'; c.beginPath(); c.arc(30, 33, 7, 0, PI * 2); c.fill(); c.fillStyle = '#fff0ce'; c.font = '700 20px "Microsoft YaHei"'; c.textAlign = 'left'; c.fillText('LIVE', 45, 34);
      c.textAlign = 'center'; c.font = '700 24px "Microsoft YaHei"'; c.fillText('在线 ' + live.viewers + ' 人', 128, 74); c.fillStyle = '#ffd77d'; c.font = '600 19px "Microsoft YaHei"'; c.fillText('成交 ' + live.orders + ' 单', 128, 112);
      c.fillStyle = '#a9d4d0'; c.fillText('晴空 01 热卖中', 128, 140);
    }
  }

  /* ───────────────────────── 房间与灯光 ───────────────────────── */

  function buildRoom() {
    const wall = mat('#d6c4a8', { rough: 0.96 });
    const wainscot = mat('#385b58', { rough: 0.82 });
    const darkwood = mat('#4b342b', { rough: 0.8 });
    const trimGold = mat('#b58a51', { rough: 0.55, metal: 0.25 });
    const H = 4.4, WT = 0.26, W = 26.4, D = 16.4;

    // 地板
    const floor = new T.Mesh(new T.PlaneGeometry(W, D), mat(0xffffff, { map: floorTexture(), rough: 0.86 }));
    floor.rotation.x = -PI / 2; floor.receiveShadow = true; scene.add(floor);
    // 中央地毯
    const rug = new T.Mesh(new T.PlaneGeometry(2.25, 6.0), mat(0xffffff, { map: rugTexture(), rough: 0.95 }));
    rug.rotation.x = -PI / 2; rug.position.set(0.55, 0.011, 4.15); rug.receiveShadow = true; scene.add(rug);

    // 天花板与横梁
    plane(scene, W, D, mat('#c8b799', { rough: 0.96, side: T.DoubleSide }), 0, H, 0, { rx: PI / 2 });
    for (const z of [-6.4, -3.9, -1.4, 1.1, 3.6, 6.1]) box(scene, W, 0.18, 0.2, darkwood, 0, H - 0.12, z);
    for (const x of [-7.8, 0, 7.8]) box(scene, 0.18, 0.2, D, darkwood, x, H - 0.13, 0);

    // 北墙：三扇大窗，窗外是雨中的海
    const northZ = -8.13;
    box(scene, 30, 12, 0.25, basic(0xffffff, { map: backdropTexture(false) }), 0, 3.2, -11.2);
    const nOpen = [[-11.3, -4.1], [-3.1, 3.1], [4.1, 11.3]];
    for (const [a, b] of [[-13.2, -11.3], [-4.1, -3.1], [3.1, 4.1], [11.3, 13.2]]) box(scene, b - a, H, WT, wall, (a + b) / 2, H / 2, northZ);
    for (const [a, b] of nOpen) {
      const w = b - a, cx = (a + b) / 2;
      box(scene, w, 1.05, WT, wall, cx, 0.525, northZ);
      box(scene, w, 0.95, WT, wall, cx, 3.925, northZ);
      box(scene, 0.11, 2.45, 0.12, darkwood, a + 0.05, 2.225, -8.02);
      box(scene, 0.11, 2.45, 0.12, darkwood, b - 0.05, 2.225, -8.02);
      box(scene, w, 0.11, 0.12, darkwood, cx, 3.42, -8.02);
      box(scene, w, 0.11, 0.12, darkwood, cx, 1.06, -8.02);
      box(scene, w - 0.18, 0.07, 0.1, darkwood, cx, 2.58, -8.02);
      box(scene, 0.065, 2.3, 0.1, darkwood, cx, 2.24, -8.02);
      if (w > 5.2) { box(scene, 0.05, 2.3, 0.1, darkwood, cx - w * 0.24, 2.24, -8.02); box(scene, 0.05, 2.3, 0.1, darkwood, cx + w * 0.24, 2.24, -8.02); }
      const glass = plane(scene, w - 0.22, 2.28, basic(0xffffff, { map: glassTexture(), transparent: true, opacity: 0.58, depthWrite: false, side: T.DoubleSide }), cx, 2.24, -8.045);
    }
    // 北墙窗户下沿的护墙板与腰线
    box(scene, W, 0.78, 0.04, wainscot, 0, 0.46, -7.985);
    box(scene, W, 0.05, 0.06, trimGold, 0, 0.87, -7.97);

    // 南墙：两侧玻璃窗与中间的旧木门
    const southZ = 8.13;
    box(scene, 30, 12, 0.25, basic(0xffffff, { map: backdropTexture(true) }), 0, 3.2, 11.2, { ry: PI });
    const sStrip = [[-13.2, -9.7], [-5.3, -1.45], [1.45, 5.1], [9.3, 13.2]];
    for (const [a, b] of sStrip) box(scene, b - a, H, WT, wall, (a + b) / 2, H / 2, southZ);
    for (const [a, b] of [[-9.7, -5.3], [5.1, 9.3]]) {
      const w = b - a, cx = (a + b) / 2;
      box(scene, w, 1.0, WT, wall, cx, 0.5, southZ);
      box(scene, w, 1.1, WT, wall, cx, 3.85, southZ);
      box(scene, 0.1, 2.4, 0.12, darkwood, a + 0.05, 2.25, 8.02);
      box(scene, 0.1, 2.4, 0.12, darkwood, b - 0.05, 2.25, 8.02);
      box(scene, w, 0.1, 0.12, darkwood, cx, 3.36, 8.02);
      box(scene, w, 0.1, 0.12, darkwood, cx, 1.04, 8.02);
      box(scene, 0.065, 2.3, 0.1, darkwood, cx, 2.23, 8.02);
      plane(scene, w - 0.2, 2.25, basic(0xffffff, { map: glassTexture(), transparent: true, opacity: 0.55, depthWrite: false, side: T.DoubleSide }), cx, 2.22, 8.045, { ry: PI });
    }
    // 门洞：门楣 + 双扇玻璃木门
    box(scene, 2.7, 1.55, WT, wall, 0, 3.625, southZ);
    box(scene, 0.13, 2.85, 0.16, darkwood, -1.35, 1.43, 8.02);
    box(scene, 0.13, 2.85, 0.16, darkwood, 1.35, 1.43, 8.02);
    box(scene, 2.8, 0.15, 0.16, darkwood, 0, 2.84, 8.02);
    for (const side of [-1, 1]) {
      const cx = side * 0.66;
      box(scene, 1.23, 2.74, 0.08, darkwood, cx, 1.4, 8.09);
      box(scene, 0.95, 1.5, 0.04, mat('#49717a', { rough: 0.25, metal: 0.2, transparent: true, opacity: 0.55 }), cx, 1.93, 8.04);
      box(scene, 0.95, 0.72, 0.045, mat('#5d7f82', { rough: 0.3, metal: 0.15, transparent: true, opacity: 0.62 }), cx, 0.66, 8.04);
      box(scene, 0.05, 1.5, 0.06, darkwood, cx, 1.93, 8.02);
      box(scene, 0.035, 0.36, 0.05, trimGold, side * 0.14, 1.3, 7.98);
    }
    box(scene, W, 0.86, 0.04, wainscot, 0, 0.48, 7.985, { ry: PI });
    // 东、西墙
    box(scene, WT, H, D, wall, -13.13, H / 2, 0);
    box(scene, WT, H, D, wall, 13.13, H / 2, 0);
    box(scene, 0.04, 0.8, D, wainscot, -12.98, 0.47, 0);
    box(scene, 0.04, 0.8, D, wainscot, 12.98, 0.47, 0);
    box(scene, 0.05, 0.05, D, trimGold, -12.96, 0.88, 0);
    box(scene, 0.05, 0.05, D, trimGold, 12.96, 0.88, 0);

    // 门头招牌、海报与室内标识
    addBoard(scene, 4.9, 1.15, shopSignTexture(), 0, 3.58, 7.93, PI);
    addBoard(scene, 2.9, 2.18, posterTexture('manifesto'), -12.92, 2.35, 4.55, PI / 2);
    addBoard(scene, 3.0, 1.0, teaMenuTexture(), -12.92, 2.6, -0.75, PI / 2);
    addBoard(scene, 4.2, 1.4, posterTexture('live'), 12.92, 2.65, -2.6, -PI / 2);
    // 南墙壁挂“雨天的旧物时光铺”
    addBoard(scene, 2.2, 1.35, signTexture('', { w: 512, h: 320, bg: '#e5d2b0', accent: '#6b4c3c', draw: (c, w, h) => {
      c.fillStyle = '#322722'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '700 48px "STKaiti", "KaiTi", "Microsoft YaHei", serif'; c.fillText('雨天营业中', w / 2, 88);
      c.font = '500 26px "Microsoft YaHei"'; c.fillStyle = '#755c49'; c.fillText('旧物 · 热茶 · 手调收音机', w / 2, 164);
      c.fillStyle = '#b65b43'; c.fillRect(68, 216, w - 136, 3); c.font = '500 23px "Microsoft YaHei"'; c.fillText('“店别关。雨天进门的人，心里都装着事。”', w / 2, 260);
    }}), 9.55, 2.5, 7.93, PI);

    // 窗外雨丝粒子（透过南北窗可见）
    const count = 240;
    rainPositions = new Float32Array(count * 3); rainSpeeds = new Float32Array(count);
    const rnd = makeRng(111);
    for (let i = 0; i < count; i++) {
      const south = i % 2 === 0;
      rainPositions[i * 3] = -12 + rnd() * 24;
      rainPositions[i * 3 + 1] = 0.5 + rnd() * 6.5;
      rainPositions[i * 3 + 2] = south ? 8.45 + rnd() * 1.5 : -9.75 - rnd() * 1.4;
      rainSpeeds[i] = 4.5 + rnd() * 4;
    }
    const rainGeo = new T.BufferGeometry(); rainGeo.setAttribute('position', new T.BufferAttribute(rainPositions, 3));
    rainPoints = new T.Points(rainGeo, new T.PointsMaterial({ color: 0xd7e4e8, size: 0.052, transparent: true, opacity: 0.5, depthWrite: false }));
    scene.add(rainPoints);

    // 灯光：阴雨的室外冷光 + 店内的暖光
    scene.add(new T.HemisphereLight(0xdfeef7, 0x6d5544, 0.4));
    const sun = new T.DirectionalLight(0xffe3c0, 0.62);
    sun.position.set(3.5, 9, 7.2); sun.target.position.set(0, 0, -0.8); scene.add(sun); scene.add(sun.target);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -14; sun.shadow.camera.right = 14; sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -9;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 30; sun.shadow.bias = -0.0007; sun.shadow.normalBias = 0.025;
    const coolFill = new T.DirectionalLight(0xb9d8e4, 0.2); coolFill.position.set(-4, 5, -10); coolFill.target.position.set(0, 1, 0); scene.add(coolFill); scene.add(coolFill.target);

    const pendant = (x, z) => {
      cyl(scene, 0.014, 0.014, 0.55, darkwood, x, 3.9, z, { cast: false });
      const shade = new T.Mesh(new T.ConeGeometry(0.28, 0.23, 18, 1, true), mat('#d6a354', { rough: 0.55, metal: 0.3, side: T.DoubleSide }));
      shade.position.set(x, 3.58, z); scene.add(shade);
      sphere(scene, 0.09, mat('#fff0be', { emissive: 0xffbd66, ei: 1.6 }), x, 3.48, z, { cast: false });
      const l = new T.PointLight(0xffce8e, 0.24, 8.5, 2); l.position.set(x, 3.38, z); scene.add(l); lights.push(l);
    };
    pendant(-8.2, -1.7); pendant(-1.9, -3.6); pendant(4.7, 0.0); pendant(9.3, -2.6); pendant(0.4, 4.1); pendant(-8.5, 4.4);
    // 室内整体补光，避免暗角
    const fill = new T.PointLight(0xffdcb0, 0.12, 24, 2); fill.position.set(0.2, 3.7, 1.6); scene.add(fill); lights.push(fill);
  }

  /* ───────────────────────── 店内工位与陈设 ───────────────────────── */

  function buildTeaBar() {
    const g = group(scene, -8.62, 0, -0.8);
    const bodyMat = mat('#325957', { rough: 0.8 }), topMat = mat('#c09363', { rough: 0.58 });
    box(g, 1.14, 0.89, 4.42, bodyMat, 0, 0.46, 0);
    box(g, 0.055, 0.69, 4.24, mat('#234541', { rough: 0.72 }), 0.585, 0.47, 0);
    box(g, 1.1, 0.12, 4.38, mat('#192d2e', { rough: 0.85 }), 0, 0.06, 0);
    box(g, 1.34, 0.095, 4.68, topMat, 0, 0.995, 0);
    box(g, 1.35, 0.035, 4.7, mat('#e4bd8e', { rough: 0.5 }), 0, 1.055, 0);
    for (let i = 0; i < 7; i++) box(g, 0.018, 0.6, 0.035, mat('#d1a25e'), 0.616, 0.47, -1.8 + i * 0.6);
    // 茶饮机
    const machine = group(g, -0.05, 1.07, -1.35);
    box(machine, 0.6, 0.53, 0.72, mat('#97a7a0', { rough: 0.35, metal: 0.5 }), 0, 0.3, 0);
    box(machine, 0.54, 0.2, 0.64, mat('#d4c6a7', { rough: 0.5 }), 0, 0.6, 0);
    box(machine, 0.03, 0.21, 0.27, mat('#1f2d31', { rough: 0.3 }), 0.32, 0.4, -0.06);
    box(machine, 0.03, 0.11, 0.08, mat('#ec7c5e', { emissive: 0xec7c5e, ei: 0.5 }), 0.323, 0.44, -0.08);
    box(machine, 0.03, 0.11, 0.08, mat('#8ae0c3', { emissive: 0x56d2ad, ei: 0.45 }), 0.323, 0.43, 0.04);
    cyl(machine, 0.015, 0.015, 0.25, mat('#bfc9c6', { metal: 0.6, rough: 0.3 }), 0.35, 0.22, 0.2, { rz: 0.3 });
    // 手冲壶
    const kettle = group(g, 0.08, 1.07, -0.3);
    cyl(kettle, 0.14, 0.16, 0.04, mat('#212b2d', { metal: 0.4, rough: 0.4 }), 0, 0.02, 0);
    cyl(kettle, 0.115, 0.15, 0.23, mat('#d1a563', { metal: 0.65, rough: 0.3 }), 0, 0.15, 0);
    cyl(kettle, 0.04, 0.04, 0.03, mat('#3c2a24'), 0, 0.28, 0);
    box(kettle, 0.25, 0.025, 0.035, mat('#3d2a22'), 0.13, 0.18, 0, { rz: -0.35 });
    // 茶杯叠
    for (let i = 0; i < 3; i++) cyl(g, 0.065, 0.055, 0.12, mat(i === 1 ? '#e8d3a7' : '#f1dfb8'), 0.05, 1.13 + i * 0.035, 0.42 + (i % 2) * 0.18);
    cyl(g, 0.07, 0.055, 0.13, mat('#b9634e'), 0.08, 1.14, 0.98);
    // 托盘与茶包罐
    box(g, 0.5, 0.026, 0.9, mat('#6c4634', { rough: 0.6 }), 0.03, 1.085, 1.2);
    box(g, 0.42, 0.012, 0.78, mat('#b7855a', { rough: 0.7 }), 0.03, 1.105, 1.2);
    for (let i = 0; i < 3; i++) { const j = cyl(g, 0.06, 0.075, 0.2, mat(['#a68657', '#68a99b', '#c77e5e'][i], { rough: 0.32, transparent: true, opacity: 0.85 }), -0.33, 1.17, 0.78 - i * 0.2); box(g, 0.09, 0.035, 0.09, mat('#d5b579'), -0.33, 1.285, 0.78 - i * 0.2); }
    // 吧台后高脚凳
    for (const z of [-1.9, -0.75, 0.4]) { cyl(g, 0.02, 0.02, 0.64, mat('#3e2c25'), -1.0, 0.32, z); cyl(g, 0.19, 0.19, 0.065, mat('#ba8359'), -1.0, 0.68, z); cyl(g, 0.16, 0.16, 0.04, mat('#6a4637'), -1.0, 0.02, z); }
    addMarker('teaBar', '热饮吧台', -8.05, 2.75, -0.8, { w: 1.8, h: 0.45 });
  }

  function buildWorkbench() {
    const g = group(scene, -1.5, 0, -6.4);
    const top = mat('#b4865b', { rough: 0.6 }), frame = mat('#5c4032', { rough: 0.82 });
    box(g, 4.2, 0.12, 1.15, top, 0, 0.95, 0);
    for (const x of [-1.95, 1.95]) { box(g, 0.12, 0.9, 0.12, frame, x, 0.45, 0.46); box(g, 0.12, 0.9, 0.12, frame, x, 0.45, -0.46); }
    box(g, 3.78, 0.08, 0.86, frame, 0, 0.26, 0);
    for (let i = 0; i < 3; i++) { box(g, 1.16, 0.26, 0.06, frame, -1.23 + i * 1.23, 0.75, 0.57); box(g, 0.32, 0.022, 0.035, mat('#d7ab6c', { metal: 0.3 }), -1.23 + i * 1.23, 0.76, 0.61); }
    // 防静电垫和工具
    box(g, 2.7, 0.02, 0.82, mat('#285453', { rough: 0.76 }), -0.35, 1.025, 0.03);
    box(g, 0.25, 0.14, 0.19, mat('#d0a05c', { rough: 0.42, metal: 0.3 }), 0.32, 1.11, -0.24);
    for (let i = 0; i < 3; i++) cyl(g, 0.025, 0.03, 0.085, mat(['#263438', '#da7758', '#d6b46c'][i]), 0.25 + i * 0.09, 1.2, -0.24);
    const iron = cyl(g, 0.02, 0.03, 0.26, mat('#d97452'), 1.05, 1.18, 0.12, { rz: -0.78 }); cyl(g, 0.025, 0.027, 0.12, mat('#222f32'), 1.22, 1.36, 0.12, { rz: -0.78 });
    box(g, 0.16, 0.07, 0.14, mat('#343a3e', { metal: 0.4, rough: 0.4 }), 1.33, 1.085, -0.2);
    cyl(g, 0.035, 0.045, 0.11, mat('#d5a25b'), -1.65, 1.11, 0.14);
    // 一台正在被修/装配的收音机模型
    const radio = group(g, 0.53, 1.05, 0.14);
    box(radio, 0.58, 0.26, 0.29, mat('#3c7f82', { rough: 0.5, metal: 0.12 }), 0, 0.15, 0);
    box(radio, 0.5, 0.18, 0.015, mat('#e7d39f', { rough: 0.7 }), 0, 0.15, 0.151);
    cyl(radio, 0.075, 0.075, 0.022, mat('#9f5644', { rough: 0.45 }), -0.13, 0.15, 0.165, { rx: PI / 2 });
    box(radio, 0.21, 0.075, 0.02, mat('#1d3238', { rough: 0.3 }), 0.11, 0.19, 0.163);
    for (let i = 0; i < 2; i++) cyl(radio, 0.045, 0.045, 0.045, mat('#e3b16a', { metal: 0.3 }), 0.09 + i * 0.12, 0.095, 0.17, { rx: PI / 2 });
    box(radio, 0.012, 0.38, 0.012, mat('#b8c2c0', { metal: 0.8, rough: 0.25 }), 0.24, 0.4, 0, { rz: -0.24 });
    const oldRadio = group(g, -0.85, 1.05, 0.14);
    box(oldRadio, 0.62, 0.28, 0.3, mat('#8e5a45', { rough: 0.8 }), 0, 0.15, 0);
    box(oldRadio, 0.54, 0.19, 0.02, mat('#e1cfaa'), 0, 0.15, 0.155);
    cyl(oldRadio, 0.075, 0.075, 0.022, mat('#44342e'), -0.15, 0.15, 0.17, { rx: PI / 2 });
    box(oldRadio, 0.18, 0.07, 0.02, mat('#56443b'), 0.12, 0.16, 0.17);
    // 台灯
    const lampRoot = group(g, 1.45, 1.03, -0.22);
    cyl(lampRoot, 0.13, 0.15, 0.035, mat('#282e30', { metal: 0.4 }), 0, 0.02, 0);
    cyl(lampRoot, 0.022, 0.022, 0.64, mat('#393d3f', { metal: 0.5, rough: 0.35 }), 0.06, 0.34, 0, { rz: -0.24 });
    cyl(lampRoot, 0.022, 0.022, 0.5, mat('#393d3f', { metal: 0.5, rough: 0.35 }), -0.18, 0.71, -0.09, { rz: 1.0, rx: 0.2 });
    const lampShade = new T.Mesh(new T.ConeGeometry(0.14, 0.22, 16, 1, true), mat('#426f6c', { rough: 0.5, metal: 0.25, side: T.DoubleSide }));
    lampShade.position.set(-0.42, 0.81, -0.16); lampShade.rotation.z = 0.7; lampRoot.add(lampShade);
    sphere(lampRoot, 0.055, mat('#fff0bb', { emissive: 0xffc16a, ei: 1.5 }), -0.46, 0.74, -0.16, { cast: false });
    const l = new T.SpotLight(0xffd28e, 0.62, 5.0, 0.72, 0.65, 1.5); l.position.set(-2.0, 2.1, -6.25); l.target.position.set(-1.5, 0.95, -6.25); scene.add(l); scene.add(l.target);
    // 洞洞板与挂件
    box(g, 4.02, 1.5, 0.055, mat('#5b4639', { rough: 0.9 }), 0, 2.25, -1.37);
    for (let yy = 1.6; yy < 2.95; yy += 0.24) for (let xx = -1.8; xx < 1.86; xx += 0.28) cyl(g, 0.012, 0.012, 0.013, mat('#2d2523'), xx, yy, -1.33, { rx: PI / 2, cast: false });
    // 挂着的工具
    for (let i = 0; i < 4; i++) { cyl(g, 0.018, 0.018, 0.42 + i * 0.03, mat(['#db865f', '#d2b06d', '#73a9a2', '#d6d3c2'][i]), -1.6 + i * 0.22, 2.28, -1.29, { rz: (i - 1.5) * 0.12, cast: false }); box(g, 0.11, 0.03, 0.02, mat('#3c3b39'), -1.6 + i * 0.22, 2.51, -1.29, { rz: (i - 1.5) * 0.12, cast: false }); }
    // 研发图纸与未立项便签
    blueprintSheet = addBoard(g, 0.92, 1.05, posterTexture('blueprint'), 1.37, 2.32, -1.32, 0);
    researchNote = addBoard(g, 0.92, 0.75, posterTexture('research'), 1.37, 2.3, -1.31, 0);
    blueprintSheet.visible = false;
    // 小搁板与零件盒
    box(g, 0.7, 0.04, 0.22, mat('#6d4c3b'), -1.55, 2.99, -1.25); box(g, 0.25, 0.18, 0.17, mat('#bf6a53'), -1.72, 3.09, -1.25); box(g, 0.25, 0.21, 0.17, mat('#5da39c'), -1.44, 3.1, -1.25);
    addMarker('workbench', '返修 / 装配台', -1.5, 3.53, -6.3, { w: 2.05, h: 0.5 });
  }

  function buildShelf() {
    const g = group(scene, -4.2, 0, 1.45);
    const frame = mat('#5d4032', { rough: 0.8 }), wood = mat('#b0825a', { rough: 0.62 });
    box(g, 4.2, 2.16, 0.055, frame, 0, 1.12, -0.37);
    for (const x of [-2.04, 2.04]) box(g, 0.11, 2.26, 0.78, frame, x, 1.13, 0);
    box(g, 4.24, 0.12, 0.84, frame, 0, 0.08, 0);
    box(g, 4.24, 0.08, 0.86, wood, 0, 2.23, 0);
    for (const y of [0.48, 0.96, 1.44, 1.92]) box(g, 4.04, 0.055, 0.74, wood, 0, y, 0.01);
    for (const x of [-2.04, 2.04]) box(g, 0.065, 2.18, 0.055, mat('#c69a62', { metal: 0.25 }), x, 1.15, 0.41);
    // 小价签条
    for (const y of [0.5, 0.98, 1.46]) box(g, 3.95, 0.032, 0.022, mat('#faebc6'), 0, y - 0.015, 0.4);
    // 配件盒（下两层）
    const colors = ['#d4a04e', '#519390', '#c77458', '#42657b', '#d8c495', '#8e5c71'];
    let idx = 0;
    for (const y of [0.51, 0.99]) {
      for (let i = 0; i < 5; i++) {
        const bx = -1.6 + i * 0.78 + (idx % 2 && i === 2 ? 0.06 : 0);
        const bg = group(g, bx, y + 0.015, 0.06);
        const body = box(bg, 0.42, 0.27, 0.3, mat(colors[(idx + i) % colors.length], { rough: 0.78 }), 0, 0.14, 0);
        box(bg, 0.42, 0.07, 0.31, mat('#f4e5c1', { rough: 0.7 }), 0, 0.18, 0.002);
        box(bg, 0.2, 0.045, 0.014, mat('#3e3331'), 0, 0.185, 0.163);
        shelfAccessories.push(bg);
      }
      idx++;
    }
    while (shelfAccessories.length < 8) { // 保底：空槽用隐藏组补齐（当前布局应已生成 8 个）
      const bg = group(g, 0, 1, 0); shelfAccessories.push(bg);
    }
    // 旧收音机（未立项时展示）
    for (let i = 0; i < 3; i++) {
      const rg = group(g, -1.3 + i * 1.3, 1.475, 0.08);
      box(rg, 0.68, 0.34, 0.38, mat(i === 0 ? '#8e5945' : i === 1 ? '#76594a' : '#a56e4c', { rough: 0.82 }), 0, 0.2, 0);
      box(rg, 0.58, 0.22, 0.02, mat('#e4d2ad'), 0, 0.2, 0.2);
      cyl(rg, 0.085, 0.085, 0.025, mat('#4a3b35'), -0.15, 0.2, 0.22, { rx: PI / 2 });
      box(rg, 0.2, 0.075, 0.02, mat('#5a473d'), 0.11, 0.21, 0.22);
      shelfOld.push(rg);
    }
    // 自研“晴空 01”展示样机（立项后展示）
    for (let i = 0; i < 3; i++) {
      const rg = group(g, -1.3 + i * 1.3, 1.48, 0.07);
      box(rg, 0.7, 0.35, 0.34, mat(i === 0 ? '#bd5c48' : i === 1 ? '#3e8586' : '#e1c995', { rough: 0.46, metal: 0.08 }), 0, 0.2, 0);
      box(rg, 0.6, 0.24, 0.022, mat('#f3e4bd', { rough: 0.7 }), 0, 0.2, 0.18);
      cyl(rg, 0.082, 0.082, 0.022, mat('#365959', { rough: 0.4 }), -0.16, 0.2, 0.2, { rx: PI / 2 });
      box(rg, 0.21, 0.075, 0.02, mat('#22424b', { emissive: 0x2e6e76, ei: 0.35 }), 0.12, 0.22, 0.198);
      cyl(rg, 0.04, 0.04, 0.04, mat('#daa653', { metal: 0.45, rough: 0.35 }), 0.11, 0.09, 0.205, { rx: PI / 2 });
      cyl(rg, 0.038, 0.038, 0.038, mat('#daa653', { metal: 0.45, rough: 0.35 }), 0.22, 0.09, 0.205, { rx: PI / 2 });
      box(rg, 0.011, 0.36, 0.011, mat('#c6ceca', { metal: 0.8, rough: 0.25 }), 0.25, 0.5, 0, { rz: -0.24 });
      box(rg, 0.3, 0.08, 0.015, mat('#ffd372', { emissive: 0xffc057, ei: 0.18 }), 0, 0.37, 0.21);
      rg.visible = false; shelfRadios.push(rg);
    }
    // 顶层小摆件：盆栽和奖牌
    cyl(g, 0.12, 0.09, 0.18, mat('#aa6b54'), -1.72, 1.83, -0.2); for (let i = 0; i < 5; i++) { const leaf = new T.Mesh(new T.ConeGeometry(0.08, 0.36, 7), mat('#6a985d', { rough: 0.8 })); leaf.position.set(-1.72 + (i - 2) * 0.045, 2.03, -0.2); leaf.rotation.z = (i - 2) * 0.25; g.add(leaf); }
    addMarker('shelf', '陈列货架', -4.2, 2.88, 1.42, { w: 1.85, h: 0.45 });
  }

  function buildCrates() {
    const g = group(scene, 5.6, 0, -6.36);
    box(g, 1.75, 0.12, 1.05, mat('#6a4b38', { rough: 0.9 }), 0, 0.06, 0);
    for (const x of [-0.65, 0, 0.65]) box(g, 0.15, 0.075, 0.92, mat('#53392c'), x, 0.075, 0);
    box(g, 1.08, 0.72, 0.82, mat('#b98759', { rough: 0.85 }), -0.12, 0.5, -0.02);
    box(g, 1.08, 0.04, 0.83, mat('#d8b077', { rough: 0.7 }), -0.12, 0.69, 0);
    box(g, 0.16, 0.73, 0.835, mat('#e6c99c', { rough: 0.82 }), -0.12, 0.6, -0.026);
    box(g, 0.39, 0.25, 0.02, mat('#f2dfb6'), 0.27, 0.52, 0.402); box(g, 0.24, 0.045, 0.022, mat('#42342e'), 0.27, 0.53, 0.415); box(g, 0.29, 0.03, 0.022, mat('#8c6d55'), 0.27, 0.47, 0.415);
    const b2 = group(g, 0.12, 1.2, 0.03); box(b2, 0.85, 0.46, 0.7, mat('#a5754f', { rough: 0.86 }), 0, 0, 0); box(b2, 0.14, 0.47, 0.71, mat('#e2c290'), 0, 0, 0); box(b2, 0.28, 0.16, 0.02, mat('#e9d3a7'), -0.18, -0.02, 0.355);
    for (const [x, z, y, ry] of [[-0.55, 0.32, 0.14, 0.05], [-0.32, 0.38, 0.14, -0.08], [0.52, 0.33, 0.14, 0.03]]) { const b = box(g, 0.3, 0.045, 0.25, mat('#d0aa76', { rough: 0.9 }), x, y, z, { ry }); }
    addBoard(g, 0.5, 0.22, signTexture('配件箱', { w: 256, h: 110, bg: '#7c573d', accent: '#f1d29b', fg: '#fff0c8', size: 35, bw: 4 }), -0.12, 0.48, 0.413);
    addMarker('crates', '后仓备货 · 配件箱', 5.6, 2.23, -6.3, { w: 2.05, h: 0.48 });
  }

  function buildCounter() {
    const g = group(scene, 4.7, 0, 1.78);
    const bodyMat = mat('#2f5754', { rough: 0.8 }), wood = mat('#ad7d54', { rough: 0.6 });
    box(g, 3.8, 0.93, 1.05, bodyMat, 0, 0.475, 0);
    box(g, 4.0, 0.085, 1.28, wood, 0, 0.985, 0);
    box(g, 4.03, 0.032, 1.3, mat('#d9af7e', { rough: 0.5 }), 0, 1.052, 0);
    box(g, 3.82, 0.09, 1.08, mat('#1a2d2e'), 0, 0.065, 0);
    for (const x of [-1.22, 0, 1.22]) { box(g, 1.04, 0.64, 0.045, mat('#9c6d49', { rough: 0.72 }), x, 0.5, 0.54); box(g, 0.88, 0.5, 0.03, mat('#b38159', { rough: 0.65 }), x, 0.5, 0.57); box(g, 0.035, 0.035, 0.045, mat('#d7ad6c', { metal: 0.3 }), x + 0.3, 0.5, 0.6); }
    addBoard(g, 1.05, 0.3, signTexture('收银 · 交付', { w: 420, h: 120, bg: '#e6d0a6', accent: '#785c42', fg: '#3c2e28', size: 44, bw: 4 }), 0, 0.52, 0.588);
    // 收银机
    const reg = group(g, 0.72, 1.07, -0.03);
    box(reg, 0.66, 0.1, 0.48, mat('#263539', { metal: 0.25, rough: 0.45 }), 0, 0.05, 0);
    box(reg, 0.5, 0.04, 0.29, mat('#4c5c5c', { rough: 0.5 }), 0.02, 0.12, 0.14);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) box(reg, 0.045, 0.02, 0.04, mat(r === 1 && c > 3 ? '#e9b460' : '#b2b7a8'), -0.14 + c * 0.065, 0.148, 0.09 + r * 0.07);
    box(reg, 0.12, 0.26, 0.11, mat('#202c30', { metal: 0.35, rough: 0.4 }), 0, 0.22, -0.12);
    const bezel = box(reg, 0.76, 0.48, 0.055, mat('#1e2b2e', { metal: 0.25, rough: 0.4 }), 0.03, 0.48, -0.09, { rx: -0.22 });
    registerTex = new T.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = 512; c.height = 288; registerCanvas = c; registerCtx = c.getContext('2d'); drawRegister(registerCtx); return c; })());
    registerTex.encoding = T.sRGBEncoding; registerTex.anisotropy = 4;
    const screen = new T.Mesh(new T.PlaneGeometry(0.68, 0.39), new T.MeshBasicMaterial({ map: registerTex }));
    screen.position.set(0.03, 0.483, -0.052); screen.rotation.x = -0.22; reg.add(screen);
    // 小票机
    box(g, 0.25, 0.19, 0.28, mat('#d9d0ba', { rough: 0.5 }), -0.17, 1.16, -0.26);
    box(g, 0.18, 0.012, 0.19, mat('#fff8e6'), -0.17, 1.26, -0.2, { rx: 0.12 });
    box(g, 0.25, 0.05, 0.29, mat('#3e4746', { metal: 0.2 }), -0.17, 1.075, -0.26);
    // 扫码枪座
    box(g, 0.18, 0.05, 0.18, mat('#29383b', { metal: 0.25, rough: 0.4 }), -0.66, 1.1, 0.24);
    cyl(g, 0.035, 0.045, 0.24, mat('#364346', { rough: 0.4, metal: 0.2 }), -0.64, 1.23, 0.23, { rx: 0.35, rz: -0.25 });
    // 服务铃
    sphere(g, 0.09, mat('#d8ab5a', { metal: 0.55, rough: 0.28 }), -1.3, 1.14, 0.15, { sy: 0.72 }); cyl(g, 0.115, 0.12, 0.02, mat('#342922'), -1.3, 1.065, 0.15);
    // 小立牌
    addBoard(g, 0.34, 0.26, signTexture('请稍候', { w: 256, h: 190, bg: '#e7ca8d', accent: '#6e4b36', fg: '#3f2e27', size: 44, bw: 4 }), 1.57, 1.23, 0.28, -0.18);
    // 待取架
    const r = group(scene, 1.84, 0, 1.55);
    box(r, 1.14, 0.055, 0.66, mat('#a5754d', { rough: 0.65 }), 0, 0.94, 0);
    box(r, 1.14, 0.055, 0.66, mat('#a5754d', { rough: 0.65 }), 0, 0.55, 0);
    for (const x of [-0.56, 0.56]) box(r, 0.075, 1.22, 0.6, mat('#5f4334'), x, 0.61, -0.02);
    box(r, 1.18, 0.07, 0.68, mat('#6e4c39'), 0, 1.24, 0);
    box(r, 1.11, 1.13, 0.045, mat('#553b31'), 0, 0.62, -0.28);
    for (let i = 0; i < 4; i++) {
      const sg = group(r, i % 2 ? 0.27 : -0.27, i < 2 ? 0.975 : 0.58, 0.07);
      pickupSlots.push(sg);
    }
    addMarker('pickup', '待取架', 1.84, 1.72, 1.5, { w: 1.16, h: 0.32, small: true });
    addMarker('counter', '收银台', 4.7, 2.75, 1.75, { w: 1.75, h: 0.44 });
  }

  function buildPackingCorner() {
    const g = group(scene, 10.65, 0, -2.6);
    const top = mat('#b18158', { rough: 0.6 }), frame = mat('#4f3c31', { rough: 0.82 });
    box(g, 1.62, 0.1, 3.12, top, 0, 0.96, 0);
    box(g, 1.5, 0.86, 2.95, mat('#2e5351', { rough: 0.8 }), 0, 0.45, 0);
    for (const z of [-1.45, 1.45]) box(g, 0.11, 0.9, 0.11, frame, -0.7, 0.45, z);
    box(g, 1.43, 0.08, 2.78, frame, 0, 0.24, 0);
    // 打包盒
    for (let i = 0; i < 3; i++) { box(g, 0.58, 0.34, 0.46, mat('#c49a6c', { rough: 0.86 }), 0.05, 1.19 + i * 0.01, -1.05 + i * 0.5); box(g, 0.12, 0.35, 0.47, mat('#e9d1a4', { rough: 0.8 }), 0.05, 1.2, -1.05 + i * 0.5); box(g, 0.29, 0.2, 0.012, mat('#eed9b1'), 0.05, 1.18, -0.816 + i * 0.5); }
    // 胶带与面单
    cyl(g, 0.095, 0.095, 0.065, mat('#c9a56b', { rough: 0.35 }), -0.35, 1.05, 0.2, { rz: PI / 2 });
    cyl(g, 0.068, 0.068, 0.07, mat('#e9d2a0', { rough: 0.4 }), 0.28, 1.03, 0.53);
    box(g, 0.36, 0.015, 0.24, mat('#f1e2c1'), -0.31, 1.025, 0.6, { ry: 0.22 });
    box(g, 0.25, 0.018, 0.16, mat('#fff3d6'), 0.02, 1.032, 0.92, { ry: -0.08 });
    for (let i = 0; i < 3; i++) box(g, 0.17 - i * 0.025, 0.018, 0.012, mat('#776556'), 0.02, 1.043, 0.87 + i * 0.03);
    // 面单打印机
    box(g, 0.27, 0.2, 0.3, mat('#d7d1be', { rough: 0.5 }), 0.49, 1.11, 0.23);
    box(g, 0.2, 0.01, 0.25, mat('#fff2d5'), 0.49, 1.22, 0.18, { rx: 0.12 });
    // 手机三脚架，拍向桌面
    const tri = group(scene, 8.65, 0, -3.1);
    for (let i = 0; i < 3; i++) cyl(tri, 0.015, 0.015, 1.4, mat('#303b3d', { metal: 0.4, rough: 0.35 }), Math.sin(i * 2.1) * 0.22, 0.7, Math.cos(i * 2.1) * 0.22, { rx: Math.cos(i * 2.1) * 0.26, rz: -Math.sin(i * 2.1) * 0.26 });
    cyl(tri, 0.023, 0.023, 0.36, mat('#2f3a3b', { metal: 0.4 }), 0, 1.51, 0);
    box(tri, 0.34, 0.2, 0.045, mat('#1e2e32', { rough: 0.4 }), 0, 1.77, 0.0);
    box(tri, 0.055, 0.05, 0.04, mat('#d25a4b', { emissive: 0xd25a4b, ei: 0.55 }), -0.13, 1.84, -0.04);
    liveCanvas = document.createElement('canvas'); liveCanvas.width = 256; liveCanvas.height = 160; liveCtx = liveCanvas.getContext('2d'); drawLiveScreen(liveCtx);
    liveTex = new T.CanvasTexture(liveCanvas); liveTex.encoding = T.sRGBEncoding;
    const liveScreen = new T.Mesh(new T.PlaneGeometry(0.3, 0.185), new T.MeshBasicMaterial({ map: liveTex }));
    liveScreen.position.set(0, 1.77, -0.026); liveScreen.rotation.y = PI; tri.add(liveScreen);
    const liveScreen2 = liveScreen.clone(); liveScreen2.position.z = 0.026; liveScreen2.rotation.y = 0; tri.add(liveScreen2);
    // 环形补光灯（升级后可见）
    ringLightGroup = group(scene, 8.73, 0, -2.2);
    cyl(ringLightGroup, 0.018, 0.018, 1.55, mat('#313b3c', { metal: 0.45 }), 0, 0.77, 0);
    cyl(ringLightGroup, 0.26, 0.28, 0.035, mat('#2e383a', { metal: 0.3 }), 0, 0.025, 0);
    const ring = new T.Mesh(new T.TorusGeometry(0.34, 0.036, 10, 32), mat('#fff1cc', { emissive: 0xffc475, ei: 0.7, rough: 0.35 }));
    ring.rotation.y = -PI / 2; ring.position.set(0, 1.74, 0); ringLightGroup.add(ring);
    ringLightBulb = ring;
    const ringGlow = new T.PointLight(0xffd79e, 0.32, 4.5, 2); ringGlow.position.set(0.2, 1.7, 0); ringLightGroup.add(ringGlow);
    ringLightGroup.visible = false;
    addMarker('packing', '直播打包角', 10.55, 2.68, -2.6, { w: 1.95, h: 0.46 });
  }

  function buildBossDesk() {
    const g = group(scene, -9.2, 0, 4.7);
    box(g, 3.1, 0.1, 1.14, mat('#a47751', { rough: 0.6 }), 0, 0.88, 0);
    box(g, 2.88, 0.74, 0.95, mat('#5a4033', { rough: 0.82 }), 0, 0.44, 0);
    for (const x of [-1.36, 1.36]) box(g, 0.1, 0.86, 0.95, mat('#483228'), x, 0.43, 0);
    //  banker's lamp
    const lamp = group(g, 1.05, 0.93, -0.18);
    cyl(lamp, 0.11, 0.13, 0.035, mat('#c79a52', { metal: 0.55, rough: 0.3 }), 0, 0.02, 0);
    cyl(lamp, 0.02, 0.02, 0.38, mat('#b58a48', { metal: 0.55, rough: 0.3 }), 0, 0.2, 0);
    const sh = box(lamp, 0.34, 0.09, 0.17, mat('#337866', { rough: 0.5, emissive: 0x23584a, ei: 0.35 }), 0.04, 0.4, 0); sh.rotation.z = -0.12;
    box(lamp, 0.25, 0.035, 0.14, mat('#ffe8ae', { emissive: 0xffcb77, ei: 1.2 }), 0.04, 0.35, 0);
    // 账本、笔、杯子、文件
    box(g, 0.56, 0.055, 0.36, mat('#8c4f3e', { rough: 0.7 }), -0.25, 0.95, 0.14, { ry: 0.12 });
    box(g, 0.49, 0.025, 0.3, mat('#f3dfb8', { rough: 0.8 }), -0.25, 0.985, 0.14, { ry: 0.12 });
    cyl(g, 0.012, 0.012, 0.22, mat('#d1a359', { metal: 0.4 }), 0.16, 1.035, 0.2, { rz: 1.25, ry: 0.2 });
    cyl(g, 0.07, 0.06, 0.13, mat('#d7c7a3', { rough: 0.55 }), -1.0, 1.0, -0.2);
    for (let i = 0; i < 3; i++) box(g, 0.42, 0.018, 0.53, mat(['#e5d3b1', '#d1bb97', '#f0ddb7'][i]), 0.38, 0.947 + i * 0.022, -0.22, { ry: -0.12 + i * 0.1 });
    // 椅子
    const chair = group(g, 0, 0, 0.98);
    cyl(chair, 0.26, 0.26, 0.09, mat('#563a31', { rough: 0.75 }), 0, 0.5, 0);
    cyl(chair, 0.035, 0.045, 0.46, mat('#383c3b', { metal: 0.4 }), 0, 0.24, 0);
    box(chair, 0.4, 0.42, 0.07, mat('#553a31', { rough: 0.8 }), 0, 0.82, 0.4, { rx: -0.12 });
    addMarker('bossDesk', '打烊后 · 老板小本子', -9.2, 2.25, 4.7, { w: 2.05, h: 0.42, small: true });
  }

  function buildEntranceAndPlants() {
    // 拖把、警示牌与湿漉漉的地面
    puddleGroup = group(scene, 1.45, 0, 6.36);
    const pm = new T.Mesh(new T.CircleGeometry(0.76, 28), mat('#7ea8b5', { rough: 0.12, metal: 0.25, transparent: true, opacity: 0.42, depthWrite: false }));
    pm.rotation.x = -PI / 2; pm.scale.set(1.45, 0.72, 1); pm.position.y = 0.017; puddleGroup.add(pm);
    const pm2 = new T.Mesh(new T.CircleGeometry(0.53, 24), mat('#b9d4d9', { rough: 0.08, metal: 0.35, transparent: true, opacity: 0.25, depthWrite: false }));
    pm2.rotation.x = -PI / 2; pm2.scale.set(1.25, 0.7, 1); pm2.position.set(-0.25, 0.019, 0.08); puddleGroup.add(pm2);
    puddleGroup.visible = false;
    addMarker('puddle', '门口积水 · 拖把在这儿', 1.48, 1.15, 6.36, { w: 2.0, h: 0.43 });
    wetSign = group(scene, 2.62, 0, 6.42);
    box(wetSign, 0.05, 0.62, 0.05, mat('#d5a052'), 0, 0.38, 0.12, { rx: -0.25 }); box(wetSign, 0.05, 0.62, 0.05, mat('#d5a052'), 0, 0.38, -0.12, { rx: 0.25 });
    addBoard(wetSign, 0.34, 0.42, signTexture('雨天\n路滑', { w: 220, h: 256, bg: '#e9b84f', accent: '#47362d', fg: '#3a2b23', size: 50, bw: 5 }), 0, 0.7, 0.02, PI);
    wetSign.visible = false;
    mopProp = group(scene, 3.25, 0, 6.86);
    cyl(mopProp, 0.028, 0.028, 1.38, mat('#c1945d', { rough: 0.7 }), 0, 0.75, 0, { rz: -0.22 });
    const mopHead = new T.Mesh(new T.ConeGeometry(0.18, 0.32, 12, 1, true), mat('#d4c7a4', { rough: 0.95, side: T.DoubleSide })); mopHead.position.set(-0.17, 0.12, 0); mopProp.add(mopHead);
    const bucket = group(scene, 3.25, 0, 6.86);
    cyl(bucket, 0.23, 0.19, 0.3, mat('#3a7778', { rough: 0.55 }), 0.1, 0.15, 0.05);
    // 绿植
    const plant = (x, z, scale = 1) => {
      const p = group(scene, x, 0, z); p.scale.setScalar(scale);
      cyl(p, 0.3, 0.23, 0.48, mat('#a76752', { rough: 0.82 }), 0, 0.24, 0);
      cyl(p, 0.32, 0.32, 0.065, mat('#d09c79'), 0, 0.47, 0);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.3, len = 0.55 + (i % 3) * 0.22;
        const stem = cyl(p, 0.018, 0.022, len, mat('#53754d'), Math.sin(a) * 0.15, 0.55 + len * 0.4, Math.cos(a) * 0.15, { rz: Math.sin(a) * 0.38, rx: Math.cos(a) * 0.32 });
        const leaf = new T.Mesh(new T.SphereGeometry(0.22, 10, 8), mat(i % 2 ? '#4c8060' : '#6b9c5d', { rough: 0.82 })); leaf.scale.set(0.55, 1.5, 0.35); leaf.position.set(Math.sin(a) * (0.2 + len * 0.32), 0.67 + len * 0.8, Math.cos(a) * (0.2 + len * 0.32)); leaf.rotation.z = Math.sin(a) * 0.45; p.add(leaf);
      }
      return p;
    };
    plant(-12.1, 6.75, 1.0); plant(11.9, 6.78, 1.04); plant(-11.9, -4.65, 0.78); plant(1.3, 6.9, 0.62);
    // 伞桶和雨伞
    const umb = group(scene, -1.75, 0, 7.2);
    cyl(umb, 0.2, 0.17, 0.48, mat('#355956', { rough: 0.6 }), 0, 0.24, 0);
    for (let i = 0; i < 3; i++) { const u = new T.Mesh(new T.ConeGeometry(0.055, 0.82, 8), mat(['#b95c4c', '#3b7985', '#d5a95c'][i], { rough: 0.75 })); u.position.set(Math.sin(i * 2.1) * 0.1, 0.68, Math.cos(i * 2.1) * 0.09); u.rotation.z = Math.sin(i * 2.1) * 0.18; umb.add(u); cyl(umb, 0.018, 0.018, 0.24, mat('#5c4a39'), Math.sin(i * 2.1) * 0.1, 1.13, Math.cos(i * 2.1) * 0.09, { rz: -0.22 }); }
    // 门边铜铃
    sphere(scene, 0.08, mat('#d7a957', { metal: 0.65, rough: 0.25 }), 0, 2.66, 7.86);
    box(scene, 0.22, 0.025, 0.025, mat('#4e3529'), 0, 2.76, 7.86);
    // 入口地垫
    box(scene, 2.0, 0.018, 0.9, mat('#59615a', { rough: 0.95 }), 0, 0.018, 7.08);
    // 宣传立牌（靠近货架）
    const promo = group(scene, -6.95, 0, 3.0);
    box(promo, 0.06, 1.35, 0.06, mat('#4c372d'), 0, 0.68, 0); box(promo, 0.56, 0.035, 0.32, mat('#4c372d'), 0, 0.02, 0);
    addBoard(promo, 0.62, 0.86, posterTexture('research'), 0, 1.14, 0.04, -0.3);
    promo.rotation.y = 0.15;
  }

  /* ───────────────────────── 第一人称手与工具 ───────────────────────── */

  function buildHands() {
    handRoot = group(camera, 0.35, -0.33, -0.64);
    handRoot.rotation.set(-0.08, 0.2, -0.2);
    const skin = mat('#d59b74', { rough: 0.86 });
    handPalm = sphere(handRoot, 0.065, skin, 0, 0, 0, { sx: 1.05, sy: 0.72, sz: 1.35, cast: false });
    const wrist = cyl(handRoot, 0.052, 0.058, 0.28, skin, 0.035, -0.12, 0.15, { rx: 0.96, rz: 0.25, cast: false });
    const sleeve = cyl(handRoot, 0.07, 0.08, 0.25, mat('#355d61', { rough: 0.85 }), 0.075, -0.24, 0.3, { rx: 0.96, rz: 0.25, cast: false });
    for (let i = 0; i < 3; i++) sphere(handRoot, 0.028, skin, -0.055 + i * 0.055, 0.035, -0.045, { sz: 1.5, cast: false });
    // 螺丝刀
    toolScrew = group(handRoot, 0, 0.04, -0.05);
    cyl(toolScrew, 0.028, 0.03, 0.14, mat('#d47b4e', { rough: 0.55 }), 0, 0.05, 0, { rz: 0.42, cast: false });
    cyl(toolScrew, 0.008, 0.008, 0.22, mat('#cfd8d5', { metal: 0.8, rough: 0.25 }), -0.09, 0.12, -0.05, { rz: 0.82, cast: false });
    cyl(toolScrew, 0.011, 0.011, 0.025, mat('#5c6665', { metal: 0.6 }), -0.17, 0.16, -0.05, { rz: 0.82, cast: false });
    // 茶杯
    toolCup = group(handRoot, 0, 0.04, -0.08);
    cyl(toolCup, 0.054, 0.043, 0.115, mat('#f0dfbc', { rough: 0.5 }), 0, 0.08, 0, { cast: false });
    cyl(toolCup, 0.057, 0.057, 0.02, mat('#3c7778', { rough: 0.45 }), 0, 0.1, 0, { cast: false });
    cyl(toolCup, 0.046, 0.046, 0.008, mat('#a66d48', { rough: 0.8 }), 0, 0.141, 0, { cast: false });
    // 胶带 / 打包
    toolTape = group(handRoot, 0, 0.04, -0.06);
    cyl(toolTape, 0.085, 0.085, 0.055, mat('#cba46a', { rough: 0.55 }), 0, 0.07, 0, { rx: PI / 2, cast: false });
    cyl(toolTape, 0.045, 0.045, 0.06, mat('#f2dfbb', { rough: 0.7 }), 0, 0.07, 0, { rx: PI / 2, cast: false });
    // 拖把
    toolMop = group(camera, 0.05, -0.42, -0.7);
    toolMop.rotation.set(-0.15, 0.08, 0.64);
    cyl(toolMop, 0.018, 0.018, 1.1, mat('#c08e59', { rough: 0.7 }), 0, -0.08, 0, { cast: false });
    const mh = new T.Mesh(new T.ConeGeometry(0.17, 0.28, 12, 1, true), mat('#d4c8a8', { rough: 0.95, side: T.DoubleSide })); mh.position.set(0, -0.67, 0); mh.rotation.z = PI; toolMop.add(mh);
    toolMop.visible = false;
    // 搬运的配件箱
    carryBox = group(camera, 0.2, -0.46, -0.78);
    carryBox.rotation.set(0.08, -0.08, 0.08);
    box(carryBox, 0.37, 0.27, 0.29, mat('#b8865a', { rough: 0.85 }), 0, 0, 0, { cast: false });
    box(carryBox, 0.055, 0.272, 0.292, mat('#e8cca0', { rough: 0.82 }), 0, 0, 0, { cast: false });
    box(carryBox, 0.16, 0.09, 0.01, mat('#f0deb5'), 0, 0.01, 0.148, { cast: false });
    box(carryBox, 0.09, 0.018, 0.011, mat('#4b3a31'), 0, 0.02, 0.153, { cast: false });
    carryBox.visible = false;
    setHand('idle', false, false);
  }

  /* ───────────────────────── 标记、可视化状态 ───────────────────────── */

  function addMarker(id, text, x, y, z, opts = {}) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const tex = new T.CanvasTexture(canvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = 4;
    const material = new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true });
    const sprite = new T.Sprite(material);
    const bw = opts.w || 2.05, bh = opts.h || 0.51;
    sprite.scale.set(bw, bh, 1); sprite.position.set(x, y, z); sprite.renderOrder = 4; scene.add(sprite);
    const m = { id, canvas, ctx, tex, material, sprite, bw, bh, text: '', opts };
    markers[id] = m; MARKER_BASE[id] = { x, y, z };
    drawMarker(m, text);
    return m;
  }
  function drawMarker(m, text) {
    const c = m.ctx; c.clearRect(0, 0, 512, 128);
    c.save(); c.shadowColor = 'rgba(0,0,0,.38)'; c.shadowBlur = 16; c.shadowOffsetY = 6;
    roundRect(c, 10, 18, 492, 88, 26); c.fillStyle = m.opts.small ? 'rgba(20,37,38,.76)' : 'rgba(13,31,34,.89)'; c.fill(); c.restore();
    c.lineWidth = m.opts.small ? 2 : 3; roundRect(c, 10, 18, 492, 88, 26); c.strokeStyle = m.opts.small ? 'rgba(238,207,157,.5)' : 'rgba(255,216,150,.78)'; c.stroke();
    if (!m.opts.small) { c.fillStyle = '#ffcd71'; c.beginPath(); c.arc(50, 62, 8.5, 0, PI * 2); c.fill(); c.fillStyle = 'rgba(255,205,113,.22)'; c.beginPath(); c.arc(50, 62, 15, 0, PI * 2); c.fill(); }
    let size = m.opts.small ? 36 : 42;
    c.font = `700 ${size}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`;
    const maxW = m.opts.small ? 440 : 400;
    while (c.measureText(text).width > maxW && size > 23) { size -= 2; c.font = `700 ${size}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`; }
    c.fillStyle = m.opts.small ? '#e6d6b6' : '#fff3d8'; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.fillText(text, m.opts.small ? 256 : 268, 63);
    m.tex.needsUpdate = true; m.text = text;
  }
  function setMarker(id, text, visible = true) {
    const m = markers[id]; if (!m) return;
    if (m.text !== text) drawMarker(m, text);
    m.sprite.visible = visible;
  }
  function setFocused(id) {
    if (focusedMarker === id) return;
    if (focusedMarker && markers[focusedMarker]) { const old = markers[focusedMarker]; old.sprite.scale.set(old.bw, old.bh, 1); old.material.color.setHex(0xffffff); }
    focusedMarker = id;
    if (id && markers[id]) { const m = markers[id]; m.sprite.scale.set(m.bw * 1.08, m.bh * 1.08, 1); m.material.color.setHex(0xfff3c7); }
  }
  function redrawRegister() { if (registerCtx) { drawRegister(registerCtx); registerTex.needsUpdate = true; } }
  function redrawLive() { if (liveCtx) { drawLiveScreen(liveCtx); liveTex.needsUpdate = true; } }
  function updateVisuals(v = {}) {
    if (v.messy != null) {
      for (let i = 0; i < shelfAccessories.length; i++) {
        const g = shelfAccessories[i];
        const tilt = v.messy && i < 6 ? (((i * 37) % 5) - 2) * 0.085 : 0;
        g.rotation.z = tilt; g.rotation.y = v.messy && i < 4 ? (i - 2) * 0.05 : 0; g.position.x += 0;
      }
    }
    if (v.stock != null) {
      const n = Math.max(0, Math.min(8, v.stock));
      shelfAccessories.forEach((g, i) => { g.visible = i < n; });
    }
    if (v.blueprint != null) { shelfRadios.forEach(g => g.visible = !!v.blueprint); shelfOld.forEach(g => g.visible = !v.blueprint); blueprintSheet.visible = !!v.blueprint; researchNote.visible = !v.blueprint; }
    if (v.puddle != null) { puddleGroup.visible = !!v.puddle; wetSign.visible = !!v.puddle; }
    if (v.light != null) ringLightGroup.visible = !!v.light;
    if (v.live != null) { World._liveState = v.live; redrawLive(); }
    if (v.registerText != null) { World._lastRegisterText = v.registerText; redrawRegister(); }
    if (v.pickup != null) {
      pickupSlots.forEach((slot, i) => {
        while (slot.children.length) slot.remove(slot.children[0]);
        const item = v.pickup[i];
        if (!item) return;
        if (item.kind === 'tea') {
          cyl(slot, 0.075, 0.06, 0.16, mat('#f0dfbe', { rough: 0.5 }), 0, 0.08, 0, { cast: false });
          cyl(slot, 0.079, 0.079, 0.025, mat('#3f7d7e', { rough: 0.4 }), 0, 0.1, 0, { cast: false });
          box(slot, 0.07, 0.065, 0.012, mat('#d1a760'), 0, 0.12, 0.075, { cast: false });
        } else {
          box(slot, 0.33, 0.24, 0.25, mat(item.kind === 'custom' ? '#c75f48' : '#b68658', { rough: 0.7 }), 0, 0.12, 0, { cast: false });
          box(slot, 0.34, 0.045, 0.26, mat('#eed8ad', { rough: 0.8 }), 0, 0.13, 0, { cast: false });
          box(slot, 0.15, 0.075, 0.012, mat('#f5e7c4'), 0, 0.15, 0.132, { cast: false });
        }
      });
    }
  }

  /* ───────────────────────── 客人模型 ───────────────────────── */

  function createCustomer(look) {
    const g = new T.Group();
    const coat = mat(look.coat || '#a85f4c', { rough: 0.8 });
    const pants = mat(look.pants || '#343946', { rough: 0.86 });
    const skin = mat(look.skin || '#e6af84', { rough: 0.86 });
    const hair = mat(look.hair || '#3b2c29', { rough: 0.85 });
    const shoeMat = mat(look.shoes || '#2a2424', { rough: 0.8 });
    const body = group(g, 0, 0, 0);
    // torso / coat
    cyl(body, 0.21, 0.27, 0.68, coat, 0, 1.04, 0, { seg: 12 });
    const collar = cyl(body, 0.145, 0.18, 0.1, mat(look.scarf || '#d5b072', { rough: 0.8 }), 0, 1.4, 0, { seg: 12 });
    const neck = cyl(body, 0.06, 0.07, 0.09, skin, 0, 1.46, 0, { cast: false });
    const head = sphere(body, 0.165, skin, 0, 1.61, 0.015, { sy: 1.08, seg: 16, ring: 12 });
    // hair：帽形/短发/盘发
    if (look.style === 'bob' || look.style === 'long') {
      const h = sphere(body, 0.177, hair, 0, 1.665, -0.025, { sy: 0.84, sz: 1.08 });
      box(body, 0.28, look.style === 'long' ? 0.34 : 0.2, 0.11, hair, 0, look.style === 'long' ? 1.38 : 1.48, -0.105);
      box(body, 0.08, 0.18, 0.085, hair, -0.145, 1.53, 0.02); box(body, 0.08, 0.18, 0.085, hair, 0.145, 1.53, 0.02);
    } else if (look.style === 'cap') {
      sphere(body, 0.173, hair, 0, 1.675, -0.02, { sy: 0.6 });
      cyl(body, 0.18, 0.185, 0.085, mat(look.cap || '#8b6b4a', { rough: 0.8 }), 0, 1.76, -0.01);
      box(body, 0.26, 0.025, 0.2, mat(look.cap || '#8b6b4a', { rough: 0.8 }), 0, 1.73, 0.17, { rx: 0.08 });
    } else {
      sphere(body, 0.172, hair, 0, 1.675, -0.025, { sy: 0.72 });
      box(body, 0.22, 0.085, 0.12, hair, 0, 1.68, 0.085);
    }
    // 眼睛与腮红（面朝 +Z；排队面向柜台需要转身）
    for (const x of [-0.065, 0.065]) { sphere(body, 0.017, mat('#2b2020'), x, 1.625, 0.162, { sz: 0.5, cast: false }); sphere(body, 0.028, mat('#e7866e'), x * 1.7 + 0.01, 1.56, 0.148, { sy: 0.5, sz: 0.3, cast: false }); }
    box(body, 0.055, 0.012, 0.012, mat('#9d5445'), 0, 1.54, 0.18, { cast: false });
    if (look.glasses) { for (const x of [-0.065, 0.065]) { const rim = new T.Mesh(new T.TorusGeometry(0.052, 0.008, 6, 14), mat('#332d2c', { rough: 0.4 })); rim.position.set(x, 1.625, 0.181); body.add(rim); } box(body, 0.055, 0.01, 0.01, mat('#332d2c'), 0, 1.625, 0.184); }
    // arms
    const armL = group(body, -0.265, 1.3, 0), armR = group(body, 0.265, 1.3, 0);
    cyl(armL, 0.055, 0.075, 0.6, coat, 0, -0.27, 0, { seg: 10 }); sphere(armL, 0.065, skin, 0, -0.6, 0.015, { sy: 0.9 });
    cyl(armR, 0.055, 0.075, 0.6, coat, 0, -0.27, 0, { seg: 10 }); sphere(armR, 0.065, skin, 0, -0.6, 0.015, { sy: 0.9 });
    armL.rotation.z = -0.1; armR.rotation.z = 0.1;
    // legs
    const legL = group(body, -0.12, 0.72, 0), legR = group(body, 0.12, 0.72, 0);
    cyl(legL, 0.078, 0.062, 0.64, pants, 0, -0.34, 0, { seg: 10 }); box(legL, 0.15, 0.09, 0.27, shoeMat, 0, -0.68, 0.075);
    cyl(legR, 0.078, 0.062, 0.64, pants, 0, -0.34, 0, { seg: 10 }); box(legR, 0.15, 0.09, 0.27, shoeMat, 0, -0.68, 0.075);
    // 挎包或围巾
    if (look.bag) { box(body, 0.24, 0.25, 0.13, mat(look.bag, { rough: 0.75 }), 0.31, 0.84, 0.02); cyl(body, 0.014, 0.014, 0.94, mat('#4f3629'), 0.395, 1.08, 0.02, { rz: -0.48 }); }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    g.scale.setScalar(look.scale || 1);
    return { group: g, body, armL, armR, legL, legR, head, anim: Math.random() * 6, height: 1.82 * (look.scale || 1) };
  }

  function animateCustomer(c, moving, dt, faceTarget) {
    c.anim += dt * (moving ? 7.5 : 1.2);
    const amp = moving ? 0.55 : 0.035;
    c.legL.rotation.x = Math.sin(c.anim) * amp;
    c.legR.rotation.x = -Math.sin(c.anim) * amp;
    c.armL.rotation.x = -Math.sin(c.anim) * amp * 0.7;
    c.armR.rotation.x = Math.sin(c.anim) * amp * 0.7;
    c.body.position.y = moving ? Math.abs(Math.sin(c.anim * 2)) * 0.022 : Math.sin(c.anim * 0.8) * 0.008;
    if (faceTarget) {
      const dx = faceTarget.x - c.group.position.x, dz = faceTarget.z - c.group.position.z;
      if (Math.abs(dx) + Math.abs(dz) > 0.01) {
        const targetYaw = Math.atan2(dx, dz);
        let delta = targetYaw - c.group.rotation.y;
        while (delta > PI) delta -= PI * 2; while (delta < -PI) delta += PI * 2;
        c.group.rotation.y += delta * Math.min(1, dt * 7);
      }
    }
  }

  function drawCustomerLabel(label, text) {
    const c = label.ctx; c.clearRect(0, 0, 384, 96);
    roundRect(c, 10, 16, 364, 64, 24); c.fillStyle = 'rgba(13,29,32,.86)'; c.fill();
    c.lineWidth = 2; roundRect(c, 10, 16, 364, 64, 24); c.strokeStyle = 'rgba(255,220,160,.6)'; c.stroke();
    let size = 30; c.font = `700 ${size}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    while (c.measureText(text).width > 326 && size > 20) { size -= 2; c.font = `700 ${size}px "Microsoft YaHei", "PingFang SC", sans-serif`; }
    c.fillStyle = '#ffefd0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 192, 49);
    label.tex.needsUpdate = true; label.text = text;
  }
  function createCustomerLabel(text) {
    const canvas = document.createElement('canvas'); canvas.width = 384; canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const tex = new T.CanvasTexture(canvas); tex.encoding = T.sRGBEncoding;
    const sprite = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true }));
    sprite.scale.set(1.45, 0.36, 1); sprite.position.set(0, 2.06, 0); sprite.renderOrder = 3;
    const label = { canvas, ctx, tex, sprite, text: '' };
    drawCustomerLabel(label, text);
    return label;
  }
  function setCustomerLabel(label, text) { if (label.text !== text) drawCustomerLabel(label, text); }

  /* ───────────────────────── 相机与输入 ───────────────────────── */

  function collides(x, z) {
    if (x < -BOUNDS.halfW + PLAYER_R || x > BOUNDS.halfW - PLAYER_R || z < -BOUNDS.halfD + PLAYER_R || z > BOUNDS.halfD - PLAYER_R) return true;
    for (const c of colliders) {
      const nx = Math.max(c.minX, Math.min(x, c.maxX)), nz = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - nx, dz = z - nz;
      if (dx * dx + dz * dz < PLAYER_R * PLAYER_R) return true;
    }
    return false;
  }
  function move(dt, ix, iy) {
    let len = Math.hypot(ix, iy);
    if (len > 1) { ix /= len; iy /= len; len = 1; }
    if (len > 0.01) {
      const speed = 2.85;
      const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
      const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
      const dx = (fx * iy + rx * ix) * speed * dt;
      const dz = (fz * iy + rz * ix) * speed * dt;
      if (!collides(cam.pos.x + dx, cam.pos.z)) cam.pos.x += dx;
      if (!collides(cam.pos.x, cam.pos.z + dz)) cam.pos.z += dz;
      cam.moving = Math.min(1, len);
    } else cam.moving += (0 - cam.moving) * Math.min(1, dt * 10);
    cam.bob += dt * (2.6 + cam.moving * 8.5);
  }
  function look(dx, dy, sensitivity = 1) {
    cam.yaw -= dx * 0.0027 * sensitivity;
    cam.pitch -= dy * 0.00225 * sensitivity;
    cam.pitch = Math.max(-0.98, Math.min(0.72, cam.pitch));
    // 保持 yaw 范围不无限累积，避免数值精度问题
    if (cam.yaw > PI) cam.yaw -= PI * 2; else if (cam.yaw < -PI) cam.yaw += PI * 2;
  }
  function lookBy(dx, dy) { cam.yaw += dx; cam.pitch = Math.max(-0.98, Math.min(0.72, cam.pitch + dy)); }
  function teleport(x, z, yaw, pitch) {
    cam.pos.set(x, 0, z); if (yaw != null) cam.yaw = yaw; if (pitch != null) cam.pitch = pitch; cam.bob = 0; cam.moving = 0; applyCamera();
  }
  function getForward() { const v = new T.Vector3(0, 0, -1); v.applyQuaternion(camera.quaternion); return v; }
  function getCameraPosition() { return camera.position; }
  function getCameraDir() { return getForward(); }
  function applyCamera() {
    camera.position.set(cam.pos.x, cam.height + Math.sin(cam.bob) * 0.017 * cam.moving, cam.pos.z);
    camera.rotation.x = cam.pitch; camera.rotation.y = cam.yaw; camera.rotation.z = 0;
  }
  function resize() {
    if (!renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.fov = h > w ? 73 : (h < 420 ? 63 : 58);
    camera.updateProjectionMatrix();
  }
  function setHand(tool, isWorking, isCarried) {
    handState = tool || 'idle'; working = !!isWorking; carried = !!isCarried;
    if (!handRoot) return;
    handRoot.visible = !carried && handState !== 'idle';
    carryBox.visible = carried;
    handRoot.position.x = handState === 'mop' ? 0.28 : 0.35;
    handRoot.position.y = handState === 'mop' ? -0.4 : -0.33;
    handRoot.position.z = handState === 'mop' ? -0.66 : -0.64;
    toolScrew.visible = handState === 'screw'; toolCup.visible = handState === 'cup'; toolTape.visible = handState === 'tape';
    toolMop.visible = handState === 'mop';
    handRoot.rotation.set(-0.08 + (handState === 'screw' ? 0.12 : 0), 0.2, -0.2);
  }

  /* ───────────────────────── 初始化与帧更新 ───────────────────────── */

  function init(canvas) {
    // Three r149 默认仍可能处于 legacy 色彩模式；开启 sRGB 色彩管理，材质才会呈现原设定色。
    if (T.ColorManagement) T.ColorManagement.legacyMode = false;
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); scene.background = new T.Color('#bfd0d4'); scene.fog = new T.Fog('#c7d5d6', 23, 46);
    camera = new T.PerspectiveCamera(58, 1, 0.055, 55); camera.rotation.order = 'YXZ';
    scene.add(camera);
    buildRoom();
    buildTeaBar();
    buildWorkbench();
    buildShelf();
    buildCrates();
    buildCounter();
    buildPackingCorner();
    buildBossDesk();
    buildEntranceAndPlants();
    buildHands();
    applyCamera();
    resize();
    updateVisuals({ messy: false, stock: 4, blueprint: false, puddle: false, light: false, live: 'off', registerText: '等待客人…', pickup: [] });
  }

  function update(dt) {
    worldTime += dt;
    // 雨丝
    if (rainPositions) {
      for (let i = 0; i < rainSpeeds.length; i++) {
        rainPositions[i * 3 + 1] -= rainSpeeds[i] * dt;
        if (rainPositions[i * 3 + 1] < 0.25) { rainPositions[i * 3 + 1] = 6.8; }
      }
      rainPoints.geometry.attributes.position.needsUpdate = true;
    }
    // 摇晃的手部与工具
    if (handRoot && handRoot.visible) {
      if (working) {
        const w = Math.sin(worldTime * 16) * 0.09;
        if (handState === 'mop') { toolMop.rotation.z = 0.64 + Math.sin(worldTime * 8) * 0.28; toolMop.position.x = 0.05 + Math.sin(worldTime * 8) * 0.24; }
        else { handRoot.rotation.z = -0.2 + w; handRoot.position.y = -0.33 + Math.sin(worldTime * 13) * 0.025; }
        if (handState === 'cup') toolCup.rotation.z = Math.sin(worldTime * 7) * 0.18;
        if (handState === 'screw') toolScrew.rotation.z = Math.sin(worldTime * 17) * 0.12;
        if (handState === 'tape') toolTape.rotation.z = Math.sin(worldTime * 12) * 0.2;
      } else {
        handRoot.rotation.z = -0.2 + Math.sin(worldTime * 1.4) * 0.008;
        handRoot.position.y += ((-0.33) - handRoot.position.y) * Math.min(1, dt * 8);
        toolMop.rotation.z = 0.64; toolMop.position.x = 0.05;
      }
    }
    if (carried && carryBox.visible) {
      carryBox.position.y = -0.46 + Math.sin(worldTime * 5.2) * 0.008;
    }
    // 环形灯呼吸
    if (ringLightBulb && ringLightGroup && ringLightGroup.visible) {
      ringLightBulb.material.emissiveIntensity = 0.65 + Math.sin(worldTime * 2.4) * 0.15;
    }
    applyCamera();
  }
  function render() { if (renderer) renderer.render(scene, camera); }

  return {
    init, update, render, resize, move, look, lookBy, teleport, applyCamera,
    getForward, getCameraPosition, getCameraDir, setHand, setFocused, setMarker, updateVisuals,
    redrawLive, redrawRegister, createCustomer, animateCustomer, createCustomerLabel, setCustomerLabel,
    spots, queueSpots, colliders, markers, camera, cam,
    getScene: () => scene, getCamera: () => camera
  };
})();
