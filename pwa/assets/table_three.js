// True 3D WebGL Hong Kong Mahjong Table Renderer (Three.js) — Warm Ivory Satin, Walnut Rails & Weighted Ink Edition (v22)
(function (global) {
  'use strict';

  const TILE_W = 1.0;
  const TILE_H = 1.34;
  const TILE_D = 0.70;
  const TILE_R_XY = 0.105; // 10.5% of W: lush pillowed outer corners
  const TILE_R_Z  = 0.078; // 11.1% of D: smooth rounded shoulder bevels
  const IVORY_RATIO = 0.70;
  const Z_SPLIT = TILE_D * (0.5 - IVORY_RATIO); // -0.140 (70% warm ivory / 30% jade resin)
  const EQUIRECT_MAPPING = 303; // THREE.EquirectangularReflectionMapping (auto-PMREM inside WebGLRenderer)

  const FACE_BG = '#E4DCC8';
  const HOLLOW_BG = '#EAE2D0';
  const FONT_SERIF = '"Kaiti TC","STKaiti","BiauKai","Songti TC","STSong","Noto Serif CJK HK","Noto Serif TC",serif';

  // ---- Anisotropic Rounded Mahjong Tile Geometry (R_xy = 10.5% W, R_z = 11.1% D, segments = 5, C1 analytic normals) ----
  function createMahjongTileGeometry(THREE) {
    const g = new THREE.RoundedBoxGeometry(TILE_W, TILE_H, TILE_D, 5, TILE_R_XY);
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const ix = TILE_W / 2 - TILE_R_XY;
    const iy = TILE_H / 2 - TILE_R_XY;
    const iz = TILE_D / 2 - TILE_R_Z;
    const izOrig = TILE_D / 2 - TILE_R_XY;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const cx = Math.max(-ix, Math.min(ix, x));
      const cy = Math.max(-iy, Math.min(iy, y));
      const czOrig = Math.max(-izOrig, Math.min(izOrig, z));
      const dz = z - czOrig;
      const finalZ = Math.abs(z) <= izOrig
        ? (z / izOrig) * iz
        : Math.sign(z) * (iz + Math.abs(dz) * (TILE_R_Z / TILE_R_XY));
      pos.setZ(i, finalZ);

      // Exact analytic ellipsoid-bevel normal (100% C1-smooth across all 6 face groups!)
      const cz = Math.max(-iz, Math.min(iz, finalZ));
      const ex = (x - cx) / (TILE_R_XY * TILE_R_XY);
      const ey = (y - cy) / (TILE_R_XY * TILE_R_XY);
      const ez = (finalZ - cz) / (TILE_R_Z * TILE_R_Z);
      const len = Math.hypot(ex, ey, ez);
      if (len > 1e-6) {
        norm.setXYZ(i, ex / len, ey / len, ez / len);
      }
    }
    pos.needsUpdate = true;
    norm.needsUpdate = true;
    return g;
  }

  // ---- Offline Warm-Studio Satin envMap (Soft warm-overhead dome, ZERO harsh specular hotspots, lush emerald bounce) ----
  function createOfflineStudioEnvMap(THREE) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 256;
    const ctx = cv.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0.00, '#d8d1c3');
    bg.addColorStop(0.28, '#c2bbb0');
    bg.addColorStop(0.50, '#8f938a');
    bg.addColorStop(0.62, '#4c695b');
    bg.addColorStop(0.82, '#21473a');
    bg.addColorStop(1.00, '#122c23');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    function softPanel(cx, cy, rx, ry, col, alpha) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const rg = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      rg.addColorStop(0, col);
      rg.addColorStop(0.55, col);
      rg.addColorStop(1, 'rgba(225,218,205,0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Broad warm overhead studio softbox for smooth satin-matte sheen across tile shoulders, metal compass bevel & wood rails
    softPanel(256, 36, 220, 44, '#f2ead9', 0.56);
    softPanel(162, 62, 160, 46, '#ebe3d3', 0.44);
    softPanel(368, 76, 136, 38, '#dad3c4', 0.30);

    const tex = new THREE.CanvasTexture(cv);
    tex.mapping = EQUIRECT_MAPPING;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  // ---- Ultra-Soft Inter-Tier AO Texture (gentle contact depth between stacked double-tier wall tiles, never a black stripe) ----
  function createWallTierAoTexture(THREE) {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.save();
    ctx.shadowColor = 'rgba(8, 28, 20, 0.36)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(8, 28, 20, 0.28)';
    ctx.beginPath();
    ctx.roundRect(18, 18, 92, 92, 18);
    ctx.fill();
    ctx.restore();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  // ---- Soft Recessed Felt Inset Shadow under Center Metal Compass Housing ----
  function createCompassInsetAoTexture(THREE) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    // Soft diffused outer shadow halo
    ctx.save();
    ctx.shadowColor = 'rgba(2, 14, 10, 0.72)';
    ctx.shadowBlur = 22;
    ctx.fillStyle = 'rgba(2, 14, 10, 0.56)';
    ctx.beginPath();
    ctx.roundRect(24, 24, 208, 208, 20);
    ctx.fill();
    ctx.restore();
    // Tighter contact lip right along the chamfered bezel perimeter
    ctx.save();
    ctx.shadowColor = 'rgba(1, 10, 7, 0.85)';
    ctx.shadowBlur = 7;
    ctx.fillStyle = 'rgba(1, 10, 7, 0.72)';
    ctx.beginPath();
    ctx.roundRect(26, 26, 204, 204, 18);
    ctx.fill();
    ctx.restore();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  // ---- 3D Deep-Ink Weighted tiles.js Face Texture (512x686, equalized bamboo/circle ink weight, zero edits to tiles.js!) ----
  function buildTileSVGDataURI(kind, cyanHighlight = false) {
    if (!global.HKTiles || typeof global.HKTiles.buildTileInner !== 'function') return null;
    let inner = global.HKTiles.buildTileInner(kind);
    if (!inner) return null;

    const isBambooStick = (kind >= 19 && kind <= 26);
    const isOneSok = (kind === 18);
    const isCircle = (kind >= 9 && kind <= 17);

    // Deep saturated lacquer-enamel ink palette so bamboo & circles match wind/dragon visual weight at distance
    inner = inner
      .replace(/#2d4c8e/gi, '#0E2459')
      .replace(/#298a61/gi, '#095228')
      .replace(/#c84b4b/gi, '#A61212')
      .replace(/#d4a933/gi, '#9E6C04')
      .replace(/#d05d84/gi, '#A82250');

    // Suit-tailored stroke reinforcement (bamboo sticks x1.42, circles/1-sok x1.36, calligraphy text x1.45)
    inner = inner.replace(/<([a-z]+)\b([^>]*)>/gi, (full, tag, attrs) => {
      const t = tag.toLowerCase();
      if (t === 'text') {
        let a = attrs.replace(/opacity="0\.88"/g, 'opacity="0.98"');
        if (/stroke-width="[0-9.]+"/i.test(a)) {
          a = a.replace(/stroke-width="([0-9.]+)"/i, (_, v) => {
            const boosted = (parseFloat(v) * 1.45).toFixed(2);
            return `stroke-width="${boosted}" paint-order="stroke fill" stroke-linejoin="round"`;
          });
        } else {
          const fillMatch = a.match(/fill="([^"]+)"/i);
          if (fillMatch) {
            a += ` stroke="${fillMatch[1]}" stroke-width="0.55" paint-order="stroke fill" stroke-linejoin="round"`;
          }
        }
        return `<${tag}${a}>`;
      }
      if (/stroke-width="[0-9.]+"/i.test(attrs)) {
        const a = attrs.replace(/stroke-width="([0-9.]+)"/gi, (_, v) => {
          const n = parseFloat(v);
          const mul = isBambooStick ? (n < 4.5 ? 1.42 : 1.24)
            : (isCircle || isOneSok) ? (n < 4.5 ? 1.36 : 1.22)
            : (n < 4.5 ? 1.24 : 1.14);
          return `stroke-width="${(n * mul).toFixed(2)}"`;
        });
        return `<${tag}${a}>`;
      }
      return full;
    });

    if (cyanHighlight) {
      inner = inner.replace(/fill="#ffffff"/gi, isBambooStick ? 'fill="#bde4d8"' : 'fill="#dff5ff"');
    } else if (isBambooStick) {
      // Soft jade-tinted core inside hollow bamboo sticks prevents far-distance discard river washout!
      inner = inner.replace(/fill="#ffffff"/gi, 'fill="#C4DEC8"');
    } else {
      inner = inner.replace(/fill="#ffffff"/gi, `fill="${HOLLOW_BG}"`);
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="472" height="634" viewBox="0 0 100 136">${inner}</svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function paintTileFaceBase(ctx, cyanHighlight) {
    if (cyanHighlight) {
      const grad = ctx.createLinearGradient(0, 0, 0, 686);
      grad.addColorStop(0, '#DFF5FF');
      grad.addColorStop(0.60, '#C2ECFF');
      grad.addColorStop(1, '#A6E0FC');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 686);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.roundRect(26, 26, 460, 634, 44);
      ctx.stroke();
    } else {
      // Subdued warm cream-ivory gradient (~12% lower brightness than v21 — zero overexposure!)
      const grad = ctx.createLinearGradient(0, 0, 0, 686);
      grad.addColorStop(0.00, '#E9E1CE');
      grad.addColorStop(0.55, '#E3DAC6');
      grad.addColorStop(1.00, '#DAD0BA');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 686);
    }
  }

  function drawFallbackTileLabel(ctx, kind) {
    const labels = [
      '一萬','二萬','三萬','四萬','五萬','六萬','七萬','八萬','九萬',
      '一筒','二筒','三筒','四筒','五筒','六筒','七筒','八筒','九筒',
      '一索','二索','三索','四索','五索','六索','七索','八索','九索',
      '東','南','西','北','中','發','白',
      '春','夏','秋','冬','梅','蘭','菊','竹',
    ];
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 180px ${FONT_SERIF}`;
    ctx.fillStyle = '#163675';
    ctx.fillText(labels[kind] || '?', 256, 343);
    ctx.restore();
  }

  function createTileFaceTexture(THREE, kind, maxAniso, cyanHighlight = false, onReady = null) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 686;
    const ctx = cv.getContext('2d');

    paintTileFaceBase(ctx, cyanHighlight);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 8;
    tex.needsUpdate = true;

    const uri = buildTileSVGDataURI(kind, cyanHighlight);
    if (!uri) {
      drawFallbackTileLabel(ctx, kind);
      tex.needsUpdate = true;
      return tex;
    }

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      paintTileFaceBase(ctx, cyanHighlight);
      // Subtle 1.2px engraved deboss micro-shadow + crisp unblurred top ink pass
      ctx.save();
      ctx.shadowColor = cyanHighlight ? 'rgba(10, 62, 98, 0.34)' : 'rgba(32, 22, 10, 0.36)';
      ctx.shadowBlur = 1.9;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 1.5;
      ctx.drawImage(img, 20, 26, 472, 634);
      ctx.restore();
      ctx.drawImage(img, 20, 26, 472, 634);
      if (cyanHighlight) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.11)';
        ctx.fillRect(0, 0, 512, 686);
      }
      tex.needsUpdate = true;
      if (onReady) onReady();
    };
    img.onerror = () => {
      drawFallbackTileLabel(ctx, kind);
      tex.needsUpdate = true;
      if (onReady) onReady();
    };
    img.src = uri;
    return tex;
  }

  function createPeekCueTexture(THREE, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 344;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#3B8E58';
    ctx.fillRect(0, 0, 256, 344);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(20, 20, 216, 304, 24);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 84px ${FONT_SERIF}`;
    ctx.fillStyle = 'rgba(255, 250, 210, 0.90)';
    ctx.fillText('雀', 128, 138);
    ctx.font = '900 32px -apple-system, sans-serif';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('▲ 搓牌', 128, 248);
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

    // Warm overhead emerald spotlight centered on the discard river, naturally vignetting toward the mahogany rails
    const rg = ctx.createRadialGradient(512, 492, 65, 512, 512, 745);
    rg.addColorStop(0.00, '#288f6f');
    rg.addColorStop(0.34, '#1e765c');
    rg.addColorStop(0.68, '#125441');
    rg.addColorStop(0.90, '#093629');
    rg.addColorStop(1.00, '#05221a');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 1024, 1024);

    // Fine wool felt micro-grain texture (deterministic pseudo-random textile fibers)
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    ctx.fillStyle = 'rgba(235, 255, 244, 0.017)';
    for (let i = 0; i < 14000; i++) {
      const x = (nextRand() * 1024) | 0;
      const y = (nextRand() * 1024) | 0;
      ctx.fillRect(x, y, 2, 1);
    }
    ctx.fillStyle = 'rgba(2, 18, 13, 0.024)';
    for (let i = 0; i < 12000; i++) {
      const x = (nextRand() * 1024) | 0;
      const y = (nextRand() * 1024) | 0;
      ctx.fillRect(x, y, 1, 2);
    }

    // Subtle, blended inner decorative frame & corner lines (softly integrated into felt)
    ctx.strokeStyle = 'rgba(4, 30, 22, 0.24)';
    ctx.lineWidth = 3.2;
    ctx.strokeRect(156, 156, 712, 712);
    ctx.strokeStyle = 'rgba(150, 232, 204, 0.065)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(160, 160, 704, 704);

    ctx.strokeStyle = 'rgba(4, 30, 22, 0.17)';
    ctx.lineWidth = 2.4;
    const corners = [[156,156,392,392],[868,156,632,392],[156,868,392,632],[868,868,632,632]];
    for (const [x1,y1,x2,y2] of corners) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }

    ctx.save();
    ctx.font = `900 48px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(4, 30, 22, 0.13)';
    ctx.fillText('香 港 麻 雀', 512, 342);
    ctx.restore();

    // Baked recessed inner rail shadow along all 4 perimeter edges (sunken felt depth against mahogany rails)
    const rimDepth = 48;
    const topSh = ctx.createLinearGradient(0, 0, 0, rimDepth);
    topSh.addColorStop(0, 'rgba(2, 13, 10, 0.62)');
    topSh.addColorStop(0.35, 'rgba(2, 13, 10, 0.26)');
    topSh.addColorStop(1, 'rgba(2, 13, 10, 0)');
    ctx.fillStyle = topSh;
    ctx.fillRect(0, 0, 1024, rimDepth);

    const botSh = ctx.createLinearGradient(0, 1024, 0, 1024 - rimDepth);
    botSh.addColorStop(0, 'rgba(2, 13, 10, 0.56)');
    botSh.addColorStop(0.35, 'rgba(2, 13, 10, 0.22)');
    botSh.addColorStop(1, 'rgba(2, 13, 10, 0)');
    ctx.fillStyle = botSh;
    ctx.fillRect(0, 1024 - rimDepth, 1024, rimDepth);

    const leftSh = ctx.createLinearGradient(0, 0, rimDepth, 0);
    leftSh.addColorStop(0, 'rgba(2, 13, 10, 0.60)');
    leftSh.addColorStop(0.35, 'rgba(2, 13, 10, 0.25)');
    leftSh.addColorStop(1, 'rgba(2, 13, 10, 0)');
    ctx.fillStyle = leftSh;
    ctx.fillRect(0, 0, rimDepth, 1024);

    const rightSh = ctx.createLinearGradient(1024, 0, 1024 - rimDepth, 0);
    rightSh.addColorStop(0, 'rgba(2, 13, 10, 0.60)');
    rightSh.addColorStop(0.35, 'rgba(2, 13, 10, 0.25)');
    rightSh.addColorStop(1, 'rgba(2, 13, 10, 0)');
    ctx.fillStyle = rightSh;
    ctx.fillRect(1024 - rimDepth, 0, rimDepth, 1024);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 8;
    return tex;
  }

  // ---- Rich Warm Mahogany Wood Texture (vertical=true for left/right rails, false for top/bottom rails) ----
  function createWoodTexture(THREE, maxAniso, vertical = false) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 512;
    const ctx = cv.getContext('2d');

    ctx.save();
    if (vertical) {
      ctx.translate(256, 256);
      ctx.rotate(Math.PI / 2);
      ctx.translate(-256, -256);
    }

    // Warm dark mahogany base gradient across rail width (y = 0..512)
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.00, '#321609');
    g.addColorStop(0.24, '#472210');
    g.addColorStop(0.52, '#552913');
    g.addColorStop(0.78, '#411e0d');
    g.addColorStop(1.00, '#2a1106');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    // Organic longitudinal mahogany grain waves & fine fiber pores
    for (let i = 0; i < 64; i++) {
      const yBase = (i / 64) * 512;
      const dark = i % 3 !== 0;
      ctx.strokeStyle = dark
        ? `rgba(38, 14, 5, ${0.07 + (i % 5) * 0.025})`
        : `rgba(225, 148, 92, ${0.045 + (i % 4) * 0.015})`;
      ctx.lineWidth = dark ? (2.2 + (i % 3) * 1.4) : (1.5 + (i % 2));
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const wave = Math.sin(x * 0.014 + i * 0.72) * 5.2 + Math.cos(x * 0.032 - i * 0.45) * 2.2;
        if (x === 0) ctx.moveTo(x, yBase + wave);
        else ctx.lineTo(x, yBase + wave);
      }
      ctx.stroke();
    }

    // Subtle fine longitudinal wood pores
    for (let i = 0; i < 360; i++) {
      const px = (i * 97) % 512;
      const py = (i * 53 + ((i * 17) % 29)) % 512;
      const pw = 18 + (i % 42);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(30, 11, 4, 0.085)' : 'rgba(240, 175, 120, 0.04)';
      ctx.fillRect(px, py, pw, 1.4);
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAniso || 8;
    return tex;
  }

  // ---- Recessed 3D Brushed-Metal Center Compass Texture (1024x1024, preserves exact wind/seat/text logic) ----
  function createCompassTexture(THREE, info, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 1024;
    const ctx = cv.getContext('2d');
    const S = 1024;
    const C = 512;

    // 1. Dark brushed slate-gunmetal base
    const baseGrad = ctx.createLinearGradient(0, 0, S, S);
    baseGrad.addColorStop(0.0, '#4d535b');
    baseGrad.addColorStop(0.45, '#3b4047');
    baseGrad.addColorStop(1.0, '#2a2e34');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, S, S);

    // 2. Four subtly shaded chamfered trapezoidal metal bevel sectors (gives recessed 3D slope relief)
    const sectorPolys = [
      // Top bevel (catches subtle warm overhead highlight)
      { pts: [[0, 0], [S, 0], [C, C]], col1: '#4c525a', col2: '#353a40', gx: [C, 0, C, C] },
      // Left bevel (catches left-overhead satin sheen)
      { pts: [[0, 0], [C, C], [0, S]], col1: '#494f57', col2: '#33383e', gx: [0, C, C, C] },
      // Right bevel (deeper metallic tone)
      { pts: [[S, 0], [S, S], [C, C]], col1: '#3a3f46', col2: '#2c3036', gx: [S, C, C, C] },
      // Bottom bevel (slight warm front bevel reflection)
      { pts: [[0, S], [C, C], [S, S]], col1: '#424850', col2: '#2f343a', gx: [C, S, C, C] },
    ];
    for (const sec of sectorPolys) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sec.pts[0][0], sec.pts[0][1]);
      ctx.lineTo(sec.pts[1][0], sec.pts[1][1]);
      ctx.lineTo(sec.pts[2][0], sec.pts[2][1]);
      ctx.closePath();
      const sg = ctx.createLinearGradient(sec.gx[0], sec.gx[1], sec.gx[2], sec.gx[3]);
      sg.addColorStop(0, sec.col1);
      sg.addColorStop(1, sec.col2);
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.restore();
    }

    // Subtle fine radial brushed-metal micro-grain across the housing
    ctx.save();
    for (let r = 210; r < 680; r += 3) {
      ctx.strokeStyle = r % 6 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.028)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(C, C, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Outer beveled perimeter inset frame & soft inner metallic catch-light
    ctx.save();
    ctx.strokeStyle = 'rgba(14, 17, 21, 0.78)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.roundRect(14, 14, S - 28, S - 28, 46);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(215, 224, 234, 0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(24, 24, S - 48, S - 48, 38);
    ctx.stroke();

    // Recessed inner square groove around the bevel apron
    ctx.strokeStyle = 'rgba(16, 19, 23, 0.50)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(114, 114, S - 228, S - 228, 28);
    ctx.stroke();
    ctx.restore();

    // 4. Four crisp diagonal miter seam grooves connecting corners to center ring
    ctx.save();
    const diags = [[32, 32, C, C], [S - 32, 32, C, C], [32, S - 32, C, C], [S - 32, S - 32, C, C]];
    for (const [x1, y1, x2, y2] of diags) {
      ctx.strokeStyle = 'rgba(14, 17, 21, 0.65)';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = 'rgba(210, 220, 230, 0.09)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x1 + 2, y1 - 2); ctx.lineTo(x2 + 2, y2 - 2); ctx.stroke();
    }
    ctx.restore();

    // 5. Understated Recessed Capsule Glow Bars (Active = warm amber-gold, Dealer = warm orange-red, Idle = dark metal)
    const activeSeat = info.activeSeat != null ? info.activeSeat : 0;
    const dealerSeat = info.dealerSeat != null ? info.dealerSeat : 2;
    const barDefs = [
      { seat: 0, x: 268, y: 924, w: 488, h: 30, horiz: true },
      { seat: 1, x: 924, y: 268, w: 30, h: 488, horiz: false },
      { seat: 2, x: 268, y: 70,  w: 488, h: 30, horiz: true },
      { seat: 3, x: 70,  y: 268, w: 30, h: 488, horiz: false },
    ];
    for (const b of barDefs) {
      // Recessed dark metal trough housing
      ctx.save();
      ctx.fillStyle = '#171a1f';
      ctx.beginPath();
      ctx.roundRect(b.x - 8, b.y - 8, b.w + 16, b.h + 16, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(210, 220, 230, 0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const isActiveSeat = b.seat === activeSeat;
      const isDealerSeat = b.seat === dealerSeat;
      const pad = 4;
      const bx = b.x + pad, by = b.y + pad, bw = b.w - pad * 2, bh = b.h - pad * 2;

      if (isActiveSeat) {
        ctx.shadowColor = 'rgba(246, 192, 68, 0.78)';
        ctx.shadowBlur = 22;
        const g = b.horiz
          ? ctx.createLinearGradient(bx, by, bx + bw, by)
          : ctx.createLinearGradient(bx, by, bx, by + bh);
        g.addColorStop(0.0, '#c87e1c');
        g.addColorStop(0.22, '#f5c249');
        g.addColorStop(0.50, '#ffe082');
        g.addColorStop(0.78, '#f5c249');
        g.addColorStop(1.0, '#c87e1c');
        ctx.fillStyle = g;
      } else if (isDealerSeat) {
        ctx.shadowColor = 'rgba(222, 74, 52, 0.72)';
        ctx.shadowBlur = 18;
        const g = b.horiz
          ? ctx.createLinearGradient(bx, by, bx + bw, by)
          : ctx.createLinearGradient(bx, by, bx, by + bh);
        g.addColorStop(0.0, '#8f2419');
        g.addColorStop(0.22, '#d44634');
        g.addColorStop(0.50, '#ee6a52');
        g.addColorStop(0.78, '#d44634');
        g.addColorStop(1.0, '#8f2419');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = '#252a30';
        ctx.shadowBlur = 0;
      }
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 11);
      ctx.fill();
      ctx.restore();
    }

    // 6. Four Wind Characters — EXACT same winds[0..3] & seat mapping preserved!
    const winds = info.winds || ['東', '南', '西', '北'];
    const wSpecs = [
      { ch: winds[0], x: 512, y: 834, rot: 0, seat: 0 },
      { ch: winds[1], x: 834, y: 512, rot: -Math.PI / 2, seat: 1 },
      { ch: winds[2], x: 512, y: 190, rot: Math.PI, seat: 2 },
      { ch: winds[3], x: 190, y: 512, rot: Math.PI / 2, seat: 3 },
    ];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const w of wSpecs) {
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.rotate(w.rot);
      ctx.font = `900 108px ${FONT_SERIF}`;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      if (w.seat === activeSeat) {
        ctx.fillStyle = '#f8d774';
      } else if (w.seat === dealerSeat) {
        ctx.fillStyle = '#e7b5ad';
      } else {
        ctx.fillStyle = '#d4dbe2';
      }
      ctx.fillText(w.ch, 0, 0);
      ctx.restore();
    }

    // 7. Central Recessed Brushed-Metal Circular Dial with Fine Concentric Machined Rings
    // Outer recessed groove shadow
    ctx.save();
    ctx.beginPath();
    ctx.arc(C, C, 236, 0, Math.PI * 2);
    ctx.fillStyle = '#15181d';
    ctx.fill();

    // Brushed metallic bevel collar ring
    const ringG = ctx.createLinearGradient(C - 226, C - 226, C + 226, C + 226);
    ringG.addColorStop(0.0, '#6a727c');
    ringG.addColorStop(0.5, '#434952');
    ringG.addColorStop(1.0, '#272b31');
    ctx.beginPath();
    ctx.arc(C, C, 228, 0, Math.PI * 2);
    ctx.fillStyle = ringG;
    ctx.fill();

    // Inner dark brushed dial face
    const dialG = ctx.createRadialGradient(C - 48, C - 56, 20, C, C, 220);
    dialG.addColorStop(0.0, '#32373e');
    dialG.addColorStop(0.65, '#23272d');
    dialG.addColorStop(1.0, '#181b20');
    ctx.beginPath();
    ctx.arc(C, C, 218, 0, Math.PI * 2);
    ctx.fillStyle = dialG;
    ctx.fill();

    // Subtle concentric brushed lines inside the circular dial
    for (let r = 34; r <= 212; r += 4) {
      ctx.strokeStyle = r % 8 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.035)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(C, C, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crisp hairline inner metallic accent ring
    ctx.strokeStyle = 'rgba(185, 196, 208, 0.24)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(C, C, 204, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Round label & remaining tiles readout (exact same fields, refined typography)
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#ebe2c9';
    ctx.font = `900 62px ${FONT_SERIF}`;
    ctx.fillText(info.roundLabel || '東一局', C, 456);

    ctx.fillStyle = '#9ecae6';
    ctx.font = '900 88px ui-monospace, "SF Mono", monospace';
    ctx.fillText(`餘 ${info.wallLeft != null ? info.wallLeft : 28}`, C, 566);
    ctx.restore();

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 8;
    return tex;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  }

  function easeInOutCubic(t) {
    const x = Math.max(0, Math.min(1, t));
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  const DIE_SIZE = 0.78;
  const PARKED_DIE_SCALE = 0.74;

  // Classic HK Mahjong rounded ivory die face texture (1 & 4 in crimson red, 2/3/5/6 in deep ink)
  function createDiceFaceTexture(THREE, pips, maxAniso) {
    const S = 128;
    const cv = document.createElement('canvas');
    cv.width = S;
    cv.height = S;
    const ctx = cv.getContext('2d');

    // Warm satin ivory base with subtle pillowed shading
    const bg = ctx.createRadialGradient(S * 0.42, S * 0.36, S * 0.08, S * 0.5, S * 0.5, S * 0.74);
    bg.addColorStop(0.0, '#F7F1E2');
    bg.addColorStop(0.68, '#EAE0C9');
    bg.addColorStop(1.0, '#D4C6AA');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    ctx.strokeStyle = 'rgba(130, 108, 76, 0.24)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, S - 8, S - 8);

    const coordsMap = {
      1: [[0.50, 0.50]],
      2: [[0.28, 0.28], [0.72, 0.72]],
      3: [[0.26, 0.26], [0.50, 0.50], [0.74, 0.74]],
      4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
      5: [[0.26, 0.26], [0.74, 0.26], [0.50, 0.50], [0.26, 0.74], [0.74, 0.74]],
      6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.50], [0.72, 0.50], [0.28, 0.76], [0.72, 0.76]],
    };
    const isRed = (pips === 1 || pips === 4);
    const radius = pips === 1 ? S * 0.165 : S * 0.098;
    const pts = coordsMap[pips] || coordsMap[1];

    for (const [nx, ny] of pts) {
      const cx = nx * S;
      const cy = ny * S;
      // Subtle recessed rim highlight
      ctx.beginPath();
      ctx.arc(cx, cy + 1.5, radius * 1.07, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 252, 240, 0.65)';
      ctx.fill();

      const pg = ctx.createRadialGradient(cx - radius * 0.25, cy - radius * 0.25, radius * 0.1, cx, cy, radius);
      if (isRed) {
        pg.addColorStop(0.0, '#E13838');
        pg.addColorStop(0.7, '#B91C1C');
        pg.addColorStop(1.0, '#881313');
      } else {
        pg.addColorStop(0.0, '#2C3A4F');
        pg.addColorStop(0.7, '#162030');
        pg.addColorStop(1.0, '#0B111B');
      }
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = pg;
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso || 8;
    return tex;
  }

  // Soft golden aura bar for counter-clockwise wall counting & target wall lock
  function createWallHighlightTexture(THREE) {
    const W = 512, H = 96;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const gx = ctx.createLinearGradient(0, 0, W, 0);
    gx.addColorStop(0.00, 'rgba(255, 214, 102, 0.00)');
    gx.addColorStop(0.08, 'rgba(255, 218, 114, 0.85)');
    gx.addColorStop(0.50, 'rgba(255, 236, 165, 1.00)');
    gx.addColorStop(0.92, 'rgba(255, 218, 114, 0.85)');
    gx.addColorStop(1.00, 'rgba(255, 214, 102, 0.00)');

    const gy = ctx.createLinearGradient(0, 0, 0, H);
    gy.addColorStop(0.00, 'rgba(255, 214, 102, 0.00)');
    gy.addColorStop(0.28, 'rgba(255, 224, 130, 0.80)');
    gy.addColorStop(0.50, 'rgba(255, 244, 196, 1.00)');
    gy.addColorStop(0.72, 'rgba(255, 224, 130, 0.80)');
    gy.addColorStop(1.00, 'rgba(255, 214, 102, 0.00)');

    ctx.fillStyle = gx;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = gy;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Exact quaternion placing die face `pips` (1..6) straight up (+Y) with world yaw `yawY`.
  // Material face mapping on RoundedBoxGeometry: [+X:3, -X:4, +Y:1, -Y:6, +Z:2, -Z:5].
  function getDieFaceUpQuaternion(THREE, pips, yawY = 0) {
    const p = Math.max(1, Math.min(6, Math.round(Number(pips) || 1)));
    const e = new THREE.Euler(0, 0, 0, 'XYZ');
    if (p === 1) e.set(0, 0, 0);
    else if (p === 6) e.set(Math.PI, 0, 0);
    else if (p === 2) e.set(-Math.PI / 2, 0, 0);
    else if (p === 5) e.set(Math.PI / 2, 0, 0);
    else if (p === 3) e.set(0, 0, Math.PI / 2);
    else if (p === 4) e.set(0, 0, -Math.PI / 2);
    const qFace = new THREE.Quaternion().setFromEuler(e);
    const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawY);
    return qYaw.multiply(qFace);
  }

  // Resting 3D positions for 3 parked dice on the dealer's own LEFT side of their flower row
  // (flowers grow away from these coordinates, so up to 8 flowers never collide with parked dice).
  function getParkedDiceLayout(seat) {
    const s = ((Number(seat) || 0) % 4 + 4) % 4;
    const py = (DIE_SIZE * PARKED_DIE_SCALE) / 2 + 0.004;
    if (s === 0) {
      // Bottom (Self): flower row starts at (-11.4, 9.60) growing +X -> park left outside at x≈-12.75
      return [
        { x: -12.46, y: py, z: 9.26, yaw: 0.18 },
        { x: -13.16, y: py, z: 9.56, yaw: -0.24 },
        { x: -12.50, y: py, z: 9.96, yaw: 0.42 },
      ];
    }
    if (s === 1) {
      // Right: flower row starts at (9.85, 7.50) growing -Z -> player's left is +Z (z≈8.95)
      return [
        { x: 9.54,  y: py, z: 8.60, yaw: 0.25 },
        { x: 10.18, y: py, z: 8.88, yaw: -0.32 },
        { x: 9.62,  y: py, z: 9.32, yaw: 0.52 },
      ];
    }
    if (s === 2) {
      // Top: flower row starts at (8.80, -9.70) growing -X -> park just left/south of flower start, clear of #seat-box-2
      return [
        { x: 9.48,  y: py, z: -8.35, yaw: -0.20 },
        { x: 10.16, y: py, z: -8.12, yaw: 0.30 },
        { x: 9.72,  y: py, z: -7.62, yaw: -0.45 },
      ];
    }
    // Seat 3 (Left): flower row starts at (-9.85, -10.80) growing +Z -> park in clear upper-left corner beside flower start, well inside viewport top edge
    return [
      { x: -8.62, y: py, z: -10.35, yaw: -0.28 },
      { x: -7.96, y: py, z: -10.12, yaw: 0.22 },
      { x: -8.46, y: py, z: -9.62,  yaw: -0.50 },
    ];
  }

  // ---- Main Three.js 3D Table Controller ----
  function createMahjongTable3D(containerEl, opts = {}) {
    const THREE = global.THREE;
    if (!THREE) throw new Error('THREE vendor bundle not loaded');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1f0d06);

    const w0 = containerEl.clientWidth || 1280;
    const h0 = containerEl.clientHeight || 720;

    let safeInsets = {
      top: (opts.safeAreaInsets && opts.safeAreaInsets.top) || 0,
      right: (opts.safeAreaInsets && opts.safeAreaInsets.right) || 0,
      bottom: (opts.safeAreaInsets && opts.safeAreaInsets.bottom) || 0,
      left: (opts.safeAreaInsets && opts.safeAreaInsets.left) || 0,
      hasNotch: !!(opts.safeAreaInsets && opts.safeAreaInsets.hasNotch),
      side: (opts.safeAreaInsets && opts.safeAreaInsets.side) || 'both',
    };

    function getActiveSafeInsets(w, h) {
      const src = (global && global.HKViewportSafeArea) ? global.HKViewportSafeArea : safeInsets;
      if (src && src.side === 'portrait') {
        return { top: 0, right: 0, bottom: 0, left: 0, hasNotch: false, side: 'portrait' };
      }
      return {
        top: Math.max(0, Math.min(h * 0.15, Number(src.top) || 0)),
        right: Math.max(0, Math.min(w * 0.22, Number(src.right) || 0)),
        bottom: Math.max(0, Math.min(h * 0.15, Number(src.bottom) || 0)),
        left: Math.max(0, Math.min(w * 0.22, Number(src.left) || 0)),
        hasNotch: !!src.hasNotch,
        side: src.side || 'both',
      };
    }

    const camera = new THREE.PerspectiveCamera(30, w0 / h0, 0.5, 140);

    function applyAdaptiveCamera(w, h) {
      const fullW = Math.max(10, w || 1280);
      const fullH = Math.max(10, h || 720);
      const fullAspect = Math.max(1.1, fullW / fullH);
      const baseFov = fullAspect > 1.9 ? Math.max(28.5, 30 - (fullAspect - 1.9) * 3.5) : 30;
      camera.fov = baseFov;
      camera.aspect = fullAspect;
      camera.clearViewOffset();
      const distScale = baseFov < 30 ? (30 / baseFov) * 0.985 : 1.0;
      camera.position.set(0, 26.8 * distScale, 24.4 * distScale);
      camera.lookAt(0, 0, 2.05);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    applyAdaptiveCamera(w0, h0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w0, h0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = 1; // THREE.PCFShadowMap (soft radius filtering, zero deprecation warning)
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping != null ? THREE.ACESFilmicToneMapping : 4;
    renderer.toneMappingExposure = 0.86;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    containerEl.innerHTML = '';
    containerEl.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 8;

    // ---- Offline Warm-Studio Satin Environment (Auto-PMREM inside WebGLRenderer, ZERO CDN!) ----
    const studioEnvTex = createOfflineStudioEnvMap(THREE);
    scene.environment = studioEnvTex;

    // ---- Restrained Warm Overhead Key + Natural Side-Shading Hemisphere (zero overexposed floating white!) ----
    const hemi = new THREE.HemisphereLight(0xf5ebd8, 0x455f50, 0.78);
    scene.add(hemi);

    const dirKey = new THREE.DirectionalLight(0xfff1d6, 1.30);
    dirKey.position.set(-8.6, 24.0, 9.4);
    dirKey.castShadow = true;
    dirKey.shadow.mapSize.width = 2048;
    dirKey.shadow.mapSize.height = 2048;
    dirKey.shadow.camera.near = 9;
    dirKey.shadow.camera.far = 54;
    dirKey.shadow.camera.left = -15.5;
    dirKey.shadow.camera.right = 15.5;
    dirKey.shadow.camera.top = 15.5;
    dirKey.shadow.camera.bottom = -15.5;
    dirKey.shadow.bias = -0.00042;
    dirKey.shadow.normalBias = 0.022;
    dirKey.shadow.radius = 5.4;
    scene.add(dirKey);

    // ---- Rich Emerald Spotlight Felt (High-Roughness Wool Felt + Soft Diffused Contact Shadow Plane) ----
    const FELT_HALF_X = 14.3;
    const FELT_HALF_Z = 14.0;
    const feltTex = createFeltTexture(THREE, maxAniso);
    const feltMat = new THREE.MeshStandardMaterial({
      map: feltTex,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.14,
    });
    const feltMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(FELT_HALF_X * 2, FELT_HALF_Z * 2),
      feltMat
    );
    feltMesh.rotation.x = -Math.PI / 2;
    feltMesh.position.y = 0;
    scene.add(feltMesh);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(FELT_HALF_X * 2, FELT_HALF_Z * 2),
      new THREE.ShadowMaterial({ color: 0x041a13, opacity: 0.28 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.003;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    // ---- Warm Satin-Mahogany Wood Rails (Directional Grain + Inner Bevel Sheen + Sunken Shadow Trim) ----
    const woodTexH = createWoodTexture(THREE, maxAniso, false);
    const woodTexV = createWoodTexture(THREE, maxAniso, true);
    const woodMatH = new THREE.MeshStandardMaterial({
      map: woodTexH,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.01,
      envMapIntensity: 0.18,
    });
    const woodMatV = new THREE.MeshStandardMaterial({
      map: woodTexV,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.01,
      envMapIntensity: 0.18,
    });
    const outerDeckMat = new THREE.MeshStandardMaterial({
      color: 0x1a0b05,
      roughness: 0.86,
      metalness: 0.01,
      envMapIntensity: 0.10,
    });
    const railHGeo = new THREE.RoundedBoxGeometry((FELT_HALF_X + 2.0) * 2, 0.60, 2.05, 4, 0.13);
    for (const z of [-(FELT_HALF_Z + 1.02), FELT_HALF_Z + 1.02]) {
      const m = new THREE.Mesh(railHGeo, woodMatH);
      m.position.set(0, 0.30, z);
      scene.add(m);
    }
    const railVGeo = new THREE.RoundedBoxGeometry(2.05, 0.60, FELT_HALF_Z * 2 + 0.45, 4, 0.13);
    for (const x of [-(FELT_HALF_X + 1.02), FELT_HALF_X + 1.02]) {
      const m = new THREE.Mesh(railVGeo, woodMatV);
      m.position.set(x, 0.30, 0);
      scene.add(m);
    }
    const apronVGeo = new THREE.BoxGeometry(18.0, 0.42, 42.0);
    for (const x of [-(FELT_HALF_X + 10.9), FELT_HALF_X + 10.9]) {
      const a = new THREE.Mesh(apronVGeo, outerDeckMat);
      a.position.set(x, 0.21, 0);
      scene.add(a);
    }
    const apronHGeo = new THREE.BoxGeometry(FELT_HALF_X * 2 + 24.0, 0.42, 9.0);
    for (const z of [-(FELT_HALF_Z + 6.4), FELT_HALF_Z + 6.4]) {
      const a = new THREE.Mesh(apronHGeo, outerDeckMat);
      a.position.set(0, 0.21, z);
      scene.add(a);
    }
    // Understated dark recessed inner bevel molding separating mahogany frame from sunken felt
    const railTrimMat = new THREE.MeshStandardMaterial({
      color: 0x251309,
      roughness: 0.78,
      metalness: 0.08,
      envMapIntensity: 0.15,
    });
    const lipHGeo = new THREE.BoxGeometry(FELT_HALF_X * 2 + 0.16, 0.08, 0.11);
    const lipVGeo = new THREE.BoxGeometry(0.11, 0.08, FELT_HALF_Z * 2 + 0.16);
    for (const z of [-FELT_HALF_Z, FELT_HALF_Z]) {
      const l = new THREE.Mesh(lipHGeo, railTrimMat); l.position.set(0, 0.04, z); scene.add(l);
    }
    for (const x of [-FELT_HALF_X, FELT_HALF_X]) {
      const l = new THREE.Mesh(lipVGeo, railTrimMat); l.position.set(x, 0.04, 0); scene.add(l);
    }

    // ---- Recessed 3D Chamfered Brushed-Metal Center Compass at (0, 0, 0), footprint 5.4 x 5.4 ----
    const compassInsetAoTex = createCompassInsetAoTexture(THREE);
    const compassInsetAoMat = new THREE.MeshBasicMaterial({
      map: compassInsetAoTex,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
    });
    const compassInsetAoGeo = new THREE.PlaneGeometry(6.16, 6.16);
    const compassInsetAo = new THREE.Mesh(compassInsetAoGeo, compassInsetAoMat);
    compassInsetAo.rotation.x = -Math.PI / 2;
    compassInsetAo.position.set(0, 0.005, 0);
    scene.add(compassInsetAo);

    const compassBaseGeo = new THREE.RoundedBoxGeometry(5.40, 0.16, 5.40, 4, 0.22);
    const compassBaseMat = new THREE.MeshStandardMaterial({
      color: 0x454b54,
      roughness: 0.44,
      metalness: 0.34,
      envMapIntensity: 0.60,
    });
    const compassBase = new THREE.Mesh(compassBaseGeo, compassBaseMat);
    compassBase.position.set(0, 0.045, 0);
    compassBase.castShadow = true;
    scene.add(compassBase);

    const compassFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.46,
      metalness: 0.28,
      envMapIntensity: 0.48,
    });
    const compassFaceGeo = new THREE.PlaneGeometry(5.16, 5.16);
    const compassFace = new THREE.Mesh(compassFaceGeo, compassFaceMat);
    compassFace.rotation.x = -Math.PI / 2;
    compassFace.position.set(0, 0.128, 0);
    scene.add(compassFace);

    // ---- Unified Anisotropic Pillowed Mahjong Tile Mold (1 : 1.34 : 0.70, R_xy=0.105, R_z=0.078) ----
    const tileGeo = createMahjongTileGeometry(THREE);
    const wallTierAoGeo = new THREE.PlaneGeometry(TILE_W * 0.94, TILE_H * 0.94);
    const noopRaycast = () => {};

    const wallTierAoTex = createWallTierAoTexture(THREE);
    const wallTierAoMat = new THREE.MeshBasicMaterial({
      map: wallTierAoTex,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
    });

    function patchBodyMaterial(mat, optsPatch) {
      const ivoryCol = new THREE.Color(optsPatch.ivoryHex);
      const jadeCol  = new THREE.Color(optsPatch.jadeHex);
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uIvoryCol = { value: ivoryCol };
        shader.uniforms.uJadeCol  = { value: jadeCol };
        shader.uniforms.uZSplit   = { value: Z_SPLIT };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>
            varying vec3 vTilePos;
            varying vec3 vTileNorm;
          `)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vTilePos = position;
            vTileNorm = normalize(objectNormal);
          `);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform vec3 uIvoryCol;
            uniform vec3 uJadeCol;
            uniform float uZSplit;
            varying vec3 vTilePos;
            varying vec3 vTileNorm;
          `)
          .replace('#include <color_fragment>', `#include <color_fragment>
            // Smooth local-Z 70% warm ivory-beige / 30% jade-stone resin split across pillowed corners
            float jadeMask = smoothstep(uZSplit + 0.006, uZSplit - 0.006, vTilePos.z);
            vec3 tileCol = mix(uIvoryCol, uJadeCol, jadeMask);
            // Soft natural micro-seam right at the ivory/jade junction
            float groove = exp(-pow((vTilePos.z - uZSplit) / 0.009, 2.0));
            tileCol *= (1.0 - groove * 0.11);
            // Soft pillowed bevel contact AO delineating individual standing & stacked tiles without harsh black lines
            float ex = smoothstep(0.452, 0.500, abs(vTilePos.x));
            float ey = smoothstep(0.622, 0.670, abs(vTilePos.y));
            float perim = max(ex, ey);
            float sideW = smoothstep(0.24, 0.88, max(abs(vTileNorm.x), abs(vTileNorm.y)));
            float backRim = smoothstep(0.38, 0.90, max(0.0, -vTileNorm.z)) * perim;
            float contactShade = clamp(perim * sideW * 0.14 + backRim * 0.18, 0.0, 0.22);
            tileCol *= (1.0 - contactShade);
            diffuseColor.rgb *= tileCol;
          `);
      };
      mat.customProgramCacheKey = () => `mj27_body_${optsPatch.key}`;
      return mat;
    }

    function patchFrontMaterial(mat, key) {
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>
            varying vec3 vTilePos;
            varying vec3 vTileNorm;
          `)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vTilePos = position;
            vTileNorm = normalize(objectNormal);
          `);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            varying vec3 vTilePos;
            varying vec3 vTileNorm;
          `)
          .replace('#include <map_fragment>', `#include <map_fragment>
            // Sculpted pillowed V-groove AO where adjacent tiles kiss (restores 3D thickness without hard lines)
            float ex = smoothstep(0.455, 0.500, abs(vTilePos.x));
            float ey = smoothstep(0.625, 0.670, abs(vTilePos.y));
            float rim = max(ex, ey);
            float bevelTurn = smoothstep(0.14, 0.68, 1.0 - max(0.0, vTileNorm.z));
            diffuseColor.rgb *= (1.0 - rim * bevelTurn * 0.15);
          `);
      };
      mat.customProgramCacheKey = () => `mj27_front_${key}`;
      return mat;
    }

    const bodyMat = patchBodyMaterial(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.0,
      envMapIntensity: 0.28,
    }), { key: 'norm', ivoryHex: '#DFD5C1', jadeHex: '#337F4E' });

    const cyanBodyMat = patchBodyMaterial(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.54,
      metalness: 0.0,
      envMapIntensity: 0.30,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.16,
    }), { key: 'cyan', ivoryHex: '#CBEFFF', jadeHex: '#339068' });

    const peekBackFaceTex = createPeekCueTexture(THREE, maxAniso);
    const peekBackFaceMat = new THREE.MeshStandardMaterial({
      map: peekBackFaceTex,
      roughness: 0.60,
      metalness: 0.0,
      envMapIntensity: 0.28,
    });

    const faceMatCache = new Map();
    const cyanFaceMatCache = new Map();

    let readyRenderRaf = 0;
    function onTileTextureReady() {
      if (!isActive && !readyRenderRaf) {
        readyRenderRaf = requestAnimationFrame(() => {
          readyRenderRaf = 0;
          try { renderer.render(scene, camera); } catch (_) {}
        });
      }
    }

    function getFaceMat(kind, cloneForHighlight = false) {
      if (!faceMatCache.has(kind)) {
        const tex = createTileFaceTexture(THREE, kind, maxAniso, false, onTileTextureReady);
        faceMatCache.set(kind, patchFrontMaterial(new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.58,
          metalness: 0.0,
          envMapIntensity: 0.28,
        }), 'norm'));
      }
      const base = faceMatCache.get(kind);
      if (cloneForHighlight) {
        const c = base.clone();
        patchFrontMaterial(c, 'norm');
        return c;
      }
      return base;
    }

    function getCyanFaceMat(kind) {
      if (!cyanFaceMatCache.has(kind)) {
        const tex = createTileFaceTexture(THREE, kind, maxAniso, true, onTileTextureReady);
        cyanFaceMatCache.set(kind, patchFrontMaterial(new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.52,
          metalness: 0.0,
          envMapIntensity: 0.40,
          emissive: new THREE.Color(0x38bdf8),
          emissiveIntensity: 0.14,
        }), 'cyan'));
      }
      return cyanFaceMatCache.get(kind);
    }

    function buildTileMesh(kind, options = {}) {
      const grp = new THREE.Group();
      grp.rotation.order = 'YXZ';

      let bm = bodyMat;
      if (options.cloneBody) {
        bm = bodyMat.clone();
        patchBodyMaterial(bm, { key: 'norm', ivoryHex: '#F0ECE2', jadeHex: '#358454' });
      }
      const fm = (kind != null && kind >= 0) ? getFaceMat(kind, !!options.cloneBody) : bm;
      const backSlot = options.isUnrevealed ? peekBackFaceMat.clone() : bm;

      const mats = [bm, bm, bm, bm, fm, backSlot];
      const mesh = new THREE.Mesh(tileGeo, mats);
      mesh.castShadow = !options.noShadow;
      mesh.receiveShadow = !options.noShadow;
      grp.add(mesh);

      grp.userData.tileMesh = mesh;
      grp.userData.baseMats = mats;
      grp.userData.baseFaceMat = fm;
      grp.userData.baseBodyMat = bm;
      grp.userData.backSlotMat = backSlot;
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

    // ---- Opening Ceremony 3D Groups (Wind Draw, 3D Dice Roll, Wall Count Highlight, Parked Dealer Dice) ----
    const introGroup = new THREE.Group();
    scene.add(introGroup);

    const parkedDiceGroup = new THREE.Group();
    scene.add(parkedDiceGroup);

    const dieGeo = new THREE.RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 3, 0.14);
    const diceFaceTexs = [1, 2, 3, 4, 5, 6].map(p => createDiceFaceTexture(THREE, p, maxAniso));
    // Face slot order on RoundedBoxGeometry: [+X:3, -X:4, +Y:1, -Y:6, +Z:2, -Z:5]
    const diceMats = [3, 4, 1, 6, 2, 5].map(p => new THREE.MeshStandardMaterial({
      map: diceFaceTexs[p - 1],
      roughness: 0.24,
      metalness: 0.04,
      envMap: studioEnvTex,
      envMapIntensity: 0.72,
    }));

    const wallHighlightTex = createWallHighlightTexture(THREE);
    const wallHighlightGeo = new THREE.PlaneGeometry(14.6, 2.35);
    const wallHighlightMat = new THREE.MeshBasicMaterial({
      map: wallHighlightTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const wallHighlightMesh = new THREE.Mesh(wallHighlightGeo, wallHighlightMat);
    wallHighlightMesh.rotation.order = 'YXZ';
    wallHighlightMesh.rotation.x = -Math.PI / 2;
    wallHighlightMesh.visible = false;
    wallHighlightMesh.raycast = noopRaycast;
    scene.add(wallHighlightMesh);

    const wallHighlightTopMat = new THREE.MeshBasicMaterial({
      map: wallHighlightTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const wallHighlightTopMesh = new THREE.Mesh(wallHighlightGeo, wallHighlightTopMat);
    wallHighlightTopMesh.rotation.order = 'YXZ';
    wallHighlightTopMesh.rotation.x = -Math.PI / 2;
    wallHighlightTopMesh.visible = false;
    wallHighlightTopMesh.raycast = noopRaycast;
    scene.add(wallHighlightTopMesh);

    const dealerGlowGeo = new THREE.PlaneGeometry(TILE_W * 1.92, TILE_H * 1.72);
    const dealerGlowMat = new THREE.MeshBasicMaterial({
      map: goldBaseMat.map,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const WALL_TILE_SCALE = 0.79;
    const stackBeaconGeo = new THREE.PlaneGeometry(TILE_W * WALL_TILE_SCALE * 1.38, TILE_H * WALL_TILE_SCALE * 1.32);
    const stackBeaconMat = new THREE.MeshBasicMaterial({
      map: goldBaseMat.map,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const stackBeaconMesh = new THREE.Mesh(stackBeaconGeo, stackBeaconMat);
    stackBeaconMesh.rotation.order = 'YXZ';
    stackBeaconMesh.rotation.x = -Math.PI / 2;
    stackBeaconMesh.visible = false;
    stackBeaconMesh.raycast = noopRaycast;
    scene.add(stackBeaconMesh);

    const openCapMat = new THREE.MeshBasicMaterial({
      map: goldBaseMat.map,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const openCapMesh = new THREE.Mesh(stackBeaconGeo, openCapMat);
    openCapMesh.rotation.order = 'YXZ';
    openCapMesh.rotation.x = -Math.PI / 2;
    openCapMesh.visible = false;
    openCapMesh.raycast = noopRaycast;
    scene.add(openCapMesh);

    const jumpGlowGeo = new THREE.PlaneGeometry(TILE_W * 1.32, TILE_H * 1.24);
    const jumpGlowMat = new THREE.MeshBasicMaterial({
      map: goldBaseMat.map,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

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
    let wallSlotEntries = []; // Indexed by clockwise tile slot 0..total-1 -> { mesh, topSeam, globalStack, ringSide, localStack, isTop, baseX, baseY, baseZ, rotY }
    let wallCurrentStacksPerSide = 18;
    let wallCurrentTotalTiles = 144;
    let oppAnim = null;
    let drawFlyAnim = null;
    let introAnim = null;
    let introDisposables = [];
    let lastParkedDiceSig = '';
    let desiredParkedDice = null;

    let hoveredIdx = -1;
    let selectedIdx = -1;
    let selectedTileId = null;
    let currentCanDiscard = false;
    let currentCanClaimLatest = false;
    let lastCompassSig = '';
    let handAnchorEffD = 20.6;
    let handAnchorTilt = 0.35;
    let isActive = true;

    let gesture = null;
    let holdTimer = null;

    function clientToNDC(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return { x: -9, y: -9 };
      return {
        x: ((clientX - rect.left) / rect.width) * 2 - 1,
        y: -((clientY - rect.top) / rect.height) * 2 + 1,
      };
    }

    function stageDelta(rawDx, rawDy) {
      return { dx: rawDx, dy: rawDy };
    }

    function stageSizePx() {
      return {
        w: containerEl.clientWidth || 960,
        h: containerEl.clientHeight || 540,
      };
    }

    function positionSelfHandAnchor() {
      const { w, h } = stageSizePx();
      const si = getActiveSafeInsets(w, h);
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
      // Lift bottom edge of foreground hand clear of iOS Home Indicator while 3D table fills full physical height
      const bottomLiftNdc = (si.bottom > 0 && h > 10) ? Math.min(0.24, (si.bottom / h) * 2.0) : 0;
      const flushNdcY = -1.002 + bottomLiftNdc;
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
    let selfLayoutState = {
      stableHandLeftX: -7.28,
      meldCount: 0,
      meldTileCount: 0,
      flowerCount: 0,
      sig: '',
    };

    // Project a 3D world point (x, y, z) to stage percentage (0..100%) for exact 3D-locked HUD anchors
    function projectWorldToPct(x, y, z) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      return {
        xPct: (v.x * 0.5 + 0.5) * 100,
        yPct: (-v.y * 0.5 + 0.5) * 100,
        botPct: (v.y * 0.5 + 0.5) * 100,
      };
    }

    function projectHandLocalToPct(lx, ly, lz) {
      const v = new THREE.Vector3(lx, ly, lz).applyMatrix4(selfHandAnchor.matrixWorld).project(camera);
      return {
        xPct: (v.x * 0.5 + 0.5) * 100,
        yPct: (-v.y * 0.5 + 0.5) * 100,
        botPct: (v.y * 0.5 + 0.5) * 100,
      };
    }

    function emitLayoutMetrics() {
      const { w, h } = stageSizePx();
      if (w < 10 || h < 10) return null;
      if (selfHandAnchor.position.z === 0) positionSelfHandAnchor();
      camera.updateMatrixWorld(true);
      const si = getActiveSafeInsets(w, h);
      const safeLPct = (si.left / w) * 100;
      const safeRPct = (si.right / w) * 100;
      const safeTPct = (si.top / h) * 100;
      const safeBPct = (si.bottom / h) * 100;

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

      // Seat 0 (Self): dynamically anchored tightly above the leftmost self-hand tile,
      // matching reference layout when 0-1 flowers and gliding cleanly above flower row when 2-8 flowers!
      const clamp = (val, lo, hi) => Math.max(lo, Math.min(hi, val));
      const pHandTopLeft = projectHandLocalToPct(selfLayoutState.stableHandLeftX, TILE_H / 2, 0);
      const pWallLeft = projectWorldToPct(-7.21, 0, 8.69);

      // Measure actual #seat-box-0 card size if available (or scale-matched fallback), plus corner badge margin ('莊'/'包')
      const s0El = typeof document !== 'undefined' ? document.getElementById('seat-box-0') : null;
      const cardWPx = (s0El && s0El.offsetWidth > 20) ? s0El.offsetWidth : (132 * scale);
      const cardHPx = (s0El && s0El.offsetHeight > 16) ? s0El.offsetHeight : (44 * scale);
      const badgePadPx = 6 * scale;
      const cardWPct = (cardWPx / w) * 100;
      const cardHPct = (cardHPx / h) * 100;
      const badgeXPct = (badgePadPx / w) * 100;
      const badgeYPct = (badgePadPx / h) * 100;

      // Left-tool-dock safe right edge (accounts for Dynamic Island left offset when notch is on the left)
      const dockWPx = Math.min(48, Math.max(32, 44 * scale));
      const dockOffsetPx = (si.hasNotch && si.side === 'left') ? (si.left + 6) : si.left;
      const dockRightPct = ((dockOffsetPx + dockWPx) / w) * 100;
      const minLeftSafe = Math.max(dockRightPct + 1.2 + badgeXPct, safeLPct + 3.0);
      const maxLeftClearWall = Math.max(minLeftSafe, pWallLeft.xPct - cardWPct - 1.1);

      // Baseline: directly above self hand's leftmost tile (also strictly clears melds at bottom ~10.9%)
      let selfBottomPct = pHandTopLeft.botPct + 1.6;
      let selfLeftPct = clamp(pHandTopLeft.xPct - 0.5, minLeftSafe, maxLeftClearWall);

      const flCount = selfLayoutState.flowerCount || 0;
      if (flCount > 0) {
        const flStepW = TILE_W * 1.002;
        const flStartX = -11.4 - TILE_W / 2;
        const flEndX = -11.4 + (flCount - 1) * flStepW + TILE_W / 2;
        const pFlTopLeft = projectWorldToPct(flStartX, TILE_D, 9.60 - TILE_H / 2);
        const pFlTopRight = projectWorldToPct(flEndX, TILE_D, 9.60 - TILE_H / 2);
        const pFlBotRight = projectWorldToPct(flEndX, 0, 9.60 + TILE_H / 2);
        const flowerTopBotPct = Math.max(pFlTopLeft.botPct, pFlTopRight.botPct);
        const flowerRightPct = Math.max(pFlTopRight.xPct, pFlBotRight.xPct);

        // If flowers end cleanly to the left of the card (e.g. 1 flower like reference), stay right beside flower & above hand!
        const minLeftClearFlower = flowerRightPct + badgeXPct + 0.9;
        if (minLeftClearFlower <= maxLeftClearWall) {
          selfLeftPct = clamp(Math.max(selfLeftPct, minLeftClearFlower), minLeftSafe, maxLeftClearWall);
        } else {
          // 2..8 flowers extend across the lower-left pocket -> lift smoothly directly above the flower row top edge!
          selfBottomPct = Math.max(selfBottomPct, flowerTopBotPct + 1.1 + badgeYPct * 0.30);
          selfLeftPct = clamp(pHandTopLeft.xPct - 0.5, minLeftSafe, maxLeftClearWall);
        }
      }

      // Guarantee #seat-box-0 top edge never reaches up into .left-tool-dock (top: 39%..~58% => bottom: ~42%+)
      const minSafeBottomPct = Math.max(14.0, safeBPct + 14.0);
      const maxSafeBottomPct = Math.max(minSafeBottomPct, Math.max(22, 40 - cardHPct - badgeYPct));
      selfBottomPct = clamp(selfBottomPct, minSafeBottomPct, maxSafeBottomPct);

      // Seat 1 / 2 / 3 Dynamic Island & safe-edge bounds (identical to baseline when safeL/R/T == 0)
      const rightMin1 = Math.max(1.2, safeRPct + (si.right > 0 ? 1.0 : 1.2));
      const rightMax1 = Math.min(24.0, safeRPct + 9.5);
      const leftMin3 = Math.max(1.2, safeLPct + (si.left > 0 ? 1.0 : 1.2));
      const leftMax3 = Math.min(24.0, safeLPct + 9.5);
      const topMin2 = Math.max(1.6, safeTPct + 1.6);
      const topMax2 = Math.max(topMin2, safeTPct + 5.5);
      const leftMax2 = si.right > 0
        ? Math.max(58, Math.min(83, 100 - safeRPct - cardWPct - 1.4))
        : 83;
      const leftMin2 = Math.min(leftMax2, 64);

      const metrics = {
        scale,
        tilePx,
        width: w,
        height: h,
        anchors: {
          0: { leftPct: selfLeftPct,                              bottomPct: selfBottomPct },
          1: { rightPct: clamp(100 - aRight.xPct, rightMin1, rightMax1), topPct: clamp(aRight.yPct, 18, 34) },
          2: { leftPct: clamp(aTopEdge.xPct, leftMin2, leftMax2), topPct: clamp(aTopEdge.yPct, topMin2, topMax2) },
          3: { leftPct: clamp(aLeft.xPct, leftMin3, leftMax3),    topPct: clamp(aLeft.yPct, 18, 34) },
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
        if (entry.tileMesh) {
          if (match) {
            const cf = getCyanFaceMat(entry.kind);
            entry.tileMesh.material = [cyanBodyMat, cyanBodyMat, cyanBodyMat, cyanBodyMat, cf, cyanBodyMat];
          } else {
            entry.tileMesh.material = entry.baseMats;
          }
        }
      }

      for (let i = 0; i < handTileNodes.length; i++) {
        const node = handTileNodes[i];
        const td = node.userData.tileData;
        const isMatch = (k >= 0 && i !== ex && td && !td.isUnrevealed && td.kind === k);
        node.userData.isLookupMatch = isMatch;
        if (node.userData.tileMesh && node.userData.baseMats) {
          if (isMatch) {
            const cf = getCyanFaceMat(td.kind);
            node.userData.tileMesh.material = [cyanBodyMat, cyanBodyMat, cyanBodyMat, cyanBodyMat, cf, cyanBodyMat];
          } else {
            node.userData.tileMesh.material = node.userData.baseMats;
          }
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

    // ---- Clockwise Ring Wall Geometry (EXACT 1:1 match with table3d.js: 0=Top L->R, 1=Right T->B, 2=Bottom R->L, 3=Left B->T) ----
    const WALL_DIST = 8.00;
    const WALL_STEP_W = TILE_W * WALL_TILE_SCALE * 1.004;
    const WALL_BOT_Y = (TILE_D * WALL_TILE_SCALE) / 2 + 0.002;
    const WALL_TOP_Y = (TILE_D * WALL_TILE_SCALE) * 1.5 + 0.004;
    const WALL_SEAM_Y = (TILE_D * WALL_TILE_SCALE) + 0.003;
    const RING_SIDE_DEFS = [
      { ringSide: 0, seat: 2, rotY: Math.PI,      posFn: (a) => [a, -WALL_DIST],  tx:  1, tz:  0 }, // Top: Left -> Right (CW)
      { ringSide: 1, seat: 1, rotY: Math.PI / 2,  posFn: (a) => [WALL_DIST, a],   tx:  0, tz:  1 }, // Right: Top -> Bottom (CW)
      { ringSide: 2, seat: 0, rotY: 0,            posFn: (a) => [-a, WALL_DIST],  tx: -1, tz:  0 }, // Bottom: Right -> Left (CW)
      { ringSide: 3, seat: 3, rotY: -Math.PI / 2, posFn: (a) => [-WALL_DIST, -a], tx:  0, tz: -1 }, // Left: Bottom -> Top (CW)
    ];

    function getRingStackPose(globalStack, isTop, stacksPerSide = wallCurrentStacksPerSide, splitOpt = null) {
      const S = Math.max(1, stacksPerSide || 18);
      const totalStacks = S * 4;
      const g = ((globalStack % totalStacks) + totalStacks) % totalStacks;
      const ringSide = Math.floor(g / S);
      const k = g % S;
      const rd = RING_SIDE_DEFS[ringSide];
      const spanStart = -((S - 1) * WALL_STEP_W) / 2;
      const a = spanStart + k * WALL_STEP_W;
      let [wx, wz] = rd.posFn(a);
      if (splitOpt && splitOpt.inSide && splitOpt.ringSide === ringSide && splitOpt.amount > 0) {
        const dir = (k < splitOpt.cutBeforeLocalStack) ? -1 : 1;
        wx += rd.tx * dir * splitOpt.amount;
        wz += rd.tz * dir * splitOpt.amount;
      }
      return {
        x: wx,
        y: isTop ? WALL_TOP_Y : WALL_BOT_Y,
        z: wz,
        rotY: rd.rotY,
        ringSide,
        localStack: k,
        tx: rd.tx,
        tz: rd.tz,
      };
    }

    // ---- Build Realistic 4-Sided Double-Tier Tile Walls (1:1 18 stacks/side for 144 tiles, 17 for 136 tiles) ----
    function buildWalls(data) {
      wallGroup.visible = data.showWalls !== false;
      wallSlotEntries = [];

      const addWallTierSeam = (wx, wz, rotY) => {
        const ao = new THREE.Mesh(wallTierAoGeo, wallTierAoMat);
        ao.rotation.order = 'YXZ';
        ao.rotation.x = -Math.PI / 2;
        ao.rotation.y = rotY;
        ao.scale.set(WALL_TILE_SCALE, WALL_TILE_SCALE, 1);
        ao.position.set(wx, WALL_SEAM_Y, wz);
        ao.raycast = noopRaycast;
        wallGroup.add(ao);
        return ao;
      };

      const hasLiveWall = data.wallMeta != null || (data.useLiveWallCount && data.wallLeft != null);
      if (hasLiveWall) {
        const wm = data.wallMeta || {
          total: 144,
          stacksPerSide: 18,
          startTileIdx: 10,
          headConsumed: Math.max(0, 144 - (data.wallLeft || 0)),
          tailConsumed: 0,
        };
        const totalTiles = wm.total || wm.totalTiles || 144;
        const stacksPerSide = wm.stacksPerSide || Math.floor(totalTiles / 8) || 18;
        const totalStacks = stacksPerSide * 4;
        wallCurrentStacksPerSide = stacksPerSide;
        wallCurrentTotalTiles = totalStacks * 2;
        wallSlotEntries = new Array(wallCurrentTotalTiles).fill(null);

        let startTileIdx = 0;
        if (wm.startTileIdx != null) {
          startTileIdx = ((wm.startTileIdx % wallCurrentTotalTiles) + wallCurrentTotalTiles) % wallCurrentTotalTiles;
        } else if (wm.openSide != null) {
          const rs = (2 - (((wm.openSide % 4) + 4) % 4) + 4) % 4;
          const os = Math.min(stacksPerSide - 1, Math.max(0, wm.openStack != null ? wm.openStack : 5));
          startTileIdx = (rs * stacksPerSide + os) * 2;
        }

        const headConsumed = Math.min(wallCurrentTotalTiles, Math.max(0, wm.headConsumed || 0));
        const tailConsumed = Math.min(wallCurrentTotalTiles - headConsumed, Math.max(0, wm.tailConsumed || 0));

        // Exact 1:1 per-tile presence (clockwise head, counter-clockwise tail)
        let present;
        if (global.HKTable3D && typeof global.HKTable3D.computeWallPresence === 'function') {
          present = global.HKTable3D.computeWallPresence({
            total: wallCurrentTotalTiles,
            stacksPerSide,
            startTileIdx,
            headConsumed,
            tailConsumed,
          }, null);
        } else {
          present = new Uint8Array(wallCurrentTotalTiles);
          present.fill(1);
          for (let i = 0; i < headConsumed; i++) present[(startTileIdx + i) % wallCurrentTotalTiles] = 0;
          for (let i = 0; i < tailConsumed; i++) {
            const stackBack = Math.floor(i / 2) + 1;
            const tailStackBase = (startTileIdx - stackBack * 2 + wallCurrentTotalTiles * 4) % wallCurrentTotalTiles;
            present[(tailStackBase + (i % 2)) % wallCurrentTotalTiles] = 0;
          }
        }

        // Exact 3D world coordinates for next & last head/tail draws (clockwise head, CCW tail)
        const tileSlotToVec3 = (tileIdx) => {
          const idx = ((tileIdx % wallCurrentTotalTiles) + wallCurrentTotalTiles) % wallCurrentTotalTiles;
          const gStack = Math.floor(idx / 2);
          const isTop = (idx % 2 === 0);
          const pose = getRingStackPose(gStack, isTop, stacksPerSide, null);
          return new THREE.Vector3(pose.x, pose.y, pose.z);
        };
        const tailOrderToTileIdx = (ord) => {
          const o = Math.max(0, ord);
          const stackBack = Math.floor(o / 2) + 1;
          const base = (startTileIdx - stackBack * 2 + wallCurrentTotalTiles * 4) % wallCurrentTotalTiles;
          return (base + (o % 2)) % wallCurrentTotalTiles;
        };

        nextHeadWallPos = tileSlotToVec3(startTileIdx + Math.min(wallCurrentTotalTiles - 1, headConsumed));
        lastHeadWallPos = tileSlotToVec3(startTileIdx + Math.max(0, headConsumed - 1));
        nextTailWallPos = tileSlotToVec3(tailOrderToTileIdx(Math.min(wallCurrentTotalTiles - 1, tailConsumed)));
        lastTailWallPos = tileSlotToVec3(tailOrderToTileIdx(Math.max(0, tailConsumed - 1)));

        for (let gStack = 0; gStack < totalStacks; gStack++) {
          const upIdx = gStack * 2;
          const loIdx = gStack * 2 + 1;
          const aliveTop = present[upIdx] === 1;
          const aliveBot = present[loIdx] === 1;
          if (!aliveTop && !aliveBot) continue;

          const pBot = getRingStackPose(gStack, false, stacksPerSide, null);
          const pTop = getRingStackPose(gStack, true, stacksPerSide, null);
          let seamMesh = null;

          if (aliveBot) {
            const wb = buildTileMesh(-1);
            wb.rotation.order = 'YXZ';
            wb.rotation.x = Math.PI / 2;
            wb.rotation.y = pBot.rotY;
            wb.scale.setScalar(WALL_TILE_SCALE);
            wb.position.set(pBot.x, pBot.y, pBot.z);
            wallGroup.add(wb);
            wallSlotEntries[loIdx] = {
              mesh: wb, topSeam: null, globalStack: gStack, ringSide: pBot.ringSide,
              localStack: pBot.localStack, isTop: false, baseX: pBot.x, baseY: pBot.y, baseZ: pBot.z,
              rotY: pBot.rotY, tx: pBot.tx, tz: pBot.tz,
            };
          }
          if (aliveTop && aliveBot) {
            seamMesh = addWallTierSeam(pBot.x, pBot.z, pBot.rotY);
            if (wallSlotEntries[loIdx]) wallSlotEntries[loIdx].topSeam = seamMesh;
          }
          if (aliveTop) {
            const wt = buildTileMesh(-1);
            wt.rotation.order = 'YXZ';
            wt.rotation.x = Math.PI / 2;
            wt.rotation.y = pTop.rotY;
            wt.scale.setScalar(WALL_TILE_SCALE);
            const yUse = aliveBot ? pTop.y : pBot.y;
            wt.position.set(pTop.x, yUse, pTop.z);
            wallGroup.add(wt);
            wallSlotEntries[upIdx] = {
              mesh: wt, topSeam: seamMesh, globalStack: gStack, ringSide: pTop.ringSide,
              localStack: pTop.localStack, isTop: true, baseX: pTop.x, baseY: yUse, baseZ: pTop.z,
              rotY: pTop.rotY, tx: pTop.tx, tz: pTop.tz,
            };
          }
        }
        return;
      }

      // Sandbox fallback wall (18 stacks/side clockwise)
      const fallbackS = 18;
      wallCurrentStacksPerSide = fallbackS;
      wallCurrentTotalTiles = fallbackS * 8;
      const pH = getRingStackPose(4, true, fallbackS, null);
      nextHeadWallPos = new THREE.Vector3(pH.x, pH.y, pH.z);
      lastHeadWallPos = nextHeadWallPos.clone();
      const pT = getRingStackPose(3, true, fallbackS, null);
      nextTailWallPos = new THREE.Vector3(pT.x, pT.y, pT.z);
      lastTailWallPos = nextTailWallPos.clone();

      const skipMap = [
        { ringSide: 0, skipStart: 4, skipEnd: 0 },
        { ringSide: 1, skipStart: 0, skipEnd: 5 },
        { ringSide: 2, skipStart: 1, skipEnd: 2 },
        { ringSide: 3, skipStart: 0, skipEnd: 3 },
      ];
      for (const sm of skipMap) {
        for (let k = 0; k < fallbackS; k++) {
          if (k < sm.skipStart || k >= fallbackS - sm.skipEnd) continue;
          const gStack = sm.ringSide * fallbackS + k;
          const pBot = getRingStackPose(gStack, false, fallbackS, null);
          const pTop = getRingStackPose(gStack, true, fallbackS, null);
          const hasTop = !(sm.ringSide === 0 && k === sm.skipStart);
          const wb = buildTileMesh(-1);
          wb.rotation.order = 'YXZ';
          wb.rotation.x = Math.PI / 2;
          wb.rotation.y = pBot.rotY;
          wb.scale.setScalar(WALL_TILE_SCALE);
          wb.position.set(pBot.x, pBot.y, pBot.z);
          wallGroup.add(wb);
          if (hasTop) {
            addWallTierSeam(pBot.x, pBot.z, pBot.rotY);
            const wt = buildTileMesh(-1);
            wt.rotation.order = 'YXZ';
            wt.rotation.x = Math.PI / 2;
            wt.rotation.y = pTop.rotY;
            wt.scale.setScalar(WALL_TILE_SCALE);
            wt.position.set(pTop.x, pTop.y, pTop.z);
            wallGroup.add(wt);
          }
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

      const stepW = TILE_W * 1.002;

      // 2. Pinwheel Discard Rivers (9 tiles/row, up to 3 rows = 27 tiles; row 3 outer edge 7.06 clears wall inner edge 7.31 by 0.25)
      const pinStepX = TILE_W * 1.002;
      const pinStartCenterX = -6.28 + TILE_W / 2;
      const pinRowStepZ = TILE_H * 1.002;
      const pinRowZ = [2.86 + TILE_H / 2, 2.86 + TILE_H / 2 + pinRowStepZ, 2.86 + TILE_H / 2 + pinRowStepZ * 2];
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
            tileMesh: t.userData.tileMesh,
            baseMats: t.userData.baseMats,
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

      const meldGap = 0.20;
      const registerPublicMeldTile = (mt, item) => {
        if (!item.faceDown && item.kind != null && item.kind >= 0) {
          publicTableTiles.push({
            kind: item.kind,
            tileMesh: mt.userData.tileMesh,
            baseMats: mt.userData.baseMats,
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
      const oppStepW = TILE_W * 1.020; // Subtle tactile micro-gap so left/right standing tiles clearly separate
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

      // Compute stable full-hand left edge for current meld tier so #seat-box-0 never jitters on 13<->14 tile draws
      const stableTileCnt = Math.max(handItems.length, 14 - Math.min(4, meldGroups[0].length) * 3);
      const stableTotalW = stableTileCnt * stepW + drawnGapW;
      const stableHandLeftX = shiftX - stableTotalW / 2;
      const nextLayoutSig = `${stableHandLeftX.toFixed(2)}|${meldGroups[0].length}|${meldTileCounts[0]}|${flowerLists[0].length}`;
      if (!lastLayoutMetrics || nextLayoutSig !== selfLayoutState.sig) {
        selfLayoutState = {
          stableHandLeftX,
          meldCount: meldGroups[0].length,
          meldTileCount: meldTileCounts[0],
          flowerCount: flowerLists[0].length,
          sig: nextLayoutSig,
        };
        emitLayoutMetrics();
      }
      // Re-apply active icy-cyan lookup highlight across freshly rebuilt table & hand meshes (strictly selection-only)
      currentHighlightedKind = -999;
      currentHighlightedExcludeIdx = -999;
      syncActiveLookupHighlight();

      // Persistent parked dealer dice (left side of dealer's flower row for the duration of the round)
      syncParkedDice(data.parkedDice || null);

      renderer.shadowMap.needsUpdate = true;
    }

    function setWallsVisible(v) {
      wallGroup.visible = !!v;
      if (wallHighlightTopMesh.visible) {
        wallHighlightTopMesh.visible = wallGroup.visible && wallHighlightMesh.visible;
      }
      renderer.shadowMap.needsUpdate = true;
    }

    // ---- Parked Dealer Dice & Opening Ceremony 3D Animations ----
    function syncParkedDice(parked) {
      desiredParkedDice = (parked && Array.isArray(parked.values) && parked.values.length === 3 && parked.seat != null)
        ? { seat: ((Number(parked.seat) || 0) % 4 + 4) % 4, values: parked.values.slice(0, 3) }
        : null;

      // While an active dice intro animation is flying, hide static parked dice to avoid duplicates
      if (introAnim && introAnim.type === 'diceRoll') {
        parkedDiceGroup.visible = false;
        return;
      }

      if (!desiredParkedDice) {
        if (lastParkedDiceSig !== '') {
          clearGroup(parkedDiceGroup);
          lastParkedDiceSig = '';
        }
        parkedDiceGroup.visible = false;
        return;
      }

      const sig = `${desiredParkedDice.seat}|${desiredParkedDice.values.join(',')}`;
      if (sig !== lastParkedDiceSig) {
        clearGroup(parkedDiceGroup);
        const slots = getParkedDiceLayout(desiredParkedDice.seat);
        for (let i = 0; i < 3; i++) {
          const dm = new THREE.Mesh(dieGeo, diceMats);
          dm.castShadow = true;
          dm.receiveShadow = true;
          dm.scale.setScalar(PARKED_DIE_SCALE);
          dm.position.set(slots[i].x, slots[i].y, slots[i].z);
          dm.quaternion.copy(getDieFaceUpQuaternion(THREE, desiredParkedDice.values[i], slots[i].yaw));
          dm.raycast = noopRaycast;
          parkedDiceGroup.add(dm);
        }
        lastParkedDiceSig = sig;
        renderer.shadowMap.needsUpdate = true;
      }
      if (!parkedDiceGroup.visible) {
        parkedDiceGroup.visible = true;
        renderer.shadowMap.needsUpdate = true;
      }
    }

    function positionWallHighlight(seatIdx, opacity) {
      if (seatIdx == null || opacity <= 0.004) {
        wallHighlightMesh.visible = false;
        wallHighlightTopMesh.visible = false;
        wallHighlightMat.opacity = 0;
        wallHighlightTopMat.opacity = 0;
        return;
      }
      const s = ((Number(seatIdx) || 0) % 4 + 4) % 4;
      const WALL_DIST = 8.00;
      const specs = [
        { x: 0,          z: WALL_DIST,  rotY: 0 },
        { x: WALL_DIST,  z: 0,          rotY: Math.PI / 2 },
        { x: 0,          z: -WALL_DIST, rotY: Math.PI },
        { x: -WALL_DIST, z: 0,          rotY: -Math.PI / 2 },
      ];
      const sp = specs[s];
      wallHighlightMesh.position.set(sp.x, 0.032, sp.z);
      wallHighlightMesh.rotation.y = sp.rotY;
      wallHighlightMat.opacity = opacity;
      wallHighlightMesh.visible = true;

      if (wallGroup.visible) {
        wallHighlightTopMesh.position.set(sp.x, TILE_D * WALL_TILE_SCALE * 2 + 0.045, sp.z);
        wallHighlightTopMesh.rotation.y = sp.rotY;
        wallHighlightTopMat.opacity = opacity * 0.68;
        wallHighlightTopMesh.visible = true;
      } else {
        wallHighlightTopMesh.visible = false;
        wallHighlightTopMat.opacity = 0;
      }
    }

    function resetWallSplitOffsets() {
      for (let i = 0; i < wallSlotEntries.length; i++) {
        const e = wallSlotEntries[i];
        if (!e || !e.mesh) continue;
        e.mesh.position.set(e.baseX, e.baseY, e.baseZ);
        if (e.topSeam) e.topSeam.position.set(e.baseX, WALL_SEAM_Y, e.baseZ);
      }
    }

    function clearIntroMeshes() {
      clearGroup(introGroup);
      for (let i = 0; i < introDisposables.length; i++) {
        try { introDisposables[i].dispose(); } catch (_) {}
      }
      introDisposables = [];
      positionWallHighlight(null, 0);
      stackBeaconMesh.visible = false;
      stackBeaconMat.opacity = 0;
      openCapMesh.visible = false;
      openCapMat.opacity = 0;
      dealerGlowMat.opacity = 0;
      resetWallSplitOffsets();
      renderer.shadowMap.needsUpdate = true;
    }

    // Authentic face-down "4 隻 2 棟" (2 stacks × 2 tiers per block) landing coordinates in front of each seat
    const DEAL_TILE_SCALE = 0.86;
    const DEAL_STEP_W = TILE_W * DEAL_TILE_SCALE * 1.005;
    const DEAL_BLOCK_GAP = 0.18;
    const DEAL_BOT_Y = (TILE_D * DEAL_TILE_SCALE) / 2 + 0.004;
    const DEAL_TOP_Y = (TILE_D * DEAL_TILE_SCALE) * 1.5 + 0.006;

    function getDealtStackPose(seat, slotIdx) {
      const s = ((Number(seat) || 0) % 4 + 4) % 4;
      const idx = Math.max(0, Math.min(13, Math.floor(slotIdx)));
      let stackPos = 0;
      let isTop = false;
      if (idx < 12) {
        const block = Math.floor(idx / 4); // 0, 1, 2
        const inBlock = idx % 4;
        const stackInBlock = Math.floor(inBlock / 2); // 0 or 1 (2 stacks side by side!)
        isTop = (inBlock % 2 === 0); // upper tile first, lower tile beneath -> 2 tiers!
        stackPos = block * (2 * DEAL_STEP_W + DEAL_BLOCK_GAP) + stackInBlock * DEAL_STEP_W;
      } else {
        // Extra jump/single tiles sit cleanly as 7th stack beside block 2 (bottom=12, top=13 for dealer)
        stackPos = 3 * (2 * DEAL_STEP_W + DEAL_BLOCK_GAP);
        isTop = (idx === 13);
      }
      const totalSpan = 6 * DEAL_STEP_W + 3 * DEAL_BLOCK_GAP;
      const a = stackPos - totalSpan / 2;
      const y = isTop ? DEAL_TOP_Y : DEAL_BOT_Y;
      if (s === 0) return { x: a,      y, z:  10.65, rotY: 0 };
      if (s === 1) return { x:  11.35, y, z: -a,     rotY: Math.PI / 2 };
      if (s === 2) return { x: -a,     y, z: -10.85, rotY: Math.PI };
      return             { x: -11.35,  y, z:  a,     rotY: -Math.PI / 2 };
    }

    function applyWallCutSplit(splitInfo, amount) {
      if (!splitInfo || !splitInfo.inSide) return;
      for (let i = 0; i < wallSlotEntries.length; i++) {
        const e = wallSlotEntries[i];
        if (!e || !e.mesh || e.ringSide !== splitInfo.ringSide) continue;
        const dir = (e.localStack < splitInfo.cutBeforeLocalStack) ? -1 : 1;
        const nx = e.baseX + e.tx * dir * amount;
        const nz = e.baseZ + e.tz * dir * amount;
        e.mesh.position.set(nx, e.baseY, nz);
        if (e.topSeam) e.topSeam.position.set(nx, WALL_SEAM_Y, nz);
      }
    }

    function hideWallTileAtOffset(startTileIdx, headOffset) {
      const total = wallCurrentTotalTiles || 144;
      const idx = ((startTileIdx + headOffset) % total + total) % total;
      const e = wallSlotEntries[idx];
      if (e && e.mesh) {
        e.mesh.visible = false;
        if (e.topSeam) e.topSeam.visible = false;
      }
      return idx;
    }

    function playDealingIntro(cfg = {}) {
      clearIntroMeshes();
      introAnim = null;

      const plan = cfg.plan;
      if (!plan) return { totalMs: 0 };

      const dealerSeat = ((Number(cfg.dealerSeat) || 0) % 4 + 4) % 4;
      const speedScale = Math.max(0.45, Math.min(2.0, Number(cfg.speedScale) || 1.0));
      const showWalls = cfg.showWalls !== false && wallGroup.visible;
      const S = (ms) => Math.round(ms * speedScale);
      const splitMax = 0.13; // ±0.13 -> 0.26 total cut gap, guaranteed inside green felt & clear of corners!

      const seatFillCount = [0, 0, 0, 0];
      const flights = [];
      const landedMeshes = []; // All face-down dealt meshes to flip/stand up together after 0.5s hold!

      if (!showWalls) {
        // Degraded fast path when showWalls3D is OFF: place neat face-down 4-tile-2-stack blocks -> 0.5s hold -> open
        for (let seat = 0; seat < 4; seat++) {
          const cnt = seat === dealerSeat ? 14 : 13;
          for (let slot = 0; slot < cnt; slot++) {
            const lp = getDealtStackPose(seat, slot);
            const m = buildTileMesh(-1);
            m.rotation.order = 'YXZ';
            m.rotation.set(Math.PI / 2, lp.rotY, 0);
            m.scale.setScalar(DEAL_TILE_SCALE);
            m.position.set(lp.x, lp.y, lp.z);
            m.userData.tileMesh.raycast = noopRaycast;
            introGroup.add(m);
            landedMeshes.push({ mesh: m, seat, lp });
          }
        }
        const tHoldEnd = S(500);
        const tTotal = tHoldEnd + S(260);
        introAnim = {
          type: 'dealing',
          start: 0,
          showWalls: false,
          plan,
          dealerSeat,
          splitMax: 0,
          tCountEnd: 0,
          tCutEnd: 0,
          tSinglesEnd: 0,
          tHoldEnd,
          tTotal,
          lastCountStep: plan.countStacks.length,
          cutFired: true,
          openFired: false,
          flights: [],
          landedMeshes,
          removedTotal: 53,
          onBeat: typeof cfg.onBeat === 'function' ? cfg.onBeat : null,
          onDone: typeof cfg.onDone === 'function' ? cfg.onDone : null,
        };
        if (introAnim.onBeat) introAnim.onBeat('holdClosed', { removedTotal: 53 });
        renderer.shadowMap.needsUpdate = true;
        return { totalMs: tTotal };
      }

      // Full 3D wall path: Count 1..S -> Cut split -> 4×3 batches -> Dealer jump (A_top, C_top) + 3 singles -> 0.5s hold -> Open
      const countLen = plan.countStacks.length;
      const countStepMs = Math.round(Math.max(42, Math.min(110, 740 / Math.max(1, countLen))) * speedScale);
      const tCountEnd = countLen * countStepMs;
      const tCutEnd = tCountEnd + S(280);

      const batchStagger = S(95);
      const batchFlyDur = S(210);
      let cursorMs = tCutEnd;

      // Schedule 12 batches of 4×3 (2 adjacent stacks = 4 tiles each)
      for (let bIdx = 0; bIdx < plan.batches.length; bIdx++) {
        const b = plan.batches[bIdx];
        const launchAt = cursorMs;
        const slots = [];
        for (let i = 0; i < b.offsets.length; i++) {
          const headOff = b.offsets[i];
          const destIdx = seatFillCount[b.seat]++;
          slots.push({ headOff, destIdx, seat: b.seat, isJump: false });
        }
        flights.push({
          kind: 'batch4',
          batchIdx: bIdx,
          seat: b.seat,
          launchAt,
          dur: batchFlyDur,
          isJump: false,
          slots,
          launched: false,
          landed: false,
          items: [],
        });
        cursorMs += batchStagger;
      }

      const tBatchesLaunchEnd = cursorMs + S(120);

      // Schedule dealer jump-draw (A_top=48, C_top=52 with golden trail!) + 下家 A_bot=49 + 對家 B_top=50 + 上家 B_bot=51
      const jumpStagger = S(85);
      const jumpFlyDur = S(255);
      const singleStagger = S(115);
      const singleFlyDur = S(215);

      const dealerJump = plan.singles[0]; // offsets [48, 52]
      for (let j = 0; j < dealerJump.offsets.length; j++) {
        const destIdx = seatFillCount[dealerJump.seat]++;
        flights.push({
          kind: 'jump1',
          seat: dealerJump.seat,
          launchAt: tBatchesLaunchEnd + j * jumpStagger,
          dur: jumpFlyDur,
          isJump: true,
          jumpPart: j,
          slots: [{ headOff: dealerJump.offsets[j], destIdx, seat: dealerJump.seat, isJump: true }],
          launched: false,
          landed: false,
          items: [],
        });
      }

      let singleCursor = tBatchesLaunchEnd + jumpStagger + S(130);
      for (let sIdx = 1; sIdx < plan.singles.length; sIdx++) {
        const sg = plan.singles[sIdx];
        const destIdx = seatFillCount[sg.seat]++;
        flights.push({
          kind: 'single1',
          seat: sg.seat,
          launchAt: singleCursor,
          dur: singleFlyDur,
          isJump: false,
          slots: [{ headOff: sg.offsets[0], destIdx, seat: sg.seat, isJump: false }],
          launched: false,
          landed: false,
          items: [],
        });
        singleCursor += singleStagger;
      }

      let tSinglesEnd = tBatchesLaunchEnd;
      for (let i = 0; i < flights.length; i++) {
        tSinglesEnd = Math.max(tSinglesEnd, flights[i].launchAt + flights[i].dur);
      }

      const tHoldEnd = tSinglesEnd + S(520); // ~0.5s hold keeping neat face-down "4 隻 2 棟" formation!
      const tTotal = tHoldEnd + S(280);

      introAnim = {
        type: 'dealing',
        start: 0,
        showWalls: true,
        plan,
        dealerSeat,
        splitMax,
        countStepMs,
        tCountEnd,
        tCutEnd,
        tSinglesEnd,
        tHoldEnd,
        tTotal,
        lastCountStep: -1,
        cutFired: false,
        holdFired: false,
        openFired: false,
        flights,
        landedMeshes,
        removedTotal: 0,
        onBeat: typeof cfg.onBeat === 'function' ? cfg.onBeat : null,
        onDone: typeof cfg.onDone === 'function' ? cfg.onDone : null,
      };
      renderer.shadowMap.needsUpdate = true;
      return { totalMs: tTotal };
    }

    function createIntroWindTile(kind) {
      // Pre-warm shared face texture, then clone materials (kept opaque until fade-out; never dispose shared textures)
      const grp = buildTileMesh(kind);
      const mesh = grp.userData.tileMesh;
      const bmClone = grp.userData.baseBodyMat.clone();
      const fmClone = grp.userData.baseFaceMat.clone();
      const bkClone = grp.userData.backSlotMat.clone();
      bmClone.transparent = false;
      fmClone.transparent = false;
      bkClone.transparent = false;
      bmClone.opacity = 1;
      fmClone.opacity = 1;
      bkClone.opacity = 1;
      mesh.material = [bmClone, bmClone, bmClone, bmClone, fmClone, bkClone];
      mesh.raycast = noopRaycast;
      introDisposables.push(bmClone, fmClone, bkClone);
      grp.userData.fadeMats = [bmClone, fmClone, bkClone];
      return grp;
    }

    function playWindDrawIntro(cfg = {}) {
      clearIntroMeshes();
      introAnim = null;

      const windBySeat = Array.isArray(cfg.windBySeat) && cfg.windBySeat.length === 4
        ? cfg.windBySeat.slice()
        : [0, 1, 2, 3];
      const dealerSeat = ((Number(cfg.dealerSeat) || 0) % 4 + 4) % 4;
      const speedScale = Math.max(0.45, Math.min(2.0, Number(cfg.speedScale) || 1.0));
      const S = (ms) => Math.round(ms * speedScale);

      // Seat landing coordinates inside felt ring (between compass and tile walls)
      const seatTargets = [
        new THREE.Vector3(0,    TILE_D / 2,  4.45),
        new THREE.Vector3(4.55, TILE_D / 2,  0),
        new THREE.Vector3(0,    TILE_D / 2, -4.45),
        new THREE.Vector3(-4.55, TILE_D / 2, 0),
      ];

      const tiles = [];
      for (let s = 0; s < 4; s++) {
        const kind = 27 + (((Number(windBySeat[s]) || 0) % 4 + 4) % 4);
        const tileGrp = createIntroWindTile(kind);
        tileGrp.rotation.order = 'YXZ';
        tileGrp.rotation.x = Math.PI / 2; // Face-down initially
        tileGrp.rotation.y = 0;
        const baseAngle = s * (Math.PI / 2);
        tileGrp.position.set(Math.cos(baseAngle) * 1.55, 0.58, Math.sin(baseAngle) * 1.55);
        introGroup.add(tileGrp);
        tiles.push({
          seat: s,
          wind: windBySeat[s],
          mesh: tileGrp,
          baseAngle,
          shuffleEnd: new THREE.Vector3(),
          target: seatTargets[s],
          flippedFired: false,
        });
      }

      const dealerGlow = new THREE.Mesh(dealerGlowGeo, dealerGlowMat);
      dealerGlow.rotation.x = -Math.PI / 2;
      dealerGlow.position.set(seatTargets[dealerSeat].x, 0.036, seatTargets[dealerSeat].z);
      dealerGlow.visible = false;
      dealerGlow.raycast = noopRaycast;
      introGroup.add(dealerGlow);

      const tShuffleEnd = S(1100);
      const tDealEnd = S(1700);
      const flipStagger = S(130);
      const flipDur = S(300);
      const tDealerBeat = S(2420);
      const tFadeStart = S(3500);
      const tTotal = S(3950);

      introAnim = {
        type: 'windDraw',
        start: 0,
        dealerSeat,
        tiles,
        dealerGlow,
        tShuffleEnd,
        tDealEnd,
        flipStagger,
        flipDur,
        tDealerBeat,
        tFadeStart,
        tTotal,
        dealFired: false,
        dealerFired: false,
        shuffleSnapshotTaken: false,
        onBeat: typeof cfg.onBeat === 'function' ? cfg.onBeat : null,
        onDone: typeof cfg.onDone === 'function' ? cfg.onDone : null,
      };
      if (introAnim.onBeat) introAnim.onBeat('shuffle', { durMs: tShuffleEnd });
      renderer.shadowMap.needsUpdate = true;
      return { totalMs: tTotal };
    }

    function playDiceIntro(cfg = {}) {
      clearIntroMeshes();
      introAnim = null;
      parkedDiceGroup.visible = false;

      const dealerSeat = ((Number(cfg.dealerSeat) || 0) % 4 + 4) % 4;
      const diceVals = (Array.isArray(cfg.dice) && cfg.dice.length === 3)
        ? cfg.dice.map(v => Math.max(1, Math.min(6, Math.round(Number(v) || 1))))
        : [2, 3, 3];
      const sum = diceVals[0] + diceVals[1] + diceVals[2];
      const breakSeat = cfg.breakSeat != null
        ? ((Number(cfg.breakSeat) || 0) % 4 + 4) % 4
        : (dealerSeat + ((sum - 1) % 4)) % 4;
      const countSeats = Array.isArray(cfg.countSeats) && cfg.countSeats.length === sum
        ? cfg.countSeats.slice()
        : Array.from({ length: sum }, (_, i) => (dealerSeat + i) % 4);
      const speedScale = Math.max(0.45, Math.min(2.0, Number(cfg.speedScale) || 1.0));
      const S = (ms) => Math.round(ms * speedScale);

      // Launch origin from dealer side toward center compass
      const launchOrigins = [
        new THREE.Vector3(0,    0.9,  4.9),
        new THREE.Vector3(4.9,  0.9,  0),
        new THREE.Vector3(0,    0.9, -4.9),
        new THREE.Vector3(-4.9, 0.9,  0),
      ];
      const originBase = launchOrigins[dealerSeat];

      // Non-overlapping landing positions inside the center compass zone, rotated subtly by dealerSeat
      const theta = dealerSeat * (Math.PI / 2);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const baseLandings = [
        { x: -1.08, z:  0.54, yaw:  0.22 },
        { x:  1.02, z:  0.40, yaw: -0.34 },
        { x: -0.06, z: -0.96, yaw:  0.48 },
      ];
      const parkedSlots = getParkedDiceLayout(dealerSeat);

      const spinAxes = [
        new THREE.Vector3(0.76, 0.35, 0.54).normalize(),
        new THREE.Vector3(-0.52, 0.42, 0.74).normalize(),
        new THREE.Vector3(0.44, -0.38, -0.81).normalize(),
      ];

      const dieObjs = [];
      for (let i = 0; i < 3; i++) {
        const mesh = new THREE.Mesh(dieGeo, diceMats);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.raycast = noopRaycast;
        const bl = baseLandings[i];
        const lx = bl.x * cosT + bl.z * sinT;
        const lz = -bl.x * sinT + bl.z * cosT;
        const startPos = originBase.clone().add(new THREE.Vector3((i - 1) * 0.65, 0.25 * i, (i === 1 ? -0.35 : 0.25)));
        const landPos = new THREE.Vector3(lx, DIE_SIZE / 2 + 0.004, lz);
        const parkPos = new THREE.Vector3(parkedSlots[i].x, parkedSlots[i].y, parkedSlots[i].z);
        const landQuat = getDieFaceUpQuaternion(THREE, diceVals[i], bl.yaw);
        const parkQuat = getDieFaceUpQuaternion(THREE, diceVals[i], parkedSlots[i].yaw);

        mesh.position.copy(startPos);
        mesh.quaternion.copy(landQuat);
        introGroup.add(mesh);
        dieObjs.push({
          mesh,
          value: diceVals[i],
          delay: S(i * 45),
          startPos,
          landPos,
          parkPos,
          landQuat,
          parkQuat,
          spinAxis: spinAxes[i],
          totalSpin: Math.PI * (6.2 + i * 1.4),
          hitFlags: [false, false, false],
        });
      }

      const rollDur = S(1050);
      const tRollEnd = rollDur + S(120);
      const stepMs = Math.round(Math.max(76, Math.min(205, 1420 / Math.max(1, sum))) * speedScale);
      const countDur = sum * stepMs;
      const tCountEnd = tRollEnd + countDur;
      const tLockEnd = tCountEnd + S(460);
      const parkDur = S(640);
      const tTotal = tLockEnd + parkDur;

      introAnim = {
        type: 'diceRoll',
        start: 0,
        dealerSeat,
        diceVals,
        sum,
        breakSeat,
        countSeats,
        dieObjs,
        rollDur,
        tRollEnd,
        stepMs,
        tCountEnd,
        tLockEnd,
        parkDur,
        tTotal,
        settledFired: false,
        lastStepIdx: -1,
        parkFired: false,
        onBeat: typeof cfg.onBeat === 'function' ? cfg.onBeat : null,
        onDone: typeof cfg.onDone === 'function' ? cfg.onDone : null,
      };
      if (introAnim.onBeat) introAnim.onBeat('diceRoll', { dealerSeat, dice: diceVals.slice() });
      renderer.shadowMap.needsUpdate = true;
      return { totalMs: tTotal };
    }

    function cancelIntro() {
      introAnim = null;
      clearIntroMeshes();
      syncParkedDice(desiredParkedDice);
    }

    function finishIntro() {
      if (!introAnim) return;
      const anim = introAnim;
      introAnim = null;
      if (anim.type === 'diceRoll') {
        desiredParkedDice = { seat: anim.dealerSeat, values: anim.diceVals.slice() };
      }
      clearIntroMeshes();
      syncParkedDice(desiredParkedDice);
      if (anim.onDone) anim.onDone();
    }

    const _tmpSpinQuat = new THREE.Quaternion();
    function stepIntroAnim(now) {
      if (!introAnim) return;
      const anim = introAnim;
      if (!anim.start) anim.start = now;
      const elapsed = Math.max(0, now - anim.start);
      renderer.shadowMap.needsUpdate = true;

      if (anim.type === 'windDraw') {
        if (elapsed < anim.tShuffleEnd) {
          const p = elapsed / Math.max(1, anim.tShuffleEnd);
          const orbitAngle = p * Math.PI * 3.5;
          for (let i = 0; i < anim.tiles.length; i++) {
            const it = anim.tiles[i];
            const ang = it.baseAngle + orbitAngle;
            const rad = 1.55 + 0.55 * Math.sin(p * Math.PI * 3 + i * (Math.PI / 2));
            const yHop = 0.58 + 0.24 * Math.abs(Math.sin(p * Math.PI * 4 + i * 0.9));
            it.mesh.position.set(Math.cos(ang) * rad, yHop, Math.sin(ang) * rad);
            it.mesh.rotation.set(Math.PI / 2, -ang + Math.PI / 2, 0);
          }
          return;
        }

        if (!anim.shuffleSnapshotTaken) {
          anim.shuffleSnapshotTaken = true;
          for (let i = 0; i < anim.tiles.length; i++) {
            anim.tiles[i].shuffleEnd.copy(anim.tiles[i].mesh.position);
            anim.tiles[i].shuffleEndRotY = anim.tiles[i].mesh.rotation.y;
          }
        }

        if (elapsed < anim.tDealEnd) {
          if (!anim.dealFired) {
            anim.dealFired = true;
            if (anim.onBeat) anim.onBeat('deal');
          }
          const p = (elapsed - anim.tShuffleEnd) / Math.max(1, anim.tDealEnd - anim.tShuffleEnd);
          const e = easeOutCubic(p);
          for (let i = 0; i < anim.tiles.length; i++) {
            const it = anim.tiles[i];
            it.mesh.position.lerpVectors(it.shuffleEnd, it.target, e);
            it.mesh.position.y += Math.sin(p * Math.PI) * 1.65;
            it.mesh.rotation.x = Math.PI / 2;
            // Shortest angle interpolation toward upright rotY = 0
            const startY = ((it.shuffleEndRotY % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
            it.mesh.rotation.y = startY * (1 - e);
          }
          return;
        }

        // Flip reveal + dealer highlight + fade out
        for (let i = 0; i < anim.tiles.length; i++) {
          const it = anim.tiles[i];
          const fStart = anim.tDealEnd + i * anim.flipStagger;
          if (elapsed >= fStart) {
            if (!it.flippedFired) {
              it.flippedFired = true;
              if (anim.onBeat) anim.onBeat('flip', { seat: it.seat, wind: it.wind });
            }
            const fp = Math.min(1, (elapsed - fStart) / Math.max(1, anim.flipDur));
            const fe = easeInOutCubic(fp);
            it.mesh.position.set(it.target.x, it.target.y + Math.sin(fp * Math.PI) * 0.92, it.target.z);
            it.mesh.rotation.set(Math.PI / 2 - Math.PI * fe, 0, 0);
          } else {
            it.mesh.position.copy(it.target);
            it.mesh.rotation.set(Math.PI / 2, 0, 0);
          }
        }

        if (elapsed >= anim.tDealerBeat) {
          if (!anim.dealerFired) {
            anim.dealerFired = true;
            anim.dealerGlow.visible = true;
            if (anim.onBeat) anim.onBeat('dealerReveal', { dealerSeat: anim.dealerSeat });
          }
          const dTile = anim.tiles[anim.dealerSeat];
          const dSince = (elapsed - anim.tDealerBeat) * 0.001;
          const pulse = 0.5 + 0.5 * Math.sin(dSince * 7.5);
          const liftP = Math.min(1, (elapsed - anim.tDealerBeat) / 260);
          const liftE = easeOutCubic(liftP);
          if (dTile) {
            dTile.mesh.position.y = dTile.target.y + 0.24 * liftE;
            dTile.mesh.scale.setScalar(1.0 + 0.13 * liftE);
          }
          dealerGlowMat.opacity = (0.68 + 0.30 * pulse) * liftE;
          const gSc = 0.96 + 0.08 * pulse;
          anim.dealerGlow.scale.set(gSc, gSc, 1);
        }

        if (elapsed >= anim.tFadeStart) {
          const fp = Math.min(1, (elapsed - anim.tFadeStart) / Math.max(1, anim.tTotal - anim.tFadeStart));
          const alpha = 1 - easeOutCubic(fp);
          for (let i = 0; i < anim.tiles.length; i++) {
            const it = anim.tiles[i];
            if (it.mesh.userData.tileMesh) it.mesh.userData.tileMesh.castShadow = false;
            const fmats = it.mesh.userData.fadeMats;
            if (fmats) {
              for (let m = 0; m < fmats.length; m++) {
                if (!fmats[m].transparent) { fmats[m].transparent = true; fmats[m].needsUpdate = true; }
                fmats[m].opacity = alpha;
              }
            }
            it.mesh.scale.setScalar((i === anim.dealerSeat ? 1.13 : 1.0) * (0.82 + 0.18 * alpha));
          }
          dealerGlowMat.opacity *= alpha;
        }

        if (elapsed >= anim.tTotal) {
          const cb = anim.onDone;
          introAnim = null;
          clearIntroMeshes();
          if (cb) cb();
        }
        return;
      }

      if (anim.type === 'diceRoll') {
        // Phase 1: Throw & 3-bounce parabolic landing with exact face-up convergence
        if (elapsed <= anim.tRollEnd) {
          for (let i = 0; i < anim.dieObjs.length; i++) {
            const d = anim.dieObjs[i];
            const localT = (elapsed - d.delay) / Math.max(1, anim.rollDur);
            if (localT <= 0) {
              d.mesh.position.copy(d.startPos);
              continue;
            }
            const t = Math.min(1, localT);
            const horiz = easeOutCubic(t);
            d.mesh.position.x = d.startPos.x + (d.landPos.x - d.startPos.x) * horiz;
            d.mesh.position.z = d.startPos.z + (d.landPos.z - d.startPos.z) * horiz;

            // 3 decaying parabolic bounces
            let bounceH = 0;
            if (t < 0.52) {
              const bp = t / 0.52;
              bounceH = Math.sin(bp * Math.PI) * 3.15 + (1 - bp) * 0.55;
            } else if (t < 0.78) {
              if (!d.hitFlags[0]) {
                d.hitFlags[0] = true;
                if (anim.onBeat) anim.onBeat('diceHit', { intensity: 0.95, dieIdx: i });
              }
              const bp = (t - 0.52) / 0.26;
              bounceH = Math.sin(bp * Math.PI) * 1.05;
            } else if (t < 0.94) {
              if (!d.hitFlags[1]) {
                d.hitFlags[1] = true;
                if (anim.onBeat) anim.onBeat('diceHit', { intensity: 0.55, dieIdx: i });
              }
              const bp = (t - 0.78) / 0.16;
              bounceH = Math.sin(bp * Math.PI) * 0.28;
            } else {
              if (!d.hitFlags[2]) {
                d.hitFlags[2] = true;
                if (anim.onBeat) anim.onBeat('diceHit', { intensity: 0.28, dieIdx: i });
              }
              bounceH = 0;
            }
            d.mesh.position.y = d.landPos.y + bounceH;

            // Deterministic spin convergence: at t=1, remAngle=0 => quaternion === landQuat EXACTLY
            const spinEase = 1 - Math.pow(1 - t, 3);
            const remAngle = d.totalSpin * (1 - spinEase);
            _tmpSpinQuat.setFromAxisAngle(d.spinAxis, remAngle);
            d.mesh.quaternion.copy(d.landQuat).multiply(_tmpSpinQuat);
          }
          return;
        }

        // Ensure dice sit cleanly at their settled center pose
        if (!anim.settledFired) {
          anim.settledFired = true;
          for (let i = 0; i < anim.dieObjs.length; i++) {
            const d = anim.dieObjs[i];
            d.mesh.position.copy(d.landPos);
            d.mesh.quaternion.copy(d.landQuat);
            d.mesh.scale.setScalar(1.0);
          }
          if (anim.onBeat) anim.onBeat('diceSettled', { sum: anim.sum, breakSeat: anim.breakSeat });
        }

        // Phase 2: Counter-clockwise wall counting (1 -> ... -> S)
        if (elapsed < anim.tCountEnd) {
          const stepIdx = Math.min(anim.countSeats.length - 1, Math.floor((elapsed - anim.tRollEnd) / Math.max(1, anim.stepMs)));
          const seatNow = anim.countSeats[stepIdx];
          if (stepIdx > anim.lastStepIdx) {
            anim.lastStepIdx = stepIdx;
            if (anim.onBeat) {
              anim.onBeat('wallStep', {
                step: stepIdx,
                count: stepIdx + 1,
                total: anim.sum,
                seat: seatNow,
                isFinal: stepIdx === anim.countSeats.length - 1,
              });
            }
          }
          const within = ((elapsed - anim.tRollEnd) - stepIdx * anim.stepMs) / Math.max(1, anim.stepMs);
          const flashOp = 0.42 + 0.48 * Math.sin(Math.min(1, Math.max(0, within)) * Math.PI);
          positionWallHighlight(seatNow, flashOp);
          return;
        }

        // Phase 3: Lock target wall with steady breathing golden glow
        if (elapsed < anim.tLockEnd) {
          if (anim.lastStepIdx < anim.countSeats.length - 1) {
            anim.lastStepIdx = anim.countSeats.length - 1;
            if (anim.onBeat) {
              anim.onBeat('wallStep', {
                step: anim.countSeats.length - 1,
                count: anim.sum,
                total: anim.sum,
                seat: anim.breakSeat,
                isFinal: true,
              });
            }
          }
          const pulse = 0.5 + 0.5 * Math.sin((elapsed - anim.tCountEnd) * 0.012);
          positionWallHighlight(anim.breakSeat, 0.68 + 0.28 * pulse);
          return;
        }

        // Phase 4: Shrink and glide 3 dice smoothly to dealer's flower-row left side
        if (!anim.parkFired) {
          anim.parkFired = true;
          if (anim.onBeat) anim.onBeat('dicePark', { dealerSeat: anim.dealerSeat });
        }
        const parkP = Math.min(1, (elapsed - anim.tLockEnd) / Math.max(1, anim.parkDur));
        const parkE = easeInOutCubic(parkP);
        positionWallHighlight(anim.breakSeat, Math.max(0, (1 - parkP * 1.35) * 0.78));

        for (let i = 0; i < anim.dieObjs.length; i++) {
          const d = anim.dieObjs[i];
          d.mesh.position.lerpVectors(d.landPos, d.parkPos, parkE);
          d.mesh.position.y += Math.sin(parkP * Math.PI) * 1.55;
          d.mesh.scale.setScalar(1.0 + (PARKED_DIE_SCALE - 1.0) * parkE);
          d.mesh.quaternion.copy(d.landQuat).slerp(d.parkQuat, parkE);
        }

        if (elapsed >= anim.tTotal) {
          const cb = anim.onDone;
          desiredParkedDice = { seat: anim.dealerSeat, values: anim.diceVals.slice() };
          introAnim = null;
          clearIntroMeshes();
          syncParkedDice(desiredParkedDice);
          if (cb) cb();
        }
        return;
      }

      if (anim.type === 'dealing') {
        const plan = anim.plan;
        const stacksS = plan.stacksPerSide || wallCurrentStacksPerSide || 18;
        const capY = WALL_TOP_Y + (TILE_D * WALL_TILE_SCALE) / 2 + 0.04;

        // Segment 1: Clockwise stack counting (1 -> ... -> S, supporting cross-wall)
        if (anim.showWalls && elapsed < anim.tCountEnd) {
          const stepIdx = Math.min(plan.countStacks.length - 1, Math.floor(elapsed / Math.max(1, anim.countStepMs)));
          const cs = plan.countStacks[stepIdx];
          if (stepIdx > anim.lastCountStep) {
            anim.lastCountStep = stepIdx;
            if (anim.onBeat) {
              anim.onBeat('stackCount', {
                step: cs.step,
                total: plan.diceSum,
                ringSide: cs.ringSide,
                localStack: cs.localStack,
                globalStack: cs.globalStack,
              });
            }
          }
          const pose = getRingStackPose(cs.globalStack, true, stacksS, null);
          const within = (elapsed - stepIdx * anim.countStepMs) / Math.max(1, anim.countStepMs);
          stackBeaconMesh.position.set(pose.x, capY, pose.z);
          stackBeaconMesh.rotation.y = pose.rotY;
          stackBeaconMat.opacity = 0.55 + 0.42 * Math.sin(Math.min(1, Math.max(0, within)) * Math.PI);
          stackBeaconMesh.visible = true;
          return;
        }

        // Segment 2: Crisp cut separation between stack S and S+1 + golden opening marker on stack S+1
        if (anim.showWalls) {
          stackBeaconMesh.visible = false;
          stackBeaconMat.opacity = 0;

          if (!anim.cutFired) {
            anim.cutFired = true;
            if (anim.onBeat) {
              anim.onBeat('wallCut', {
                diceSum: plan.diceSum,
                openRingSide: plan.openRingSide,
                openLocalStack: plan.openLocalStack,
                openGlobalStack: plan.openGlobalStack,
              });
            }
          }
          const cutP = Math.min(1, Math.max(0, (elapsed - anim.tCountEnd) / Math.max(1, anim.tCutEnd - anim.tCountEnd)));
          const splitAmt = easeOutCubic(cutP) * anim.splitMax;
          applyWallCutSplit(plan.split, splitAmt);

          if (elapsed < anim.tSinglesEnd) {
            const splitOpt = { ...plan.split, amount: splitAmt };
            const openPose = getRingStackPose(plan.openGlobalStack, true, stacksS, splitOpt);
            openCapMesh.position.set(openPose.x, capY, openPose.z);
            openCapMesh.rotation.y = openPose.rotY;
            const pulse = 0.5 + 0.5 * Math.sin((elapsed - anim.tCountEnd) * 0.011);
            // Fade opening cap cleanly once first batch removes open stack
            const capFade = elapsed < anim.tCutEnd + 160 ? 1 : Math.max(0, 1 - (elapsed - (anim.tCutEnd + 160)) / 240);
            openCapMat.opacity = (0.62 + 0.34 * pulse) * capFade;
            openCapMesh.visible = openCapMat.opacity > 0.02;
          } else {
            openCapMesh.visible = false;
            openCapMat.opacity = 0;
          }
        }

        // Segment 3 & 4: Launch & fly 4x3 batches + dealer jump-draw (A_top, C_top) + 3 non-dealer singles
        const splitOptNow = anim.showWalls ? { ...plan.split, amount: anim.splitMax } : null;
        for (let i = 0; i < anim.flights.length; i++) {
          const fl = anim.flights[i];
          if (elapsed < fl.launchAt) continue;

          if (!fl.launched) {
            fl.launched = true;
            for (let k = 0; k < fl.slots.length; k++) {
              const sl = fl.slots[k];
              const tileIdx = hideWallTileAtOffset(plan.startTileIdx, sl.headOff);
              const gStack = Math.floor(tileIdx / 2);
              const isTop = (tileIdx % 2 === 0);
              const sp = getRingStackPose(gStack, isTop, stacksS, splitOptNow);
              const lp = getDealtStackPose(sl.seat, sl.destIdx);

              const mesh = buildTileMesh(-1);
              mesh.rotation.order = 'YXZ';
              mesh.rotation.set(Math.PI / 2, sp.rotY, 0);
              mesh.scale.setScalar(WALL_TILE_SCALE);
              mesh.position.set(sp.x, sp.y, sp.z);
              mesh.userData.tileMesh.raycast = noopRaycast;

              let glowMesh = null;
              if (sl.isJump) {
                glowMesh = new THREE.Mesh(jumpGlowGeo, jumpGlowMat);
                // Tile is face-down (rotation.x = +PI/2), so tile local XY is horizontal and -Z points up!
                glowMesh.position.set(0, 0, -TILE_D * 0.56);
                glowMesh.raycast = noopRaycast;
                mesh.add(glowMesh);
              }
              introGroup.add(mesh);

              // Shortest yaw delta from wall rotY to seat landing rotY
              let dYaw = lp.rotY - sp.rotY;
              while (dYaw > Math.PI) dYaw -= Math.PI * 2;
              while (dYaw < -Math.PI) dYaw += Math.PI * 2;

              fl.items.push({
                mesh,
                glowMesh,
                seat: sl.seat,
                startPos: new THREE.Vector3(sp.x, sp.y, sp.z),
                endPos: new THREE.Vector3(lp.x, lp.y, lp.z),
                startRotY: sp.rotY,
                dYaw,
                lp,
              });
            }
            anim.removedTotal += fl.slots.length;
            if (anim.onBeat) {
              if (fl.kind === 'jump1' && fl.jumpPart === 0) {
                anim.onBeat('dealJump', { seat: fl.seat, removedTotal: anim.removedTotal });
              } else if (fl.kind === 'batch4' || fl.kind === 'single1') {
                anim.onBeat('dealBatch', { kind: fl.kind, seat: fl.seat, removedTotal: anim.removedTotal });
              } else if (fl.kind === 'jump1') {
                anim.onBeat('dealCount', { removedTotal: anim.removedTotal });
              }
            }
          }

          if (!fl.landed) {
            const p = Math.min(1, (elapsed - fl.launchAt) / Math.max(1, fl.dur));
            const e = easeOutCubic(p);
            const arcH = fl.isJump ? 2.35 : 1.75;
            for (let k = 0; k < fl.items.length; k++) {
              const it = fl.items[k];
              it.mesh.position.lerpVectors(it.startPos, it.endPos, e);
              it.mesh.position.y += Math.sin(p * Math.PI) * arcH;
              it.mesh.rotation.set(Math.PI / 2, it.startRotY + it.dYaw * e, 0);
              it.mesh.scale.setScalar(WALL_TILE_SCALE + (DEAL_TILE_SCALE - WALL_TILE_SCALE) * e);
              if (it.glowMesh) {
                it.glowMesh.visible = p < 0.94;
              }
            }
            if (p >= 1) {
              fl.landed = true;
              for (let k = 0; k < fl.items.length; k++) {
                const it = fl.items[k];
                it.mesh.position.copy(it.endPos);
                it.mesh.rotation.set(Math.PI / 2, it.lp.rotY, 0);
                it.mesh.scale.setScalar(DEAL_TILE_SCALE);
                if (it.glowMesh) {
                  it.mesh.remove(it.glowMesh);
                  it.glowMesh = null;
                }
                anim.landedMeshes.push({ mesh: it.mesh, seat: it.seat, lp: it.lp });
              }
            }
          }
        }

        // Segment 5: ~0.5s hold maintaining neat face-down "4 隻 2 棟" formation!
        if (elapsed >= anim.tSinglesEnd && elapsed < anim.tHoldEnd) {
          if (!anim.holdFired) {
            anim.holdFired = true;
            if (anim.onBeat) anim.onBeat('holdClosed', { removedTotal: anim.removedTotal });
          }
          return;
        }

        // Segment 6: Simultaneous flip-open & stand-up into playable hands!
        if (elapsed >= anim.tHoldEnd) {
          if (!anim.openFired) {
            anim.openFired = true;
            if (anim.onBeat) anim.onBeat('openHands');
          }
          const op = Math.min(1, (elapsed - anim.tHoldEnd) / Math.max(1, anim.tTotal - anim.tHoldEnd));
          const oe = easeInOutCubic(op);
          const standY = (TILE_H * DEAL_TILE_SCALE) / 2;
          for (let i = 0; i < anim.landedMeshes.length; i++) {
            const lm = anim.landedMeshes[i];
            if (lm.seat === 0) {
              // Seat 0 face-down stacks pitch upright & glide forward smoothly into foreground hand
              lm.mesh.rotation.x = (Math.PI / 2) * (1 - oe);
              lm.mesh.position.y = lm.lp.y + (standY - lm.lp.y) * oe + Math.sin(op * Math.PI) * 0.25;
              lm.mesh.position.z = lm.lp.z + 2.1 * oe;
              lm.mesh.scale.setScalar(DEAL_TILE_SCALE * (1 + 0.14 * oe));
            } else {
              // Opponents' stacks pitch upright into their standing concealed racks
              lm.mesh.rotation.x = (Math.PI / 2) * (1 - oe);
              lm.mesh.position.y = lm.lp.y + (TILE_H / 2 - lm.lp.y) * oe;
              lm.mesh.scale.setScalar(DEAL_TILE_SCALE + (1.0 - DEAL_TILE_SCALE) * oe);
            }
          }
        }

        if (elapsed >= anim.tTotal) {
          const cb = anim.onDone;
          introAnim = null;
          clearIntroMeshes();
          if (cb) cb();
        }
      }
    }

    // ---- 3D Gameplay Animations (Head = Normal Draw, Tail = Flower / Kong Replacement) ----
    function flushPendingAnimations() {
      if (drawFlyAnim) {
        const anim = drawFlyAnim;
        drawFlyAnim = null;
        if (anim.mesh) fx3dGroup.remove(anim.mesh);
        if (anim.hideHandTileId != null) {
          const node = handNodeMap.get(anim.hideHandTileId);
          if (node) node.visible = true;
          if (flyingHideHandTileId === anim.hideHandTileId) flyingHideHandTileId = null;
        }
        if (anim.hideOppNode) anim.hideOppNode.visible = true;
        if (anim.onDone) anim.onDone();
      }
      if (oppAnim) {
        const anim = oppAnim;
        oppAnim = null;
        const nodes = oppRackNodes[anim.seat];
        const targetNode = nodes && nodes[anim.idx];
        if (targetNode && targetNode.userData.basePos) {
          targetNode.position.copy(targetNode.userData.basePos);
        }
        if (anim.onDone) anim.onDone();
      }
    }

    function animateDrawFromWall(optionsOrCb) {
      const cfg = (typeof optionsOrCb === 'function')
        ? { source: 'head', targetSeat: 0, onDone: optionsOrCb }
        : (optionsOrCb || {});
      if (!isActive) {
        if (cfg.onDone) cfg.onDone();
        return;
      }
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
      if (!isActive || !nodes || !nodes.length) { if (onDone) onDone(); return; }
      const idx = Math.floor(Math.random() * Math.max(1, nodes.length - 1));
      oppAnim = { seat: seatIdx, type: 'hesitate', start: performance.now(), dur: durMs || 460, idx, onDone };
    }

    function animateOpponentDiscard(seatIdx, isTsumogiri, onDone) {
      const nodes = oppRackNodes[seatIdx];
      if (!isActive || !nodes || !nodes.length) { if (onDone) onDone(); return; }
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
      const activeSide = (global && global.HKViewportSafeArea && global.HKViewportSafeArea.side) || safeInsets.side;
      if (activeSide === 'portrait' || (!isActive && w < h)) return;
      applyAdaptiveCamera(w, h);
      renderer.setSize(w, h);
      positionSelfHandAnchor();
      emitLayoutMetrics();
    }
    function setSafeAreaInsets(next) {
      if (next && typeof next === 'object') {
        safeInsets = {
          top: Number(next.top) || 0,
          right: Number(next.right) || 0,
          bottom: Number(next.bottom) || 0,
          left: Number(next.left) || 0,
          hasNotch: !!next.hasNotch,
          side: next.side || 'both',
        };
      }
      resize();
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

      // 0. Opening Ceremony 3D Animations (Wind Draw & Dice Roll / Wall Count / Dice Park)
      if (introAnim) {
        stepIntroAnim(now);
      }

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
      const slotStep = TILE_W * 1.002;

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
          if (node.userData.baseBodyMat) {
            node.userData.baseBodyMat.emissive.setHex(
              isKeyPeek ? 0x452b04 : (isSelOrDrag ? 0x2c2206 : (isHover ? 0x161204 : 0x000000))
            );
          }
          if (node.userData.baseFaceMat) {
            node.userData.baseFaceMat.emissive.setHex(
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
      playWindDrawIntro,
      playDiceIntro,
      playDealingIntro,
      cancelIntro,
      finishIntro,
      isIntroRunning() { return !!introAnim; },
      getWallDebugCounts() {
        let visibleTiles = 0;
        if (wallGroup.visible) {
          for (let i = 0; i < wallSlotEntries.length; i++) {
            if (wallSlotEntries[i] && wallSlotEntries[i].mesh && wallSlotEntries[i].mesh.visible) visibleTiles++;
          }
        }
        return {
          visibleTiles,
          wallsVisible: !!wallGroup.visible,
          stacksPerSide: wallCurrentStacksPerSide,
          totalSlots: wallCurrentTotalTiles,
        };
      },
      getParkedDiceState() {
        return {
          visible: parkedDiceGroup.visible,
          count: parkedDiceGroup.children.length,
          desired: desiredParkedDice ? { seat: desiredParkedDice.seat, values: desiredParkedDice.values.slice() } : null,
          positions: parkedDiceGroup.children.map(c => ({ x: +c.position.x.toFixed(2), y: +c.position.y.toFixed(2), z: +c.position.z.toFixed(2) })),
        };
      },
      resize,
      setSafeAreaInsets,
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
          renderer.render(scene, camera);
          if (!rafId) rafId = requestAnimationFrame(animate);
        } else {
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          if (holdTimer) {
            clearTimeout(holdTimer);
            holdTimer = null;
          }
          if (gesture) {
            gesture = null;
            if (opts.onDiscardLineChange) opts.onDiscardLineChange(false);
          }
          flushPendingAnimations();
        }
      },
      getCamera() { return camera; },
      getScene() { return scene; },
      destroy() {
        isActive = false;
        if (rafId) cancelAnimationFrame(rafId);
        ro.disconnect();
        clearIntroMeshes();
        for (const mat of faceMatCache.values()) {
          if (mat.map) mat.map.dispose();
          mat.dispose();
        }
        faceMatCache.clear();
        for (const mat of cyanFaceMatCache.values()) {
          if (mat.map) mat.map.dispose();
          mat.dispose();
        }
        cyanFaceMatCache.clear();
        if (studioEnvTex) studioEnvTex.dispose();
        if (feltTex) feltTex.dispose();
        if (woodTexH) woodTexH.dispose();
        if (woodTexV) woodTexV.dispose();
        if (compassInsetAoTex) compassInsetAoTex.dispose();
        if (wallTierAoTex) wallTierAoTex.dispose();
        if (peekBackFaceTex) peekBackFaceTex.dispose();
        if (compassFaceMat.map) compassFaceMat.map.dispose();
        if (wallHighlightTex) wallHighlightTex.dispose();
        diceFaceTexs.forEach(t => { if (t) t.dispose(); });
        diceMats.forEach(m => { if (m) m.dispose(); });
        [tileGeo, dieGeo, wallHighlightGeo, dealerGlowGeo, stackBeaconGeo, jumpGlowGeo, wallTierAoGeo, compassInsetAoGeo, compassBaseGeo, compassFaceGeo, railHGeo, railVGeo, apronVGeo, apronHGeo, lipHGeo, lipVGeo].forEach(g => g.dispose());
        [bodyMat, cyanBodyMat, wallHighlightMat, wallHighlightTopMat, dealerGlowMat, stackBeaconMat, openCapMat, jumpGlowMat, wallTierAoMat, peekBackFaceMat, feltMat, woodMatH, woodMatV, outerDeckMat, railTrimMat, compassInsetAoMat, compassBaseMat, compassFaceMat].forEach(m => m.dispose());
        renderer.dispose();
      },
    };
  }

  global.HKTableThree = {
    TILE_W, TILE_H, TILE_D,
    createMahjongTable3D,
  };
})(typeof window !== 'undefined' ? window : globalThis);
