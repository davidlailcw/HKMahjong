// Mahjong Groups, Human-Only Members, Cumulative Leaderboard & Multi-Device Sync Store (v11)
// - Groups ONLY store real human players (AI seats are temporary table fillers "AI 凳腳" and never enter Group Leaderboard!)
// - 100% localStorage offline persistent store — zero external requests.
(function (global) {
  'use strict';

  const STORE_KEY = 'hkmahjong.groups.v5';
  const STARTING_CHIPS = 0;
  const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function genSyncCode(prefix = 'E') {
    const p = (prefix === 'H' || prefix === 'M' || prefix === 'L') ? prefix : 'E';
    let s = p;
    for (let i = 0; i < 5; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    return s;
  }

  function getMyClientId() {
    if (global.HKNet && typeof global.HKNet.getClientId === 'function') return global.HKNet.getClientId();
    return '';
  }

  function getSavedNameFallback() {
    if (global.HKNet && typeof global.HKNet.getSavedPlayerName === 'function') {
      const n = global.HKNet.getSavedPlayerName();
      if (n) return n;
    }
    return '玩家';
  }

  function defaultGroup() {
    const cid = getMyClientId();
    const nm = getSavedNameFallback();
    return {
      id: 'grp_default_hk',
      syncCode: genSyncCode('E'),
      ownerClientId: cid || 'local_owner',
      ownerName: nm,
      name: '週五雀友會',
      createdAt: Date.now(),
      defaultConfig: {
        minFan: 3,
        maxFan: 13,
        useFlowers: true,
        allowDealerStreak: false,
        totalWindRounds: 4,
        showHints: false,
      },
      members: [
        { id: 'mem_host', clientId: cid || null, name: nm, isAI: false, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 },
      ],
      savedTables: [],
      history: [],
    };
  }

  function migrateGroup(g) {
    if (!g.syncCode || String(g.syncCode).length < 4) g.syncCode = genSyncCode('E');
    if (!g.ownerClientId) g.ownerClientId = getMyClientId() || 'local_owner';
    if (!Array.isArray(g.members)) g.members = [];
    // v11 migration: remove all AI placeholders from group members (AI are table-only fillers)
    g.members = g.members.filter(m => m && !m.isAI);
    if (g.members.length === 0) {
      const nm = g.ownerName || getSavedNameFallback();
      g.members.push({ id: uid('mem'), clientId: getMyClientId() || null, name: nm, isAI: false, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 });
    }
    if (!g.ownerName) g.ownerName = g.members[0].name || '群主';
    if (!Array.isArray(g.savedTables)) g.savedTables = [];
    if (!Array.isArray(g.history)) g.history = [];
    return g;
  }

  function loadStore() {
    try {
      if (typeof localStorage === 'undefined') return { version: 7, groups: [defaultGroup()] };
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) {
        const init = { version: 7, groups: [defaultGroup()] };
        saveStore(init);
        return init;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.groups) || parsed.groups.length === 0) {
        const init = { version: 7, groups: [defaultGroup()] };
        saveStore(init);
        return init;
      }
      parsed.groups.forEach(migrateGroup);
      if ((parsed.version || 0) < 7) {
        parsed.version = 7;
        saveStore(parsed);
      }
      return parsed;
    } catch (_) {
      return { version: 7, groups: [defaultGroup()] };
    }
  }

  function saveStore(store) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORE_KEY, JSON.stringify(store));
      }
    } catch (_) {}
  }

  let _store = loadStore();

  function getGroups() {
    return _store.groups;
  }

  function getGroup(groupId) {
    return _store.groups.find(g => g.id === groupId) || null;
  }

  function getGroupBySyncCode(syncCode) {
    const clean = String(syncCode || '').toUpperCase().trim();
    if (!clean) return null;
    return _store.groups.find(g => String(g.syncCode || '').toUpperCase() === clean) || null;
  }

  function setGroupSyncCode(groupId, syncCode) {
    const g = getGroup(groupId);
    if (!g || !syncCode) return null;
    g.syncCode = String(syncCode).toUpperCase().trim();
    saveStore(_store);
    return g.syncCode;
  }

  function createGroup(name, opts = {}) {
    const clean = (name || '').trim() || `麻雀群組 ${_store.groups.length + 1}`;
    const hostName = (opts.hostName || getSavedNameFallback()).trim() || '玩家';
    const cid = opts.ownerClientId || getMyClientId() || 'local_owner';
    const syncCode = opts.syncCode
      ? String(opts.syncCode).toUpperCase().trim()
      : genSyncCode(opts.brokerPrefix || 'E');

    const extraNames = Array.isArray(opts.initialMembers)
      ? opts.initialMembers.map(s => String(s).trim()).filter(Boolean)
      : [];

    const members = [
      { id: uid('mem'), clientId: cid, name: hostName, isAI: false, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 },
    ];
    for (const nm of extraNames) {
      if (members.some(m => m.name === nm)) continue;
      members.push({ id: uid('mem'), clientId: null, name: nm, isAI: false, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 });
    }

    const g = {
      id: opts.id || uid('grp'),
      syncCode,
      ownerClientId: cid,
      ownerName: hostName,
      name: clean,
      createdAt: Date.now(),
      defaultConfig: {
        minFan: opts.minFan != null ? Number(opts.minFan) : 3,
        maxFan: opts.maxFan != null ? Number(opts.maxFan) : 13,
        useFlowers: opts.useFlowers != null ? !!opts.useFlowers : true,
        allowDealerStreak: !!opts.allowDealerStreak,
        totalWindRounds: opts.totalWindRounds != null ? Number(opts.totalWindRounds) : 4,
        showHints: false,
      },
      members,
      savedTables: [],
      history: [],
    };
    _store.groups.unshift(g);
    saveStore(_store);
    return g;
  }

  function deleteGroup(groupId) {
    _store.groups = _store.groups.filter(g => g.id !== groupId);
    if (_store.groups.length === 0) _store.groups.push(defaultGroup());
    saveStore(_store);
  }

  function addMember(groupId, name, _unusedIsAI = false, clientId = null) {
    const g = getGroup(groupId);
    if (!g) return null;
    const clean = (name || '').trim().slice(0, 14);
    if (!clean) return null;
    const existing = g.members.find(x => (clientId && x.clientId === clientId) || x.name === clean);
    if (existing) {
      if (clientId && !existing.clientId) { existing.clientId = clientId; saveStore(_store); }
      return existing;
    }
    const m = {
      id: uid('mem'),
      clientId: clientId || null,
      name: clean,
      isAI: false,
      totalScore: 0,
      tablesPlayed: 0,
      roundsWon: 0,
      selfDraws: 0,
    };
    g.members.push(m);
    saveStore(_store);
    return m;
  }

  function removeMember(groupId, memberId) {
    const g = getGroup(groupId);
    if (!g || g.members.length <= 1) return false;
    g.members = g.members.filter(x => x.id !== memberId);
    saveStore(_store);
    return true;
  }

  function getLeaderboard(groupId) {
    const g = getGroup(groupId);
    if (!g) return [];
    return g.members
      .filter(m => !m.isAI)
      .slice()
      .sort((a, b) => (b.totalScore - a.totalScore) || (b.roundsWon - a.roundsWon) || (a.name.localeCompare(b.name)));
  }

  function saveTableSnapshot(groupId, tableId, snapshot, meta) {
    const g = getGroup(groupId);
    if (!g) return false;
    const entry = {
      tableId,
      savedAt: Date.now(),
      roundLabel: meta.roundLabel || '東一局',
      wallCount: meta.wallCount != null ? meta.wallCount : 0,
      seatNames: meta.seatNames || [],
      seatScores: meta.seatScores || [],
      dealerWindLabel: meta.dealerWindLabel || '',
      snapshot,
    };
    const idx = g.savedTables.findIndex(t => t.tableId === tableId);
    if (idx >= 0) g.savedTables[idx] = entry;
    else g.savedTables.unshift(entry);
    saveStore(_store);
    return true;
  }

  function getSavedTable(groupId, tableId) {
    const g = getGroup(groupId);
    if (!g) return null;
    return g.savedTables.find(t => t.tableId === tableId) || null;
  }

  function deleteSavedTable(groupId, tableId) {
    const g = getGroup(groupId);
    if (!g) return;
    g.savedTables = g.savedTables.filter(t => t.tableId !== tableId);
    saveStore(_store);
  }

  // Scheme A: Human-Relative Zero-Sum Leaderboard Settlement
  // - 1 human + 3 AI -> 0 (impossible to farm AI solo)
  // - 2 or 3 humans + AI -> each human's score minus the mean of present humans (strictly zero-sum!)
  // - 4 humans -> exact table score (already zero-sum)
  function computeHumanRelativeDeltas(seats) {
    const out = seats.map(() => 0);
    const humanIndices = [];
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i];
      const isAIFiller = !!s.isAI && !s.wasHuman;
      if (!isAIFiller) humanIndices.push(i);
    }
    if (humanIndices.length <= 1) return out;

    const scores = humanIndices.map(i => (seats[i].score || 0) - STARTING_CHIPS);
    const sum = scores.reduce((a, b) => a + b, 0);
    const avg = sum / humanIndices.length;

    const raws = scores.map(sc => sc - avg);
    const rounded = raws.map(r => Math.round(r));
    let rem = rounded.reduce((a, b) => a + b, 0);
    if (rem !== 0) {
      // Adjust by -rem on the seat(s) with largest rounding residual to preserve exact integer zero-sum
      const step = rem > 0 ? -1 : 1;
      const order = raws.map((r, k) => ({ k, err: (rounded[k] - r) * (rem > 0 ? 1 : -1) }))
        .sort((a, b) => b.err - a.err);
      for (let j = 0; j < Math.abs(rem); j++) {
        rounded[order[j % order.length].k] += step;
      }
    }
    for (let k = 0; k < humanIndices.length; k++) {
      out[humanIndices[k]] = rounded[k];
    }
    return out;
  }

  function settleTableToGroup(groupId, tableId, seats, meta) {
    const g = getGroup(groupId);
    if (!g) return null;
    // Idempotency guard: never double-count the same tableId
    const existing = g.history.find(h => h.tableId === tableId);
    if (existing) return existing;

    const humanRelDeltas = computeHumanRelativeDeltas(seats);
    const humanCount = seats.filter(s => !(!!s.isAI && !s.wasHuman)).length;
    const isMixedAI = humanCount < 4;

    const results = [];
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i];
      const tableScore = (s.score || 0) - STARTING_CHIPS;
      const isAIFiller = !!s.isAI && !s.wasHuman;
      const delta = isAIFiller ? 0 : humanRelDeltas[i];
      let mem = null;
      if (!isAIFiller) {
        mem = g.members.find(m => (s.clientId && m.clientId === s.clientId) || m.id === s.memberId || m.name === s.name);
        if (!mem && s.name) {
          mem = addMember(groupId, s.name, false, s.clientId || null);
        }
        if (mem) {
          mem.totalScore += delta;
          mem.tablesPlayed += 1;
          mem.roundsWon += (s.wins || 0);
          mem.selfDraws += (s.selfDraws || 0);
        }
      }
      results.push({
        memberId: mem ? mem.id : s.memberId,
        clientId: s.clientId || (mem ? mem.clientId : null),
        name: s.name,
        isAI: isAIFiller,
        tableScore,
        delta,
        finalChips: s.score || 0,
        wins: s.wins || 0,
        selfDraws: s.selfDraws || 0,
      });
    }

    const record = {
      id: uid('hist'),
      tableId,
      settledAt: Date.now(),
      earlyStop: !!meta.earlyStop,
      isMixedAI,
      humanCount,
      roundLabel: meta.roundLabel || '東一局',
      roundsPlayed: meta.roundsPlayed || 1,
      results,
    };
    g.history.unshift(record);
    if (g.history.length > 50) g.history.length = 50;
    g.savedTables = g.savedTables.filter(t => t.tableId !== tableId);
    saveStore(_store);
    return record;
  }

  function ensureMemberByName(groupId, name, _unusedIsAI = false, clientId = null) {
    const g = getGroup(groupId);
    if (!g) return null;
    const clean = (name || '').trim().slice(0, 14);
    if (!clean) return null;
    let m = null;
    if (clientId) m = g.members.find(x => x.clientId === clientId);
    if (!m) m = g.members.find(x => x.name === clean);
    if (m) {
      let changed = false;
      if (m.name !== clean && clientId && m.clientId === clientId) { m.name = clean; changed = true; }
      if (clientId && !m.clientId) { m.clientId = clientId; changed = true; }
      if (m.isAI) { m.isAI = false; changed = true; }
      if (changed) saveStore(_store);
      return m;
    }
    return addMember(groupId, clean, false, clientId);
  }

  // Idempotent merge of a remote settled match history record across group devices (human members only!)
  function mergeRemoteHistory(groupId, record) {
    const g = getGroup(groupId);
    if (!g || !record || !record.tableId) return false;
    if (g.history.some(h => h.tableId === record.tableId)) return false;

    const results = Array.isArray(record.results) ? record.results : [];
    for (const r of results) {
      if (r.isAI) continue; // AI fillers never enter Group Leaderboard
      let mem = g.members.find(m =>
        (r.clientId && m.clientId === r.clientId) ||
        (r.memberId && m.id === r.memberId) ||
        m.name === r.name
      );
      if (!mem && r.name) {
        mem = {
          id: r.memberId || uid('mem'),
          clientId: r.clientId || null,
          name: r.name,
          isAI: false,
          totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0,
        };
        g.members.push(mem);
      }
      if (mem) {
        mem.totalScore += (r.delta || 0);
        mem.tablesPlayed += 1;
        mem.roundsWon += (r.wins || 0);
        mem.selfDraws += (r.selfDraws || 0);
      }
    }

    g.history.unshift(Object.assign({}, record));
    g.history.sort((a, b) => (b.settledAt || 0) - (a.settledAt || 0));
    if (g.history.length > 50) g.history.length = 50;
    saveStore(_store);
    return true;
  }

  // Join or update a Group from a remote MQTT retained manifest (human members only!)
  function mergeRemoteManifest(syncCode, manifest) {
    const code = String(syncCode || (manifest && manifest.syncCode) || '').toUpperCase().trim();
    if (!code) return null;
    let g = getGroupBySyncCode(code);
    if (!g && manifest && manifest.id) g = getGroup(manifest.id);

    if (!g) {
      g = {
        id: (manifest && manifest.id) || ('grp_' + code.toLowerCase()),
        syncCode: code,
        ownerClientId: (manifest && manifest.ownerClientId) || '',
        ownerName: (manifest && manifest.ownerName) || '群主',
        name: (manifest && manifest.name) || `麻雀群組 ${code}`,
        createdAt: (manifest && manifest.createdAt) || Date.now(),
        defaultConfig: Object.assign({
          minFan: 3, maxFan: 13, useFlowers: true, allowDealerStreak: false, totalWindRounds: 4, showHints: false,
        }, (manifest && manifest.defaultConfig) || {}),
        members: [],
        savedTables: [],
        history: [],
      };
      _store.groups.unshift(g);
    } else if (manifest) {
      g.syncCode = code;
      if (manifest.name) g.name = manifest.name;
      if (manifest.ownerClientId) g.ownerClientId = manifest.ownerClientId;
      if (manifest.ownerName) g.ownerName = manifest.ownerName;
      if (manifest.defaultConfig) Object.assign(g.defaultConfig, manifest.defaultConfig);
    }

    if (manifest && Array.isArray(manifest.members)) {
      for (const rm of manifest.members) {
        if (!rm || !rm.name || rm.isAI) continue;
        let loc = g.members.find(m =>
          (rm.clientId && m.clientId === rm.clientId) ||
          (rm.id && m.id === rm.id) ||
          m.name === rm.name
        );
        if (!loc) {
          g.members.push({
            id: rm.id || uid('mem'),
            clientId: rm.clientId || null,
            name: rm.name,
            isAI: false,
            totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0,
          });
        } else {
          if (rm.clientId && !loc.clientId) loc.clientId = rm.clientId;
          loc.isAI = false;
        }
      }
    }

    if (manifest && Array.isArray(manifest.history)) {
      const sorted = manifest.history.slice().sort((a, b) => (a.settledAt || 0) - (b.settledAt || 0));
      for (const h of sorted) mergeRemoteHistory(g.id, h);
    }

    saveStore(_store);
    return g;
  }

  function upsertSyncedGroup(snapshot) {
    if (!snapshot) return null;
    if (snapshot.syncCode) return mergeRemoteManifest(snapshot.syncCode, snapshot);
    if (!snapshot.id) return null;
    const idx = _store.groups.findIndex(g => g.id === snapshot.id);
    const clean = migrateGroup({
      id: snapshot.id,
      syncCode: snapshot.syncCode || genSyncCode('E'),
      ownerClientId: snapshot.ownerClientId || '',
      ownerName: snapshot.ownerName || '群主',
      name: snapshot.name || '麻雀群組',
      createdAt: snapshot.createdAt || Date.now(),
      defaultConfig: Object.assign({
        minFan: 3, maxFan: 13, useFlowers: true, allowDealerStreak: false, totalWindRounds: 4, showHints: false,
      }, snapshot.defaultConfig || {}),
      members: Array.isArray(snapshot.members) ? snapshot.members.filter(m => m && !m.isAI).map(m => ({ ...m, isAI: false })) : [],
      savedTables: idx >= 0 ? (_store.groups[idx].savedTables || []) : [],
      history: Array.isArray(snapshot.history) ? snapshot.history.map(h => ({ ...h })) : [],
    });
    if (idx >= 0) _store.groups[idx] = clean;
    else _store.groups.unshift(clean);
    saveStore(_store);
    return clean;
  }

  function resetStoreForTest() {
    _store = { version: 7, groups: [defaultGroup()] };
    saveStore(_store);
  }

  global.HKGroups = {
    STARTING_CHIPS,
    uid,
    genSyncCode,
    getGroups,
    getGroup,
    getGroupBySyncCode,
    setGroupSyncCode,
    createGroup,
    deleteGroup,
    addMember,
    ensureMemberByName,
    mergeRemoteManifest,
    mergeRemoteHistory,
    upsertSyncedGroup,
    removeMember,
    getLeaderboard,
    saveTableSnapshot,
    getSavedTable,
    deleteSavedTable,
    computeHumanRelativeDeltas,
    settleTableToGroup,
    resetStoreForTest,
  };
})(typeof window !== 'undefined' ? window : globalThis);
