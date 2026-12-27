// Ultra-HD Vector SVG Hong Kong Mahjong Tiles (42 canonical tiles)
// ViewBox 0 0 100 136 — crisp at 3x Retina at every tile size, zero external requests.
(function (global) {
  'use strict';

  const C_RED = '#c91c1c';
  const C_RED_DARK = '#991b1b';
  const C_GREEN = '#117a37';
  const C_GREEN_DARK = '#0a5224';
  const C_BLUE = '#163882';
  const C_BLUE_MID = '#2452ad';
  const C_GOLD = '#d97706';

  const FONT_SERIF = '"Songti TC","STSong","Noto Serif CJK HK","Noto Serif TC","Hiragino Mincho ProN",serif';

  // ---- Reusable Tong (Circle) medallion ----
  function tongCircle(cx, cy, r, color) {
    const dark = color === C_RED ? C_RED_DARK : (color === C_GREEN ? C_GREEN_DARK : '#0d2459');
    const dots = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const dx = cx + Math.cos(a) * (r * 0.56);
      const dy = cy + Math.sin(a) * (r * 0.56);
      dots.push(`<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="${(r * 0.14).toFixed(1)}" fill="#ffffff"/>`);
    }
    return `
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" stroke="${dark}" stroke-width="1.4"/>
      <circle cx="${cx}" cy="${cy}" r="${(r * 0.78).toFixed(1)}" fill="none" stroke="#ffffff" stroke-width="${Math.max(1.2, r * 0.11).toFixed(1)}"/>
      ${dots.join('')}
      <circle cx="${cx}" cy="${cy}" r="${(r * 0.28).toFixed(1)}" fill="#ffffff"/>
      <circle cx="${cx}" cy="${cy}" r="${(r * 0.14).toFixed(1)}" fill="${color}"/>
    `;
  }

  // ---- Ornate 1-Tong Giant Rosette ----
  function oneTong() {
    const cx = 50, cy = 68;
    const outerDots = [];
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      outerDots.push(`<circle cx="${(cx + Math.cos(a) * 30).toFixed(1)}" cy="${(cy + Math.sin(a) * 30).toFixed(1)}" r="2.6" fill="#ffffff"/>`);
    }
    const petals = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      petals.push(`<ellipse cx="${(cx + Math.cos(a) * 10.5).toFixed(1)}" cy="${(cy + Math.sin(a) * 10.5).toFixed(1)}" rx="5.2" ry="3.2" transform="rotate(${(i * 60).toFixed(0)} ${(cx + Math.cos(a) * 10.5).toFixed(1)} ${(cy + Math.sin(a) * 10.5).toFixed(1)})" fill="#ffffff"/>`);
    }
    return `
      <circle cx="${cx}" cy="${cy}" r="38" fill="${C_BLUE}" stroke="#0d2459" stroke-width="2"/>
      <circle cx="${cx}" cy="${cy}" r="34.5" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="4 3"/>
      ${outerDots.join('')}
      <circle cx="${cx}" cy="${cy}" r="24" fill="${C_GREEN}" stroke="#ffffff" stroke-width="2.2"/>
      <circle cx="${cx}" cy="${cy}" r="18" fill="${C_RED}" stroke="#ffffff" stroke-width="1.8"/>
      ${petals.join('')}
      <circle cx="${cx}" cy="${cy}" r="5.5" fill="#fde047" stroke="${C_RED_DARK}" stroke-width="1.3"/>
    `;
  }

  // ---- Sculpted 3D Bamboo Stick ----
  function bambooStick(x, y, w, h, color, angle = 0) {
    const dark = color === C_RED ? C_RED_DARK : C_GREEN_DARK;
    const cx = x + w / 2, cy = y + h / 2;
    const tr = angle ? ` transform="rotate(${angle} ${cx.toFixed(1)} ${cy.toFixed(1)})"` : '';
    const r = Math.min(w * 0.48, 5);
    const midY = y + h / 2;
    const waist = w * 0.16;
    return `
      <g${tr}>
        <path d="M ${(x + r).toFixed(1)} ${y.toFixed(1)}
                 H ${(x + w - r).toFixed(1)}
                 Q ${(x + w).toFixed(1)} ${y.toFixed(1)} ${(x + w).toFixed(1)} ${(y + r).toFixed(1)}
                 L ${(x + w - waist).toFixed(1)} ${midY.toFixed(1)}
                 L ${(x + w).toFixed(1)} ${(y + h - r).toFixed(1)}
                 Q ${(x + w).toFixed(1)} ${(y + h).toFixed(1)} ${(x + w - r).toFixed(1)} ${(y + h).toFixed(1)}
                 H ${(x + r).toFixed(1)}
                 Q ${x.toFixed(1)} ${(y + h).toFixed(1)} ${x.toFixed(1)} ${(y + h - r).toFixed(1)}
                 L ${(x + waist).toFixed(1)} ${midY.toFixed(1)}
                 L ${x.toFixed(1)} ${(y + r).toFixed(1)}
                 Q ${x.toFixed(1)} ${y.toFixed(1)} ${(x + r).toFixed(1)} ${y.toFixed(1)} Z"
              fill="${color}" stroke="${dark}" stroke-width="1.4"/>
        <line x1="${(x + w * 0.36).toFixed(1)}" y1="${(y + 4).toFixed(1)}" x2="${(x + w * 0.36).toFixed(1)}" y2="${(y + h - 4).toFixed(1)}" stroke="rgba(255,255,255,0.68)" stroke-width="${Math.max(1.4, w * 0.13).toFixed(1)}" stroke-linecap="round"/>
        <rect x="${(x + 0.5).toFixed(1)}" y="${(midY - 2.1).toFixed(1)}" width="${(w - 1).toFixed(1)}" height="4.2" rx="1.6" fill="#ffffff" stroke="${dark}" stroke-width="1.1"/>
      </g>
    `;
  }

  // ---- Ornate 1-Sok Peacock (幺雞 / 孔雀) ----
  function oneSok() {
    return `
      <!-- Tail fan -->
      <path d="M50 78 C24 88 18 112 30 120 C38 110 44 98 50 92 Z" fill="${C_GREEN}" stroke="${C_GREEN_DARK}" stroke-width="1.4"/>
      <path d="M50 78 C76 88 82 112 70 120 C62 110 56 98 50 92 Z" fill="${C_GREEN}" stroke="${C_GREEN_DARK}" stroke-width="1.4"/>
      <path d="M50 84 C36 98 37 118 50 124 C63 118 64 98 50 84 Z" fill="${C_BLUE_MID}" stroke="${C_BLUE}" stroke-width="1.4"/>
      <circle cx="31" cy="110" r="3.2" fill="${C_RED}" stroke="#fde047" stroke-width="1"/>
      <circle cx="69" cy="110" r="3.2" fill="${C_RED}" stroke="#fde047" stroke-width="1"/>
      <circle cx="50" cy="113" r="3.6" fill="${C_RED}" stroke="#fde047" stroke-width="1"/>
      <!-- Wings -->
      <path d="M46 56 C24 52 16 70 25 84 C35 80 43 74 48 68 Z" fill="${C_GREEN}" stroke="${C_GREEN_DARK}" stroke-width="1.5"/>
      <path d="M54 56 C76 52 84 70 75 84 C65 80 57 74 52 68 Z" fill="${C_GREEN}" stroke="${C_GREEN_DARK}" stroke-width="1.5"/>
      <path d="M26 67 C33 65 40 66 44 68" stroke="#fde047" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M74 67 C67 65 60 66 56 68" stroke="#fde047" stroke-width="2" fill="none" stroke-linecap="round"/>
      <!-- Body & Red Breast -->
      <ellipse cx="50" cy="68" rx="14" ry="18" fill="${C_RED}" stroke="${C_RED_DARK}" stroke-width="1.5"/>
      <path d="M41 64 Q50 58 59 64 Q50 75 41 64 Z" fill="#fde047" opacity="0.88"/>
      <!-- Neck & Head -->
      <path d="M44 54 C43 40 45 30 52 28 C58 27 63 32 61 38 C59 42 56 46 56 54 Z" fill="${C_GREEN}" stroke="${C_GREEN_DARK}" stroke-width="1.5"/>
      <!-- Crest -->
      <path d="M48 29 C44 19 37 16 34 19 M51 28 C50 17 47 13 44 14 M54 28 C57 18 62 15 64 18" stroke="${C_RED}" stroke-width="2.1" fill="none" stroke-linecap="round"/>
      <circle cx="34" cy="19" r="2.2" fill="${C_RED}"/>
      <circle cx="44" cy="14" r="2.2" fill="${C_RED}"/>
      <circle cx="64" cy="18" r="2.2" fill="${C_RED}"/>
      <!-- Beak & Eye -->
      <polygon points="61,32 72,35 61,38" fill="${C_GOLD}" stroke="#92400e" stroke-width="1"/>
      <circle cx="55" cy="33" r="2.6" fill="#ffffff"/>
      <circle cx="55.6" cy="33" r="1.4" fill="#111827"/>
      <!-- Claws -->
      <path d="M45 84 L41 94 M55 84 L59 94" stroke="${C_GOLD}" stroke-width="2.4" stroke-linecap="round"/>
    `;
  }

  // ---- Wan (Character) Tile ----
  function wanTile(rank) {
    const nums = ['', '一', '二', '三', '四', '伍', '六', '七', '八', '九'];
    const n = nums[rank];
    return `
      <text x="50" y="54" text-anchor="middle" font-family='${FONT_SERIF}' font-size="47" font-weight="900" fill="${C_BLUE}" stroke="${C_BLUE}" stroke-width="0.9">${n}</text>
      <text x="50" y="117" text-anchor="middle" font-family='${FONT_SERIF}' font-size="53" font-weight="900" fill="${C_RED}" stroke="${C_RED}" stroke-width="0.9">萬</text>
    `;
  }

  // ---- Honor Tiles (Winds & Dragons) ----
  function windTile(char) {
    return `
      <text x="50" y="95" text-anchor="middle" font-family='${FONT_SERIF}' font-size="74" font-weight="900" fill="${C_BLUE}" stroke="${C_BLUE}" stroke-width="1.2">${char}</text>
    `;
  }
  function redDragon() {
    return `<text x="50" y="96" text-anchor="middle" font-family='${FONT_SERIF}' font-size="78" font-weight="900" fill="${C_RED}" stroke="${C_RED}" stroke-width="1.3">中</text>`;
  }
  function greenDragon() {
    return `<text x="50" y="94" text-anchor="middle" font-family='${FONT_SERIF}' font-size="72" font-weight="900" fill="${C_GREEN}" stroke="${C_GREEN}" stroke-width="1.2">發</text>`;
  }
  function whiteDragon() {
    return `
      <rect x="16" y="17" width="68" height="102" rx="7" fill="none" stroke="${C_BLUE}" stroke-width="5.2"/>
      <rect x="24" y="25" width="52" height="86" rx="4" fill="none" stroke="${C_BLUE_MID}" stroke-width="2.1"/>
      <path d="M16 32 H26 V25 M84 32 H74 V25 M16 104 H26 V111 M84 104 H74 V111" fill="none" stroke="${C_BLUE}" stroke-width="2.4"/>
    `;
  }

  // ---- Flower Tiles (Seasons 34-37, Plants 38-41) ----
  function flowerTile(num, label, isSeason, artSVG) {
    const badgeColor = isSeason ? C_RED : C_BLUE;
    return `
      <text x="15" y="34" text-anchor="start" font-family="ui-sans-serif,-apple-system,sans-serif" font-size="26" font-weight="900" fill="${badgeColor}">${num}</text>
      <text x="86" y="37" text-anchor="end" font-family='${FONT_SERIF}' font-size="28" font-weight="900" fill="${badgeColor}" stroke="${badgeColor}" stroke-width="0.6">${label}</text>
      <rect x="11" y="45" width="78" height="79" rx="9" fill="rgba(241,245,249,0.72)" stroke="${badgeColor}" stroke-width="1.2" opacity="0.55"/>
      ${artSVG}
    `;
  }

  function buildTileInner(kind) {
    // 0..8 萬子
    if (kind >= 0 && kind <= 8) return wanTile(kind + 1);

    // 9..17 筒子
    if (kind === 9) return oneTong();
    if (kind === 10) return tongCircle(50, 39, 21, C_GREEN) + tongCircle(50, 97, 21, C_BLUE);
    if (kind === 11) return tongCircle(28, 30, 15.5, C_BLUE) + tongCircle(50, 68, 15.5, C_RED) + tongCircle(72, 106, 15.5, C_GREEN);
    if (kind === 12) return tongCircle(30, 38, 16.5, C_BLUE) + tongCircle(70, 38, 16.5, C_GREEN) + tongCircle(30, 98, 16.5, C_GREEN) + tongCircle(70, 98, 16.5, C_BLUE);
    if (kind === 13) return tongCircle(28, 32, 14.5, C_BLUE) + tongCircle(72, 32, 14.5, C_GREEN) + tongCircle(50, 68, 15, C_RED) + tongCircle(28, 104, 14.5, C_GREEN) + tongCircle(72, 104, 14.5, C_BLUE);
    if (kind === 14) return tongCircle(30, 31, 14.5, C_GREEN) + tongCircle(70, 31, 14.5, C_GREEN) + tongCircle(30, 74, 14.5, C_RED) + tongCircle(70, 74, 14.5, C_RED) + tongCircle(30, 108, 14.5, C_RED) + tongCircle(70, 108, 14.5, C_RED);
    if (kind === 15) return tongCircle(24, 24, 12.2, C_GREEN) + tongCircle(50, 35, 12.2, C_GREEN) + tongCircle(76, 46, 12.2, C_GREEN) + tongCircle(31, 77, 13.8, C_RED) + tongCircle(69, 77, 13.8, C_RED) + tongCircle(31, 110, 13.8, C_RED) + tongCircle(69, 110, 13.8, C_RED);
    if (kind === 16) {
      let s = '';
      for (const y of [23, 53, 83, 113]) s += tongCircle(31, y, 13, C_BLUE) + tongCircle(69, y, 13, C_BLUE);
      return s;
    }
    if (kind === 17) {
      let s = '';
      const rows = [[26, C_GREEN], [68, C_RED], [110, C_BLUE]];
      for (const [y, col] of rows) for (const x of [22, 50, 78]) s += tongCircle(x, y, 12.4, col);
      return s;
    }

    // 18..26 索子
    if (kind === 18) return oneSok();
    if (kind === 19) return bambooStick(41, 16, 18, 46, C_GREEN) + bambooStick(41, 74, 18, 46, C_GREEN);
    if (kind === 20) return bambooStick(41, 15, 17, 45, C_GREEN) + bambooStick(21, 74, 17, 45, C_GREEN) + bambooStick(62, 74, 17, 45, C_GREEN);
    if (kind === 21) return bambooStick(22, 16, 17, 46, C_GREEN) + bambooStick(61, 16, 17, 46, C_GREEN) + bambooStick(22, 74, 17, 46, C_GREEN) + bambooStick(61, 74, 17, 46, C_GREEN);
    if (kind === 22) return bambooStick(17, 16, 15, 45, C_GREEN) + bambooStick(68, 16, 15, 45, C_GREEN) + bambooStick(42.5, 45, 15, 45, C_RED) + bambooStick(17, 75, 15, 45, C_GREEN) + bambooStick(68, 75, 15, 45, C_GREEN);
    if (kind === 23) {
      let s = '';
      for (const x of [16, 42.5, 69]) s += bambooStick(x, 16, 15, 46, C_GREEN) + bambooStick(x, 74, 15, 46, C_GREEN);
      return s;
    }
    if (kind === 24) {
      let s = bambooStick(43, 12, 14, 33, C_RED);
      for (const x of [17, 43, 69]) s += bambooStick(x, 51, 14, 34, C_GREEN) + bambooStick(x, 91, 14, 34, C_GREEN);
      return s;
    }
    if (kind === 25) {
      // Classic HK M/W shaped 八索 (matching photo-1!)
      return (
        bambooStick(16, 16, 13, 44, C_GREEN) +
        bambooStick(71, 16, 13, 44, C_GREEN) +
        bambooStick(33, 19, 12.5, 40, C_GREEN, -28) +
        bambooStick(54.5, 19, 12.5, 40, C_GREEN, 28) +
        bambooStick(16, 76, 13, 44, C_GREEN) +
        bambooStick(71, 76, 13, 44, C_GREEN) +
        bambooStick(33, 77, 12.5, 40, C_GREEN, 28) +
        bambooStick(54.5, 77, 12.5, 40, C_GREEN, -28)
      );
    }
    if (kind === 26) {
      let s = '';
      for (const y of [13, 52, 91]) {
        s += bambooStick(17, y, 14, 33, C_GREEN) + bambooStick(43, y, 14, 33, C_RED) + bambooStick(69, y, 14, 33, C_GREEN);
      }
      return s;
    }

    // 27..30 風牌
    if (kind === 27) return windTile('東');
    if (kind === 28) return windTile('南');
    if (kind === 29) return windTile('西');
    if (kind === 30) return windTile('北');

    // 31..33 三元牌
    if (kind === 31) return redDragon();
    if (kind === 32) return greenDragon();
    if (kind === 33) return whiteDragon();

    // 34..37 四季 (春1 夏2 秋3 冬4)
    if (kind === 34) {
      return flowerTile(1, '春', true, `
        <path d="M22 114 Q48 92 78 66" stroke="#7c2d12" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <circle cx="48" cy="84" r="14" fill="#f472b6" stroke="#be185d" stroke-width="1.5"/>
        <circle cx="64" cy="70" r="10" fill="#fbcfe8" stroke="#be185d" stroke-width="1.3"/>
        <circle cx="34" cy="98" r="9" fill="#f9a8d4" stroke="#be185d" stroke-width="1.3"/>
        <circle cx="48" cy="84" r="4.5" fill="#fde047"/>
        <circle cx="64" cy="70" r="3" fill="#fde047"/>
      `);
    }
    if (kind === 35) {
      return flowerTile(2, '夏', true, `
        <ellipse cx="50" cy="108" rx="28" ry="10" fill="${C_GREEN}" stroke="${C_GREEN_DARK}" stroke-width="1.4"/>
        <path d="M50 56 C38 72 34 90 50 100 C66 90 62 72 50 56 Z" fill="#f43f5e" stroke="#9f1239" stroke-width="1.4"/>
        <path d="M50 64 C28 74 26 94 46 100 Z" fill="#fb7185" stroke="#9f1239" stroke-width="1.3"/>
        <path d="M50 64 C72 74 74 94 54 100 Z" fill="#fb7185" stroke="#9f1239" stroke-width="1.3"/>
        <circle cx="50" cy="84" r="5" fill="#fde047"/>
      `);
    }
    if (kind === 36) {
      return flowerTile(3, '秋', true, `
        <path d="M50 54 L57 74 L76 68 L62 84 L74 98 L54 94 L50 116 L46 94 L26 98 L38 84 L24 68 L43 74 Z" fill="#ea580c" stroke="#9a3412" stroke-width="1.6"/>
        <path d="M50 64 V116 M50 84 L68 74 M50 84 L32 74" stroke="#fed7aa" stroke-width="1.5" fill="none"/>
      `);
    }
    if (kind === 37) {
      return flowerTile(4, '冬', true, `
        <g stroke="#0284c7" stroke-width="3.2" stroke-linecap="round">
          <line x1="50" y1="54" x2="50" y2="114"/>
          <line x1="24" y1="69" x2="76" y2="99"/>
          <line x1="76" y1="69" x2="24" y2="99"/>
        </g>
        <circle cx="50" cy="84" r="9" fill="#e0f2fe" stroke="#0369a1" stroke-width="2"/>
        <circle cx="50" cy="84" r="3.5" fill="#0284c7"/>
      `);
    }

    // 38..41 四君子 (梅1 蘭2 菊3 竹4)
    if (kind === 38) {
      return flowerTile(1, '梅', false, `
        <path d="M22 114 C40 98 56 80 76 62" stroke="#57534e" stroke-width="3.2" fill="none" stroke-linecap="round"/>
        <g transform="translate(52,82)">
          <circle cx="0" cy="-11" r="8" fill="#e11d48"/><circle cx="10.5" cy="-3.5" r="8" fill="#e11d48"/>
          <circle cx="6.5" cy="9" r="8" fill="#e11d48"/><circle cx="-6.5" cy="9" r="8" fill="#e11d48"/>
          <circle cx="-10.5" cy="-3.5" r="8" fill="#e11d48"/>
          <circle cx="0" cy="0" r="5" fill="#fde047"/>
        </g>
      `);
    }
    if (kind === 39) {
      return flowerTile(2, '蘭', false, `
        <path d="M50 116 Q32 88 22 66 M50 116 Q68 88 78 66 M50 116 Q46 84 50 56" stroke="${C_GREEN}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
        <ellipse cx="42" cy="74" rx="11" ry="6" transform="rotate(-30 42 74)" fill="#9333ea" stroke="#581c87" stroke-width="1.3"/>
        <ellipse cx="58" cy="74" rx="11" ry="6" transform="rotate(30 58 74)" fill="#9333ea" stroke="#581c87" stroke-width="1.3"/>
        <ellipse cx="50" cy="64" rx="6" ry="10" fill="#c084fc" stroke="#581c87" stroke-width="1.3"/>
        <circle cx="50" cy="74" r="4" fill="#fde047"/>
      `);
    }
    if (kind === 40) {
      let petals = '';
      for (let i = 0; i < 12; i++) {
        petals += `<ellipse cx="50" cy="64" rx="4.5" ry="15" transform="rotate(${i * 30} 50 84)" fill="#f59e0b" stroke="#b45309" stroke-width="1.1"/>`;
      }
      return flowerTile(3, '菊', false, `${petals}<circle cx="50" cy="84" r="9" fill="#fef08a" stroke="#b45309" stroke-width="1.5"/>`);
    }
    if (kind === 41) {
      return flowerTile(4, '竹', false, `
        <line x1="40" y1="116" x2="40" y2="54" stroke="${C_GREEN}" stroke-width="5.5" stroke-linecap="round"/>
        <line x1="60" y1="116" x2="60" y2="62" stroke="${C_GREEN_DARK}" stroke-width="5" stroke-linecap="round"/>
        <line x1="35" y1="74" x2="45" y2="74" stroke="#dcfce7" stroke-width="2"/>
        <line x1="35" y1="96" x2="45" y2="96" stroke="#dcfce7" stroke-width="2"/>
        <line x1="55" y1="84" x2="65" y2="84" stroke="#dcfce7" stroke-width="2"/>
        <path d="M40 72 Q22 64 18 76 Q30 78 40 74 Z" fill="${C_GREEN}"/>
        <path d="M60 72 Q78 62 82 74 Q70 78 60 74 Z" fill="${C_GREEN}"/>
      `);
    }
    return '';
  }

  function injectTileSprite() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('mj-hd-sprite')) return;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.id = 'mj-hd-sprite';
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';
    let defs = '<defs>';
    for (let k = 0; k < 42; k++) {
      defs += `<symbol id="mj-t${k}" viewBox="0 0 100 136">${buildTileInner(k)}</symbol>`;
    }
    defs += '</defs>';
    svg.innerHTML = defs;
    document.body.insertBefore(svg, document.body.firstChild);
  }

  function tileSVG(kind) {
    return `<svg class="tile-svg" viewBox="0 0 100 136" aria-hidden="true"><use href="#mj-t${kind}"/></svg>`;
  }

  global.HKTiles = { injectTileSprite, tileSVG, buildTileInner };
})(typeof window !== 'undefined' ? window : globalThis);
