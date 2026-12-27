// Complete 0-to-13 Fan Reference Table with HD Tile Examples & Dynamic Score Table
(function (global) {
  'use strict';

  const DISCARD_SCORE = {
    0: 4, 1: 8, 2: 16, 3: 32, 4: 64, 5: 96, 6: 128,
    7: 192, 8: 256, 9: 384, 10: 512, 11: 768, 12: 1024, 13: 1536,
  };
  const SELFDRAW_PER_PLAYER = {
    0: 2, 1: 4, 2: 8, 3: 16, 4: 32, 5: 48, 6: 64,
    7: 96, 8: 128, 9: 192, 10: 256, 11: 384, 12: 512, 13: 768,
  };

  // Every fan tier from 0 to 13 with authentic Hong Kong Mahjong tile examples
  // groups: array of tile-kind arrays (rendered with visual gaps between melds/pair)
  const FAN_CATALOG = [
    {
      fan: 0,
      title: '0 番（雞糊）',
      entries: [
        {
          name: '雞糊',
          note: '雜色、順子與刻子混合、無門風／三元／正花且非自摸。需在設定中調至「0 番起糊」方可食糊。',
          groups: [[0,1,2], [11,11,11], [22,23,24], [29,29,29], [13,13]],
          extraLabel: '（非門非圈西風＋雜花出銃）',
        },
      ],
    },
    {
      fan: 1,
      title: '1 番（基礎番種）',
      entries: [
        {
          name: '平糊',
          note: '全部四組皆為順子加一對眼，沒有刻子或槓子。',
          groups: [[0,1,2], [4,5,6], [10,11,12], [21,22,23], [15,15]],
        },
        {
          name: '三元牌（中／發／白）',
          note: '擁有紅中、發財或白板刻子／槓子，每副 1 番。',
          groups: [[31,31,31], [32,32,32], [33,33,33]],
        },
        {
          name: '門風牌／圈風牌',
          note: '擁有與自己門風或當前圈風相同的風牌刻子／槓子各計 1 番。',
          groups: [[27,27,27], [28,28,28], [29,29,29], [30,30,30]],
        },
        {
          name: '正花／無花／一台花',
          note: '門風對應花號（1東:春梅、2南:夏蘭、3西:秋菊、4北:冬竹）每張 1 番；全無花計 1 番；集齊四季或四君子計一台花 1 番（另計正花）。',
          groups: [[34,38], [34,35,36,37], [38,39,40,41]],
        },
        {
          name: '自摸／門前清／搶槓／槓上自摸／海底撈月',
          note: '自行摸入食糊（1 番）；無花規則全暗牌食糊為門前清（1 番）；搶他家加槓（1 番並包三家）；開槓補牌自摸（1 番）；摸最後一張自摸（1 番＋自摸）。',
          groups: [],
        },
      ],
    },
    {
      fan: 2,
      title: '2 番（複合範例）',
      entries: [
        {
          name: '雙番風（門風＋圈風重疊）',
          note: '例如東圈東位碰東風刻子，門風 1 番＋圈風 1 番＝2 番。',
          groups: [[27,27,27], [1,2,3], [12,13,14], [21,22,23], [10,10]],
        },
        {
          name: '平糊＋無花（或平糊＋自摸）',
          note: '全順子平糊（1 番）配無花或自摸（1 番）＝2 番。',
          groups: [[1,2,3], [5,6,7], [9,10,11], [20,21,22], [4,4]],
        },
      ],
    },
    {
      fan: 3,
      title: '3 番（港麻標準起糊）',
      entries: [
        {
          name: '混一色',
          note: '全副牌由單一門數牌（萬／筒／索）加上番子（東南西北中發白）組成。',
          groups: [[9,10,11], [13,14,15], [16,16,16], [29,29,29], [30,30]],
        },
        {
          name: '對對糊',
          note: '四組全部由刻子或槓子組成，加一對眼，沒有任何順子。',
          groups: [[1,1,1], [12,12,12], [23,23,23], [29,29,29], [6,6]],
        },
        {
          name: '小花糊（七搶一）',
          note: '花牌規則下集齊任意 7 張花牌即可宣告自摸食糊（計 3 番自摸，可疊加海底／槓上）。',
          groups: [[34,35,36,37,38,39,40]],
        },
      ],
    },
    {
      fan: 4,
      title: '4 番（複合範例）',
      entries: [
        {
          name: '花么（混么九）＋對對糊',
          note: '全副牌只由么九牌（一、九）及字牌組成：花么（1 番）必然複合對對糊（3 番）＝4 番。',
          groups: [[0,0,0], [8,8,8], [17,17,17], [29,29,29], [18,18]],
        },
        {
          name: '混一色＋平糊',
          note: '同一門數牌四組順子＋字牌眼：混一色（3 番）＋平糊（1 番）＝4 番。',
          groups: [[0,1,2], [3,4,5], [6,7,8], [1,2,3], [27,27]],
        },
      ],
    },
    {
      fan: 5,
      title: '5 番（小三元／複合）',
      entries: [
        {
          name: '小三元（實計 5 番）',
          note: '兩副三元牌刻子＋一對三元牌眼。依完全複合原則：小三元（3 番）＋三元牌 × 2（2 番）＝5 番。',
          groups: [[31,31,31], [32,32,32], [1,2,3], [12,13,14], [33,33]],
        },
        {
          name: '混一色＋自摸＋正花',
          note: '混一色（3 番）＋自摸（1 番）＋正花（1 番）＝5 番。',
          groups: [[18,19,20], [21,22,23], [24,25,26], [29,29,29], [21,21]],
        },
      ],
    },
    {
      fan: 6,
      title: '6 番（混一色對對糊）',
      entries: [
        {
          name: '混一色＋對對糊',
          note: '單一花色加字牌且全由刻子／槓子組成：混一色（3 番）＋對對糊（3 番）＝6 番。',
          groups: [[0,0,0], [4,4,4], [7,7,7], [29,29,29], [2,2]],
        },
      ],
    },
    {
      fan: 7,
      title: '7 番（清一色）',
      entries: [
        {
          name: '清一色',
          note: '全部 14 張牌皆為同一門數牌（全萬、全筒或全索），完全不含字牌。',
          groups: [[0,1,2], [2,3,4], [5,5,5], [6,7,8], [3,3]],
        },
      ],
    },
    {
      fan: 8,
      title: '8 番（大三元／清一色平糊）',
      entries: [
        {
          name: '大三元（實計 8 番）',
          note: '集齊中、發、白三副刻子或槓子。依完全複合原則：大三元（5 番）＋三元牌 × 3（3 番）＝8 番（第三副由他家打出會觸發「大三元包」）。',
          groups: [[31,31,31], [32,32,32], [33,33,33], [1,2,3], [12,12]],
        },
        {
          name: '清一色＋平糊',
          note: '全同一門數牌且四組全順子：清一色（7 番）＋平糊（1 番）＝8 番。',
          groups: [[9,10,11], [11,12,13], [14,15,16], [15,16,17], [13,13]],
        },
      ],
    },
    {
      fan: 9,
      title: '9 番（清一色複合）',
      entries: [
        {
          name: '清一色＋平糊＋自摸（或無花）',
          note: '清一色（7 番）＋平糊（1 番）＋自摸（1 番）＝9 番。',
          groups: [[18,19,20], [20,21,22], [22,23,24], [24,25,26], [21,21]],
        },
      ],
    },
    {
      fan: 10,
      title: '10 番（清一色對對糊／十番上限）',
      entries: [
        {
          name: '清一色＋對對糊',
          note: '清一色（7 番）＋對對糊（3 番）＝10 番。若設定 10 番上限則此牌已達爆棚！',
          groups: [[0,0,0], [2,2,2], [5,5,5], [8,8,8], [4,4]],
        },
        {
          name: '小四喜（例牌）',
          note: '三副風牌刻子＋一對風牌眼。十番總例與十三番制皆為最高例牌。',
          groups: [[27,27,27], [28,28,28], [29,29,29], [1,2,3], [30,30]],
        },
      ],
    },
    {
      fan: 11,
      title: '11 番（十三番制進階）',
      entries: [
        {
          name: '大三元＋混一色',
          note: '大三元（5 番）＋三元牌 × 3（3 番）＋混一色（3 番）＝11 番。',
          groups: [[31,31,31], [32,32,32], [33,33,33], [0,1,2], [8,8]],
        },
        {
          name: '清一色＋對對糊＋自摸',
          note: '清一色（7 番）＋對對糊（3 番）＋自摸（1 番）＝11 番。',
          groups: [[9,9,9], [11,11,11], [14,14,14], [17,17,17], [13,13]],
        },
      ],
    },
    {
      fan: 12,
      title: '12 番（十三番制高番）',
      entries: [
        {
          name: '清一色＋對對糊＋自摸＋正花（或無花）',
          note: '清一色（7 番）＋對對糊（3 番）＋自摸（1 番）＋正花／無花（1 番）＝12 番。',
          groups: [[18,18,18], [20,20,20], [23,23,23], [26,26,26], [22,22]],
        },
      ],
    },
    {
      fan: 13,
      title: '最大番・例牌爆棚（達上限即計最大番）',
      isLimitSection: true,
      entries: [
        {
          name: '十三么',
          note: '萬、筒、索之一九與東南西北中發白各一張，加其中任意一張成對（門前清限定，可搶暗槓）。',
          groups: [[0,8,9,17,18,26,27,28,29,30,31,32,33,31]],
        },
        {
          name: '大四喜',
          note: '集齊東、南、西、北四副刻子或槓子，加任意一對眼。',
          groups: [[27,27,27], [28,28,28], [29,29,29], [30,30,30], [31,31]],
        },
        {
          name: '九子連環（九蓮寶燈）',
          note: '門前清同一花色 1112345678999 再加同門任意一張（出銃食糊須叫九扉）。',
          groups: [[0,0,0,1,2,3,4,5,6,7,8,8,8,4]],
        },
        {
          name: '全番子（字一色）',
          note: '全部 14 張皆為東南西北中發白字牌。',
          groups: [[27,27,27], [28,28,28], [31,31,31], [32,32,32], [33,33]],
        },
        {
          name: '清么九',
          note: '全部由一、九數牌刻子與一對一、九眼組成，不含字牌。',
          groups: [[0,0,0], [8,8,8], [9,9,9], [17,17,17], [26,26]],
        },
        {
          name: '坎坎糊（四暗刻）',
          note: '門前四組暗刻（不可開槓或明碰），單吊眼可食出銃，對碰必須自摸。',
          groups: [[1,1,1], [12,12,12], [23,23,23], [31,31,31], [5,5]],
        },
        {
          name: '十八羅漢',
          note: '四組明／暗槓共 16 張加一對眼，合計 18 張牌食糊。',
          groups: [[0,0,0,0], [12,12,12,12], [24,24,24,24], [31,31,31,31], [9,9]],
        },
        {
          name: '大花糊（八仙過海）',
          note: '集齊春夏秋冬、梅蘭菊竹全部 8 張花牌，直接以最大番爆棚自摸結算。',
          groups: [[34,35,36,37], [38,39,40,41]],
        },
        {
          name: '天糊／地糊／槓上槓自摸',
          note: '天糊：莊家起手 14 張即食糊；地糊：閒家食莊家第一張打出牌；槓上槓自摸：連續開兩槓補牌自摸。',
          groups: [],
        },
      ],
    },
  ];

  function renderExampleTilesHTML(groups, tileDivFn) {
    if (!groups || !groups.length) return '';
    return `<div class="fan-ex-row">${groups.map(g =>
      `<div class="fan-ex-grp">${g.map(k => tileDivFn(k, 'ft')).join('')}</div>`
    ).join('')}</div>`;
  }

  function renderFanReferenceHTML(minFan, maxFan, tileDivFn) {
    const cap = Math.max(8, Math.min(13, maxFan || 13));
    const min = Math.max(0, Math.min(5, minFan != null ? minFan : 3));

    // 1. Score conversion table from 0 to cap
    let scoreRows = '';
    for (let f = 0; f <= cap; f++) {
      const belowMin = f < min;
      const isCap = f === cap;
      const d = DISCARD_SCORE[f];
      const s = SELFDRAW_PER_PLAYER[f];
      const tag = isCap ? '（最大番爆棚）' : (f === min ? '（起糊）' : (belowMin ? '（未達起糊）' : ''));
      scoreRows += `<tr class="${isCap ? 'ft-row-max' : (belowMin ? 'ft-row-dim' : '')}">
        <td><b>${f} 番</b> <span class="ft-tag">${tag}</span></td>
        <td>${d}</td>
        <td>${s} × 3 (${s * 3})</td>
      </tr>`;
    }

    // 2. Fan examples from 0 up to cap (always show 0..(cap-1), plus the limit section labelled as cap 番!)
    let catalogHTML = '';
    for (const sec of FAN_CATALOG) {
      if (sec.isLimitSection) {
        catalogHTML += `
          <div class="ft-sec ft-sec-limit">
            <div class="ft-sec-hdr">
              <span class="ft-badge max">${cap} 番・例牌爆棚</span>
              <span>最大番（設定上限 ${cap} 番即計 ${cap} 番）</span>
            </div>
            ${sec.entries.map(e => `
              <div class="ft-item">
                <div class="ft-item-top"><b>${e.name}</b><span class="ft-pts">${cap} 番</span></div>
                <div class="ft-item-note">${e.note}</div>
                ${renderExampleTilesHTML(e.groups, tileDivFn)}
              </div>
            `).join('')}
          </div>`;
        continue;
      }
      if (sec.fan > cap) continue;
      // If cap is 8 or 10, skip duplicate cap row or keep it clearly marked as reaching cap
      const belowMin = sec.fan < min;
      const badgeCls = sec.fan === cap ? 'max' : (belowMin ? 'dim' : '');
      const statusLabel = sec.fan === cap ? '（達當前最大番）' : (belowMin ? '（低於當前起糊）' : '');
      catalogHTML += `
        <div class="ft-sec${belowMin ? ' ft-sec-dim' : ''}">
          <div class="ft-sec-hdr">
            <span class="ft-badge ${badgeCls}">${sec.fan} 番</span>
            <span>${sec.title} ${statusLabel}</span>
          </div>
          ${sec.entries.map(e => `
            <div class="ft-item">
              <div class="ft-item-top"><b>${e.name}</b><span class="ft-pts">${sec.fan} 番</span></div>
              <div class="ft-item-note">${e.note}${e.extraLabel ? ' ' + e.extraLabel : ''}</div>
              ${renderExampleTilesHTML(e.groups, tileDivFn)}
            </div>
          `).join('')}
        </div>`;
    }

    return `
      <div class="ft-summary-bar">
        <span>目前設定：<b>${min} 番起糊</b> ／ <b>最大 ${cap} 番爆棚</b>（100/底半辣上）</span>
      </div>
      <div class="ft-tabs">
        <button type="button" class="ft-tab active" data-ft-tab="examples">🀄 0 番 → ${cap} 番範例牌型</button>
        <button type="button" class="ft-tab" data-ft-tab="scores">💰 0 番 → ${cap} 番計分表</button>
        <button type="button" class="ft-tab" data-ft-tab="rules">📜 核心牌例</button>
      </div>
      <div class="ft-pane" data-ft-pane="examples">
        <div class="ft-list">${catalogHTML}</div>
      </div>
      <div class="ft-pane hidden" data-ft-pane="scores">
        <div class="ft-block">
          <div class="ft-block-title">分數換算表（0 番 → ${cap} 番）</div>
          <table class="tbl">
            <thead><tr><th>番數</th><th>出銃</th><th>自摸（三家各付）</th></tr></thead>
            <tbody>${scoreRows}</tbody>
          </table>
        </div>
      </div>
      <div class="ft-pane hidden" data-ft-pane="rules">
        <div class="ft-block">
          <div class="ft-block-title">核心牌例與包牌規則</div>
          <ul class="ft-rules-ul">
            <li><b>方位與出牌順序</b>：逆時針輪流摸打（自家 → 下家 → 對家 → 上家），只能上上家（左方）打出的牌。</li>
            <li><b>鳴牌優先序</b>：食糊 &gt; 碰／大明槓 &gt; 上；上／碰後不可同時開槓；暗槓四張全部公開。</li>
            <li><b>食換禁止</b>：碰後不可打同款牌；上牌後不可打能與上牌搭子形成暗順的牌（手牌以 🔒 標示）。</li>
            <li><b>過水（蘇州過後無艇搭）</b>：同巡錯過食糊後，下一次摸牌前不可再食跟張牌。</li>
            <li><b>包牌規則</b>：十二章包（第 4 副明章）與大三元包（第 3 副三元明章），包後不包先；暗槓不包；槓後自摸不用包；搶槓當自摸並取代原有包牌責任。</li>
          </ul>
        </div>
      </div>
    `;
  }

  global.HKFanTable = {
    DISCARD_SCORE,
    SELFDRAW_PER_PLAYER,
    FAN_CATALOG,
    renderFanReferenceHTML,
  };
})(typeof window !== 'undefined' ? window : globalThis);
