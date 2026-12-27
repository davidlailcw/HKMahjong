// Ultra-HD Vector SVG Hong Kong Mahjong Tiles (42 canonical tiles)
// Faithfully styled after the user's Cyueshen clean modern-traditional tile reference.
// ViewBox 0 0 100 136 — razor-sharp at 3x Retina at every tile size, zero external requests.
(function (global) {
  'use strict';

  const C_BLUE = '#2d4c8e';
  const C_GREEN = '#298a61';
  const C_RED = '#c84b4b';
  const C_GOLD = '#d4a933';
  const C_PINK = '#d05d84';

  const FONT_CALLIG = '"Kaiti TC","STKaiti","BiauKai","Songti TC","STSong","Noto Serif CJK HK","Noto Serif TC",serif';

  // ---- Clean Triple-Concentric-Ring Tong (Circle) matching photo-1 ----
  function tongCircle(cx, cy, r, color) {
    const sw1 = Math.max(2.1, r * 0.2);
    const sw2 = Math.max(1.5, r * 0.14);
    return `
      <circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="#ffffff" stroke="${color}" stroke-width="${sw1.toFixed(1)}"/>
      <circle cx="${cx}" cy="${cy}" r="${(r * 0.62).toFixed(1)}" fill="none" stroke="${color}" stroke-width="${sw2.toFixed(1)}"/>
      <circle cx="${cx}" cy="${cy}" r="${(r * 0.25).toFixed(1)}" fill="${color}"/>
    `;
  }

  // ---- Ornate Green & Red 1-Tong Medallion matching photo-1 ----
  function oneTong() {
    const cx = 50, cy = 68;
    const rays = [];
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const x1 = cx + Math.cos(a) * 18;
      const y1 = cy + Math.sin(a) * 18;
      const x2 = cx + Math.cos(a) * 31;
      const y2 = cy + Math.sin(a) * 31;
      rays.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${C_GREEN}" stroke-width="2.1" stroke-linecap="round"/>`);
      const dx = cx + Math.cos(a + Math.PI / 12) * 26.5;
      const dy = cy + Math.sin(a + Math.PI / 12) * 26.5;
      rays.push(`<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="2" fill="${C_GREEN}"/>`);
    }
    const petals = [];
    for (let i = 0; i < 4; i++) {
      petals.push(`<ellipse cx="50" cy="59.5" rx="3.8" ry="6.2" transform="rotate(${i * 90} 50 68)" fill="${C_RED}"/>`);
    }
    return `
      <circle cx="${cx}" cy="${cy}" r="37.5" fill="#ffffff" stroke="${C_GREEN}" stroke-width="3.6"/>
      <circle cx="${cx}" cy="${cy}" r="32.5" fill="none" stroke="${C_GREEN}" stroke-width="1.6"/>
      ${rays.join('')}
      <circle cx="${cx}" cy="${cy}" r="16.5" fill="#ffffff" stroke="${C_GREEN}" stroke-width="2.2"/>
      ${petals.join('')}
      <circle cx="${cx}" cy="${cy}" r="4.2" fill="#ffffff" stroke="${C_RED}" stroke-width="1.8"/>
    `;
  }

  // ---- Hollow White-Cored Sculpted Bamboo Stick matching photo-1 ----
  function bambooStick(x, y, w, h, color, angle = 0) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const tr = angle ? ` transform="rotate(${angle} ${cx.toFixed(1)} ${cy.toFixed(1)})"` : '';
    const r = Math.min(w * 0.48, 5.2);
    const pinch = w * 0.24;
    const sw = Math.max(2.3, w * 0.21);
    return `
      <g${tr}>
        <path d="M ${(x + r).toFixed(1)} ${y.toFixed(1)}
                 H ${(x + w - r).toFixed(1)}
                 Q ${(x + w).toFixed(1)} ${y.toFixed(1)} ${(x + w).toFixed(1)} ${(y + r).toFixed(1)}
                 L ${(x + w).toFixed(1)} ${(cy - h * 0.14).toFixed(1)}
                 Q ${(x + w - pinch).toFixed(1)} ${cy.toFixed(1)} ${(x + w).toFixed(1)} ${(cy + h * 0.14).toFixed(1)}
                 L ${(x + w).toFixed(1)} ${(y + h - r).toFixed(1)}
                 Q ${(x + w).toFixed(1)} ${(y + h).toFixed(1)} ${(x + w - r).toFixed(1)} ${(y + h).toFixed(1)}
                 H ${(x + r).toFixed(1)}
                 Q ${x.toFixed(1)} ${(y + h).toFixed(1)} ${x.toFixed(1)} ${(y + h - r).toFixed(1)}
                 L ${x.toFixed(1)} ${(cy + h * 0.14).toFixed(1)}
                 Q ${(x + pinch).toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${(cy - h * 0.14).toFixed(1)}
                 L ${x.toFixed(1)} ${(y + r).toFixed(1)}
                 Q ${x.toFixed(1)} ${y.toFixed(1)} ${(x + r).toFixed(1)} ${y.toFixed(1)} Z"
              fill="#ffffff" stroke="${color}" stroke-width="${sw.toFixed(1)}" stroke-linejoin="round"/>
        <line x1="${cx.toFixed(1)}" y1="${(y + r + 1).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(cy - 3).toFixed(1)}" stroke="${color}" stroke-width="${Math.max(1.4, w * 0.13).toFixed(1)}" stroke-linecap="round"/>
        <line x1="${cx.toFixed(1)}" y1="${(cy + 3).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(y + h - r - 1).toFixed(1)}" stroke="${color}" stroke-width="${Math.max(1.4, w * 0.13).toFixed(1)}" stroke-linecap="round"/>
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${Math.max(1.3, w * 0.12).toFixed(1)}" fill="${color}"/>
      </g>
    `;
  }

  // ---- Graceful Jade-Green Linework Sparrow 1-Sok matching photo-1 ----
  function oneSok() {
    return `
      <g fill="none" stroke="${C_GREEN}" stroke-linecap="round" stroke-linejoin="round">
        <!-- Branch -->
        <path d="M16 86 Q48 78 86 68" stroke-width="2.6"/>
        <path d="M26 84 Q18 76 14 78 M76 70 Q84 62 88 64" stroke-width="2"/>
        <!-- Tail feathers -->
        <path d="M52 78 C46 95 44 109 49 118 C54 108 57 94 58 80" fill="#ffffff" stroke-width="2.6"/>
        <path d="M50 82 C38 96 34 107 38 114" stroke-width="2.2"/>
        <path d="M55 82 C61 95 62 106 59 113" stroke-width="2.2"/>
        <!-- Body & Wing -->
        <path d="M40 50 C34 62 38 78 52 82 C68 84 78 72 74 56 C70 46 62 42 54 44" fill="#ffffff" stroke-width="3"/>
        <path d="M46 58 C56 54 68 58 72 68 C62 72 52 70 46 64 Z" fill="#e6f5ee" stroke-width="2.4"/>
        <path d="M52 63 L66 63 M54 67 L64 67" stroke-width="1.8"/>
        <!-- Neck & Head -->
        <path d="M44 50 C42 36 47 26 57 26 C65 26 69 32 67 39 C65 44 60 46 58 50" fill="#ffffff" stroke-width="3"/>
        <!-- Crest feathers -->
        <path d="M52 26 C47 18 41 16 37 19 M56 25 C54 17 51 14 48 15 M60 26 C62 18 66 17 69 19" stroke-width="2.2"/>
        <!-- Beak & Eye -->
        <path d="M67 32 L77 35 L67 38" fill="#ffffff" stroke-width="2.4"/>
        <circle cx="59" cy="33" r="2.6" fill="${C_GREEN}" stroke="none"/>
        <circle cx="59.6" cy="32.4" r="0.9" fill="#ffffff" stroke="none"/>
        <!-- Claws gripping branch -->
        <path d="M48 80 L45 86 M56 80 L58 84" stroke-width="2.4"/>
      </g>
    `;
  }

  // ---- Wan (Character) Tile matching photo-1 ----
  function wanTile(rank) {
    const nums = ['', '一', '二', '三', '四', '伍', '六', '七', '八', '九'];
    const n = nums[rank];
    return `
      <text x="50" y="53" text-anchor="middle" font-family='${FONT_CALLIG}' font-size="47" font-weight="900" fill="${C_BLUE}" stroke="${C_BLUE}" stroke-width="0.9">${n}</text>
      <text x="50" y="116" text-anchor="middle" font-family='${FONT_CALLIG}' font-size="52" font-weight="900" fill="${C_RED}" stroke="${C_RED}" stroke-width="0.9">萬</text>
    `;
  }

  // ---- Wind & Dragon Tiles matching photo-1 ----
  function windTile(char) {
    return `<text x="50" y="94" text-anchor="middle" font-family='${FONT_CALLIG}' font-size="74" font-weight="900" fill="${C_BLUE}" stroke="${C_BLUE}" stroke-width="1.2">${char}</text>`;
  }
  function redDragon() {
    return `<text x="50" y="96" text-anchor="middle" font-family='${FONT_CALLIG}' font-size="78" font-weight="900" fill="${C_RED}" stroke="${C_RED}" stroke-width="1.3">中</text>`;
  }
  function greenDragon() {
    return `<text x="50" y="94" text-anchor="middle" font-family='${FONT_CALLIG}' font-size="72" font-weight="900" fill="${C_GREEN}" stroke="${C_GREEN}" stroke-width="1.2">發</text>`;
  }
  function whiteDragon() {
    return `
      <rect x="17" y="16" width="66" height="104" rx="7" fill="none" stroke="${C_BLUE}" stroke-width="5.2"/>
      <path d="M31 25 H69 L75 31 V105 L69 111 H31 L25 105 V31 Z" fill="none" stroke="${C_BLUE}" stroke-width="2.4"/>
    `;
  }

  // ---- Flower Botanical Corner Emblems matching photo-1 Row 5 ----
  function iconPlum(color) {
    return `<g transform="translate(26,32)">
      <circle cx="0" cy="-9" r="6.5" fill="${color}"/><circle cx="8.6" cy="-2.8" r="6.5" fill="${color}"/>
      <circle cx="5.3" cy="7.3" r="6.5" fill="${color}"/><circle cx="-5.3" cy="7.3" r="6.5" fill="${color}"/>
      <circle cx="-8.6" cy="-2.8" r="6.5" fill="${color}"/>
      <circle cx="0" cy="0" r="3.6" fill="#fef08a"/>
    </g>`;
  }
  function iconSakura() {
    return `<g transform="translate(27,33)">
      <ellipse cx="0" cy="-9.5" rx="4.6" ry="7.2" fill="${C_PINK}"/>
      <ellipse cx="9" cy="-3" rx="4.6" ry="7.2" transform="rotate(72 9 -3)" fill="${C_PINK}"/>
      <ellipse cx="5.6" cy="7.6" rx="4.6" ry="7.2" transform="rotate(144 5.6 7.6)" fill="${C_PINK}"/>
      <ellipse cx="-5.6" cy="7.6" rx="4.6" ry="7.2" transform="rotate(216 -5.6 7.6)" fill="${C_PINK}"/>
      <ellipse cx="-9" cy="-3" rx="4.6" ry="7.2" transform="rotate(288 -9 -3)" fill="${C_PINK}"/>
      <circle cx="0" cy="0" r="3.2" fill="#ffffff"/>
    </g>`;
  }
  function iconBamboo() {
    return `<g stroke="${C_GREEN}" stroke-linecap="round">
      <line x1="25" y1="22" x2="25" y2="92" stroke-width="4.5"/>
      <line x1="21" y1="45" x2="29" y2="45" stroke="#ffffff" stroke-width="2"/>
      <line x1="21" y1="70" x2="29" y2="70" stroke="#ffffff" stroke-width="2"/>
      <path d="M25 42 Q12 36 10 46 Q18 48 25 44 Z" fill="${C_GREEN}" stroke="none"/>
      <path d="M25 38 Q38 28 42 36 Q34 42 25 40 Z" fill="${C_GREEN}" stroke="none"/>
      <path d="M25 66 Q12 62 11 71 Q19 72 25 68 Z" fill="${C_GREEN}" stroke="none"/>
    </g>`;
  }
  function iconMum() {
    let p = '';
    for (let i = 0; i < 12; i++) {
      p += `<ellipse cx="0" cy="-10" rx="2.6" ry="6.8" transform="rotate(${i * 30})" fill="${C_GOLD}"/>`;
    }
    return `<g transform="translate(28,33)">${p}<circle cx="0" cy="0" r="4.5" fill="#fef08a" stroke="${C_GOLD}" stroke-width="1.2"/></g>`;
  }

  function flowerTile(num, label, isSeason, iconSVG) {
    const col = isSeason ? C_RED : C_BLUE;
    return `
      ${iconSVG}
      <text x="87" y="33" text-anchor="end" font-family="ui-sans-serif,-apple-system,sans-serif" font-size="22" font-weight="900" fill="${col}" opacity="0.88">${num}</text>
      <text x="61" y="106" text-anchor="middle" font-family='${FONT_CALLIG}' font-size="58" font-weight="900" fill="${col}" stroke="${col}" stroke-width="1">${label}</text>
    `;
  }

  function buildTileInner(kind) {
    // 0..8 萬子
    if (kind >= 0 && kind <= 8) return wanTile(kind + 1);

    // 9..17 筒子 (exact photo-1 color & geometry)
    if (kind === 9) return oneTong();
    if (kind === 10) return tongCircle(50, 39, 20.5, C_BLUE) + tongCircle(50, 97, 20.5, C_GREEN);
    if (kind === 11) return tongCircle(27, 29, 15.5, C_BLUE) + tongCircle(50, 68, 15.5, C_RED) + tongCircle(73, 107, 15.5, C_GREEN);
    if (kind === 12) return tongCircle(30, 38, 16, C_BLUE) + tongCircle(70, 38, 16, C_GREEN) + tongCircle(30, 98, 16, C_GREEN) + tongCircle(70, 98, 16, C_BLUE);
    if (kind === 13) return tongCircle(28, 32, 14.2, C_BLUE) + tongCircle(72, 32, 14.2, C_GREEN) + tongCircle(50, 68, 14.5, C_RED) + tongCircle(28, 104, 14.2, C_GREEN) + tongCircle(72, 104, 14.2, C_BLUE);
    if (kind === 14) return tongCircle(34, 31, 14.2, C_GREEN) + tongCircle(66, 31, 14.2, C_GREEN) + tongCircle(34, 75, 14.2, C_RED) + tongCircle(66, 75, 14.2, C_RED) + tongCircle(34, 108, 14.2, C_RED) + tongCircle(66, 108, 14.2, C_RED);
    if (kind === 15) return tongCircle(24, 24, 12.2, C_GREEN) + tongCircle(50, 34, 12.2, C_GREEN) + tongCircle(76, 44, 12.2, C_GREEN) + tongCircle(33, 77, 13.5, C_RED) + tongCircle(67, 77, 13.5, C_RED) + tongCircle(33, 109, 13.5, C_RED) + tongCircle(67, 109, 13.5, C_RED);
    if (kind === 16) {
      let s = '';
      for (const y of [24, 53, 83, 112]) s += tongCircle(34, y, 13.2, C_BLUE) + tongCircle(66, y, 13.2, C_BLUE);
      return s;
    }
    if (kind === 17) {
      let s = '';
      const rows = [[26, C_BLUE], [68, C_RED], [110, C_GREEN]];
      for (const [y, col] of rows) for (const x of [22, 50, 78]) s += tongCircle(x, y, 12.4, col);
      return s;
    }

    // 18..26 索子 (exact photo-1 hollow bamboo & tricolor 7/9!)
    if (kind === 18) return oneSok();
    if (kind === 19) return bambooStick(42, 15, 16, 47, C_GREEN) + bambooStick(42, 74, 16, 47, C_GREEN);
    if (kind === 20) return bambooStick(42, 14, 16, 46, C_GREEN) + bambooStick(21, 74, 16, 46, C_GREEN) + bambooStick(63, 74, 16, 46, C_GREEN);
    if (kind === 21) return bambooStick(23, 15, 16, 47, C_GREEN) + bambooStick(61, 15, 16, 47, C_GREEN) + bambooStick(23, 74, 16, 47, C_GREEN) + bambooStick(61, 74, 16, 47, C_GREEN);
    if (kind === 22) return bambooStick(17, 15, 15, 46, C_GREEN) + bambooStick(68, 15, 15, 46, C_GREEN) + bambooStick(42.5, 45, 15, 46, C_RED) + bambooStick(17, 75, 15, 46, C_GREEN) + bambooStick(68, 75, 15, 46, C_GREEN);
    if (kind === 23) {
      let s = '';
      for (const x of [17, 42.5, 68]) s += bambooStick(x, 15, 15, 47, C_GREEN) + bambooStick(x, 74, 15, 47, C_GREEN);
      return s;
    }
    if (kind === 24) {
      // Exact photo-1 7-Sok: Top RED, bottom 2 rows Left BLUE / Mid GREEN / Right BLUE
      let s = bambooStick(43, 12, 14, 33, C_RED);
      for (const y of [51, 91]) {
        s += bambooStick(17, y, 14, 34, C_BLUE) + bambooStick(43, y, 14, 34, C_GREEN) + bambooStick(69, y, 14, 34, C_BLUE);
      }
      return s;
    }
    if (kind === 25) {
      // Classic photo-1 hollow M/W green bamboo 8-Sok
      return (
        bambooStick(16, 15, 13, 45, C_GREEN) +
        bambooStick(71, 15, 13, 45, C_GREEN) +
        bambooStick(33, 18, 12.5, 41, C_GREEN, -28) +
        bambooStick(54.5, 18, 12.5, 41, C_GREEN, 28) +
        bambooStick(16, 76, 13, 45, C_GREEN) +
        bambooStick(71, 76, 13, 45, C_GREEN) +
        bambooStick(33, 77, 12.5, 41, C_GREEN, 28) +
        bambooStick(54.5, 77, 12.5, 41, C_GREEN, -28)
      );
    }
    if (kind === 26) {
      // Exact photo-1 9-Sok: Left BLUE, Mid RED, Right GREEN
      let s = '';
      for (const y of [13, 52, 91]) {
        s += bambooStick(17, y, 14, 33, C_BLUE) + bambooStick(43, y, 14, 33, C_RED) + bambooStick(69, y, 14, 33, C_GREEN);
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

    // 34..37 四季 (春1 夏2 秋3 冬4) — Vermilion Red text + corner botanical icon
    if (kind === 34) return flowerTile(1, '春', true, iconSakura());
    if (kind === 35) return flowerTile(2, '夏', true, iconBamboo());
    if (kind === 36) return flowerTile(3, '秋', true, iconMum());
    if (kind === 37) return flowerTile(4, '冬', true, iconSakura());

    // 38..41 四君子 (梅1 蘭2 菊3 竹4) — Indigo Blue text + corner botanical icon
    if (kind === 38) return flowerTile(1, '梅', false, iconPlum(C_RED));
    if (kind === 39) return flowerTile(2, '蘭', false, iconSakura());
    if (kind === 40) return flowerTile(3, '菊', false, iconMum());
    if (kind === 41) return flowerTile(4, '竹', false, iconBamboo());

    return '';
  }

  function injectTileSprite() {
    if (typeof document === 'undefined') return;
    const old = document.getElementById('mj-hd-sprite');
    if (old) old.remove();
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
