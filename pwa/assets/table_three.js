// True 3D WebGL Hong Kong Mahjong Table Renderer (Three.js) — Mahjong Soul Anime Matte Edition (v15)
// - Unified physical tile mold (W=1.0, H=1.38, D=0.72), 90-deg Pinwheel Discard Rivers (9x2 = 18 tiles)
// - Left-side exposed melds & flowers for all 4 seats, FOV 30 edge-to-edge framing, bottom-flush 3D hand
// - Persistent tileId-keyed 3D self-hand pool (ZERO teleporting!):
//     * Full-hand smooth horizontal sort slide (260ms cubic ease-out)
//     * Single-tile 3-stage arc insertion (200ms sibling parting + 320ms lift -> glide -> drop-in)
//     * 0.35 * W gap for newly drawn 14th tile
// - Contextual 3D claimable discard highlight:
//     * Base golden breathing glow frame (#FFD84D at y = 0.02)
//     * Top floating bouncing golden inverted triangle (▼, #FFE066)
// - Real-time same-tile lookup highlight (#38BDF8 icy cyan tint + crisp cyan rim on all visible river & open-meld matches)
(function (global) {
  'use strict';

  const TILE_W = 1.0;
  const TILE_H = 1.38;
  const TILE_D = 0.72;
  const D_IVORY = TILE_D * 0.62;
  const D_BACK  = TILE_D * 0.38;

  // ---- High-Contrast Saturated Anime Palette ----
  const C_INK   = '#1A1A1A';
  const C_RED   = '#C62828';
  const C_GREEN = '#157A3C';
  const C_BLUE  = '#1A4B8C';
  const C_GOLD  = '#B88412';
  const C_PINK  = '#C4386A';
  const FACE_BG = '#FCFBF8';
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

    if (kind >= 0 && kind <= 8) {
      ctx.font = `900 232px ${FONT_SERIF}`;
      drawBoldText(ctx, WAN_CH[kind], 256, 206, C_INK, 10);
      ctx.font = `900 244px ${FONT_SERIF}`;
      drawBoldText(ctx, '萬', 256, 498, C_RED, 10);
      return;
    }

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

    if (kind >= 27 && kind <= 30) {
      const ch = ['東', '南', '西', '北'][kind - 27];
      ctx.font = `900 352px ${FONT_SERIF}`;
      drawBoldText(ctx, ch, 256, 372, C_INK, 12);
      return;
    }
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

  function createTileFaceTexture(THREE, kind, maxAniso, cyanHighlight = false) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 706;
    const ctx = cv.getContext('2d');

    if (cyanHighlight) {
      const grad = ctx.createLinearGradient(0, 0, 0, 706);
      grad.addColorStop(0, '#E2F6FF');
      grad.addColorStop(0.65, '#C8EEFF');
      grad.addColorStop(1, '#ADE3FE');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 706);

      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.roundRect(10, 10, 492, 686, 36);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.80)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(24, 24, 464, 658, 26);
      ctx.stroke();
    } else {
      // Seamless pure ivory-white matching ivoryMat (#FCFBF8) with zero abrupt dark border
      ctx.fillStyle = FACE_BG;
      ctx.fillRect(0, 0, 512, 706);
    }

    drawTileGlyph(ctx, kind);

    if (cyanHighlight) {
      // Soft icy-cyan glaze tint over face so matching tiles jump out instantly without clashing with golden claim glow
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.fillRect(0, 0, 512, 706);
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 8;
    tex.needsUpdate = true;
    return tex;
  }

  function createTileBackTexture(THREE, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 352;
    const ctx = cv.getContext('2d');

    // Deep emerald outer edge shadow so adjacent tiles never blend into one solid green bar
    ctx.fillStyle = '#07361a';
    ctx.fillRect(0, 0, 256, 352);

    // Outer chamfer bevel rim
    ctx.fillStyle = '#0e582c';
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 332, 26);
    ctx.fill();

    // Rich glossy-matte jade back surface with vertical depth gradient
    const grad = ctx.createLinearGradient(0, 18, 0, 334);
    grad.addColorStop(0, '#28a656');
    grad.addColorStop(0.45, '#1d8a45');
    grad.addColorStop(1, '#126430');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(18, 18, 220, 316, 20);
    ctx.fill();

    // Subtle crisp top-inner bevel highlight + dark bottom-inner rim for 3D pillowed tile silhouette
    ctx.strokeStyle = 'rgba(187, 247, 208, 0.34)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(23, 23, 210, 306, 17);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(4, 38, 18, 0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 336, 28);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 8;
    tex.needsUpdate = true;
    return tex;
  }

  function createPeekCueTexture(THREE, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 352;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#1f8a46';
    ctx.fillRect(0, 0, 256, 352);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, 236, 332);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 84px ${FONT_SERIF}`;
    ctx.fillStyle = 'rgba(255, 250, 210, 0.85)';
    ctx.fillText('雀', 128, 142);
    ctx.font = '900 32px -apple-system, sans-serif';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('▲ 搓牌', 128, 254);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 4;
    return tex;
  }

  // Reference Image 1: Golden soft-edge breathing rectangular base glow frame (#FFD84D)
  function createGoldenBaseFrameTexture(THREE) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 320;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 256, 320);

    // Outer soft golden bloom
    ctx.save();
    ctx.shadowColor = '#FFD84D';
    ctx.shadowBlur = 28;
    ctx.strokeStyle = '#FFE066';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.roundRect(26, 26, 204, 268, 24);
    ctx.stroke();

    // Crisp bright inner golden rim
    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#FFF3B0';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(30, 30, 196, 260, 20);
    ctx.stroke();
    ctx.restore();

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Reference Image 2: Bright glowing golden inverted triangle indicator (▼, #FFE066)
  function createGoldenTriangleTexture(THREE) {
    const cv = document.createElement('canvas');
    cv.width = 160;
    cv.height = 140;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 160, 140);

    ctx.save();
    ctx.shadowColor = '#FFD84D';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.moveTo(22, 24);
    ctx.lineTo(138, 24);
    ctx.lineTo(80, 114);
    ctx.closePath();
    const g = ctx.createLinearGradient(80, 24, 80, 114);
    g.addColorStop(0, '#FFF8C9');
    g.addColorStop(0.5, '#FFE066');
    g.addColorStop(1, '#F5B700');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#FFFBEB';
    ctx.stroke();
    ctx.restore();

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createFeltTexture(THREE, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 1024;
    const ctx = cv.getContext('2d');

    const rg = ctx.createRadialGradient(512, 500, 120, 512, 512, 720);
    rg.addColorStop(0, '#1f7b65');
    rg.addColorStop(0.58, '#176452');
    rg.addColorStop(0.86, '#114d3f');
    rg.addColorStop(1, '#0b382e');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 1024, 1024);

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

    ctx.fillStyle = '#1b2228';
    ctx.fillRect(0, 0, 512, 512);
    const rg = ctx.createRadialGradient(256, 256, 40, 256, 256, 268);
    rg.addColorStop(0, '#2c3640');
    rg.addColorStop(0.75, '#1e262e');
    rg.addColorStop(1, '#141a20');
    ctx.fillStyle = rg;
    ctx.fillRect(14, 14, 484, 484);

    ctx.strokeStyle = 'rgba(222, 186, 98, 0.78)';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, 472, 472);

    const activeSeat = info.activeSeat != null ? info.activeSeat : 0;
    const dealerSeat = info.dealerSeat != null ? info.dealerSeat : 2;
    const barDefs = [
      { seat: 0, x: 136, y: 468, w: 240, h: 12 },
      { seat: 1, x: 468, y: 136, w: 12, h: 240 },
      { seat: 2, x: 136, y: 32,  w: 240, h: 12 },
      { seat: 3, x: 32,  y: 136, w: 12, h: 240 },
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

    ctx.beginPath();
    ctx.arc(256, 256, 114, 0, Math.PI * 2);
    ctx.fillStyle = '#092229';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#526270';
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = `900 34px ${FONT_SERIF}`;
    ctx.fillText(info.roundLabel || '東一局', 256, 224);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '900 50px ui-monospace, "SF Mono", monospace';
    ctx.fillText(`餘 ${info.wallLeft != null ? info.wallLeft : 28}`, 256, 290);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 8;
    return tex;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  }

  // ---- Main Three.js 3D Table Controller ----
  function createMahjongTable3D(containerEl, opts = {}) {
    const THREE = global.THREE;
    if (!THREE) throw new Error('THREE vendor bundle not loaded');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2d1409);

    const w0 = containerEl.clientWidth || 1280;
    const h0 = containerEl.clientHeight || 720;

    const camera = new THREE.PerspectiveCamera(30, w0 / h0, 0.5, 140);

    function applyAdaptiveCamera(aspect) {
      const safeAspect = Math.max(1.1, aspect || 1.78);
      const baseFov = safeAspect > 1.9 ? Math.max(28.5, 30 - (safeAspect - 1.9) * 3.5) : 30;
      camera.fov = baseFov;
      camera.aspect = safeAspect;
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
    renderer.toneMapping = THREE.NoToneMapping != null ? THREE.NoToneMapping : 0;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    containerEl.innerHTML = '';
    containerEl.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 8;

    // ---- Crisp Bright Studio Daylight (Balanced for Three.js physical diffuse / pi) ----
    const hemi = new THREE.HemisphereLight(0xffffff, 0xf2f4f2, 2.15);
    scene.add(hemi);

    const dirKey = new THREE.DirectionalLight(0xfffdf8, 0.95);
    dirKey.position.set(5, 28, 15);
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

    // ---- 100% Matte Felt + Dedicated 22% Soft Contact Shadow Plane ----
    // Table/rail materials use a ~0.76 sRGB color multiplier to retain deep emerald/mahogany richness under brighter tile daylight.
    const FELT_HALF_X = 14.3;
    const FELT_HALF_Z = 14.0;
    const feltMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(FELT_HALF_X * 2, FELT_HALF_Z * 2),
      new THREE.MeshLambertMaterial({ map: createFeltTexture(THREE, maxAniso), color: 0xbcbcbc })
    );
    feltMesh.rotation.x = -Math.PI / 2;
    feltMesh.position.y = 0;
    scene.add(feltMesh);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(FELT_HALF_X * 2, FELT_HALF_Z * 2),
      new THREE.ShadowMaterial({ color: 0x041d17, opacity: 0.22 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.004;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    // ---- 100% Matte Mahogany Wood Rails + Wide Side Aprons ----
    const woodMat = new THREE.MeshLambertMaterial({ map: createWoodTexture(THREE, maxAniso), color: 0xbcbcbc });
    const outerDeckMat = new THREE.MeshLambertMaterial({ color: 0x2b1207 });
    const railHGeo = new THREE.RoundedBoxGeometry((FELT_HALF_X + 2.0) * 2, 0.58, 2.0, 3, 0.08);
    for (const z of [-(FELT_HALF_Z + 1.0), FELT_HALF_Z + 1.0]) {
      const m = new THREE.Mesh(railHGeo, woodMat);
      m.position.set(0, 0.29, z);
      scene.add(m);
    }
    const railVGeo = new THREE.RoundedBoxGeometry(2.0, 0.58, FELT_HALF_Z * 2 + 0.4, 3, 0.08);
    for (const x of [-(FELT_HALF_X + 1.0), FELT_HALF_X + 1.0]) {
      const m = new THREE.Mesh(railVGeo, woodMat);
      m.position.set(x, 0.29, 0);
      scene.add(m);
    }
    const apronVGeo = new THREE.BoxGeometry(12.0, 0.42, 34.0);
    for (const x of [-(FELT_HALF_X + 7.9), FELT_HALF_X + 7.9]) {
      const a = new THREE.Mesh(apronVGeo, outerDeckMat);
      a.position.set(x, 0.21, 0);
      scene.add(a);
    }
    const goldMat = new THREE.MeshLambertMaterial({ color: 0x987432 });
    const lipHGeo = new THREE.BoxGeometry(FELT_HALF_X * 2 + 0.2, 0.06, 0.1);
    const lipVGeo = new THREE.BoxGeometry(0.1, 0.06, FELT_HALF_Z * 2 + 0.2);
    for (const z of [-FELT_HALF_Z, FELT_HALF_Z]) {
      const l = new THREE.Mesh(lipHGeo, goldMat); l.position.set(0, 0.03, z); scene.add(l);
    }
    for (const x of [-FELT_HALF_X, FELT_HALF_X]) {
      const l = new THREE.Mesh(lipVGeo, goldMat); l.position.set(x, 0.03, 0); scene.add(l);
    }

    // ---- Center Wind Compass Dial at (0, 0.05, 0), size 5.4 x 5.4 (clears 3-row discards from tile walls) ----
    const compassBase = new THREE.Mesh(
      new THREE.RoundedBoxGeometry(5.4, 0.14, 5.4, 3, 0.08),
      new THREE.MeshLambertMaterial({ color: 0x161d24 })
    );
    compassBase.position.set(0, 0.05, 0);
    compassBase.castShadow = true;
    scene.add(compassBase);

    const compassFaceMat = new THREE.MeshLambertMaterial({ color: 0xc4c4c4 });
    const compassFace = new THREE.Mesh(new THREE.PlaneGeometry(5.20, 5.20), compassFaceMat);
    compassFace.rotation.x = -Math.PI / 2;
    compassFace.position.set(0, 0.125, 0);
    scene.add(compassFace);

    // ---- Unified Single Physical Mahjong Tile Mold (W=1.0, H=1.38, D=0.72) ----
    // Smooth 4-segment rounded bevels + flush inner face plane (0.86 x 0.90) eliminate artificial dark edge borders.
    const ivoryGeo = new THREE.RoundedBoxGeometry(TILE_W, TILE_H, D_IVORY + 0.025, 4, 0.068);
    const backGeo  = new THREE.RoundedBoxGeometry(TILE_W, TILE_H, D_BACK + 0.025, 4, 0.068);
    const faceGeo  = new THREE.PlaneGeometry(TILE_W * 0.86, TILE_H * 0.90);
    const backFaceGeo = new THREE.PlaneGeometry(TILE_W * 0.95, TILE_H * 0.96);
    const wallTierSeamGeo = new THREE.BoxGeometry(TILE_W * 0.94, 0.026, TILE_H * 0.94);

    const ivoryMat = new THREE.MeshStandardMaterial({
      color: 0xfcfbf8,
      roughness: 0.46,
      metalness: 0.0,
    });
    const cyanIvoryMat = new THREE.MeshStandardMaterial({
      color: 0xcbefff,
      roughness: 0.44,
      metalness: 0.0,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.28,
    });
    const backMat = new THREE.MeshStandardMaterial({
      color: 0x157238,
      roughness: 0.44,
      metalness: 0.0,
    });
    const backFaceMat = new THREE.MeshStandardMaterial({
      map: createTileBackTexture(THREE, maxAniso),
      roughness: 0.40,
      metalness: 0.0,
    });
    const wallTierSeamMat = new THREE.MeshBasicMaterial({
      color: 0x062415,
    });
    const peekBackFaceMat = new THREE.MeshLambertMaterial({
      map: createPeekCueTexture(THREE, maxAniso),
    });
    const faceMatCache = new Map();
    const cyanFaceMatCache = new Map();

    function getFaceMat(kind, cloneForHighlight = false) {
      if (!faceMatCache.has(kind)) {
        const tex = createTileFaceTexture(THREE, kind, maxAniso, false);
        faceMatCache.set(kind, new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.46,
          metalness: 0.0,
        }));
      }
      const base = faceMatCache.get(kind);
      return cloneForHighlight ? base.clone() : base;
    }

    function getCyanFaceMat(kind) {
      if (!cyanFaceMatCache.has(kind)) {
        const tex = createTileFaceTexture(THREE, kind, maxAniso, true);
        cyanFaceMatCache.set(kind, new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.44,
          metalness: 0.0,
          emissive: new THREE.Color(0x38bdf8),
          emissiveIntensity: 0.24,
        }));
      }
      return cyanFaceMatCache.get(kind);
    }

    function buildTileMesh(kind, options = {}) {
      const grp = new THREE.Group();
      grp.rotation.order = 'YXZ';

      const ivory = new THREE.Mesh(ivoryGeo, options.cloneBody ? ivoryMat.clone() : ivoryMat);
      ivory.position.z = (TILE_D - D_IVORY) / 2;
      ivory.castShadow = !options.noShadow;
      ivory.receiveShadow = false;
      grp.add(ivory);

      const back = new THREE.Mesh(backGeo, options.cloneBody ? backMat.clone() : backMat);
      back.position.z = -(TILE_D - D_BACK) / 2;
      back.castShadow = !options.noShadow;
      back.receiveShadow = false;
      grp.add(back);

      if (!options.isUnrevealed) {
        const backFace = new THREE.Mesh(backFaceGeo, backFaceMat);
        backFace.rotation.y = Math.PI;
        backFace.position.z = -(TILE_D / 2 + 0.0135);
        grp.add(backFace);
      }

      if (kind != null && kind >= 0) {
        const face = new THREE.Mesh(faceGeo, getFaceMat(kind, !!options.cloneBody));
        face.position.z = TILE_D / 2 + 0.014;
        grp.add(face);
        grp.userData.faceMesh = face;
        grp.userData.baseFaceMat = face.material;
      }
      if (options.isUnrevealed) {
        const backCue = new THREE.Mesh(faceGeo, peekBackFaceMat.clone());
        backCue.rotation.y = Math.PI;
        backCue.position.z = -(TILE_D / 2 + 0.016);
        grp.add(backCue);
        grp.userData.backCueMesh = backCue;
      }
      grp.userData.ivoryMesh = ivory;
      grp.userData.baseIvoryMat = ivory.material;
      grp.userData.backMesh = back;
      grp.userData.kind = kind;
      return grp;
    }

    // ---- Dynamic Scene Groups ----
    const dynamicTableGroup = new THREE.Group();
    scene.add(dynamicTableGroup);

    const wallGroup = new THREE.Group();
    scene.add(wallGroup);

    const fx3dGroup = new THREE.Group();
    scene.add(fx3dGroup);

    // ---- Contextual 3D Claimable Discard Highlight (Ref Image 1: Golden Base Frame + Ref Image 2: Bouncing Golden ▼) ----
    const claimHighlightGroup = new THREE.Group();
    const goldBaseMat = new THREE.MeshBasicMaterial({
      map: createGoldenBaseFrameTexture(THREE),
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const goldBaseFrame = new THREE.Mesh(new THREE.PlaneGeometry(TILE_W * 1.48, TILE_H * 1.34), goldBaseMat);
    goldBaseFrame.rotation.x = -Math.PI / 2;
    goldBaseFrame.position.y = 0.022;
    claimHighlightGroup.add(goldBaseFrame);

    const goldTriMat = new THREE.MeshBasicMaterial({
      map: createGoldenTriangleTexture(THREE),
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const goldTriangle = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.80), goldTriMat);
    goldTriangle.position.y = TILE_D + 0.68;
    claimHighlightGroup.add(goldTriangle);

    claimHighlightGroup.visible = false;
    scene.add(claimHighlightGroup);

    // Foreground 3D Self Hand Anchor (attached to camera space, exact 1.0 scale, FLUSH TO BOTTOM)
    const selfHandAnchor = new THREE.Group();
    scene.add(camera);
    camera.add(selfHandAnchor);

    // ---- Persistent State & Lookup Registries ----
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2(-9, -9);

    // Persistent tileId -> THREE.Group map so hand tiles NEVER teleport on sort/insert/draw!
    const handNodeMap = new Map();
    let handTileNodes = [];
    let publicTableTiles = []; // All visible river + open-meld tiles for icy-cyan same-tile lookup highlight
    let currentHighlightedKind = -1;

    let claimableDiscardMesh = null;
    let claimBasePos = new THREE.Vector3();
    let oppRackNodes = { 1: [], 2: [], 3: [] };
    let oppAnim = null;
    let drawFlyAnim = null;

    let hoveredIdx = -1;
    let selectedIdx = -1;
    let selectedTileId = null;
    let currentCanDiscard = false;
    let currentCanClaimLatest = false;
    let lastCompassSig = '';
    let handAnchorEffD = 20.6;
    let handAnchorTilt = 0.28;
    let isActive = true;

    let gesture = null;
    let holdTimer = null;

    function isPortraitRotated() {
      return !!(opts.supportPortraitRotation && window.innerHeight > window.innerWidth);
    }

    function clientToNDC(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return { x: -9, y: -9 };
      if (isPortraitRotated()) {
        const u = (clientY - rect.top) / rect.height;
        const v = (clientX - rect.left) / rect.width;
        return { x: u * 2 - 1, y: v * 2 - 1 };
      }
      return {
        x: ((clientX - rect.left) / rect.width) * 2 - 1,
        y: -((clientY - rect.top) / rect.height) * 2 + 1,
      };
    }

    function stageDelta(rawDx, rawDy) {
      if (isPortraitRotated()) return { dx: rawDy, dy: -rawDx };
      return { dx: rawDx, dy: rawDy };
    }

    function stageSizePx() {
      return {
        w: containerEl.clientWidth || 960,
        h: containerEl.clientHeight || 540,
      };
    }

    function positionSelfHandAnchor() {
      const baseD = 20.6;
      const tanHalfV = Math.tan((camera.fov * Math.PI) / 360);
      const halfH = baseD * tanHalfV;
      const halfW = halfH * camera.aspect;
      const reqHalfW = 8.4;
      const effD = halfW < reqHalfW ? baseD * (reqHalfW / Math.max(4, halfW)) : baseD;
      handAnchorEffD = effD;

      const tilt = handAnchorTilt;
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

    let lookupHighlightEnabled = opts.lookupHighlightEnabled !== false;
    let lastLayoutMetrics = null;

    // Project a 3D world point (x, y, z) to stage percentage (0..100%) for exact 3D-locked HUD anchors
    function projectWorldToPct(x, y, z) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      return {
        xPct: (v.x * 0.5 + 0.5) * 100,
        yPct: (-v.y * 0.5 + 0.5) * 100,
      };
    }

    function emitLayoutMetrics() {
      const { w, h } = stageSizePx();
      if (w < 10 || h < 10) return null;
      camera.updateMatrixWorld();
      const p0 = new THREE.Vector3(0, 0, 0).project(camera);
      const p1 = new THREE.Vector3(1, 0, 0).project(camera);
      const tilePx = Math.abs(p1.x - p0.x) * 0.5 * w;
      // 1280x720 canonical center tile width ≈ 38.8px -> scale = 1.0 at 1280x720, scales 1:1 with 3D table!
      const scale = Math.max(0.45, Math.min(1.85, tilePx / 38.8));

      // Project 4 canonical 3D seat-card anchor points directly from the 3D table geometry:
      // Seat 2 (Top): strictly right of Top's hand (x<=6.6) & Top-Right melds (x<=9.3) in the cleared top-right edge!
      const aTopEdge = projectWorldToPct(10.4, 0.35, -11.5);
      // Seat 3 (Left) & Seat 1 (Right): symmetric outside side standing racks (x=±12.0) along rails
      const aLeft = projectWorldToPct(-17.8, 0.35, -4.4);
      const aRight = projectWorldToPct(17.8, 0.35, -4.4);
      // Seat 0 (Self): open felt pocket above self flower row (z=9.60) & self melds (z=11.22) on the left
      const aSelf = projectWorldToPct(-11.4, 0.35, 6.8);

      const clamp = (val, lo, hi) => Math.max(lo, Math.min(hi, val));
      const metrics = {
        scale,
        tilePx,
        width: w,
        height: h,
        anchors: {
          0: { leftPct: clamp(aSelf.xPct, 6, 26),          bottomPct: clamp(100 - aSelf.yPct, 22, 34) },
          1: { rightPct: clamp(100 - aRight.xPct, 1.2, 9.5), topPct: clamp(aRight.yPct, 18, 34) },
          2: { leftPct: clamp(aTopEdge.xPct, 64, 83),      topPct: clamp(aTopEdge.yPct, 1.6, 5.5) },
          3: { leftPct: clamp(aLeft.xPct, 1.2, 9.5),       topPct: clamp(aLeft.yPct, 18, 34) },
        },
      };
      lastLayoutMetrics = metrics;

      const targetEl = opts.scaleTargetEl || containerEl.parentElement;
      if (targetEl && targetEl.style) {
        targetEl.style.setProperty('--tbl-scale', scale.toFixed(4));
      }
      if (opts.onLayoutMetrics) opts.onLayoutMetrics(metrics);
      return metrics;
    }

    // ---- Same-Tile Lookup Highlight (#38BDF8 Icy Cyan on rivers, open melds, AND other matching self-hand tiles!) ----
    let currentHighlightedExcludeIdx = -1;
    function applyMatchingTileHighlight(targetKind, excludeHandIdx = -1) {
      const k = (lookupHighlightEnabled && targetKind != null && targetKind >= 0) ? targetKind : -1;
      const ex = (k >= 0 && excludeHandIdx != null) ? excludeHandIdx : -1;
      if (k === currentHighlightedKind && ex === currentHighlightedExcludeIdx) return;
      currentHighlightedKind = k;
      currentHighlightedExcludeIdx = ex;

      for (let i = 0; i < publicTableTiles.length; i++) {
        const entry = publicTableTiles[i];
        const match = (k >= 0 && entry.kind === k);
        if (entry.faceMesh) {
          entry.faceMesh.material = match ? getCyanFaceMat(entry.kind) : entry.baseFaceMat;
        }
        if (entry.ivoryMesh) {
          entry.ivoryMesh.material = match ? cyanIvoryMat : entry.baseIvoryMat;
        }
      }

      // Also highlight OTHER matching tiles inside self's own hand (selected tile itself keeps lifted golden selection!)
      for (let i = 0; i < handTileNodes.length; i++) {
        const node = handTileNodes[i];
        const td = node.userData.tileData;
        const isMatch = (k >= 0 && i !== ex && td && !td.isUnrevealed && td.kind === k);
        node.userData.isLookupMatch = isMatch;
        if (node.userData.faceMesh && node.userData.baseFaceMat) {
          node.userData.faceMesh.material = isMatch ? getCyanFaceMat(td.kind) : node.userData.baseFaceMat;
        }
        if (node.userData.ivoryMesh && node.userData.baseIvoryMat) {
          node.userData.ivoryMesh.material = isMatch ? cyanIvoryMat : node.userData.baseIvoryMat;
        }
      }
    }

    function syncActiveLookupHighlight() {
      // ONLY trigger when toggle is ON and a revealed hand tile is actively selected (lifted)!
      // Hovering with mouse does NOT trigger lookup highlight.
      if (!lookupHighlightEnabled || selectedIdx < 0 || !handTileNodes[selectedIdx]) {
        applyMatchingTileHighlight(-1, -1);
        return;
      }
      const td = handTileNodes[selectedIdx].userData.tileData;
      if (td && !td.isUnrevealed && td.kind != null && td.kind >= 0) {
        applyMatchingTileHighlight(td.kind, selectedIdx);
        return;
      }
      applyMatchingTileHighlight(-1, -1);
    }

    // ---- Tracked 3D Wall Head (Normal Draw) & Wall Tail (Flower / Kong Replacement) Positions ----
    let nextHeadWallPos = new THREE.Vector3(-4.5, TILE_D * 1.5, 8.00);
    let lastHeadWallPos = new THREE.Vector3(-4.5, TILE_D * 1.5, 8.00);
    let nextTailWallPos = new THREE.Vector3(4.5, TILE_D * 1.5, -8.00);
    let lastTailWallPos = new THREE.Vector3(4.5, TILE_D * 1.5, -8.00);
    let flyingHideHandTileId = null;

    // ---- Build Realistic 4-Sided Double-Tier Tile Walls ----
    function buildWalls(data) {
      wallGroup.visible = data.showWalls !== false;
      const WALL_DIST = 8.00;
      const wallStacksPerSide = 14;
      const wallStepW = 1.032; // Micro-gap 0.032: crisp single-tile separation while keeping 14-stack span (7.21) clear of 7.31 corners
      const WALL_BOT_Y = TILE_D / 2 + 0.012;
      const WALL_TOP_Y = TILE_D * 1.5 + 0.044;
      const WALL_SEAM_Y = (WALL_BOT_Y + WALL_TOP_Y) / 2;
      const wallSpanStart = -((wallStacksPerSide - 1) * wallStepW) / 2;
      const sideDefs = [
        { side: 0, rotY: 0,            posFn: (a) => [a, WALL_DIST] },
        { side: 1, rotY: Math.PI / 2,  posFn: (a) => [WALL_DIST, -a] },
        { side: 2, rotY: Math.PI,      posFn: (a) => [-a, -WALL_DIST] },
        { side: 3, rotY: -Math.PI / 2, posFn: (a) => [-WALL_DIST, a] },
      ];

      const totalStacks = wallStacksPerSide * 4;
      const totalVisualTiles = totalStacks * 2;
      const slotPos = (startLinear, stepIdx, isTop) => {
        const sClamped = ((stepIdx % totalStacks) + totalStacks) % totalStacks;
        const lin = (startLinear + sClamped) % totalStacks;
        const side = Math.floor(lin / wallStacksPerSide);
        const k = lin % wallStacksPerSide;
        const wd = sideDefs[side];
        const a = wallSpanStart + k * wallStepW;
        const [wx, wz] = wd.posFn(a);
        return new THREE.Vector3(wx, isTop ? WALL_TOP_Y : WALL_BOT_Y, wz);
      };

      const addWallTierSeam = (wx, wz, rotY) => {
        const seam = new THREE.Mesh(wallTierSeamGeo, wallTierSeamMat);
        seam.rotation.y = rotY;
        seam.position.set(wx, WALL_SEAM_Y, wz);
        wallGroup.add(seam);
      };

      const hasLiveWall = data.wallMeta != null || (data.useLiveWallCount && data.wallLeft != null);
      if (hasLiveWall) {
        const wm = data.wallMeta || { totalTiles: 144, headConsumed: Math.max(0, 144 - (data.wallLeft || 0)), tailConsumed: 0, openSide: 2, openStack: 5 };
        const scale = totalVisualTiles / Math.max(1, wm.totalTiles || wm.total || 144);
        const headVis = Math.min(totalVisualTiles, Math.round((wm.headConsumed || 0) * scale));
        const tailVis = Math.min(totalVisualTiles - headVis, Math.round((wm.tailConsumed || 0) * scale));
        const openSide = (wm.openSide != null ? wm.openSide : 2) % 4;
        const openStack = Math.min(wallStacksPerSide - 1, Math.max(0, wm.openStack != null ? wm.openStack : 5));
        const startLinear = openSide * wallStacksPerSide + openStack;

        // Record exact 3D coordinates of next & most-recently-consumed head/tail tiles!
        const nextHeadOrder = Math.min(totalVisualTiles - 1, Math.max(0, headVis));
        const prevHeadOrder = Math.min(totalVisualTiles - 1, Math.max(0, headVis - 1));
        nextHeadWallPos = slotPos(startLinear, Math.floor(nextHeadOrder / 2), nextHeadOrder % 2 === 0);
        lastHeadWallPos = slotPos(startLinear, Math.floor(prevHeadOrder / 2), prevHeadOrder % 2 === 0);

        const nextTailOrder = Math.min(totalVisualTiles - 1, Math.max(0, tailVis));
        const prevTailOrder = Math.min(totalVisualTiles - 1, Math.max(0, tailVis - 1));
        nextTailWallPos = slotPos(startLinear, totalStacks - 1 - Math.floor(nextTailOrder / 2), nextTailOrder % 2 === 0);
        lastTailWallPos = slotPos(startLinear, totalStacks - 1 - Math.floor(prevTailOrder / 2), prevTailOrder % 2 === 0);

        for (let step = 0; step < totalStacks; step++) {
          const lin = (startLinear + step) % totalStacks;
          const side = Math.floor(lin / wallStacksPerSide);
          const k = lin % wallStacksPerSide;
          const wd = sideDefs[side];
          const a = wallSpanStart + k * wallStepW;
          const [wx, wz] = wd.posFn(a);

          const headTopOrder = step * 2;
          const headBotOrder = step * 2 + 1;
          const revStep = totalStacks - 1 - step;
          const tailTopOrder = revStep * 2;
          const tailBotOrder = revStep * 2 + 1;

          const aliveTop = (headTopOrder >= headVis) && (tailTopOrder >= tailVis);
          const aliveBot = (headBotOrder >= headVis) && (tailBotOrder >= tailVis);
          if (!aliveTop && !aliveBot) continue;

          if (aliveBot) {
            const wb = buildTileMesh(-1);
            wb.rotation.order = 'YXZ';
            wb.rotation.x = Math.PI / 2;
            wb.rotation.y = wd.rotY;
            wb.position.set(wx, WALL_BOT_Y, wz);
            wallGroup.add(wb);
          }
          if (aliveTop && aliveBot) {
            addWallTierSeam(wx, wz, wd.rotY);
          }
          if (aliveTop) {
            const wt = buildTileMesh(-1);
            wt.rotation.order = 'YXZ';
            wt.rotation.x = Math.PI / 2;
            wt.rotation.y = wd.rotY;
            wt.position.set(wx, aliveBot ? WALL_TOP_Y : WALL_BOT_Y, wz);
            wallGroup.add(wt);
          }
        }
        return;
      }

      // Sandbox fallback wall (also records valid head & tail coordinates)
      const startLinear = 2 * wallStacksPerSide + 4;
      nextHeadWallPos = slotPos(startLinear, 0, false);
      lastHeadWallPos = slotPos(startLinear, 0, true);
      nextTailWallPos = slotPos(startLinear, totalStacks - 1, true);
      lastTailWallPos = slotPos(startLinear, totalStacks - 1, true);

      const wallDef = [
        { side: 0, rotY: 0,            posFn: (a) => [a, WALL_DIST],   skipStart: 1, skipEnd: 2 },
        { side: 1, rotY: Math.PI / 2,  posFn: (a) => [WALL_DIST, -a],  skipStart: 0, skipEnd: 5 },
        { side: 2, rotY: Math.PI,      posFn: (a) => [-a, -WALL_DIST], skipStart: 4, skipEnd: 0 },
        { side: 3, rotY: -Math.PI / 2, posFn: (a) => [-WALL_DIST, a],  skipStart: 0, skipEnd: 3 },
      ];
      for (const wd of wallDef) {
        for (let k = 0; k < wallStacksPerSide; k++) {
          if (k < wd.skipStart || k >= wallStacksPerSide - wd.skipEnd) continue;
          const a = wallSpanStart + k * wallStepW;
          const [wx, wz] = wd.posFn(a);
          const hasTop = !(wd.side === 2 && k === wd.skipStart);
          for (let tier = 0; tier < 2; tier++) {
            if (tier === 1 && !hasTop) continue;
            const wt = buildTileMesh(-1);
            wt.rotation.order = 'YXZ';
            wt.rotation.x = Math.PI / 2;
            wt.rotation.y = wd.rotY;
            wt.position.set(wx, tier === 0 ? WALL_BOT_Y : WALL_TOP_Y, wz);
            wallGroup.add(wt);
          }
          if (hasTop) addWallTierSeam(wx, wz, wd.rotY);
        }
      }
    }

    function normalizeMeldsOnly(rawMelds) {
      const groups = [];
      for (const m of (rawMelds || [])) {
        if (Array.isArray(m)) {
          groups.push(m.map(k => ({ kind: k, faceDown: false })));
        } else if (m && Array.isArray(m.tiles)) {
          const isConcealedKong = !!m.concealed && m.tiles.length === 4;
          groups.push(m.tiles.map((t, idx) => ({
            kind: typeof t === 'number' ? t : t.kind,
            faceDown: isConcealedKong && (idx === 1 || idx === 2),
          })));
        }
      }
      return groups;
    }

    function normalizeFlowersOnly(rawFlowers) {
      return (rawFlowers || []).map(f => ({
        kind: typeof f === 'number' ? f : f.kind,
        faceDown: false,
        isFlower: true,
      }));
    }

    // ---- Render Full 3D Table State (Persistent Self-Hand Pool -> ZERO Teleporting!) ----
    function renderState(data) {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      gesture = null;
      if (opts.onDiscardLineChange) opts.onDiscardLineChange(false);

      clearGroup(dynamicTableGroup);
      clearGroup(wallGroup);
      publicTableTiles = [];
      claimableDiscardMesh = null;
      oppRackNodes = { 1: [], 2: [], 3: [] };

      currentCanDiscard = data.canDiscardNow != null ? !!data.canDiscardNow : true;
      currentCanClaimLatest = !!(data.claimHighlight || data.canClaimLatest);
      if (data.selectedTileId !== undefined) selectedTileId = data.selectedTileId;

      // 1. Center Compass Texture
      const cSig = `${data.activeSeat}|${data.dealerSeat}|${data.roundLabel}|${data.wallLeft}|${(data.winds || []).join(',')}`;
      if (cSig !== lastCompassSig) {
        lastCompassSig = cSig;
        if (compassFaceMat.map) compassFaceMat.map.dispose();
        compassFaceMat.map = createCompassTexture(THREE, {
          activeSeat: data.activeSeat,
          dealerSeat: data.dealerSeat,
          roundLabel: data.roundLabel,
          wallLeft: data.wallLeft,
          winds: data.winds,
        }, maxAniso);
        compassFaceMat.needsUpdate = true;
      }

      const stepW = TILE_W + 0.015;

      // 2. Pinwheel Discard Rivers (9 tiles/row, up to 3 rows = 27 tiles; row 3 outer edge 7.06 clears wall inner edge 7.31 by 0.25)
      const pinStepX = 1.006;
      const pinStartCenterX = -6.28 + TILE_W / 2;
      const pinRowZ = [2.86 + TILE_H / 2, 4.27 + TILE_H / 2, 5.68 + TILE_H / 2];
      const seatRotY = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

      claimHighlightGroup.visible = false;
      const claimTarget = data.claimHighlight || null; // ONLY highlight when claimable!

      for (let s = 0; s < 4; s++) {
        const arr = (data.discards && data.discards[s]) || [];
        const theta = seatRotY[s];
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        arr.slice(0, 27).forEach((entry, idx) => {
          const kind = typeof entry === 'number' ? entry : entry.kind;
          const row = Math.floor(idx / 9);
          const col = idx % 9;
          const lx = pinStartCenterX + col * pinStepX;
          const lz = pinRowZ[Math.min(row, 2)] + (row > 2 ? (row - 2) * 1.41 : 0);
          const wx = lx * cosT + lz * sinT;
          const wz = -lx * sinT + lz * cosT;

          const t = buildTileMesh(kind);
          t.rotation.order = 'YXZ';
          t.rotation.x = -Math.PI / 2;
          t.rotation.y = theta;
          t.position.set(wx, TILE_D / 2, wz);
          dynamicTableGroup.add(t);

          // Register in public tiles for icy-cyan same-tile lookup highlight!
          publicTableTiles.push({
            kind,
            faceMesh: t.userData.faceMesh,
            baseFaceMat: t.userData.baseFaceMat,
            ivoryMesh: t.userData.ivoryMesh,
            baseIvoryMat: t.userData.baseIvoryMat,
          });

          // Contextual 3D Claimable Highlight (Ref Image 1 + Ref Image 2)
          const isClaimTarget = claimTarget && (
            (claimTarget.tileId != null && typeof entry === 'object' && entry.id === claimTarget.tileId) ||
            (claimTarget.tileId == null && claimTarget.seat === s && idx === arr.length - 1)
          );
          if (isClaimTarget) {
            claimBasePos.set(wx, 0, wz);
            claimHighlightGroup.position.set(wx, 0, wz);
            goldBaseFrame.rotation.set(-Math.PI / 2, 0, theta);
            claimHighlightGroup.visible = true;
            claimableDiscardMesh = t;
          }
        });
      }

      // 3. Toggleable 3D Double-Tier Tile Walls
      buildWalls(data);

      // 4. Four-Player Left-Side Exposed Melds (Outer/Lower Row) & Independent Flowers Row (Upper/Inner Row ABOVE Melds)
      // Place melds first and record each opponent's exact meld end coordinate in their standing-hand axis so standing hands NEVER collide!
      const meldsRaw = data.melds || [[], [], [], []];
      const flowersRaw = data.flowers || [[], [], [], []];
      const meldGroups = [0, 1, 2, 3].map(s => normalizeMeldsOnly(meldsRaw[s]));
      const flowerLists = [0, 1, 2, 3].map(s => normalizeFlowersOnly(flowersRaw[s]));
      const meldTileCounts = meldGroups.map(gs => gs.reduce((a, g) => a + g.length, 0));

      const meldGap = 0.22;
      const registerPublicMeldTile = (mt, item) => {
        if (!item.faceDown && item.kind != null && item.kind >= 0) {
          publicTableTiles.push({
            kind: item.kind,
            faceMesh: mt.userData.faceMesh,
            baseFaceMat: mt.userData.baseFaceMat,
            ivoryMesh: mt.userData.ivoryMesh,
            baseIvoryMat: mt.userData.baseIvoryMat,
          });
        }
      };

      const placeFlatTile = (item, x, z, rotY) => {
        const mt = buildTileMesh(item.faceDown ? -1 : item.kind);
        mt.rotation.order = 'YXZ';
        mt.rotation.x = item.faceDown ? Math.PI / 2 : -Math.PI / 2;
        mt.rotation.y = rotY;
        mt.position.set(x, TILE_D / 2, z);
        dynamicTableGroup.add(mt);
        registerPublicMeldTile(mt, item);
      };

      // Track each opponent's furthest meld edge along their standing-hand axis `a`:
      //   Seat 1 (Right): posFn(a) = [12.0, -a]  => a = -z
      //   Seat 2 (Top):   posFn(a) = [-a, -11.3] => a = -x
      //   Seat 3 (Left):  posFn(a) = [-12.0, a]  => a = +z
      const meldEndAlong = { 1: null, 2: null, 3: null };

      // Seat 0 (Self, Bottom-Left): Melds on lower row (z = 11.22), Flowers independently ABOVE on upper row (z = 9.60)
      let cursor = -11.4;
      for (const g of meldGroups[0]) {
        for (const item of g) { placeFlatTile(item, cursor, 11.22, 0); cursor += stepW; }
        cursor += meldGap;
      }
      cursor = -11.4;
      for (const fl of flowerLists[0]) {
        placeFlatTile(fl, cursor, 9.60, 0);
        cursor += stepW;
      }

      // Seat 1 (Right, Bottom-Right): Melds on outer row (x = 11.55), Flowers independently ABOVE/inward (x = 9.85)
      cursor = 7.5;
      let lastSeat1Z = null;
      for (const g of meldGroups[1]) {
        for (const item of g) { placeFlatTile(item, 11.55, cursor, Math.PI / 2); lastSeat1Z = cursor; cursor -= stepW; }
        cursor -= meldGap;
      }
      if (lastSeat1Z != null) meldEndAlong[1] = -(lastSeat1Z - TILE_W / 2);
      cursor = 7.5;
      for (const fl of flowerLists[1]) {
        placeFlatTile(fl, 9.85, cursor, Math.PI / 2);
        cursor -= stepW;
      }

      // Seat 2 (Top, Top-Right): Melds on outer row (z = -11.35), Flowers independently ABOVE/inward (z = -9.70)
      cursor = 8.8;
      let lastSeat2X = null;
      for (const g of meldGroups[2]) {
        for (const item of g) { placeFlatTile(item, cursor, -11.35, Math.PI); lastSeat2X = cursor; cursor -= stepW; }
        cursor -= meldGap;
      }
      if (lastSeat2X != null) meldEndAlong[2] = -(lastSeat2X - TILE_W / 2);
      cursor = 8.8;
      for (const fl of flowerLists[2]) {
        placeFlatTile(fl, cursor, -9.70, Math.PI);
        cursor -= stepW;
      }

      // Seat 3 (Left, Top-Left): Melds on outer row (x = -11.55), Flowers independently ABOVE/inward (x = -9.85)
      cursor = -10.8;
      let lastSeat3Z = null;
      for (const g of meldGroups[3]) {
        for (const item of g) { placeFlatTile(item, -11.55, cursor, -Math.PI / 2); lastSeat3Z = cursor; cursor += stepW; }
        cursor += meldGap;
      }
      if (lastSeat3Z != null) meldEndAlong[3] = lastSeat3Z + TILE_W / 2;
      cursor = -10.8;
      for (const fl of flowerLists[3]) {
        placeFlatTile(fl, -9.85, cursor, -Math.PI / 2);
        cursor += stepW;
      }

      // 5. Three Opponent Standing Concealed Hands (dynamically cleared past exposed melds by >= 0.75 units!)
      const MELD_HAND_GAP = 0.75;
      const oppStepW = TILE_W + 0.044; // Clear physical micro-gap between standing opponent tiles
      const oppCounts = data.oppHandCounts || [0, 7, 7, 7];
      const oppHasDrawnArr = data.oppHasDrawn || [false, data.activeSeat === 1, data.activeSeat === 2, data.activeSeat === 3];
      const oppSpecs = [
        { seat: 2, rotY: Math.PI,      posFn: (a) => [-a, -11.3] },
        { seat: 1, rotY: Math.PI / 2,  posFn: (a) => [12.0, -a] },
        { seat: 3, rotY: -Math.PI / 2, posFn: (a) => [-12.0, a] },
      ];
      for (const os of oppSpecs) {
        const cnt = oppCounts[os.seat] || 0;
        const hasDrawn = !!oppHasDrawnArr[os.seat] && cnt >= 2;
        const mainCnt = hasDrawn ? Math.max(0, cnt - 1) : cnt;
        const totalSpan = mainCnt * oppStepW + (hasDrawn ? oppStepW + 0.35 : 0);
        const centeredStartA = -totalSpan / 2 + TILE_W / 2;
        const minStartA = meldEndAlong[os.seat] != null
          ? meldEndAlong[os.seat] + MELD_HAND_GAP + TILE_W / 2
          : -Infinity;
        const startA = Math.max(centeredStartA, minStartA);
        for (let i = 0; i < cnt; i++) {
          const isDrawn = hasDrawn && i === cnt - 1;
          const a = startA + i * oppStepW + (isDrawn ? 0.35 : 0);
          const [ox, oz] = os.posFn(a);
          const st = buildTileMesh(-1);
          st.rotation.order = 'YXZ';
          st.rotation.x = 0;
          st.rotation.y = os.rotY;
          st.position.set(ox, TILE_H / 2, oz);
          st.userData.basePos = st.position.clone();
          dynamicTableGroup.add(st);
          oppRackNodes[os.seat].push(st);
        }
      }

      // 6. Persistent tileId-Keyed Foreground 3D Self Hand (ZERO Teleporting!)
      const rawHand = data.selfHand || [];
      const handItems = rawHand.map((item, i) => {
        if (typeof item === 'number') {
          return {
            id: `idx_${i}_${item}`, kind: item,
            isDrawn: !!(data.selfHasDrawn && i === rawHand.length - 1 && rawHand.length >= 2),
            isUnrevealed: false, gapAfter: false, isSlotIn: false, peekImportance: 'normal',
          };
        }
        return item;
      });

      const customGapW = 0.34;
      const drawnGapW = 0.35 * TILE_W; // Exact spec: 0.35 * tile width gap before newly drawn 14th tile!
      let totalHandW = handItems.length * stepW;
      for (let i = 0; i < handItems.length; i++) {
        if (handItems[i].isDrawn) totalHandW += drawnGapW;
        if (handItems[i].gapAfter && i < handItems.length - 1) totalHandW += customGapW;
      }

      const selfOpenVisualW = Math.min(8, meldTileCounts[0]);
      const shiftX = selfOpenVisualW > 0 ? Math.min(3.8, selfOpenVisualW * 0.38) : 0;
      let curX = shiftX - totalHandW / 2 + TILE_W / 2;

      const aliveIds = new Set(handItems.map(it => it.id));
      for (const [tid, oldNode] of Array.from(handNodeMap.entries())) {
        if (!aliveIds.has(tid)) {
          selfHandAnchor.remove(oldNode);
          handNodeMap.delete(tid);
        }
      }

      const now = performance.now();
      const handAnim = data.handAnim || null; // { type: 'fullSort', dur: 260 } | { type: 'insertArc', tileId, slideDur: 200, arcDur: 320 }
      handTileNodes = [];
      selectedIdx = -1;

      handItems.forEach((item, idx) => {
        if (item.isDrawn) curX += drawnGapW;
        const targetX = curX;

        let ht = handNodeMap.get(item.id);
        const isBrandNew = !ht;
        const needsRebuild = ht && (ht.userData.kind !== item.kind || !!ht.userData.wasUnrevealed !== !!item.isUnrevealed);

        if (needsRebuild) {
          const prevX = ht.userData.curX;
          const prevY = ht.userData.curY;
          selfHandAnchor.remove(ht);
          ht = buildTileMesh(item.kind, { cloneBody: true, noShadow: true, isUnrevealed: !!item.isUnrevealed });
          ht.userData.curX = prevX;
          ht.userData.curY = prevY;
          ht.userData.curZ = 0;
          ht.userData.curRotX = 0;
          ht.userData.curRotY = item.isUnrevealed ? Math.PI : 0;
          ht.userData.wasUnrevealed = !!item.isUnrevealed;
          ht.position.set(prevX, prevY, 0);
          selfHandAnchor.add(ht);
          handNodeMap.set(item.id, ht);
        } else if (isBrandNew) {
          ht = buildTileMesh(item.kind, { cloneBody: true, noShadow: true, isUnrevealed: !!item.isUnrevealed });
          // Smooth drop-in for newly drawn tile arriving at far-right gap!
          const initY = item.isDrawn ? 0.65 : (item.isSlotIn ? 0.55 : 0);
          ht.position.set(targetX, initY, 0);
          if (item.isUnrevealed) ht.rotation.y = Math.PI;
          ht.userData.curX = targetX;
          ht.userData.curY = initY;
          ht.userData.curZ = 0;
          ht.userData.curRotX = 0;
          ht.userData.curRotY = item.isUnrevealed ? Math.PI : 0;
          ht.userData.wasUnrevealed = !!item.isUnrevealed;
          ht.userData.anim = null;
          if (item.isDrawn) {
            ht.userData.slotInTime = now;
          }
          selfHandAnchor.add(ht);
          handNodeMap.set(item.id, ht);
        }

        const prevRestX = ht.userData.curX != null ? ht.userData.curX : targetX;
        ht.userData.handIdx = idx;
        ht.userData.tileData = item;
        ht.userData.restX = targetX;
        ht.userData.peekProgress = item.isUnrevealed ? (ht.userData.peekProgress || 0) : 1;

        // Configure explicit non-teleporting animations for existing tiles whose X changed!
        if (!isBrandNew && Math.abs(targetX - prevRestX) > 0.01) {
          if (handAnim && handAnim.type === 'insertArc' && handAnim.tileId === item.id) {
            // 3-Stage Smooth Arc Insertion (320ms): Lift above hand -> Glide to slot -> Softly drop in!
            ht.userData.anim = {
              type: 'insertArc',
              start: now,
              dur: handAnim.arcDur || 320,
              fromX: prevRestX,
              toX: targetX,
            };
          } else {
            // Smooth horizontal slide (260ms for fullSort, 200ms for sibling parting/closing)
            const dur = handAnim
              ? (handAnim.type === 'fullSort' ? (handAnim.dur || 260) : (handAnim.slideDur || 200))
              : 200;
            ht.userData.anim = {
              type: 'slideX',
              start: now,
              dur,
              fromX: prevRestX,
              toX: targetX,
            };
          }
        } else if (item.isSlotIn && !ht.userData.anim) {
          ht.userData.slotInTime = now;
        }

        if (selectedTileId != null && item.id === selectedTileId) {
          selectedIdx = idx;
        }
        ht.visible = (flyingHideHandTileId == null || item.id !== flyingHideHandTileId);
        handTileNodes.push(ht);

        curX += stepW + (item.gapAfter && idx < handItems.length - 1 ? customGapW : 0);
      });

      if (hoveredIdx >= handTileNodes.length) hoveredIdx = -1;

      positionSelfHandAnchor();
      if (!lastLayoutMetrics) emitLayoutMetrics();
      // Re-apply active icy-cyan lookup highlight across freshly rebuilt table & hand meshes (strictly selection-only)
      currentHighlightedKind = -999;
      currentHighlightedExcludeIdx = -999;
      syncActiveLookupHighlight();

      renderer.shadowMap.needsUpdate = true;
    }

    function setWallsVisible(v) {
      wallGroup.visible = !!v;
      renderer.shadowMap.needsUpdate = true;
    }

    // ---- 3D Gameplay Animations (Head = Normal Draw, Tail = Flower / Kong Replacement) ----
    function animateDrawFromWall(optionsOrCb) {
      const cfg = (typeof optionsOrCb === 'function')
        ? { source: 'head', targetSeat: 0, onDone: optionsOrCb }
        : (optionsOrCb || {});
      const source = cfg.source === 'tail' ? 'tail' : 'head';
      const targetSeat = cfg.targetSeat != null ? cfg.targetSeat : 0;
      const dur = cfg.durMs || (source === 'tail' ? 380 : 340);

      // Clean up any previous in-flight draw cleanly
      if (drawFlyAnim) {
        if (drawFlyAnim.mesh) fx3dGroup.remove(drawFlyAnim.mesh);
        if (drawFlyAnim.hideHandTileId != null) {
          const prevNode = handNodeMap.get(drawFlyAnim.hideHandTileId);
          if (prevNode) prevNode.visible = true;
        }
        if (drawFlyAnim.hideOppNode) drawFlyAnim.hideOppNode.visible = true;
        flyingHideHandTileId = null;
        drawFlyAnim = null;
      }

      const showFaceKind = (targetSeat === 0 && cfg.tileKind != null && cfg.tileKind >= 0) ? cfg.tileKind : -1;
      const mesh = buildTileMesh(showFaceKind, { noShadow: true });
      fx3dGroup.add(mesh);

      camera.updateMatrixWorld();
      selfHandAnchor.updateMatrixWorld();

      // Exact 3D wall origin: 'head' (front draw position) or 'tail' (dead-wall / flower & kong replacement)
      const p0 = (source === 'tail'
        ? (cfg.useNextPos ? nextTailWallPos : lastTailWallPos)
        : (cfg.useNextPos ? nextHeadWallPos : lastHeadWallPos)
      ).clone();

      let p1;
      let hideOppNode = null;
      let hideHandTileId = null;
      const startQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0, 'YXZ'));
      let endQuat;

      if (targetSeat === 0) {
        let targetLocalX = handTileNodes.length ? handTileNodes[handTileNodes.length - 1].userData.restX : 4.0;
        if (cfg.hideHandTileId != null && handNodeMap.has(cfg.hideHandTileId)) {
          const targetNode = handNodeMap.get(cfg.hideHandTileId);
          targetLocalX = targetNode.userData.restX != null ? targetNode.userData.restX : targetLocalX;
          targetNode.visible = false;
          hideHandTileId = cfg.hideHandTileId;
          flyingHideHandTileId = hideHandTileId;
        } else if (handTileNodes.length && cfg.hideHandTileId == null) {
          targetLocalX = handTileNodes[handTileNodes.length - 1].userData.restX + 1.35;
        }
        p1 = new THREE.Vector3(targetLocalX, 0, 0).applyMatrix4(selfHandAnchor.matrixWorld);
        endQuat = new THREE.Quaternion();
        selfHandAnchor.getWorldQuaternion(endQuat);
      } else {
        const oppNodes = oppRackNodes[targetSeat];
        if (oppNodes && oppNodes.length > 0) {
          hideOppNode = oppNodes[oppNodes.length - 1];
          p1 = (hideOppNode.userData.basePos || hideOppNode.position).clone();
          hideOppNode.visible = false;
        } else {
          const fallback = { 1: [12.0, -4.0], 2: [-4.0, -11.3], 3: [-12.0, 4.0] }[targetSeat] || [0, -11.3];
          p1 = new THREE.Vector3(fallback[0], TILE_H / 2, fallback[1]);
        }
        const rotY = { 1: Math.PI / 2, 2: Math.PI, 3: -Math.PI / 2 }[targetSeat] || 0;
        endQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0, 'YXZ'));
      }

      mesh.position.copy(p0);
      mesh.quaternion.copy(startQuat);

      drawFlyAnim = {
        mesh,
        source,
        targetSeat,
        start: performance.now(),
        dur,
        p0,
        p1,
        arcH: source === 'tail' ? 3.2 : 2.3,
        startQuat,
        endQuat,
        hideHandTileId,
        hideOppNode,
        onDone: cfg.onDone || null,
      };
    }

    function animateOpponentHesitation(seatIdx, durMs, onDone) {
      const nodes = oppRackNodes[seatIdx];
      if (!nodes || !nodes.length) { if (onDone) onDone(); return; }
      const idx = Math.floor(Math.random() * Math.max(1, nodes.length - 1));
      oppAnim = { seat: seatIdx, type: 'hesitate', start: performance.now(), dur: durMs || 460, idx, onDone };
    }

    function animateOpponentDiscard(seatIdx, isTsumogiri, onDone) {
      const nodes = oppRackNodes[seatIdx];
      if (!nodes || !nodes.length) { if (onDone) onDone(); return; }
      const idx = isTsumogiri
        ? nodes.length - 1
        : Math.max(0, Math.min(nodes.length - 2, Math.floor(nodes.length * 0.45)));
      oppAnim = {
        seat: seatIdx,
        type: isTsumogiri ? 'tsumogiri' : 'tedashi',
        start: performance.now(),
        dur: isTsumogiri ? 165 : 210,
        idx,
        onDone,
      };
    }

    // ---- Raycasting Helpers ----
    function hitTestSelfHand(clientX, clientY) {
      const ndc = clientToNDC(clientX, clientY);
      pointerNDC.set(ndc.x, ndc.y);
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(selfHandAnchor.children, true);
      if (!hits.length) return null;
      let obj = hits[0].object;
      while (obj && obj.userData.handIdx == null) obj = obj.parent;
      return obj || null;
    }

    function hitTestClaimableDiscard(clientX, clientY) {
      if (!claimableDiscardMesh || !currentCanClaimLatest) return false;
      const ndc = clientToNDC(clientX, clientY);
      pointerNDC.set(ndc.x, ndc.y);
      raycaster.setFromCamera(pointerNDC, camera);
      return raycaster.intersectObject(claimableDiscardMesh, true).length > 0;
    }

    function clearHoldTimer() {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    }

    // ---- Pointer Event Pipeline (Hover Lift + Tap Select Lookup Highlight + Peek + 4-Step Drag + Claim) ----
    renderer.domElement.addEventListener('pointerdown', (ev) => {
      if (gesture) return;
      const hit = hitTestSelfHand(ev.clientX, ev.clientY);

      if (hit && hit.userData.handIdx != null) {
        const idx = hit.userData.handIdx;
        const node = handTileNodes[idx];
        if (!node) return;
        const td = node.userData.tileData;
        const isPeek = !!td.isUnrevealed;

        hoveredIdx = idx;

        try { renderer.domElement.setPointerCapture(ev.pointerId); } catch (_) {}

        const { h: stH } = stageSizePx();
        const tanHalfV = Math.tan((camera.fov * Math.PI) / 360);
        const worldVisH = 2 * handAnchorEffD * tanHalfV;
        const pxPerWorldUnit = stH / worldVisH;

        gesture = {
          mode: isPeek ? 'peek' : 'hand',
          pointerId: ev.pointerId,
          startX: ev.clientX,
          startY: ev.clientY,
          startT: performance.now(),
          origIdx: idx,
          node,
          tileData: td,
          lifted: false,
          overDiscard: false,
          insertIdx: idx,
          lastDx: 0,
          lastDy: 0,
          dragLocalX: node.userData.restX,
          dragLocalY: 0,
          pxPerUnit: pxPerWorldUnit,
          discardLinePx: Math.max(76, TILE_H * pxPerWorldUnit * 1.32),
          samples: [{ t: performance.now(), dy: 0 }],
          peekProgress: 0,
          lastPeekStep: 0,
          keyPulsed: false,
          moved: false,
          holdStart: 0,
        };

        if (isPeek) {
          clearHoldTimer();
          holdTimer = setTimeout(() => {
            if (!gesture || gesture.mode !== 'peek' || gesture.moved) return;
            gesture.holdStart = performance.now();
          }, 210);
        }
        return;
      }

      if (hitTestClaimableDiscard(ev.clientX, ev.clientY)) {
        try { renderer.domElement.setPointerCapture(ev.pointerId); } catch (_) {}
        gesture = {
          mode: 'riverClaim',
          pointerId: ev.pointerId,
          startX: ev.clientX,
          startY: ev.clientY,
          pulledDown: false,
        };
        return;
      }

      // Tapped empty felt -> deselect & clear lookup highlight
      if (selectedIdx >= 0 || selectedTileId != null) {
        selectedIdx = -1;
        selectedTileId = null;
        hoveredIdx = -1;
        syncActiveLookupHighlight();
        if (opts.onSelectTile) opts.onSelectTile(-1, null);
      }
    });

    renderer.domElement.addEventListener('pointermove', (ev) => {
      if (!gesture) {
        const hit = hitTestSelfHand(ev.clientX, ev.clientY);
        if (hit && hit.userData.handIdx != null) {
          hoveredIdx = hit.userData.handIdx;
          renderer.domElement.style.cursor = 'pointer';
        } else {
          hoveredIdx = -1;
          renderer.domElement.style.cursor = hitTestClaimableDiscard(ev.clientX, ev.clientY) ? 'pointer' : 'default';
        }
        return;
      }
      if (gesture.pointerId !== ev.pointerId) return;

      const d = stageDelta(ev.clientX - gesture.startX, ev.clientY - gesture.startY);

      if (gesture.mode === 'riverClaim') {
        if (d.dy >= 14) gesture.pulledDown = true;
        return;
      }

      if (gesture.mode === 'peek') {
        if (Math.hypot(d.dx, d.dy) > 7) {
          gesture.moved = true;
          clearHoldTimer();
          gesture.holdStart = 0;
        }
        const now = performance.now();
        gesture.samples.push({ t: now, dy: d.dy });
        if (gesture.samples.length > 5) gesture.samples.shift();
        if (d.dy < 0) {
          const p = Math.max(0, Math.min(1, -d.dy / 72));
          gesture.peekProgress = p;
          gesture.node.userData.peekProgress = p;
          const step = Math.floor(p * 5);
          if (step > gesture.lastPeekStep && step <= 4) {
            gesture.lastPeekStep = step;
            if (opts.onPeekProgress) opts.onPeekProgress(gesture.tileData, p, false);
          }
          if (!gesture.keyPulsed && p >= 0.28 && gesture.tileData.peekImportance && gesture.tileData.peekImportance !== 'normal') {
            gesture.keyPulsed = true;
            if (opts.onPeekProgress) opts.onPeekProgress(gesture.tileData, p, true);
          }
        }
        return;
      }

      // Mode: 'hand'
      gesture.lastDx = d.dx;
      gesture.lastDy = d.dy;
      const now = performance.now();
      gesture.samples.push({ t: now, dy: d.dy });
      if (gesture.samples.length > 5) gesture.samples.shift();

      if (!gesture.lifted) {
        if (Math.hypot(d.dx, d.dy) < 8) return;
        gesture.lifted = true;
        gesture.node.userData.anim = null;
        if (opts.onLiftStart) opts.onLiftStart(gesture.tileData);
      }

      const enterLine = gesture.discardLinePx;
      const exitLine = enterLine * 0.86;
      const prevOver = gesture.overDiscard;
      if (currentCanDiscard) {
        if (!gesture.overDiscard && -d.dy >= enterLine) gesture.overDiscard = true;
        else if (gesture.overDiscard && -d.dy < exitLine) gesture.overDiscard = false;
      } else {
        gesture.overDiscard = false;
      }
      if (gesture.overDiscard !== prevOver && opts.onDiscardLineChange) {
        opts.onDiscardLineChange(gesture.overDiscard);
      }

      const dxWorld = d.dx / gesture.pxPerUnit;
      const dyWorld = -d.dy / gesture.pxPerUnit;
      gesture.dragLocalX = gesture.node.userData.restX + dxWorld;
      gesture.dragLocalY = gesture.overDiscard
        ? Math.min(4.6, dyWorld)
        : Math.max(-0.35, Math.min(2.1, dyWorld));

      if (!gesture.overDiscard) {
        let nextIdx = 0;
        for (let j = 0; j < handTileNodes.length; j++) {
          if (j === gesture.origIdx) continue;
          if (handTileNodes[j].userData.restX < gesture.dragLocalX) nextIdx++;
        }
        if (nextIdx !== gesture.insertIdx) {
          gesture.insertIdx = nextIdx;
          if (opts.onScrubCross) opts.onScrubCross();
        }
      }
    });

    function finishPointer(ev) {
      if (!gesture || gesture.pointerId !== ev.pointerId) return;
      const g = gesture;
      gesture = null;
      clearHoldTimer();
      try { renderer.domElement.releasePointerCapture(ev.pointerId); } catch (_) {}
      if (opts.onDiscardLineChange) opts.onDiscardLineChange(false);

      if (g.mode === 'riverClaim') {
        const d = stageDelta(ev.clientX - g.startX, ev.clientY - g.startY);
        if (g.pulledDown || Math.hypot(d.dx, d.dy) < 14) {
          if (opts.onClaimLatestDiscard) opts.onClaimLatestDiscard();
        }
        return;
      }

      if (g.mode === 'peek') {
        const dt = performance.now() - g.startT;
        let vy = 0;
        if (g.samples.length >= 2) {
          const a = g.samples[0], b = g.samples[g.samples.length - 1];
          vy = (b.dy - a.dy) / Math.max(1, b.t - a.t);
        }
        const shouldReveal = (!g.moved && dt < 240 && g.peekProgress < 0.15) || g.peekProgress >= 0.48 || vy <= -0.52;
        if (shouldReveal) {
          g.node.userData.peekProgress = 1;
          if (opts.onRevealTile) opts.onRevealTile(g.tileData);
        } else {
          g.node.userData.peekProgress = 0;
        }
        return;
      }

      if (g.lifted) {
        let vy = 0;
        if (g.samples.length >= 2) {
          const a = g.samples[0], b = g.samples[g.samples.length - 1];
          vy = (b.dy - a.dy) / Math.max(1, b.t - a.t);
        }
        const upwardSpeed = Math.abs(Math.min(0, vy));
        const shouldDiscard = currentCanDiscard && (g.overDiscard || (-g.lastDy >= g.discardLinePx * 0.78 && upwardSpeed >= 0.85));

        if (shouldDiscard) {
          if (opts.onDiscardTile) opts.onDiscardTile(g.tileData);
          return;
        }

        if (g.insertIdx !== g.origIdx && opts.onReorderHand) {
          opts.onReorderHand(g.origIdx, g.insertIdx, g.tileData);
          return;
        }
        g.node.userData.slotInTime = performance.now();
        if (opts.onSlotSettle) opts.onSlotSettle();
        syncActiveLookupHighlight();
        return;
      }

      // Clean Tap (<8px movement): Select or 2nd-Tap Discard
      if (opts.onTapTile) {
        opts.onTapTile(g.tileData, g.origIdx);
      } else {
        selectedIdx = (selectedIdx === g.origIdx) ? -1 : g.origIdx;
        selectedTileId = selectedIdx >= 0 ? g.tileData.id : null;
        if (opts.onSelectTile) opts.onSelectTile(selectedIdx, g.tileData);
      }
      if (ev.pointerType === 'touch') hoveredIdx = -1;
      syncActiveLookupHighlight();
    }

    renderer.domElement.addEventListener('pointerup', finishPointer);
    renderer.domElement.addEventListener('pointercancel', finishPointer);
    renderer.domElement.addEventListener('pointerleave', () => {
      hoveredIdx = -1;
    });

    // ---- Responsive Resize ----
    function resize() {
      const w = containerEl.clientWidth || 1280;
      const h = containerEl.clientHeight || 720;
      if (w < 10 || h < 10) return;
      applyAdaptiveCamera(w / h);
      renderer.setSize(w, h);
      positionSelfHandAnchor();
      emitLayoutMetrics();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(containerEl);
    emitLayoutMetrics();

    // ---- Smooth 60fps Animation Loop ----
    let rafId = 0;
    let t0 = performance.now();
    function animate(now) {
      if (!isActive) { rafId = 0; return; }
      rafId = requestAnimationFrame(animate);
      const sec = (now - t0) * 0.001;

      // 1. Contextual 3D Claimable Discard Highlight (Breathing Golden Base Frame + Bouncing Golden ▼)
      if (claimHighlightGroup.visible) {
        const pulse = 0.5 + 0.5 * Math.sin(sec * 4.8);
        goldBaseMat.opacity = 0.72 + pulse * 0.28;
        const fSc = 0.985 + pulse * 0.045;
        goldBaseFrame.scale.set(fSc, fSc, 1);

        goldTriangle.position.y = TILE_D + 0.68 + Math.sin(sec * 5.8) * 0.16;
        goldTriangle.quaternion.copy(camera.quaternion); // Always faces camera cleanly like Ref Image 2!
      }

      // 2. Long-press slow-peek progress tick
      if (gesture && gesture.mode === 'peek' && gesture.holdStart > 0) {
        const p = Math.min(1, (now - gesture.holdStart) / 860);
        gesture.peekProgress = p;
        gesture.node.userData.peekProgress = p;
        const step = Math.floor(p * 5);
        if (step > gesture.lastPeekStep && step <= 4) {
          gesture.lastPeekStep = step;
          if (opts.onPeekProgress) opts.onPeekProgress(gesture.tileData, p, false);
        }
        if (!gesture.keyPulsed && p >= 0.28 && gesture.tileData.peekImportance && gesture.tileData.peekImportance !== 'normal') {
          gesture.keyPulsed = true;
          if (opts.onPeekProgress) opts.onPeekProgress(gesture.tileData, p, true);
        }
        if (p >= 1) {
          const td = gesture.tileData;
          gesture = null;
          if (opts.onRevealTile) opts.onRevealTile(td);
        }
      }

      // 3. 3D Wall-to-Hand Draw Flight Arc (Head = Normal Draw, Tail = Flower / Kong Replacement)
      if (drawFlyAnim) {
        const t = Math.min(1, (now - drawFlyAnim.start) / drawFlyAnim.dur);
        const ease = easeOutCubic(t);
        const m = drawFlyAnim.mesh;
        m.position.lerpVectors(drawFlyAnim.p0, drawFlyAnim.p1, ease);
        m.position.y += Math.sin(t * Math.PI) * (drawFlyAnim.arcH || 2.4);
        if (drawFlyAnim.startQuat && drawFlyAnim.endQuat) {
          m.quaternion.copy(drawFlyAnim.startQuat).slerp(drawFlyAnim.endQuat, ease);
        }
        if (t >= 1) {
          fx3dGroup.remove(m);
          if (drawFlyAnim.hideHandTileId != null) {
            const landNode = handNodeMap.get(drawFlyAnim.hideHandTileId);
            if (landNode) {
              landNode.visible = true;
              landNode.userData.curY = 0.08;
              landNode.userData.slotInTime = now;
            }
            if (flyingHideHandTileId === drawFlyAnim.hideHandTileId) flyingHideHandTileId = null;
          }
          if (drawFlyAnim.hideOppNode) {
            drawFlyAnim.hideOppNode.visible = true;
          }
          const cb = drawFlyAnim.onDone;
          drawFlyAnim = null;
          if (cb) cb();
        }
      }

      // 4. Opponent 3D Rack Hesitation / Tsumogiri / Tedashi Motion
      if (oppAnim) {
        const nodes = oppRackNodes[oppAnim.seat];
        const t = Math.min(1, (now - oppAnim.start) / oppAnim.dur);
        const targetNode = nodes && nodes[oppAnim.idx];
        if (targetNode && targetNode.userData.basePos) {
          const bp = targetNode.userData.basePos;
          if (oppAnim.type === 'hesitate') {
            targetNode.position.set(bp.x, bp.y + Math.sin(t * Math.PI) * 0.34, bp.z);
          } else {
            const inwardX = oppAnim.seat === 1 ? -1.4 : (oppAnim.seat === 3 ? 1.4 : 0);
            const inwardZ = oppAnim.seat === 2 ? 1.4 : 0;
            const ease = t * t;
            targetNode.position.set(
              bp.x + inwardX * ease,
              bp.y + Math.sin(t * Math.PI) * 0.45,
              bp.z + inwardZ * ease
            );
          }
        }
        if (t >= 1) {
          if (targetNode && targetNode.userData.basePos) targetNode.position.copy(targetNode.userData.basePos);
          const cb = oppAnim.onDone;
          oppAnim = null;
          if (cb) cb();
        }
      }

      // 5. Persistent Self-Hand Animations: Full-Hand Slide / 3-Stage Single-Tile Arc Insertion / Hover / Select / Drag
      const isDraggingHand = gesture && gesture.mode === 'hand' && gesture.lifted;
      const slotStep = TILE_W + 0.015;

      for (let i = 0; i < handTileNodes.length; i++) {
        const node = handTileNodes[i];
        const td = node.userData.tileData;
        const anim = node.userData.anim;

        // Explicit deterministic keyframed animations (Behavior A: 260ms slideX, Behavior B: 320ms 3-stage insertArc)
        if (anim && !(isDraggingHand && i === gesture.origIdx)) {
          const t = Math.min(1, (now - anim.start) / Math.max(1, anim.dur));
          if (anim.type === 'slideX') {
            const e = easeOutCubic(t);
            node.userData.curX = anim.fromX + (anim.toX - anim.fromX) * e;
            const wantY = (i === selectedIdx) ? 0.50 : (i === hoveredIdx ? 0.24 : 0);
            node.userData.curY += (wantY - node.userData.curY) * 0.28;
            node.userData.curZ += (0 - node.userData.curZ) * 0.28;
            node.userData.curRotX += (0 - node.userData.curRotX) * 0.28;
          } else if (anim.type === 'insertArc') {
            // 3-Stage Arc over hand top:
            //   [0.00..0.24]: Lift cleanly above hand top (y: 0 -> 1.72, z: 0 -> 0.36)
            //   [0.24..0.74]: Horizontal glide across top from fromX -> toX with subtle crest
            //   [0.74..1.00]: Soft vertical drop-in into parted slot (y: 1.72 -> 0, z: 0.36 -> 0)
            const liftH = 1.74;
            if (t < 0.24) {
              const p = easeOutCubic(t / 0.24);
              node.userData.curX = anim.fromX;
              node.userData.curY = liftH * p;
              node.userData.curZ = 0.36 * p;
              node.userData.curRotX = -0.10 * p;
            } else if (t < 0.74) {
              const p = easeOutCubic((t - 0.24) / 0.50);
              node.userData.curX = anim.fromX + (anim.toX - anim.fromX) * p;
              node.userData.curY = liftH + Math.sin(p * Math.PI) * 0.16;
              node.userData.curZ = 0.36;
              node.userData.curRotX = -0.10;
            } else {
              const p = easeOutCubic((t - 0.74) / 0.26);
              node.userData.curX = anim.toX;
              node.userData.curY = liftH * (1 - p);
              node.userData.curZ = 0.36 * (1 - p);
              node.userData.curRotX = -0.10 * (1 - p);
            }
          }
          const targetRotY = td.isUnrevealed ? Math.PI * (1 - (node.userData.peekProgress || 0)) : 0;
          node.userData.curRotY += (targetRotY - node.userData.curRotY) * 0.30;
          node.position.set(node.userData.curX, node.userData.curY, node.userData.curZ);
          node.rotation.set(node.userData.curRotX, node.userData.curRotY, 0);
          node.scale.setScalar(1.0);
          if (t >= 1) {
            node.userData.curX = anim.toX;
            if (anim.type === 'insertArc') {
              node.userData.curY = 0;
              node.userData.curZ = 0;
              node.userData.curRotX = 0;
            }
            node.userData.anim = null;
          }
          continue;
        }

        // Standard interactive spring physics (Hover / Select / Peek / Drag)
        let targetX = node.userData.restX;
        let targetY = (i === selectedIdx) ? 0.50 : (i === hoveredIdx && !isDraggingHand ? 0.24 : 0);
        let targetZ = 0;
        let targetRotX = 0;
        let targetRotY = td.isUnrevealed ? Math.PI * (1 - (node.userData.peekProgress || 0)) : 0;
        let targetScale = 1.0;

        if (isDraggingHand) {
          if (i === gesture.origIdx) {
            targetX = gesture.dragLocalX;
            targetY = Math.max(0.28, gesture.dragLocalY);
            targetZ = gesture.overDiscard ? 0.95 : 0.52;
            targetRotX = gesture.overDiscard ? -0.24 : -0.05;
            targetScale = gesture.overDiscard ? 1.07 : 1.05;
          } else if (!gesture.overDiscard) {
            if (gesture.origIdx < gesture.insertIdx && i > gesture.origIdx && i <= gesture.insertIdx) {
              targetX -= slotStep;
            } else if (gesture.origIdx > gesture.insertIdx && i >= gesture.insertIdx && i < gesture.origIdx) {
              targetX += slotStep;
            }
          }
        } else if (node.userData.slotInTime > 0) {
          const st = (now - node.userData.slotInTime) / 160;
          if (st >= 1) {
            node.userData.slotInTime = 0;
          } else {
            targetY = st < 0.7 ? (0.48 * (1 - st / 0.7) - 0.05 * (st / 0.7)) : (-0.05 * (1 - (st - 0.7) / 0.3));
          }
        }

        const lerpRate = (isDraggingHand && i === gesture.origIdx) ? 0.52 : 0.26;
        node.userData.curX += (targetX - node.userData.curX) * lerpRate;
        node.userData.curY += (targetY - node.userData.curY) * lerpRate;
        node.userData.curZ += (targetZ - node.userData.curZ) * lerpRate;
        node.userData.curRotX += (targetRotX - node.userData.curRotX) * 0.28;
        node.userData.curRotY += (targetRotY - node.userData.curRotY) * 0.30;

        node.position.set(node.userData.curX, node.userData.curY, node.userData.curZ);
        node.rotation.set(node.userData.curRotX, node.userData.curRotY, 0);
        const curSc = node.scale.x + (targetScale - node.scale.x) * 0.30;
        node.scale.setScalar(curSc);

        const isSelOrDrag = (i === selectedIdx) || (isDraggingHand && i === gesture.origIdx);
        const isHover = (i === hoveredIdx && !isDraggingHand);
        const isKeyPeek = td.isUnrevealed && (node.userData.peekProgress || 0) >= 0.28 && td.peekImportance && td.peekImportance !== 'normal';

        // Do NOT overwrite emissive on hand tiles currently using shared cyan lookup highlight material!
        if (!node.userData.isLookupMatch) {
          if (node.userData.ivoryMesh) {
            node.userData.ivoryMesh.material.emissive.setHex(
              isKeyPeek ? 0x452b04 : (isSelOrDrag ? 0x2c2206 : (isHover ? 0x161204 : 0x000000))
            );
          }
          if (node.userData.faceMesh) {
            node.userData.faceMesh.material.emissive.setHex(
              isKeyPeek ? 0x302004 : (isSelOrDrag ? 0x1f1805 : (isHover ? 0x100c03 : 0x000000))
            );
          }
        }
      }

      renderer.render(scene, camera);
    }
    rafId = requestAnimationFrame(animate);

    return {
      renderState,
      setWallsVisible,
      setHighlightedKind: applyMatchingTileHighlight,
      setLookupHighlightEnabled(v) {
        lookupHighlightEnabled = !!v;
        syncActiveLookupHighlight();
      },
      isLookupHighlightEnabled() { return lookupHighlightEnabled; },
      getLayoutMetrics() { return lastLayoutMetrics || emitLayoutMetrics(); },
      getWallAnchors() {
        return {
          head: nextHeadWallPos.clone(),
          lastHead: lastHeadWallPos.clone(),
          tail: nextTailWallPos.clone(),
          lastTail: lastTailWallPos.clone(),
        };
      },
      animateDrawFromWall,
      animateOpponentHesitation,
      animateOpponentDiscard,
      resize,
      selectTile(idx) {
        selectedIdx = idx;
        selectedTileId = (idx >= 0 && handTileNodes[idx] && handTileNodes[idx].userData.tileData)
          ? handTileNodes[idx].userData.tileData.id : null;
        syncActiveLookupHighlight();
      },
      setSelectedTileId(tid) {
        selectedTileId = tid;
        selectedIdx = handTileNodes.findIndex(n => n.userData.tileData && n.userData.tileData.id === tid);
        syncActiveLookupHighlight();
      },
      getHighlightedKind() { return currentHighlightedKind; },
      getHighlightedHandIndices() {
        const res = [];
        for (let i = 0; i < handTileNodes.length; i++) {
          if (handTileNodes[i].userData.isLookupMatch) res.push(i);
        }
        return res;
      },
      setActive(active) {
        const next = !!active;
        if (next === isActive) return;
        isActive = next;
        if (isActive) {
          resize();
          if (!rafId) rafId = requestAnimationFrame(animate);
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      getCamera() { return camera; },
      getScene() { return scene; },
      destroy() {
        isActive = false;
        if (rafId) cancelAnimationFrame(rafId);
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
