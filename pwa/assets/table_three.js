// True 3D WebGL Hong Kong Mahjong Table Renderer (Three.js)
// Strictly adheres to unified physical Mahjong mold (W=1.0, H=1.38, D=0.72),
// 28x28 felt world coordinates (Y-up, felt at Y=0), FOV=34 camera at [0, 26, 20] -> [0, 0, 1.5],
// exact 4-way player-facing tile rotations, 3D standing opponent racks, toggleable 3D walls,
// and 3D foreground self hand with PCFSoftShadowMap lighting.
(function (global) {
  'use strict';

  const TILE_W = 1.0;
  const TILE_H = 1.38;
  const TILE_D = 0.72;
  const D_IVORY = TILE_D * 0.62; // 0.4464 front ivory body
  const D_BACK  = TILE_D * 0.38; // 0.2736 back jade-emerald shell

  // ---- High-Resolution 512x706 CanvasTexture Tile Face Generator (42 HK Mahjong Tiles) ----
  const C_BLUE  = '#1e3f82';
  const C_GREEN = '#1f7c4e';
  const C_RED   = '#c43434';
  const C_GOLD  = '#c9971d';
  const C_PINK  = '#cc4b78';
  const WAN_CH  = ['一','二','三','四','五','六','七','八','九'];
  const FONT_SERIF = '"Kaiti TC","STKaiti","BiauKai","Songti TC","STSong","Noto Serif CJK HK","Noto Serif TC",serif';

  function drawTongCircle(ctx, cx, cy, r, col) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = Math.max(9, r * 0.22);
    ctx.strokeStyle = col;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(6, r * 0.14);
    ctx.strokeStyle = col;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.restore();
  }

  function drawOneTong(ctx) {
    const cx = 256, cy = 353;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 184, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 18;
    ctx.strokeStyle = C_GREEN;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 158, 0, Math.PI * 2);
    ctx.lineWidth = 8;
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 88, cy + Math.sin(a) * 88);
      ctx.lineTo(cx + Math.cos(a) * 148, cy + Math.sin(a) * 148);
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.strokeStyle = C_GREEN;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx + Math.cos(a + Math.PI / 12) * 128, cy + Math.sin(a + Math.PI / 12) * 128, 10, 0, Math.PI * 2);
      ctx.fillStyle = C_GREEN;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, 80, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 11;
    ctx.strokeStyle = C_GREEN;
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.ellipse(0, -40, 18, 30, 0, 0, Math.PI * 2);
      ctx.fillStyle = C_RED;
      ctx.fill();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = C_RED;
    ctx.stroke();
    ctx.restore();
  }

  function drawBamboo(ctx, x, y, w, h, col, angleDeg = 0) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    if (angleDeg) ctx.rotate((angleDeg * Math.PI) / 180);
    const hw = w / 2, hh = h / 2;
    const r = Math.min(w * 0.44, 24);
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, r);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = Math.max(11, w * 0.2);
    ctx.strokeStyle = col;
    ctx.stroke();

    // Center bamboo joint notch
    ctx.beginPath();
    ctx.moveTo(-hw + 4, 0);
    ctx.lineTo(hw - 4, 0);
    ctx.lineWidth = Math.max(9, w * 0.16);
    ctx.strokeStyle = col;
    ctx.stroke();
    ctx.restore();
  }

  function drawOneSok(ctx) {
    ctx.save();
    // Stylized jade/red peacock sparrow (一索)
    ctx.fillStyle = C_GREEN;
    ctx.beginPath();
    ctx.ellipse(256, 378, 92, 134, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(256, 386, 54, 88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C_RED;
    ctx.beginPath();
    ctx.arc(256, 200, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(240, 190, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(237, 190, 6, 0, Math.PI * 2);
    ctx.fill();
    // Tail feathers
    ctx.strokeStyle = C_GREEN;
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    for (const dx of [-58, 0, 58]) {
      ctx.beginPath();
      ctx.moveTo(256 + dx * 0.4, 500);
      ctx.lineTo(256 + dx, 595);
      ctx.stroke();
    }
    ctx.strokeStyle = C_RED;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(256, 330);
    ctx.lineTo(256, 445);
    ctx.stroke();
    ctx.restore();
  }

  function drawTileGlyph(ctx, kind) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 0..8 萬子
    if (kind >= 0 && kind <= 8) {
      ctx.font = `900 226px ${FONT_SERIF}`;
      ctx.fillStyle = '#1b263b';
      ctx.fillText(WAN_CH[kind], 256, 208);
      ctx.font = `900 238px ${FONT_SERIF}`;
      ctx.fillStyle = C_RED;
      ctx.fillText('萬', 256, 496);
      return;
    }

    // 9..17 筒子
    if (kind === 9) { drawOneTong(ctx); return; }
    if (kind === 10) {
      drawTongCircle(ctx, 256, 202, 102, C_BLUE);
      drawTongCircle(ctx, 256, 504, 102, C_GREEN);
      return;
    }
    if (kind === 11) {
      drawTongCircle(ctx, 144, 154, 78, C_BLUE);
      drawTongCircle(ctx, 256, 353, 78, C_RED);
      drawTongCircle(ctx, 368, 552, 78, C_GREEN);
      return;
    }
    if (kind === 12) {
      drawTongCircle(ctx, 156, 196, 80, C_BLUE);
      drawTongCircle(ctx, 356, 196, 80, C_GREEN);
      drawTongCircle(ctx, 156, 508, 80, C_GREEN);
      drawTongCircle(ctx, 356, 508, 80, C_BLUE);
      return;
    }
    if (kind === 13) {
      drawTongCircle(ctx, 146, 168, 70, C_BLUE);
      drawTongCircle(ctx, 366, 168, 70, C_GREEN);
      drawTongCircle(ctx, 256, 353, 72, C_RED);
      drawTongCircle(ctx, 146, 538, 70, C_GREEN);
      drawTongCircle(ctx, 366, 538, 70, C_BLUE);
      return;
    }
    if (kind === 14) {
      drawTongCircle(ctx, 174, 164, 70, C_GREEN);
      drawTongCircle(ctx, 338, 164, 70, C_GREEN);
      drawTongCircle(ctx, 174, 388, 70, C_RED);
      drawTongCircle(ctx, 338, 388, 70, C_RED);
      drawTongCircle(ctx, 174, 556, 70, C_RED);
      drawTongCircle(ctx, 338, 556, 70, C_RED);
      return;
    }
    if (kind === 15) {
      drawTongCircle(ctx, 128, 128, 60, C_GREEN);
      drawTongCircle(ctx, 256, 176, 60, C_GREEN);
      drawTongCircle(ctx, 384, 224, 60, C_GREEN);
      drawTongCircle(ctx, 172, 396, 66, C_RED);
      drawTongCircle(ctx, 340, 396, 66, C_RED);
      drawTongCircle(ctx, 172, 560, 66, C_RED);
      drawTongCircle(ctx, 340, 560, 66, C_RED);
      return;
    }
    if (kind === 16) {
      for (const y of [130, 278, 428, 576]) {
        drawTongCircle(ctx, 174, y, 64, C_BLUE);
        drawTongCircle(ctx, 338, y, 64, C_BLUE);
      }
      return;
    }
    if (kind === 17) {
      const rows = [[138, C_BLUE], [353, C_RED], [568, C_GREEN]];
      for (const [y, col] of rows) {
        for (const x of [118, 256, 394]) drawTongCircle(ctx, x, y, 60, col);
      }
      return;
    }

    // 18..26 索子
    if (kind === 18) { drawOneSok(ctx); return; }
    if (kind === 19) {
      drawBamboo(ctx, 214, 82, 84, 240, C_GREEN);
      drawBamboo(ctx, 214, 384, 84, 240, C_GREEN);
      return;
    }
    if (kind === 20) {
      drawBamboo(ctx, 214, 80, 84, 236, C_GREEN);
      drawBamboo(ctx, 110, 386, 84, 236, C_GREEN);
      drawBamboo(ctx, 318, 386, 84, 236, C_GREEN);
      return;
    }
    if (kind === 21) {
      drawBamboo(ctx, 120, 82, 82, 240, C_GREEN);
      drawBamboo(ctx, 310, 82, 82, 240, C_GREEN);
      drawBamboo(ctx, 120, 384, 82, 240, C_GREEN);
      drawBamboo(ctx, 310, 384, 82, 240, C_GREEN);
      return;
    }
    if (kind === 22) {
      drawBamboo(ctx, 88, 82, 76, 236, C_GREEN);
      drawBamboo(ctx, 348, 82, 76, 236, C_GREEN);
      drawBamboo(ctx, 218, 235, 76, 236, C_RED);
      drawBamboo(ctx, 88, 388, 76, 236, C_GREEN);
      drawBamboo(ctx, 348, 388, 76, 236, C_GREEN);
      return;
    }
    if (kind === 23) {
      for (const x of [90, 218, 346]) {
        drawBamboo(ctx, x, 82, 76, 240, C_GREEN);
        drawBamboo(ctx, x, 384, 76, 240, C_GREEN);
      }
      return;
    }
    if (kind === 24) {
      drawBamboo(ctx, 220, 68, 72, 168, C_RED);
      for (const y of [266, 468]) {
        drawBamboo(ctx, 90, y, 72, 172, C_BLUE);
        drawBamboo(ctx, 220, y, 72, 172, C_GREEN);
        drawBamboo(ctx, 350, y, 72, 172, C_BLUE);
      }
      return;
    }
    if (kind === 25) {
      drawBamboo(ctx, 84, 82, 66, 228, C_GREEN);
      drawBamboo(ctx, 362, 82, 66, 228, C_GREEN);
      drawBamboo(ctx, 170, 96, 62, 206, C_GREEN, -26);
      drawBamboo(ctx, 280, 96, 62, 206, C_GREEN, 26);
      drawBamboo(ctx, 84, 396, 66, 228, C_GREEN);
      drawBamboo(ctx, 362, 396, 66, 228, C_GREEN);
      drawBamboo(ctx, 170, 404, 62, 206, C_GREEN, 26);
      drawBamboo(ctx, 280, 404, 62, 206, C_GREEN, -26);
      return;
    }
    if (kind === 26) {
      for (const y of [72, 268, 468]) {
        drawBamboo(ctx, 90, y, 72, 168, C_BLUE);
        drawBamboo(ctx, 220, y, 72, 168, C_RED);
        drawBamboo(ctx, 350, y, 72, 168, C_GREEN);
      }
      return;
    }

    // 27..30 風牌
    if (kind >= 27 && kind <= 30) {
      const ch = ['東', '南', '西', '北'][kind - 27];
      ctx.font = `900 345px ${FONT_SERIF}`;
      ctx.fillStyle = '#1b2f66';
      ctx.fillText(ch, 256, 372);
      return;
    }
    // 31..33 三元牌
    if (kind === 31) {
      ctx.font = `900 360px ${FONT_SERIF}`;
      ctx.fillStyle = C_RED;
      ctx.fillText('中', 256, 376);
      return;
    }
    if (kind === 32) {
      ctx.font = `900 345px ${FONT_SERIF}`;
      ctx.fillStyle = C_GREEN;
      ctx.fillText('發', 256, 372);
      return;
    }
    if (kind === 33) {
      ctx.strokeStyle = C_BLUE;
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.roundRect(92, 102, 328, 502, 34);
      ctx.stroke();
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.roundRect(130, 140, 252, 426, 18);
      ctx.stroke();
      return;
    }

    // 34..41 花牌
    const flowers = [
      ['1','春',C_RED], ['2','夏',C_RED], ['3','秋',C_RED], ['4','冬',C_RED],
      ['1','梅',C_BLUE], ['2','蘭',C_BLUE], ['3','菊',C_BLUE], ['4','竹',C_BLUE],
    ];
    const [num, ch, col] = flowers[kind - 34] || ['1','花',C_PINK];
    ctx.font = '900 105px ui-sans-serif, -apple-system, sans-serif';
    ctx.fillStyle = col;
    ctx.fillText(num, 408, 130);
    // Decorative blossom dot
    ctx.fillStyle = kind < 38 ? C_PINK : C_GOLD;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(138 + Math.cos(a) * 28, 146 + Math.sin(a) * 28, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = `900 285px ${FONT_SERIF}`;
    ctx.fillStyle = col;
    ctx.fillText(ch, 276, 466);
  }

  function createTileFaceTexture(THREE, kind, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 706;
    const ctx = cv.getContext('2d');

    // Warm ivory resin base with subtle edge vignette
    const grad = ctx.createLinearGradient(0, 0, 0, 706);
    grad.addColorStop(0, '#fdfcf8');
    grad.addColorStop(0.75, '#f6f3ea');
    grad.addColorStop(1, '#ebe6d9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 706);

    // Subtle inner face rim highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(14, 14, 484, 678, 36);
    ctx.stroke();

    drawTileGlyph(ctx, kind);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 8;
    tex.needsUpdate = true;
    return tex;
  }

  function createFeltTexture(THREE, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 1024;
    const ctx = cv.getContext('2d');

    // Rich deep emerald-teal Mahjong felt (Mahjong Soul / HK salon feel)
    const rg = ctx.createRadialGradient(512, 512, 80, 512, 512, 710);
    rg.addColorStop(0, '#1c6d5c');
    rg.addColorStop(0.55, '#135548');
    rg.addColorStop(1, '#0b3a32');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle woven felt micro-grain
    ctx.fillStyle = 'rgba(255,255,255,0.018)';
    for (let i = 0; i < 6500; i++) {
      const x = (i * 73) % 1024;
      const y = (i * 197 + ((i * 13) % 37)) % 1024;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.025)';
    for (let i = 0; i < 4500; i++) {
      const x = (i * 131 + 19) % 1024;
      const y = (i * 251 + 7) % 1024;
      ctx.fillRect(x, y, 2, 2);
    }

    // Recessed inner play square groove (around ±10.5 in 28x28 world -> inset ~128px)
    ctx.strokeStyle = 'rgba(5, 30, 24, 0.55)';
    ctx.lineWidth = 5;
    ctx.strokeRect(126, 126, 772, 772);
    ctx.strokeStyle = 'rgba(130, 235, 210, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(130, 130, 764, 764);

    // Subtle diagonal corner seam lines (like Mahjong Soul!)
    ctx.strokeStyle = 'rgba(5, 30, 24, 0.35)';
    ctx.lineWidth = 3;
    const corners = [[126,126,396,396],[898,126,628,396],[126,898,396,628],[898,898,628,628]];
    for (const [x1,y1,x2,y2] of corners) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }

    // Subtle embossed 香港麻雀 watermark above center dial
    ctx.save();
    ctx.font = `900 58px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(4, 32, 26, 0.36)';
    ctx.fillText('香 港 麻 雀', 512, 338);
    ctx.restore();

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 8;
    return tex;
  }

  function createWoodTexture(THREE, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 512;
    const ctx = cv.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 512, 0);
    g.addColorStop(0, '#4a1e0c');
    g.addColorStop(0.5, '#642b13');
    g.addColorStop(1, '#3e1708');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,190,130,0.04)';
      ctx.fillRect(0, y, 512, 2);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAniso || 8;
    return tex;
  }

  function createCompassTexture(THREE, info, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 512;
    const ctx = cv.getContext('2d');

    // Chamfered dark metallic octagonal plate
    ctx.fillStyle = '#181e24';
    ctx.fillRect(0, 0, 512, 512);
    const rg = ctx.createRadialGradient(256, 256, 40, 256, 256, 270);
    rg.addColorStop(0, '#2a333d');
    rg.addColorStop(0.75, '#1b2229');
    rg.addColorStop(1, '#101419');
    ctx.fillStyle = rg;
    ctx.fillRect(14, 14, 484, 484);

    // Satin gold inner bevel frame
    ctx.strokeStyle = 'rgba(218, 180, 88, 0.72)';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, 472, 472);

    // Active turn & dealer LED bars
    const activeSeat = info.activeSeat != null ? info.activeSeat : 0;
    const dealerSeat = info.dealerSeat != null ? info.dealerSeat : 2;
    const barDefs = [
      { seat: 0, x: 136, y: 468, w: 240, h: 12 }, // Bottom (East)
      { seat: 1, x: 468, y: 136, w: 12, h: 240 }, // Right (South)
      { seat: 2, x: 136, y: 32,  w: 240, h: 12 }, // Top (West)
      { seat: 3, x: 32,  y: 136, w: 12, h: 240 }, // Left (North)
    ];
    for (const b of barDefs) {
      if (b.seat === activeSeat) {
        ctx.fillStyle = '#facc15';
        ctx.shadowColor = '#facc15';
        ctx.shadowBlur = 18;
      } else if (b.seat === dealerSeat) {
        ctx.fillStyle = '#ef4444';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 12;
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.shadowBlur = 0;
      }
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }
    ctx.shadowBlur = 0;

    // 4 Directional Wind Labels facing each player
    const winds = info.winds || ['東', '南', '西', '北'];
    const wSpecs = [
      { ch: winds[0], x: 256, y: 422, rot: 0, seat: 0 },
      { ch: winds[1], x: 422, y: 256, rot: -Math.PI / 2, seat: 1 },
      { ch: winds[2], x: 256, y: 90,  rot: Math.PI, seat: 2 },
      { ch: winds[3], x: 90,  y: 256, rot: Math.PI / 2, seat: 3 },
    ];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const w of wSpecs) {
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.rotate(w.rot);
      ctx.font = `900 56px ${FONT_SERIF}`;
      ctx.fillStyle = w.seat === activeSeat ? '#fde047' : (w.seat === dealerSeat ? '#fca5a5' : '#9aa7b4');
      ctx.fillText(w.ch, 0, 0);
      ctx.restore();
    }

    // Central circular cyan LCD readout (Round + Remaining tiles)
    ctx.beginPath();
    ctx.arc(256, 256, 114, 0, Math.PI * 2);
    ctx.fillStyle = '#071d24';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#4e5d6b';
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = `900 38px ${FONT_SERIF}`;
    ctx.fillText(info.roundLabel || '東一局', 256, 224);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '900 52px ui-monospace, "SF Mono", monospace';
    ctx.fillText(`餘 ${info.wallLeft != null ? info.wallLeft : 28}`, 256, 290);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 8;
    return tex;
  }

  // ---- Main Three.js 3D Table Controller ----
  function createMahjongTable3D(containerEl, opts = {}) {
    const THREE = global.THREE;
    if (!THREE) throw new Error('THREE vendor bundle not loaded');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1a16);

    const w0 = containerEl.clientWidth || 960;
    const h0 = containerEl.clientHeight || 540;

    // Exact Spec Camera: FOV = 34, ~51 deg pitch framing all ±14.0 zones cleanly without clipping top/bottom melds
    const camera = new THREE.PerspectiveCamera(34, w0 / h0, 0.5, 140);
    camera.position.set(0, 27.6, 21.4);
    camera.lookAt(0, 0, 0.3);
    camera.updateMatrixWorld();

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w0, h0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    containerEl.innerHTML = '';
    containerEl.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 8;

    // ---- Studio Mahjong Lighting (Key Directional + Soft Shadows + Hemisphere + Rim) ----
    const hemi = new THREE.HemisphereLight(0xfff9ee, 0x164234, 0.72);
    scene.add(hemi);

    const amb = new THREE.AmbientLight(0xffffff, 0.28);
    scene.add(amb);

    const dirKey = new THREE.DirectionalLight(0xfffbf0, 1.38);
    dirKey.position.set(9, 32, 15);
    dirKey.castShadow = true;
    dirKey.shadow.mapSize.width = 2048;
    dirKey.shadow.mapSize.height = 2048;
    dirKey.shadow.camera.near = 10;
    dirKey.shadow.camera.far = 65;
    dirKey.shadow.camera.left = -18.5;
    dirKey.shadow.camera.right = 18.5;
    dirKey.shadow.camera.top = 18.5;
    dirKey.shadow.camera.bottom = -18.5;
    dirKey.shadow.bias = -0.0005;
    dirKey.shadow.radius = 2.6;
    scene.add(dirKey);

    const dirRim = new THREE.DirectionalLight(0xd9f2ff, 0.42);
    dirRim.position.set(-10, 18, -18);
    scene.add(dirRim);

    // ---- Static Table Geometry: 28x28 Felt (Y=0) + 1.8-wide Wood Frame (±14..±15.8, Y=0..0.6) ----
    const feltMat = new THREE.MeshStandardMaterial({
      map: createFeltTexture(THREE, maxAniso),
      roughness: 0.88,
      metalness: 0.0,
    });
    const feltMesh = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), feltMat);
    feltMesh.rotation.x = -Math.PI / 2;
    feltMesh.position.y = 0;
    feltMesh.receiveShadow = true;
    scene.add(feltMesh);

    const woodMat = new THREE.MeshStandardMaterial({
      map: createWoodTexture(THREE, maxAniso),
      roughness: 0.42,
      metalness: 0.08,
    });
    // Top & Bottom wood rails (31.6 x 0.6 x 1.8) at z = ±14.9
    const railHGeo = new THREE.RoundedBoxGeometry(31.6, 0.6, 1.8, 3, 0.09);
    for (const z of [-14.9, 14.9]) {
      const m = new THREE.Mesh(railHGeo, woodMat);
      m.position.set(0, 0.3, z);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    }
    // Left & Right wood rails (1.8 x 0.6 x 28.0) at x = ±14.9
    const railVGeo = new THREE.RoundedBoxGeometry(1.8, 0.6, 28.2, 3, 0.09);
    for (const x of [-14.9, 14.9]) {
      const m = new THREE.Mesh(railVGeo, woodMat);
      m.position.set(x, 0.3, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    }
    // Thin satin-gold inner border lip along ±14.0
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xb88b3a, roughness: 0.35, metalness: 0.65 });
    const lipHGeo = new THREE.BoxGeometry(28.2, 0.06, 0.1);
    const lipVGeo = new THREE.BoxGeometry(0.1, 0.06, 28.2);
    for (const z of [-14.0, 14.0]) {
      const l = new THREE.Mesh(lipHGeo, goldMat); l.position.set(0, 0.03, z); scene.add(l);
    }
    for (const x of [-14.0, 14.0]) {
      const l = new THREE.Mesh(lipVGeo, goldMat); l.position.set(x, 0.03, 0); scene.add(l);
    }

    // ---- Center Wind Compass Dial at (0, 0.05, 0), size 6.0 x 6.0 ----
    const compassBaseGeo = new THREE.RoundedBoxGeometry(6.0, 0.14, 6.0, 3, 0.08);
    const compassBaseMat = new THREE.MeshStandardMaterial({ color: 0x1b2229, roughness: 0.45, metalness: 0.42 });
    const compassBase = new THREE.Mesh(compassBaseGeo, compassBaseMat);
    compassBase.position.set(0, 0.05, 0);
    compassBase.receiveShadow = true;
    compassBase.castShadow = true;
    scene.add(compassBase);

    const compassFaceMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.15 });
    const compassFace = new THREE.Mesh(new THREE.PlaneGeometry(5.76, 5.76), compassFaceMat);
    compassFace.rotation.x = -Math.PI / 2;
    compassFace.position.set(0, 0.125, 0);
    compassFace.receiveShadow = true;
    scene.add(compassFace);

    // ---- Unified Single Physical Mahjong Tile Mold (W=1.0, H=1.38, D=0.72) ----
    const ivoryGeo = new THREE.RoundedBoxGeometry(TILE_W, TILE_H, D_IVORY + 0.025, 3, 0.075);
    const backGeo  = new THREE.RoundedBoxGeometry(TILE_W, TILE_H, D_BACK + 0.025, 3, 0.075);
    const faceGeo  = new THREE.PlaneGeometry(TILE_W * 0.89, TILE_H * 0.89);

    const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xf7f4eb, roughness: 0.28, metalness: 0.03 });
    const backMat  = new THREE.MeshStandardMaterial({ color: 0x208843, roughness: 0.30, metalness: 0.05 });
    const faceMatCache = new Map();

    function getFaceMat(kind, cloneForHighlight = false) {
      if (!faceMatCache.has(kind)) {
        const tex = createTileFaceTexture(THREE, kind, maxAniso);
        faceMatCache.set(kind, new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.28,
          metalness: 0.03,
        }));
      }
      const base = faceMatCache.get(kind);
      return cloneForHighlight ? base.clone() : base;
    }

    function buildTileMesh(kind, options = {}) {
      const grp = new THREE.Group();
      grp.rotation.order = 'YXZ';

      const ivory = new THREE.Mesh(ivoryGeo, options.cloneBody ? ivoryMat.clone() : ivoryMat);
      ivory.position.z = (TILE_D - D_IVORY) / 2; // +0.1368
      ivory.castShadow = !options.noShadow;
      ivory.receiveShadow = true;
      grp.add(ivory);

      const back = new THREE.Mesh(backGeo, backMat);
      back.position.z = -(TILE_D - D_BACK) / 2; // -0.2232
      back.castShadow = !options.noShadow;
      back.receiveShadow = true;
      grp.add(back);

      if (kind != null && kind >= 0) {
        const face = new THREE.Mesh(faceGeo, getFaceMat(kind, !!options.cloneBody));
        face.position.z = TILE_D / 2 + 0.014; // flush on front +Z face of rounded ivory body
        face.receiveShadow = true;
        grp.add(face);
        grp.userData.faceMesh = face;
      }
      grp.userData.ivoryMesh = ivory;
      return grp;
    }

    // ---- Dynamic Scene Groups ----
    const dynamicTableGroup = new THREE.Group();
    scene.add(dynamicTableGroup);

    const wallGroup = new THREE.Group();
    scene.add(wallGroup);

    // Lightweight 3D floating marker above latest discard (chevron cone + soft glowing halo)
    const latestMarkerGroup = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.3,
    });
    const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.52, 4), arrowMat);
    arrowCone.rotation.x = Math.PI; // points downward
    arrowCone.position.y = 0.35;
    latestMarkerGroup.add(arrowCone);

    const haloMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
    const haloRing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.70, 32), haloMat);
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = -0.34;
    latestMarkerGroup.add(haloRing);
    latestMarkerGroup.visible = false;
    scene.add(latestMarkerGroup);

    // Foreground 3D Self Hand Group (attached to camera space at exact 1.0 physical mold scale!)
    const selfHandAnchor = new THREE.Group();
    scene.add(camera);
    camera.add(selfHandAnchor);

    // Interactive hover/select state for 3D foreground self hand
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2(-9, -9);
    let handTileNodes = [];
    let hoveredIdx = -1;
    let selectedIdx = -1;
    let latestBasePos = new THREE.Vector3();

    function positionSelfHandAnchor() {
      // Position at d = 17.6 in camera-local -Z so 14 tiles (width ~14.7) span ~78% of FOV=34 16:9 width
      // while keeping EXACT scale = 1.0 (unified single tile mold, ZERO rescaling!)
      const d = 17.6;
      const halfH = d * Math.tan((camera.fov * Math.PI) / 360);
      const halfW = halfH * camera.aspect;
      // Gently pull slightly further back only if ultra-narrow aspect needs extra room for 14 tiles
      const reqHalfW = 8.4;
      const effD = halfW < reqHalfW ? d * (reqHalfW / Math.max(4, halfW)) : d;
      const effHalfH = effD * Math.tan((camera.fov * Math.PI) / 360);

      selfHandAnchor.position.set(0, -effHalfH + 1.12, -effD);
      // Tilt backward ~18 deg relative to camera view so we see BOTH crystal-clear face AND ivory/green top bevel!
      selfHandAnchor.rotation.set(0.32, 0, 0);
    }

    function clearGroup(grp) {
      while (grp.children.length > 0) {
        const ch = grp.children[grp.children.length - 1];
        grp.remove(ch);
      }
    }

    // ---- Render Full 3D Table State ----
    function renderState(data) {
      clearGroup(dynamicTableGroup);
      clearGroup(wallGroup);
      clearGroup(selfHandAnchor);
      handTileNodes = [];
      hoveredIdx = -1;

      // 1. Center Compass Texture
      if (compassFaceMat.map) compassFaceMat.map.dispose();
      compassFaceMat.map = createCompassTexture(THREE, {
        activeSeat: data.activeSeat,
        dealerSeat: data.dealerSeat,
        roundLabel: data.roundLabel,
        wallLeft: data.wallLeft,
        winds: data.winds,
      }, maxAniso);
      compassFaceMat.needsUpdate = true;

      const stepW = TILE_W + 0.03; // 1.03
      const stepH = TILE_H + 0.04; // 1.42

      // 2. Four-Sided Discard Rivers (6 tiles/row, max 3 rows, from 3.3 to 7.5, y = D/2 = 0.36)
      latestMarkerGroup.visible = false;
      for (let s = 0; s < 4; s++) {
        const arr = (data.discards && data.discards[s]) || [];
        arr.slice(0, 18).forEach((kind, idx) => {
          const row = Math.floor(idx / 6); // 0..2
          const col = idx % 6;             // 0..5
          const dist = 3.3 + TILE_H / 2 + row * stepH; // 3.99, 5.41, 6.83 (outer edge 7.52!)
          const along = -2.5 * stepW + col * stepW;    // -2.575 .. +2.575 (total width ~6.15)

          const t = buildTileMesh(kind);
          t.rotation.order = 'YXZ';
          t.rotation.x = -Math.PI / 2;

          if (s === 0) {
            // Self (+Z): rotation.y = 0, left -> right
            t.rotation.y = 0;
            t.position.set(along, TILE_D / 2, dist);
          } else if (s === 1) {
            // Right (+X): rotation.y = +PI/2, bottom -> top (from right player's left to right)
            t.rotation.y = Math.PI / 2;
            t.position.set(dist, TILE_D / 2, -along);
          } else if (s === 2) {
            // Top (-Z): rotation.y = PI, right -> left
            t.rotation.y = Math.PI;
            t.position.set(-along, TILE_D / 2, -dist);
          } else {
            // Left (-X): rotation.y = -PI/2, top -> bottom
            t.rotation.y = -Math.PI / 2;
            t.position.set(-dist, TILE_D / 2, along);
          }
          dynamicTableGroup.add(t);

          if (data.latestDiscard && data.latestDiscard.seat === s && idx === arr.length - 1) {
            latestBasePos.set(t.position.x, TILE_D + 0.52, t.position.z);
            latestMarkerGroup.position.copy(latestBasePos);
            latestMarkerGroup.visible = true;
          }
        });
      }

      // 3. Toggleable 3D Double-Tier Tile Walls at distance 9.4 (bottom y = D/2, top y = D*1.5, face-down)
      wallGroup.visible = data.showWalls !== false;
      const wallStacksPerSide = 16;
      const wallSpanStart = -((wallStacksPerSide - 1) * stepW) / 2;
      const wallDef = [
        { side: 0, rotY: 0,            posFn: (a) => [a, 9.4],   skipStart: 0, skipEnd: 2 },
        { side: 1, rotY: Math.PI / 2,  posFn: (a) => [9.4, -a],  skipStart: 0, skipEnd: 7 },
        { side: 2, rotY: Math.PI,      posFn: (a) => [-a, -9.4], skipStart: 6, skipEnd: 0 },
        { side: 3, rotY: -Math.PI / 2, posFn: (a) => [-9.4, a],  skipStart: 0, skipEnd: 4 },
      ];
      for (const wd of wallDef) {
        for (let k = 0; k < wallStacksPerSide; k++) {
          if (k < wd.skipStart || k >= wallStacksPerSide - wd.skipEnd) continue;
          const a = wallSpanStart + k * stepW;
          const [wx, wz] = wd.posFn(a);
          // Bottom layer y = D/2, Top layer y = D * 1.5
          for (let tier = 0; tier < 2; tier++) {
            // Simulate partial top-tile draw on the opening edge stack
            if (wd.side === 2 && k === wd.skipStart && tier === 1) continue;
            const wt = buildTileMesh(-1);
            wt.rotation.order = 'YXZ';
            wt.rotation.x = Math.PI / 2; // green back facing +Y UP
            wt.rotation.y = wd.rotY;
            wt.position.set(wx, tier === 0 ? TILE_D / 2 : TILE_D * 1.5, wz);
            wallGroup.add(wt);
          }
        }
      }

      // 4. Three Opponent Standing Concealed Hands (y = H/2 = 0.69, rotation.x = 0, distance = 12.0!)
      const oppCounts = data.oppHandCounts || [0, 7, 7, 7];
      const oppSpecs = [
        { seat: 2, rotY: Math.PI,      posFn: (a) => [-a, -12.0], offsetAlong: -2.0 }, // Top (shifted slightly right so left corner has melds)
        { seat: 1, rotY: Math.PI / 2,  posFn: (a) => [12.0, -a],  offsetAlong: -2.0 }, // Right (shifted slightly down so top-right has melds)
        { seat: 3, rotY: -Math.PI / 2, posFn: (a) => [-12.0, a],  offsetAlong: -2.0 }, // Left (shifted slightly up so bottom-left has melds)
      ];
      for (const os of oppSpecs) {
        const cnt = oppCounts[os.seat] || 7;
        const hasDrawn = data.activeSeat === os.seat;
        const mainCnt = hasDrawn ? Math.max(0, cnt - 1) : cnt;
        const totalSpan = mainCnt * stepW + (hasDrawn ? stepW + 0.45 : 0);
        const startA = os.offsetAlong - totalSpan / 2 + TILE_W / 2;
        for (let i = 0; i < cnt; i++) {
          const isDrawn = hasDrawn && i === cnt - 1;
          const a = startA + i * stepW + (isDrawn ? 0.45 : 0);
          const [ox, oz] = os.posFn(a);
          const st = buildTileMesh(-1);
          st.rotation.order = 'YXZ';
          st.rotation.x = 0;
          st.rotation.y = os.rotY;
          st.position.set(ox, TILE_H / 2, oz);
          dynamicTableGroup.add(st);
        }
      }

      // 5. Four-Player Exposed Melds (y = D/2 = 0.36, each player's right-hand corner, STRICTLY inside ±13.2!)
      const meldsBySeat = data.melds || [[], [], [], []];
      const meldGap = 0.28;

      // Seat 2 (Top): Right-hand corner = table Top-Left (z = -12.0, x starts at -12.5 moving +X)
      let cursor = -12.5;
      for (const m of meldsBySeat[2]) {
        for (const k of m) {
          const mt = buildTileMesh(k);
          mt.rotation.order = 'YXZ';
          mt.rotation.x = -Math.PI / 2;
          mt.rotation.y = Math.PI;
          mt.position.set(cursor, TILE_D / 2, -12.0);
          dynamicTableGroup.add(mt);
          cursor += stepW;
        }
        cursor += meldGap;
      }

      // Seat 3 (Left): Right-hand corner = table Bottom-Left (x = -12.0, z starts at +12.5 moving -Z)
      cursor = 12.5;
      for (const m of meldsBySeat[3]) {
        for (const k of m) {
          const mt = buildTileMesh(k);
          mt.rotation.order = 'YXZ';
          mt.rotation.x = -Math.PI / 2;
          mt.rotation.y = -Math.PI / 2;
          mt.position.set(-12.0, TILE_D / 2, cursor);
          dynamicTableGroup.add(mt);
          cursor -= stepW;
        }
        cursor -= meldGap;
      }

      // Seat 1 (Right): Right-hand corner = table Top-Right (x = +12.0, z starts at -12.5 moving +Z)
      cursor = -12.5;
      for (const m of meldsBySeat[1]) {
        for (const k of m) {
          const mt = buildTileMesh(k);
          mt.rotation.order = 'YXZ';
          mt.rotation.x = -Math.PI / 2;
          mt.rotation.y = Math.PI / 2;
          mt.position.set(12.0, TILE_D / 2, cursor);
          dynamicTableGroup.add(mt);
          cursor += stepW;
        }
        cursor += meldGap;
      }

      // Seat 0 (Self): Right-hand corner = table Bottom-Right (z = +11.0, x starts at +12.5 moving -X, strictly inside ±13.2)
      cursor = 12.5;
      for (const m of meldsBySeat[0]) {
        for (const k of m) {
          const mt = buildTileMesh(k);
          mt.rotation.order = 'YXZ';
          mt.rotation.x = -Math.PI / 2;
          mt.rotation.y = 0;
          mt.position.set(cursor, TILE_D / 2, 11.0);
          dynamicTableGroup.add(mt);
          cursor -= stepW;
        }
        cursor -= meldGap;
      }

      // 6. Foreground 3D Self Hand (SAME 1.0 x 1.38 x 0.72 physical mold, ZERO scaling!)
      const hand = data.selfHand || [];
      const hasDrawnSelf = data.selfHasDrawn && hand.length >= 2;
      const totalHandW = hand.length * stepW + (hasDrawnSelf ? 0.42 : 0);
      // Shift slightly left if self has melds on bottom-right so it balances cleanly!
      const shiftX = (meldsBySeat[0] && meldsBySeat[0].length > 0) ? -2.2 : 0;
      const hStartX = shiftX - totalHandW / 2 + TILE_W / 2;

      hand.forEach((kind, idx) => {
        const isDrawn = hasDrawnSelf && idx === hand.length - 1;
        const hx = hStartX + idx * stepW + (isDrawn ? 0.42 : 0);
        const ht = buildTileMesh(kind, { cloneBody: true, noShadow: true });
        ht.position.set(hx, 0, 0);
        ht.userData.handIdx = idx;
        ht.userData.baseY = 0;
        ht.userData.curY = 0;
        selfHandAnchor.add(ht);
        handTileNodes.push(ht);
      });

      positionSelfHandAnchor();
      renderer.shadowMap.needsUpdate = true;
    }

    function setWallsVisible(v) {
      wallGroup.visible = !!v;
      renderer.shadowMap.needsUpdate = true;
    }

    // ---- Raycaster Hover & Click Selection on 3D Foreground Hand ----
    function updatePointerFromEvent(ev) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNDC.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(selfHandAnchor.children, true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && obj.userData.handIdx == null) obj = obj.parent;
        hoveredIdx = obj ? obj.userData.handIdx : -1;
      } else {
        hoveredIdx = -1;
      }
      renderer.domElement.style.cursor = hoveredIdx >= 0 ? 'pointer' : 'default';
    }

    renderer.domElement.addEventListener('pointermove', updatePointerFromEvent);
    renderer.domElement.addEventListener('pointerleave', () => { hoveredIdx = -1; });
    renderer.domElement.addEventListener('click', (ev) => {
      updatePointerFromEvent(ev);
      if (hoveredIdx >= 0) {
        selectedIdx = (selectedIdx === hoveredIdx) ? -1 : hoveredIdx;
        if (opts.onSelectTile) opts.onSelectTile(selectedIdx);
      } else {
        selectedIdx = -1;
      }
    });

    // ---- Responsive Resize ----
    function resize() {
      const w = containerEl.clientWidth || 960;
      const h = containerEl.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      positionSelfHandAnchor();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(containerEl);

    // ---- Smooth 60fps Animation Loop ----
    let rafId = 0;
    let t0 = performance.now();
    function animate(now) {
      rafId = requestAnimationFrame(animate);
      const sec = (now - t0) * 0.001;

      // Bob lightweight 3D latest-discard marker smoothly
      if (latestMarkerGroup.visible) {
        latestMarkerGroup.position.y = latestBasePos.y + Math.sin(sec * 5.0) * 0.14;
        arrowCone.rotation.y = sec * 2.2;
        const sc = 0.94 + Math.sin(sec * 5.0) * 0.08;
        haloRing.scale.set(sc, sc, 1);
      }

      // Smooth Y-axis lift & subtle highlight on hovered/selected 3D foreground hand tile
      for (let i = 0; i < handTileNodes.length; i++) {
        const node = handTileNodes[i];
        const targetY = (i === selectedIdx) ? 0.52 : (i === hoveredIdx ? 0.26 : 0);
        node.userData.curY += (targetY - node.userData.curY) * 0.22;
        node.position.y = node.userData.curY;
        const active = (i === selectedIdx || i === hoveredIdx);
        if (node.userData.ivoryMesh) {
          node.userData.ivoryMesh.material.emissive.setHex(i === selectedIdx ? 0x3b2c06 : (active ? 0x1c1604 : 0x000000));
        }
        if (node.userData.faceMesh) {
          node.userData.faceMesh.material.emissive.setHex(i === selectedIdx ? 0x261d04 : (active ? 0x120f02 : 0x000000));
        }
      }

      renderer.render(scene, camera);
    }
    rafId = requestAnimationFrame(animate);

    return {
      renderState,
      setWallsVisible,
      resize,
      selectTile(idx) { selectedIdx = idx; },
      getCamera() { return camera; },
      getScene() { return scene; },
      destroy() {
        cancelAnimationFrame(rafId);
        ro.disconnect();
        renderer.dispose();
      },
    };
  }

  global.HKTableThree = {
    TILE_W, TILE_H, TILE_D,
    createMahjongTable3D,
  };
})(typeof window !== 'undefined' ? window : globalThis);
