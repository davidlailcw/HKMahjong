// True 3D WebGL Hong Kong Mahjong Table Renderer (Three.js) — Mahjong Soul Anime Matte Edition
// Unified physical tile mold (W=1.0, H=1.38, D=0.72), 90-deg Pinwheel Discard Rivers (9x2 = 18 tiles),
// Left-side exposed melds for all 4 seats, FOV 30 edge-to-edge framing (no top wood frame / no side void),
// Bottom-flush 3D foreground self hand, matte anime shaders (zero plastic glare), bold saturated tile art.
(function (global) {
  'use strict';

  const TILE_W = 1.0;
  const TILE_H = 1.38;
  const TILE_D = 0.72;
  const D_IVORY = TILE_D * 0.62; // 0.4464 front warm-ivory body
  const D_BACK  = TILE_D * 0.38; // 0.2736 back anime jade shell

  // ---- High-Contrast Saturated Anime Palette (+30% bolder strokes for distant clarity) ----
  const C_INK   = '#1A1A1A'; // Deep ink black
  const C_RED   = '#C62828'; // Rich vermilion red
  const C_GREEN = '#157A3C'; // Deep emerald green
  const C_BLUE  = '#1A4B8C'; // Deep indigo blue
  const C_GOLD  = '#B88412';
  const C_PINK  = '#C4386A';
  const FACE_BG = '#F3F1E8'; // Warm matte cream-ivory (no glaring #FFFFFF)
  const WAN_CH  = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const FONT_SERIF = '"Kaiti TC","STKaiti","BiauKai","Songti TC","STSong","Noto Serif CJK HK","Noto Serif TC",serif';

  function drawBoldText(ctx, text, x, y, color, strokeW) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = strokeW;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function drawTongCircle(ctx, cx, cy, r, col) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = FACE_BG;
    ctx.fill();
    ctx.lineWidth = Math.max(13, r * 0.29);
    ctx.strokeStyle = col;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.57, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(9, r * 0.19);
    ctx.strokeStyle = col;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.27, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.restore();
  }

  function drawOneTong(ctx) {
    const cx = 256, cy = 353;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 186, 0, Math.PI * 2);
    ctx.fillStyle = FACE_BG;
    ctx.fill();
    ctx.lineWidth = 24;
    ctx.strokeStyle = C_GREEN;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 154, 0, Math.PI * 2);
    ctx.lineWidth = 11;
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 86, cy + Math.sin(a) * 86);
      ctx.lineTo(cx + Math.cos(a) * 144, cy + Math.sin(a) * 144);
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.strokeStyle = C_GREEN;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx + Math.cos(a + Math.PI / 12) * 124, cy + Math.sin(a + Math.PI / 12) * 124, 12, 0, Math.PI * 2);
      ctx.fillStyle = C_GREEN;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, 80, 0, Math.PI * 2);
    ctx.fillStyle = FACE_BG;
    ctx.fill();
    ctx.lineWidth = 15;
    ctx.strokeStyle = C_GREEN;
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.ellipse(0, -40, 20, 32, 0, 0, Math.PI * 2);
      ctx.fillStyle = C_RED;
      ctx.fill();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = FACE_BG;
    ctx.fill();
    ctx.lineWidth = 12;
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
    ctx.fillStyle = FACE_BG;
    ctx.fill();
    ctx.lineWidth = Math.max(15, w * 0.27);
    ctx.strokeStyle = col;
    ctx.stroke();

    // Center bamboo joint notch
    ctx.beginPath();
    ctx.moveTo(-hw + 3, 0);
    ctx.lineTo(hw - 3, 0);
    ctx.lineWidth = Math.max(12, w * 0.22);
    ctx.strokeStyle = col;
    ctx.stroke();
    ctx.restore();
  }

  function drawOneSok(ctx) {
    ctx.save();
    // Stylized jade/red peacock sparrow (一索) with bold anime silhouette
    ctx.fillStyle = C_GREEN;
    ctx.beginPath();
    ctx.ellipse(256, 378, 96, 138, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = FACE_BG;
    ctx.beginPath();
    ctx.ellipse(256, 386, 52, 84, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C_RED;
    ctx.beginPath();
    ctx.arc(256, 196, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = FACE_BG;
    ctx.beginPath();
    ctx.arc(238, 186, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C_INK;
    ctx.beginPath();
    ctx.arc(235, 186, 8, 0, Math.PI * 2);
    ctx.fill();
    // Tail feathers
    ctx.strokeStyle = C_GREEN;
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    for (const dx of [-60, 0, 60]) {
      ctx.beginPath();
      ctx.moveTo(256 + dx * 0.4, 496);
      ctx.lineTo(256 + dx, 598);
      ctx.stroke();
    }
    ctx.strokeStyle = C_RED;
    ctx.lineWidth = 17;
    ctx.beginPath();
    ctx.moveTo(256, 326);
    ctx.lineTo(256, 448);
    ctx.stroke();
    ctx.restore();
  }

  function drawTileGlyph(ctx, kind) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 0..8 萬子 (Ink Black numeral + Rich Vermilion 萬, +30% bold stroke)
    if (kind >= 0 && kind <= 8) {
      ctx.font = `900 232px ${FONT_SERIF}`;
      drawBoldText(ctx, WAN_CH[kind], 256, 206, C_INK, 10);
      ctx.font = `900 244px ${FONT_SERIF}`;
      drawBoldText(ctx, '萬', 256, 498, C_RED, 10);
      return;
    }

    // 9..17 筒子
    if (kind === 9) { drawOneTong(ctx); return; }
    if (kind === 10) {
      drawTongCircle(ctx, 256, 200, 102, C_BLUE);
      drawTongCircle(ctx, 256, 506, 102, C_GREEN);
      return;
    }
    if (kind === 11) {
      drawTongCircle(ctx, 146, 154, 78, C_BLUE);
      drawTongCircle(ctx, 256, 353, 78, C_RED);
      drawTongCircle(ctx, 366, 552, 78, C_GREEN);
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
      drawTongCircle(ctx, 130, 128, 60, C_GREEN);
      drawTongCircle(ctx, 256, 176, 60, C_GREEN);
      drawTongCircle(ctx, 382, 224, 60, C_GREEN);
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
      drawBamboo(ctx, 212, 82, 88, 240, C_GREEN);
      drawBamboo(ctx, 212, 384, 88, 240, C_GREEN);
      return;
    }
    if (kind === 20) {
      drawBamboo(ctx, 212, 80, 88, 236, C_GREEN);
      drawBamboo(ctx, 108, 386, 88, 236, C_GREEN);
      drawBamboo(ctx, 316, 386, 88, 236, C_GREEN);
      return;
    }
    if (kind === 21) {
      drawBamboo(ctx, 118, 82, 86, 240, C_GREEN);
      drawBamboo(ctx, 308, 82, 86, 240, C_GREEN);
      drawBamboo(ctx, 118, 384, 86, 240, C_GREEN);
      drawBamboo(ctx, 308, 384, 86, 240, C_GREEN);
      return;
    }
    if (kind === 22) {
      drawBamboo(ctx, 88, 82, 78, 236, C_GREEN);
      drawBamboo(ctx, 346, 82, 78, 236, C_GREEN);
      drawBamboo(ctx, 217, 235, 78, 236, C_RED);
      drawBamboo(ctx, 88, 388, 78, 236, C_GREEN);
      drawBamboo(ctx, 346, 388, 78, 236, C_GREEN);
      return;
    }
    if (kind === 23) {
      for (const x of [90, 218, 346]) {
        drawBamboo(ctx, x, 82, 78, 240, C_GREEN);
        drawBamboo(ctx, x, 384, 78, 240, C_GREEN);
      }
      return;
    }
    if (kind === 24) {
      drawBamboo(ctx, 218, 68, 76, 168, C_RED);
      for (const y of [266, 468]) {
        drawBamboo(ctx, 90, y, 76, 172, C_BLUE);
        drawBamboo(ctx, 218, y, 76, 172, C_GREEN);
        drawBamboo(ctx, 346, y, 76, 172, C_BLUE);
      }
      return;
    }
    if (kind === 25) {
      drawBamboo(ctx, 84, 82, 68, 228, C_GREEN);
      drawBamboo(ctx, 360, 82, 68, 228, C_GREEN);
      drawBamboo(ctx, 170, 96, 64, 206, C_GREEN, -26);
      drawBamboo(ctx, 278, 96, 64, 206, C_GREEN, 26);
      drawBamboo(ctx, 84, 396, 68, 228, C_GREEN);
      drawBamboo(ctx, 360, 396, 68, 228, C_GREEN);
      drawBamboo(ctx, 170, 404, 64, 206, C_GREEN, 26);
      drawBamboo(ctx, 278, 404, 64, 206, C_GREEN, -26);
      return;
    }
    if (kind === 26) {
      for (const y of [72, 268, 468]) {
        drawBamboo(ctx, 90, y, 76, 168, C_BLUE);
        drawBamboo(ctx, 218, y, 76, 168, C_RED);
        drawBamboo(ctx, 346, y, 76, 168, C_GREEN);
      }
      return;
    }

    // 27..30 風牌 (Deep Ink Black)
    if (kind >= 27 && kind <= 30) {
      const ch = ['東', '南', '西', '北'][kind - 27];
      ctx.font = `900 352px ${FONT_SERIF}`;
      drawBoldText(ctx, ch, 256, 372, C_INK, 12);
      return;
    }
    // 31..33 三元牌
    if (kind === 31) {
      ctx.font = `900 368px ${FONT_SERIF}`;
      drawBoldText(ctx, '中', 256, 374, C_RED, 12);
      return;
    }
    if (kind === 32) {
      ctx.font = `900 352px ${FONT_SERIF}`;
      drawBoldText(ctx, '發', 256, 372, C_GREEN, 12);
      return;
    }
    if (kind === 33) {
      ctx.strokeStyle = C_BLUE;
      ctx.lineWidth = 34;
      ctx.beginPath();
      ctx.roundRect(92, 102, 328, 502, 34);
      ctx.stroke();
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.roundRect(136, 146, 240, 414, 18);
      ctx.stroke();
      return;
    }

    // 34..41 花牌
    const flowers = [
      ['1','春',C_RED], ['2','夏',C_RED], ['3','秋',C_RED], ['4','冬',C_RED],
      ['1','梅',C_BLUE], ['2','蘭',C_BLUE], ['3','菊',C_BLUE], ['4','竹',C_BLUE],
    ];
    const [num, ch, col] = flowers[kind - 34] || ['1','花',C_PINK];
    ctx.font = '900 112px ui-sans-serif, -apple-system, sans-serif';
    drawBoldText(ctx, num, 408, 132, col, 4);
    ctx.fillStyle = kind < 38 ? C_PINK : C_GOLD;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(138 + Math.cos(a) * 28, 146 + Math.sin(a) * 28, 19, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = `900 292px ${FONT_SERIF}`;
    drawBoldText(ctx, ch, 276, 466, col, 10);
  }

  function createTileFaceTexture(THREE, kind, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 706;
    const ctx = cv.getContext('2d');

    // Warm matte cream-ivory (#F3F1E8), NO pure #FFFFFF glare
    const grad = ctx.createLinearGradient(0, 0, 0, 706);
    grad.addColorStop(0, '#F5F3EA');
    grad.addColorStop(0.7, '#F3F1E8');
    grad.addColorStop(1, '#E8E4D7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 706);

    // Fine manga/anime warm-gray outer seam outline (~2px equivalent on screen)
    ctx.strokeStyle = '#9D9688';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 498, 692);

    // Delicate recessed bevel inner line
    ctx.strokeStyle = 'rgba(155, 148, 134, 0.42)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(22, 22, 468, 662, 28);
    ctx.stroke();

    drawTileGlyph(ctx, kind);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 8;
    tex.needsUpdate = true;
    return tex;
  }

  // Subtle manga seam texture for ivory sides & emerald backs so adjacent tiles have clean separation lines
  function createTileSideTexture(THREE, baseHex, edgeHex, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = edgeHex;
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, 244, 244);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 4;
    return tex;
  }

  function createFeltTexture(THREE, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 1024;
    const ctx = cv.getContext('2d');

    // Clean matte anime Mahjong Soul emerald-teal felt with baked soft outer vignette (NO spotlight glare)
    const rg = ctx.createRadialGradient(512, 500, 120, 512, 512, 720);
    rg.addColorStop(0, '#1f7b65');
    rg.addColorStop(0.58, '#176452');
    rg.addColorStop(0.86, '#114d3f');
    rg.addColorStop(1, '#0b382e');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle matte cloth weave
    ctx.fillStyle = 'rgba(255,255,255,0.014)';
    for (let i = 0; i < 5200; i++) {
      const x = (i * 73) % 1024;
      const y = (i * 197 + ((i * 13) % 37)) % 1024;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.02)';
    for (let i = 0; i < 3800; i++) {
      const x = (i * 131 + 19) % 1024;
      const y = (i * 251 + 7) % 1024;
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle inner court seam & corner diagonals (framing the 12.2x12.2 pinwheel zone cleanly)
    ctx.strokeStyle = 'rgba(6, 36, 29, 0.42)';
    ctx.lineWidth = 4;
    ctx.strokeRect(156, 156, 712, 712);
    ctx.strokeStyle = 'rgba(135, 228, 200, 0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(160, 160, 704, 704);

    ctx.strokeStyle = 'rgba(6, 36, 29, 0.28)';
    ctx.lineWidth = 3;
    const corners = [[156,156,396,396],[868,156,628,396],[156,868,396,628],[868,868,628,628]];
    for (const [x1,y1,x2,y2] of corners) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }

    // Faint embossed watermark above compass
    ctx.save();
    ctx.font = `900 50px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(6, 36, 28, 0.26)';
    ctx.fillText('香 港 麻 雀', 512, 342);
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
    g.addColorStop(0, '#4f2410');
    g.addColorStop(0.5, '#663118');
    g.addColorStop(1, '#431c0b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.10)' : 'rgba(255,205,155,0.03)';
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

    // Clean matte dark slate compass plate
    ctx.fillStyle = '#1b2228';
    ctx.fillRect(0, 0, 512, 512);
    const rg = ctx.createRadialGradient(256, 256, 40, 256, 256, 268);
    rg.addColorStop(0, '#2c3640');
    rg.addColorStop(0.75, '#1e262e');
    rg.addColorStop(1, '#141a20');
    ctx.fillStyle = rg;
    ctx.fillRect(14, 14, 484, 484);

    // Warm satin-gold inner frame
    ctx.strokeStyle = 'rgba(222, 186, 98, 0.78)';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, 472, 472);

    // Active turn & dealer LED bars
    const activeSeat = info.activeSeat != null ? info.activeSeat : 0;
    const dealerSeat = info.dealerSeat != null ? info.dealerSeat : 2;
    const barDefs = [
      { seat: 0, x: 136, y: 468, w: 240, h: 12 }, // Bottom
      { seat: 1, x: 468, y: 136, w: 12, h: 240 }, // Right
      { seat: 2, x: 136, y: 32,  w: 240, h: 12 }, // Top
      { seat: 3, x: 32,  y: 136, w: 12, h: 240 }, // Left
    ];
    for (const b of barDefs) {
      if (b.seat === activeSeat) {
        ctx.fillStyle = '#facc15';
        ctx.shadowColor = '#facc15';
        ctx.shadowBlur = 14;
      } else if (b.seat === dealerSeat) {
        ctx.fillStyle = '#ef4444';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 10;
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.shadowBlur = 0;
      }
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }
    ctx.shadowBlur = 0;

    // 4 Directional Wind Labels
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

    // Center LCD readout
    ctx.beginPath();
    ctx.arc(256, 256, 114, 0, Math.PI * 2);
    ctx.fillStyle = '#092229';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#526270';
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = `900 38px ${FONT_SERIF}`;
    ctx.fillText(info.roundLabel || '南圈西局', 256, 224);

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
    scene.background = new THREE.Color(0x2d1409); // Warm dark mahogany fallback (never harsh black)

    const w0 = containerEl.clientWidth || 1280;
    const h0 = containerEl.clientHeight || 720;

    // FOV ~30 edge-to-edge Mahjong Soul framing (crops top wood rail, fills 85~90% width with felt)
    const camera = new THREE.PerspectiveCamera(30, w0 / h0, 0.5, 140);

    function applyAdaptiveCamera(aspect) {
      // Base 16:9 framing: FOV = 30, pos = [0, 26.8, 24.4], lookAt = [0, 0, 2.05]
      // Top edge slices cleanly inside green felt (wood rail at z=-14.0 cropped out),
      // while leaving a clean ~8% green felt band between bottom 3D wall and bottom-flush self hand.
      const baseFov = aspect > 1.9 ? Math.max(28.5, 30 - (aspect - 1.9) * 3.5) : 30;
      camera.fov = baseFov;
      camera.aspect = aspect;
      const distScale = baseFov < 30 ? (30 / baseFov) * 0.985 : 1.0;
      camera.position.set(0, 26.8 * distScale, 24.4 * distScale);
      camera.lookAt(0, 0, 2.05);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    applyAdaptiveCamera(w0 / h0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w0, h0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    // Crisp, clean anime illustration output: NoToneMapping (0) + SRGBColorSpace (no gray wash or glare)
    renderer.toneMapping = THREE.NoToneMapping != null ? THREE.NoToneMapping : 0;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    containerEl.innerHTML = '';
    containerEl.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 8;

    // ---- Soft Even Anime Daylight (Zero harsh specular spots, gentle ~22% soft contact shadows) ----
    // Calibrated so #F3F1E8 tile faces read bright warm cream-ivory without clipping to #FFFFFF.
    const hemi = new THREE.HemisphereLight(0xffffff, 0xc8d8d0, 1.08);
    scene.add(hemi);

    const dirKey = new THREE.DirectionalLight(0xfffaf2, 0.42);
    dirKey.position.set(6, 30, 11);
    dirKey.castShadow = true;
    dirKey.shadow.mapSize.width = 2048;
    dirKey.shadow.mapSize.height = 2048;
    dirKey.shadow.camera.near = 10;
    dirKey.shadow.camera.far = 65;
    dirKey.shadow.camera.left = -18.5;
    dirKey.shadow.camera.right = 18.5;
    dirKey.shadow.camera.top = 18.5;
    dirKey.shadow.camera.bottom = -18.5;
    dirKey.shadow.bias = -0.00045;
    dirKey.shadow.radius = 3.4;
    scene.add(dirKey);

    // ---- 100% Matte Felt (MeshLambertMaterial, zero specular) + Soft Contact Shadow Overlay ----
    const FELT_HALF_X = 14.3;
    const FELT_HALF_Z = 14.0;
    const feltMat = new THREE.MeshLambertMaterial({
      map: createFeltTexture(THREE, maxAniso),
    });
    const feltMesh = new THREE.Mesh(new THREE.PlaneGeometry(FELT_HALF_X * 2, FELT_HALF_Z * 2), feltMat);
    feltMesh.rotation.x = -Math.PI / 2;
    feltMesh.position.y = 0;
    feltMesh.receiveShadow = false; // Handled by dedicated 22%-opacity soft shadow plane right above!
    scene.add(feltMesh);

    const shadowOverlayMat = new THREE.ShadowMaterial({
      color: 0x041d17,
      opacity: 0.22,
    });
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(FELT_HALF_X * 2, FELT_HALF_Z * 2), shadowOverlayMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.004;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    // ---- 100% Matte Mahogany Wood Rails (Zero oil sheen; wide outer bevel eliminates left/right black void) ----
    const woodMat = new THREE.MeshLambertMaterial({
      map: createWoodTexture(THREE, maxAniso),
    });
    const outerDeckMat = new THREE.MeshLambertMaterial({
      color: 0x3a190a,
    });
    // Top & Bottom rails (top rail is cleanly cropped above viewport)
    const railHGeo = new THREE.RoundedBoxGeometry((FELT_HALF_X + 2.0) * 2, 0.58, 2.0, 3, 0.08);
    for (const z of [-(FELT_HALF_Z + 1.0), FELT_HALF_Z + 1.0]) {
      const m = new THREE.Mesh(railHGeo, woodMat);
      m.position.set(0, 0.29, z);
      m.receiveShadow = false;
      scene.add(m);
    }
    // Left & Right rails slicing diagonally off screen corners
    const railVGeo = new THREE.RoundedBoxGeometry(2.0, 0.58, FELT_HALF_Z * 2 + 0.4, 3, 0.08);
    for (const x of [-(FELT_HALF_X + 1.0), FELT_HALF_X + 1.0]) {
      const m = new THREE.Mesh(railVGeo, woodMat);
      m.position.set(x, 0.29, 0);
      m.receiveShadow = false;
      scene.add(m);
    }
    // Wide matte mahogany side table apron extending to ±28 so zero black void appears on ultra-wide screens
    const apronVGeo = new THREE.BoxGeometry(12.0, 0.42, 34.0);
    for (const x of [-(FELT_HALF_X + 7.9), FELT_HALF_X + 7.9]) {
      const a = new THREE.Mesh(apronVGeo, outerDeckMat);
      a.position.set(x, 0.21, 0);
      scene.add(a);
    }
    // Matte gold inner border lip
    const goldMat = new THREE.MeshLambertMaterial({ color: 0xc29642 });
    const lipHGeo = new THREE.BoxGeometry(FELT_HALF_X * 2 + 0.2, 0.06, 0.1);
    const lipVGeo = new THREE.BoxGeometry(0.1, 0.06, FELT_HALF_Z * 2 + 0.2);
    for (const z of [-FELT_HALF_Z, FELT_HALF_Z]) {
      const l = new THREE.Mesh(lipHGeo, goldMat); l.position.set(0, 0.03, z); scene.add(l);
    }
    for (const x of [-FELT_HALF_X, FELT_HALF_X]) {
      const l = new THREE.Mesh(lipVGeo, goldMat); l.position.set(x, 0.03, 0); scene.add(l);
    }

    // ---- Center Wind Compass Dial at (0, 0.05, 0), size 6.0 x 6.0 (±3.0) ----
    const compassBaseGeo = new THREE.RoundedBoxGeometry(6.0, 0.14, 6.0, 3, 0.08);
    const compassBaseMat = new THREE.MeshLambertMaterial({ color: 0x1e262e });
    const compassBase = new THREE.Mesh(compassBaseGeo, compassBaseMat);
    compassBase.position.set(0, 0.05, 0);
    compassBase.castShadow = true;
    scene.add(compassBase);

    const compassFaceMat = new THREE.MeshLambertMaterial({});
    const compassFace = new THREE.Mesh(new THREE.PlaneGeometry(5.78, 5.78), compassFaceMat);
    compassFace.rotation.x = -Math.PI / 2;
    compassFace.position.set(0, 0.125, 0);
    scene.add(compassFace);

    // ---- Unified Single Physical Mahjong Tile Mold (W=1.0, H=1.38, D=0.72) — Anime Matte ----
    const ivoryGeo = new THREE.RoundedBoxGeometry(TILE_W, TILE_H, D_IVORY + 0.025, 3, 0.065);
    const backGeo  = new THREE.RoundedBoxGeometry(TILE_W, TILE_H, D_BACK + 0.025, 3, 0.065);
    const faceGeo  = new THREE.PlaneGeometry(TILE_W * 0.91, TILE_H * 0.91);

    // Matte Lambert materials with fine manga seam edge textures so neighboring tiles have crisp outlines
    const ivoryMat = new THREE.MeshLambertMaterial({
      map: createTileSideTexture(THREE, '#F3F1E8', '#B8B0A0', maxAniso),
    });
    const backMat = new THREE.MeshLambertMaterial({
      map: createTileSideTexture(THREE, '#23944C', '#145C2E', maxAniso),
    });
    const faceMatCache = new Map();

    function getFaceMat(kind, cloneForHighlight = false) {
      if (!faceMatCache.has(kind)) {
        const tex = createTileFaceTexture(THREE, kind, maxAniso);
        faceMatCache.set(kind, new THREE.MeshLambertMaterial({ map: tex }));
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
      ivory.receiveShadow = false;
      grp.add(ivory);

      const back = new THREE.Mesh(backGeo, backMat);
      back.position.z = -(TILE_D - D_BACK) / 2; // -0.2232
      back.castShadow = !options.noShadow;
      back.receiveShadow = false;
      grp.add(back);

      if (kind != null && kind >= 0) {
        const face = new THREE.Mesh(faceGeo, getFaceMat(kind, !!options.cloneBody));
        face.position.z = TILE_D / 2 + 0.015;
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

    // Lightweight 3D floating marker above latest discard (clean anime golden arrow + halo)
    const latestMarkerGroup = new THREE.Group();
    const arrowMat = new THREE.MeshLambertMaterial({
      color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.45,
    });
    const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.50, 4), arrowMat);
    arrowCone.rotation.x = Math.PI;
    arrowCone.position.y = 0.36;
    latestMarkerGroup.add(arrowCone);

    const haloMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
    const haloRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.69, 32), haloMat);
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = -0.34;
    latestMarkerGroup.add(haloRing);
    latestMarkerGroup.visible = false;
    scene.add(latestMarkerGroup);

    // Foreground 3D Self Hand Group (attached to camera space, exact 1.0 physical scale, FLUSH TO BOTTOM!)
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
      // Exact scale = 1.0 (unified tile mold, ZERO rescaling!)
      // Distance d = 20.6 gives chunky tactile tiles + generous green felt band below bottom 3D wall.
      const baseD = 20.6;
      const tanHalfV = Math.tan((camera.fov * Math.PI) / 360);
      const halfH = baseD * tanHalfV;
      const halfW = halfH * camera.aspect;
      const reqHalfW = 8.4;
      const effD = halfW < reqHalfW ? baseD * (reqHalfW / Math.max(4, halfW)) : baseD;

      // Backward tilt ~16 deg (0.28 rad) so player sees crystal-clear tile face AND top white/green thickness
      const tilt = 0.28;
      // Solve exact camera-local Y so the FRONT-BOTTOM ivory edge (y = -H/2, z = +D/2) sits FLUSH at NDC Y = -1.002
      // -> ZERO green felt gap below hand tiles, 100% of tile face & top bevel completely visible!
      const yFB = -(TILE_H / 2) * Math.cos(tilt) - (TILE_D / 2) * Math.sin(tilt);
      const zFB = -(TILE_H / 2) * Math.sin(tilt) + (TILE_D / 2) * Math.cos(tilt);
      const depthFB = effD - zFB;
      const flushNdcY = -1.002;
      const anchorY = flushNdcY * depthFB * tanHalfV - yFB;

      selfHandAnchor.position.set(0, anchorY, -effD);
      selfHandAnchor.rotation.set(tilt, 0, 0);
    }

    function clearGroup(grp) {
      while (grp.children.length > 0) {
        grp.remove(grp.children[grp.children.length - 1]);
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

      const stepW = TILE_W + 0.015; // Tight crisp manga seam spacing (1.015)

      // 2. Pinwheel Discard Rivers (9 tiles/row, 2 rows = 18 tiles interlocking into 12.14x12.14 square!)
      // Local seat coordinates (facing center -Z):
      //   localX: left edge -6.05 -> right edge +3.00 (9 tiles, center -5.55 + col * 1.006)
      //   localZ: row 0 inner edge +3.25 (center +3.94), row 1 inner edge +4.69 (center +5.38), row 2 (+6.82)
      const pinStepX = 1.006;
      const pinStartCenterX = -6.05 + TILE_W / 2; // -5.55 (rightmost col 8 right edge = +2.998 ≈ +3.00!)
      const pinRowZ = [3.25 + TILE_H / 2, 4.69 + TILE_H / 2, 6.13 + TILE_H / 2]; // 3.94, 5.38, 6.82
      const seatRotY = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

      latestMarkerGroup.visible = false;
      for (let s = 0; s < 4; s++) {
        const arr = (data.discards && data.discards[s]) || [];
        const theta = seatRotY[s];
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        arr.slice(0, 27).forEach((kind, idx) => {
          const row = Math.floor(idx / 9);
          const col = idx % 9;
          const lx = pinStartCenterX + col * pinStepX;
          const lz = pinRowZ[Math.min(row, 2)] + (row > 2 ? (row - 2) * 1.44 : 0);

          // Rotate (lx, lz) around Y by theta: wx = lx*cos + lz*sin, wz = -lx*sin + lz*cos
          const wx = lx * cosT + lz * sinT;
          const wz = -lx * sinT + lz * cosT;

          const t = buildTileMesh(kind);
          t.rotation.order = 'YXZ';
          t.rotation.x = -Math.PI / 2;
          t.rotation.y = theta;
          t.position.set(wx, TILE_D / 2, wz);
          dynamicTableGroup.add(t);

          if (data.latestDiscard && data.latestDiscard.seat === s && idx === arr.length - 1) {
            latestBasePos.set(wx, TILE_D + 0.50, wz);
            latestMarkerGroup.position.copy(latestBasePos);
            latestMarkerGroup.visible = true;
          }
        });
      }

      // 3. Toggleable 3D Double-Tier Tile Walls Pulled Inward to Distance 8.2 (clean gap outside 6.07 pinwheel!)
      wallGroup.visible = data.showWalls !== false;
      const WALL_DIST = 8.2;
      const wallStacksPerSide = 15; // 15 * 1.01 = 15.15 (half-span 7.575, zero corner collision!)
      const wallStepW = 1.01;
      const wallSpanStart = -((wallStacksPerSide - 1) * wallStepW) / 2;
      const wallDef = [
        { side: 0, rotY: 0,            posFn: (a) => [a, WALL_DIST],   skipStart: 1, skipEnd: 2 },
        { side: 1, rotY: Math.PI / 2,  posFn: (a) => [WALL_DIST, -a],  skipStart: 0, skipEnd: 6 },
        { side: 2, rotY: Math.PI,      posFn: (a) => [-a, -WALL_DIST], skipStart: 5, skipEnd: 0 },
        { side: 3, rotY: -Math.PI / 2, posFn: (a) => [-WALL_DIST, a],  skipStart: 0, skipEnd: 4 },
      ];
      for (const wd of wallDef) {
        for (let k = 0; k < wallStacksPerSide; k++) {
          if (k < wd.skipStart || k >= wallStacksPerSide - wd.skipEnd) continue;
          const a = wallSpanStart + k * wallStepW;
          const [wx, wz] = wd.posFn(a);
          for (let tier = 0; tier < 2; tier++) {
            if (wd.side === 2 && k === wd.skipStart && tier === 1) continue;
            const wt = buildTileMesh(-1);
            wt.rotation.order = 'YXZ';
            wt.rotation.x = Math.PI / 2;
            wt.rotation.y = wd.rotY;
            wt.position.set(wx, tier === 0 ? TILE_D / 2 : TILE_D * 1.5, wz);
            wallGroup.add(wt);
          }
        }
      }

      // 4. Three Opponent Standing Concealed Hands (shifted slightly toward each opponent's RIGHT so their LEFT holds melds!)
      const oppCounts = data.oppHandCounts || [0, 7, 7, 7];
      const meldsBySeat = data.melds || [[], [], [], []];
      const oppSpecs = [
        // Top (Seat 2, -Z): melds are on Top-Right (+X), so standing rack shifts slightly toward -X (offsetAlong = +3.2 since -a)
        { seat: 2, rotY: Math.PI,      posFn: (a) => [-a, -11.3], offsetAlong: (meldsBySeat[2].length > 0 ? 3.2 : 0) },
        // Right (Seat 1, +X): melds are on Bottom-Right (+Z), so standing rack shifts slightly toward -Z (offsetAlong = +3.2 since -a)
        { seat: 1, rotY: Math.PI / 2,  posFn: (a) => [12.0, -a],  offsetAlong: (meldsBySeat[1].length > 0 ? 3.2 : 0) },
        // Left (Seat 3, -X): melds are on Top-Left (-Z), so standing rack shifts slightly toward +Z (offsetAlong = +2.4 since +a)
        { seat: 3, rotY: -Math.PI / 2, posFn: (a) => [-12.0, a],  offsetAlong: (meldsBySeat[3].length > 0 ? 2.4 : 0) },
      ];
      for (const os of oppSpecs) {
        const cnt = oppCounts[os.seat] || 7;
        const hasDrawn = data.activeSeat === os.seat;
        const mainCnt = hasDrawn ? Math.max(0, cnt - 1) : cnt;
        const totalSpan = mainCnt * stepW + (hasDrawn ? stepW + 0.42 : 0);
        const startA = os.offsetAlong - totalSpan / 2 + TILE_W / 2;
        for (let i = 0; i < cnt; i++) {
          const isDrawn = hasDrawn && i === cnt - 1;
          const a = startA + i * stepW + (isDrawn ? 0.42 : 0);
          const [ox, oz] = os.posFn(a);
          const st = buildTileMesh(-1);
          st.rotation.order = 'YXZ';
          st.rotation.x = 0;
          st.rotation.y = os.rotY;
          st.position.set(ox, TILE_H / 2, oz);
          dynamicTableGroup.add(st);
        }
      }

      // 5. Four-Player Exposed Melds — UNIFIED ON EACH PLAYER'S OWN LEFT-HAND SIDE (Strictly inside felt & clear of walls & HUD!)
      const meldGap = 0.24;

      // Seat 0 (Self, Bottom): Left-hand side = Screen Bottom-Left (z = +10.8, x starts at -11.4 moving +X)
      // Aligned harmoniously with bottom-flush Self Hand and well clear of bottom wall (z = 8.2, outer 8.89)!
      let cursor = -11.4;
      for (const m of meldsBySeat[0]) {
        for (const k of m) {
          const mt = buildTileMesh(k);
          mt.rotation.order = 'YXZ';
          mt.rotation.x = -Math.PI / 2;
          mt.rotation.y = 0;
          mt.position.set(cursor, TILE_D / 2, 10.8);
          dynamicTableGroup.add(mt);
          cursor += stepW;
        }
        cursor += meldGap;
      }

      // Seat 1 (Right, +X): Left-hand side = Table Bottom-Right (x = +11.6, z starts at +7.2 moving -Z, clear of bottom-right action dock!)
      cursor = 7.2;
      for (const m of meldsBySeat[1]) {
        for (const k of m) {
          const mt = buildTileMesh(k);
          mt.rotation.order = 'YXZ';
          mt.rotation.x = -Math.PI / 2;
          mt.rotation.y = Math.PI / 2;
          mt.position.set(11.6, TILE_D / 2, cursor);
          dynamicTableGroup.add(mt);
          cursor -= stepW;
        }
        cursor -= meldGap;
      }

      // Seat 2 (Top, -Z): Left-hand side = Table Top-Right (z = -11.3, x starts at +9.6 moving -X, leaving open green pocket for Top HUD card!)
      cursor = 9.6;
      for (const m of meldsBySeat[2]) {
        for (const k of m) {
          const mt = buildTileMesh(k);
          mt.rotation.order = 'YXZ';
          mt.rotation.x = -Math.PI / 2;
          mt.rotation.y = Math.PI;
          mt.position.set(cursor, TILE_D / 2, -11.3);
          dynamicTableGroup.add(mt);
          cursor -= stepW;
        }
        cursor -= meldGap;
      }

      // Seat 3 (Left, -X): Left-hand side = Table Top-Left (x = -11.6, z starts at -10.5 moving +Z)
      cursor = -10.5;
      for (const m of meldsBySeat[3]) {
        for (const k of m) {
          const mt = buildTileMesh(k);
          mt.rotation.order = 'YXZ';
          mt.rotation.x = -Math.PI / 2;
          mt.rotation.y = -Math.PI / 2;
          mt.position.set(-11.6, TILE_D / 2, cursor);
          dynamicTableGroup.add(mt);
          cursor += stepW;
        }
        cursor += meldGap;
      }

      // 6. Foreground 3D Self Hand (SAME 1.0 x 1.38 x 0.72 physical mold, FLUSH to bottom edge!)
      // Shifted cleanly to center-right proportional to Self's bottom-left melds so melds & hand coordinate harmoniously.
      const hand = data.selfHand || [];
      const hasDrawnSelf = data.selfHasDrawn && hand.length >= 2;
      const totalHandW = hand.length * stepW + (hasDrawnSelf ? 0.40 : 0);
      const selfMeldCount = meldsBySeat[0] ? meldsBySeat[0].length : 0;
      const shiftX = selfMeldCount > 0 ? Math.min(4.2, selfMeldCount * 1.15) : 0;
      const hStartX = shiftX - totalHandW / 2 + TILE_W / 2;

      hand.forEach((kind, idx) => {
        const isDrawn = hasDrawnSelf && idx === hand.length - 1;
        const hx = hStartX + idx * stepW + (isDrawn ? 0.40 : 0);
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
        if (opts.onSelectTile) opts.onSelectTile(-1);
      }
    });

    // ---- Responsive Resize ----
    function resize() {
      const w = containerEl.clientWidth || 1280;
      const h = containerEl.clientHeight || 720;
      applyAdaptiveCamera(w / h);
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

      if (latestMarkerGroup.visible) {
        latestMarkerGroup.position.y = latestBasePos.y + Math.sin(sec * 5.0) * 0.13;
        arrowCone.rotation.y = sec * 2.2;
        const sc = 0.94 + Math.sin(sec * 5.0) * 0.08;
        haloRing.scale.set(sc, sc, 1);
      }

      // Smooth Y-axis lift ONLY on hovered/selected 3D foreground hand tile
      for (let i = 0; i < handTileNodes.length; i++) {
        const node = handTileNodes[i];
        const targetY = (i === selectedIdx) ? 0.50 : (i === hoveredIdx ? 0.24 : 0);
        node.userData.curY += (targetY - node.userData.curY) * 0.24;
        node.position.y = node.userData.curY;
        const active = (i === selectedIdx || i === hoveredIdx);
        if (node.userData.ivoryMesh) {
          node.userData.ivoryMesh.material.emissive.setHex(i === selectedIdx ? 0x2c2206 : (active ? 0x161204 : 0x000000));
        }
        if (node.userData.faceMesh) {
          node.userData.faceMesh.material.emissive.setHex(i === selectedIdx ? 0x1f1805 : (active ? 0x100c03 : 0x000000));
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
