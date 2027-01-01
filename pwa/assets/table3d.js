// 4-Layer Physical Mahjong Table Module:
// - Layer 2: 4-Sided Double-Tier Tile Walls (牌山) with clockwise opening break & dead-wall tail consumption
// - Layer 3: Top-Down 3D Standing Opponent Concealed Tiles (俯視立牌) with half-tile drawn-tile gap
// - Opponent 摸切 (tsumogiri), 手切 (tedashi), and 20%-lift micro-hesitation animations
(function (global) {
  'use strict';

  /**
   * Create initial physical wall metadata for 144 tiles (18 stacks x 4 sides) or 136 tiles (17 stacks x 4 sides).
   * Wall slot indexing (clockwise around the 4 sides, upper tile = even idx, lower tile = odd idx):
   *   Side 0 (Bottom / Seat 0): stacks 0 .. S-1  (left -> right? Actually clockwise around the table:
   *     Top (Seat 2) left->right, Right (Seat 1) top->bottom, Bottom (Seat 0) right->left, Left (Seat 3) bottom->top!)
   * Every stack has 2 tiles: upper (offset 0) taken first, lower (offset 1) taken second!
   * Head draws consume clockwise: (startTileIdx + headConsumed) % totalTiles
   * Tail draws (kongs / flowers) consume counter-clockwise from dead-wall end: (startTileIdx - 1 - tailConsumed + totalTiles*4) % totalTiles
   */
  /**
   * Compute counter-clockwise wall-break target from dealerSeat (0..3) and 3 dice [d1, d2, d3].
   * Counter-clockwise counting starting at dealer as 1:
   *   sum % 4 === 1 -> offset 0 (dealer's own wall)
   *   sum % 4 === 2 -> offset 1 (dealer's right / 下家 wall)
   *   sum % 4 === 3 -> offset 2 (dealer's opposite / 對家 wall)
   *   sum % 4 === 0 -> offset 3 (dealer's left / 上家 wall)
   */
  function computeDiceBreak(dealerSeat, dice) {
    const dealer = ((Number(dealerSeat) || 0) % 4 + 4) % 4;
    const vals = (Array.isArray(dice) && dice.length === 3)
      ? dice.map(v => Math.max(1, Math.min(6, Math.round(Number(v) || 1))))
      : [3, 3, 3];
    const sum = vals[0] + vals[1] + vals[2];
    const offset = (sum - 1) % 4;
    const breakSeat = (dealer + offset) % 4;
    const countSeats = [];
    for (let i = 0; i < sum; i++) {
      countSeats.push((dealer + i) % 4);
    }
    return { dice: vals, sum, offset, breakSeat, countSeats };
  }

  /**
   * Convert physical wallMeta (clockwise ring startTileIdx) into 3D renderer side/stack coordinates.
   * 3D sideDefs index directly matches local seat index: 0=Bottom(Self), 1=Right, 2=Top, 3=Left.
   * Ring side order in table3d.js: 0=Top(seat2), 1=Right(seat1), 2=Bottom(seat0), 3=Left(seat3).
   */
  function wallMetaTo3DOpen(meta, visualStacksPerSide = 14) {
    const visS = Math.max(1, Math.floor(Number(visualStacksPerSide) || 14));
    if (!meta) return { openSide: 2, openStack: Math.min(visS - 1, 5) };
    if (meta.openSide != null) {
      return {
        openSide: ((Number(meta.openSide) || 0) % 4 + 4) % 4,
        openStack: Math.min(visS - 1, Math.max(0, Math.floor(meta.openStack != null ? meta.openStack : 5))),
      };
    }
    const total = meta.total || meta.totalTiles || 144;
    const S = Math.max(1, meta.stacksPerSide || Math.floor(total / 8));
    const tilesPerSide = S * 2;
    const ringTotal = S * 8;
    const startIdx = (((Number(meta.startTileIdx) || 0) % ringTotal) + ringTotal) % ringTotal;
    const ringSide = Math.floor(startIdx / tilesPerSide) % 4;
    const openSide = (2 - ringSide + 4) % 4;
    const origStack = Math.floor((startIdx % tilesPerSide) / 2);
    const openStack = Math.min(visS - 1, Math.max(0, Math.floor((origStack / S) * visS)));
    return { openSide, openStack };
  }

  function createWallMeta(totalTiles, dealerSeat, dice) {
    const stacksPerSide = Math.floor(totalTiles / 8); // 18 for 144, 17 for 136
    const brk = computeDiceBreak(dealerSeat, dice);
    // Map seat -> clockwise ring side index: 0=Top(seat2), 1=Right(seat1), 2=Bottom(seat0), 3=Left(seat3)
    const seatToSide = { 2: 0, 1: 1, 0: 2, 3: 3 };
    const side = seatToSide[brk.breakSeat] != null ? seatToSide[brk.breakSeat] : 0;
    const stackOffset = Math.min(stacksPerSide - 1, brk.sum % stacksPerSide);
    const startTileIdx = (side * stacksPerSide + stackOffset) * 2;
    return {
      total: totalTiles,
      stacksPerSide,
      startTileIdx,
      headConsumed: 0,
      tailConsumed: 0,
    };
  }

  /**
   * Compute per-stack occupancy ('both' | 'lower' | 'upper' | 'empty') for all 4 walls.
   * Side order in ring: 0 = Top (L->R), 1 = Right (T->B), 2 = Bottom (R->L), 3 = Left (B->T).
   */
  function computeWallState(meta) {
    const total = meta.total || 144;
    const S = meta.stacksPerSide || Math.floor(total / 8);
    const present = new Uint8Array(total);
    present.fill(1);

    const head = Math.min(total, meta.headConsumed || 0);
    for (let i = 0; i < head; i++) {
      present[(meta.startTileIdx + i) % total] = 0;
    }
    const tail = Math.min(total - head, meta.tailConsumed || 0);
    for (let i = 0; i < tail; i++) {
      const stackBack = Math.floor(i / 2) + 1;
      const tailStackBase = (meta.startTileIdx - stackBack * 2 + total * 4) % total;
      const idx = (tailStackBase + (i % 2)) % total; // upper (0) first, then lower (1)
      present[idx] = 0;
    }

    // Build 4 arrays of stack states: [top, right, bottom, left]
    const sides = [[], [], [], []];
    for (let side = 0; side < 4; side++) {
      for (let st = 0; st < S; st++) {
        const base = (side * S + st) * 2;
        const up = present[base] === 1;
        const lo = present[base + 1] === 1;
        const state = up && lo ? 'both' : (lo ? 'lower' : (up ? 'upper' : 'empty'));
        sides[side].push(state);
      }
    }
    // Note: CSS renders Bottom L->R and Left T->B, so reverse Bottom & Left arrays for exact clockwise visual continuity!
    return {
      top: sides[0],                  // left -> right (clockwise)
      right: sides[1],                // top -> bottom (clockwise)
      bottom: sides[2].slice().reverse(), // left -> right DOM, so rightmost is clockwise start!
      left: sides[3].slice().reverse(),   // top -> bottom DOM, so bottommost is clockwise start!
    };
  }

  function renderWallSideHTML(stacks, orientClass) {
    return stacks.map(st => {
      if (st === 'empty') return `<span class="w-st ${orientClass} empty"></span>`;
      if (st === 'both') {
        return `<span class="w-st ${orientClass} both"><span class="w-lo"></span><span class="w-hi"></span></span>`;
      }
      if (st === 'lower') {
        return `<span class="w-st ${orientClass} lower"><span class="w-lo"></span></span>`;
      }
      return `<span class="w-st ${orientClass} upper"><span class="w-hi"></span></span>`;
    }).join('');
  }

  function renderAllWalls(meta) {
    if (typeof document === 'undefined' || !meta) return;
    const ws = computeWallState(meta);
    const map = [
      ['wall-top', ws.top, 'h'],
      ['wall-right', ws.right, 'v'],
      ['wall-bottom', ws.bottom, 'h'],
      ['wall-left', ws.left, 'v'],
    ];
    for (const [id, arr, cls] of map) {
      const el = document.getElementById(id);
      if (el) el.innerHTML = renderWallSideHTML(arr, cls);
    }
  }

  /**
   * Render Layer 3 top-down 3D standing concealed tiles (俯視立牌) for opponent seats (1=Right, 2=Top, 3=Left).
   * - Real count = seat.hand.length (shrinks 13 -> 10 -> 7 -> 4 -> 1 on melds!)
   * - When opponent holds a newly drawn tile (hasDrawn = true), that tile is rendered separated by a 0.5-tile gap
   *   on the player's RIGHT side (matching authentic Mahjong table perspective!):
   *     - Top (Seat 2, facing us): their right = screen LEFT (first child in DOM!)
   *     - Left (Seat 3, facing right): their right = screen BOTTOM (last child in DOM!)
   *     - Right (Seat 1, facing left): their right = screen TOP (first child in DOM!)
   */
  function renderStandingRackHTML(seatIdx, handCount, hasDrawn) {
    const mainCount = hasDrawn ? Math.max(0, handCount - 1) : handCount;
    const orient = seatIdx === 2 ? 'top' : (seatIdx === 3 ? 'left' : 'right');
    const mkTile = (idx, isDrawn) =>
      `<span class="st-tile ${orient}${isDrawn ? ' st-drawn' : ''}" data-sidx="${idx}"><span class="st-spine"></span><span class="st-face"></span></span>`;

    const mainHTML = Array.from({ length: mainCount }, (_, i) => mkTile(i, false)).join('');
    if (!hasDrawn) return mainHTML;

    const drawnHTML = mkTile('drawn', true);
    // Top (seat 2) & Right (seat 1): player's own right side is at the START of the DOM track
    if (seatIdx === 2 || seatIdx === 1) return drawnHTML + mainHTML;
    // Left (seat 3): player's own right side is at the END (bottom) of the DOM track
    return mainHTML + drawnHTML;
  }

  /**
   * Micro-Hesitation演出: gently lifts a single standing tile in opponent's rack by ~20% for 450-580ms, then sets it back.
   */
  function animateOpponentHesitation(seatIdx, durationMs, onDone) {
    const rack = document.getElementById(`stand-${seatIdx}`);
    if (!rack) { if (onDone) onDone(); return; }
    const tiles = rack.querySelectorAll('.st-tile');
    if (!tiles.length) { if (onDone) onDone(); return; }
    const pick = tiles[Math.floor(Math.random() * tiles.length)];
    pick.classList.add('st-hesitate');
    setTimeout(() => {
      pick.classList.remove('st-hesitate');
      setTimeout(() => { if (onDone) onDone(); }, 130);
    }, durationMs);
  }

  /**
   * 摸切 vs 手切演出 right before opponent discards:
   * - isTsumogiri (摸切): the separated drawn standing tile flies directly out toward table center; main rack stays still!
   * - !isTsumogiri (手切): the drawn standing tile tucks into the main rack while a middle standing tile slides out!
   */
  function animateOpponentDiscardMotion(seatIdx, isTsumogiri, onDone) {
    const rack = document.getElementById(`stand-${seatIdx}`);
    if (!rack) { if (onDone) onDone(); return; }
    const drawnEl = rack.querySelector('.st-tile.st-drawn');
    const mainEls = Array.from(rack.querySelectorAll('.st-tile:not(.st-drawn)'));

    if (isTsumogiri && drawnEl) {
      drawnEl.classList.add('st-out');
      setTimeout(() => { if (onDone) onDone(); }, 190);
      return;
    }
    if (!isTsumogiri && drawnEl && mainEls.length > 0) {
      // Step 1: Drawn tile tucks into rack
      drawnEl.classList.add('st-tuck');
      // Step 2: A different tile from mid-rack slides out into river
      const midTile = mainEls[Math.floor(mainEls.length * 0.45)];
      setTimeout(() => {
        if (midTile) midTile.classList.add('st-out');
        setTimeout(() => { if (onDone) onDone(); }, 180);
      }, 170);
      return;
    }
    if (onDone) onDone();
  }

  global.HKTable3D = {
    computeDiceBreak,
    wallMetaTo3DOpen,
    createWallMeta,
    computeWallState,
    renderAllWalls,
    renderStandingRackHTML,
    animateOpponentHesitation,
    animateOpponentDiscardMotion,
  };
})(typeof window !== 'undefined' ? window : globalThis);
