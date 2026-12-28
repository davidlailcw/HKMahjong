// Mahjong Groups, Members, Cumulative Leaderboard, and Exact Table Save/Resume Store
// 100% localStorage offline persistent store — zero external requests.
(function (global) {
  'use strict';

  const STORE_KEY = 'hkmahjong.groups.v5';
  const STARTING_CHIPS = 2500;

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function defaultGroup() {
    return {
      id: 'grp_default_hk',
      name: '週五雀友會',
      createdAt: Date.now(),
      defaultConfig: {
        minFan: 3,
        maxFan: 13,
        useFlowers: true,
        allowDealerStreak: false,
        totalWindRounds: 4,
        showHints: true,
      },
      members: [
        { id: 'mem_host', name: '玩家', isAI: false, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 },
        { id: 'mem_andrea', name: 'Andrea', isAI: true, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 },
        { id: 'mem_maria', name: 'Maria', isAI: true, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 },
        { id: 'mem_jackson', name: 'Jackson', isAI: true, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 },
      ],
      savedTables: [],
      history: [],
    };
  }

  function loadStore() {
    try {
      if (typeof localStorage === 'undefined') return { version: 5, groups: [defaultGroup()] };
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) {
        const init = { version: 5, groups: [defaultGroup()] };
        saveStore(init);
        return init;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.groups) || parsed.groups.length === 0) {
        const init = { version: 5, groups: [defaultGroup()] };
        saveStore(init);
        return init;
      }
      return parsed;
    } catch (_) {
      return { version: 5, groups: [defaultGroup()] };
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

  function createGroup(name, opts = {}) {
    const clean = (name || '').trim() || `麻雀群組 ${_store.groups.length + 1}`;
    const hostName = (opts.hostName || '玩家').trim() || '玩家';
    const extraNames = Array.isArray(opts.initialMembers)
      ? opts.initialMembers.map(s => String(s).trim()).filter(Boolean)
      : [];

    const members = [
      { id: uid('mem'), name: hostName, isAI: false, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 },
    ];
    for (const nm of extraNames) {
      if (members.some(m => m.name === nm)) continue;
      members.push({ id: uid('mem'), name: nm, isAI: false, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 });
    }
    const defaults = ['Andrea', 'Maria', 'Jackson'];
    let di = 0;
    while (members.length < 4 && di < defaults.length) {
      const nm = defaults[di++];
      if (!members.some(m => m.name === nm)) {
        members.push({ id: uid('mem'), name: nm, isAI: true, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 });
      }
    }

    const g = {
      id: uid('grp'),
      name: clean,
      createdAt: Date.now(),
      defaultConfig: {
        minFan: opts.minFan != null ? Number(opts.minFan) : 3,
        maxFan: opts.maxFan != null ? Number(opts.maxFan) : 13,
        useFlowers: opts.useFlowers != null ? !!opts.useFlowers : true,
        allowDealerStreak: !!opts.allowDealerStreak,
        totalWindRounds: opts.totalWindRounds != null ? Number(opts.totalWindRounds) : 4,
        showHints: true,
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

  function addMember(groupId, name, isAI = false) {
    const g = getGroup(groupId);
    if (!g) return null;
    const clean = (name || '').trim();
    if (!clean) return null;
    const m = {
      id: uid('mem'),
      name: clean,
      isAI: !!isAI,
      totalScore: 0,
      tablesPlayed: 0,
      roundsWon: 0,
      selfDraws: 0,
    };
    g.members.push(m);
    saveStore(_store);
    return m;
  }

  function toggleMemberAI(groupId, memberId) {
    const g = getGroup(groupId);
    if (!g) return false;
    const m = g.members.find(x => x.id === memberId);
    if (!m) return false;
    m.isAI = !m.isAI;
    saveStore(_store);
    return true;
  }

  function removeMember(groupId, memberId) {
    const g = getGroup(groupId);
    if (!g || g.members.length <= 4) return false;
    g.members = g.members.filter(x => x.id !== memberId);
    saveStore(_store);
    return true;
  }

  function getLeaderboard(groupId) {
    const g = getGroup(groupId);
    if (!g) return [];
    return g.members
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

  function settleTableToGroup(groupId, tableId, seats, meta) {
    const g = getGroup(groupId);
    if (!g) return null;
    // Idempotency guard: never double-count the same tableId
    const existing = g.history.find(h => h.tableId === tableId);
    if (existing) return existing;

    const results = [];
    for (const s of seats) {
      const delta = (s.score || STARTING_CHIPS) - STARTING_CHIPS;
      let mem = g.members.find(m => m.id === s.memberId);
      if (!mem) mem = g.members.find(m => m.name === s.name);
      if (mem) {
        mem.totalScore += delta;
        mem.tablesPlayed += 1;
        mem.roundsWon += (s.wins || 0);
        mem.selfDraws += (s.selfDraws || 0);
      }
      results.push({
        memberId: mem ? mem.id : s.memberId,
        name: s.name,
        delta,
        finalChips: s.score,
        wins: s.wins || 0,
        selfDraws: s.selfDraws || 0,
      });
    }

    const record = {
      id: uid('hist'),
      tableId,
      settledAt: Date.now(),
      earlyStop: !!meta.earlyStop,
      roundLabel: meta.roundLabel || '東一局',
      roundsPlayed: meta.roundsPlayed || 1,
      results,
    };
    g.history.unshift(record);
    if (g.history.length > 50) g.history.length = 50;
    // Remove from savedTables once settled so it cannot be resumed & re-settled
    g.savedTables = g.savedTables.filter(t => t.tableId !== tableId);
    saveStore(_store);
    return record;
  }

  function ensureMemberByName(groupId, name, isAI = false) {
    const g = getGroup(groupId);
    if (!g) return null;
    const clean = (name || '').trim().slice(0, 14);
    if (!clean) return null;
    let m = g.members.find(x => x.name === clean);
    if (m) {
      if (!isAI && m.isAI) { m.isAI = false; saveStore(_store); }
      return m;
    }
    return addMember(groupId, clean, isAI);
  }

  function upsertSyncedGroup(snapshot) {
    if (!snapshot || !snapshot.id) return null;
    const idx = _store.groups.findIndex(g => g.id === snapshot.id);
    const clean = {
      id: snapshot.id,
      name: snapshot.name || '麻雀群組',
      createdAt: snapshot.createdAt || Date.now(),
      defaultConfig: Object.assign({
        minFan: 3, maxFan: 13, useFlowers: true, allowDealerStreak: false, totalWindRounds: 4, showHints: false,
      }, snapshot.defaultConfig || {}),
      members: Array.isArray(snapshot.members) ? snapshot.members.map(m => ({ ...m })) : [],
      savedTables: idx >= 0 ? (_store.groups[idx].savedTables || []) : [],
      history: Array.isArray(snapshot.history) ? snapshot.history.map(h => ({ ...h })) : [],
    };
    if (idx >= 0) _store.groups[idx] = clean;
    else _store.groups.unshift(clean);
    saveStore(_store);
    return clean;
  }

  function resetStoreForTest() {
    _store = { version: 5, groups: [defaultGroup()] };
    saveStore(_store);
  }

  global.HKGroups = {
    STARTING_CHIPS,
    uid,
    getGroups,
    getGroup,
    createGroup,
    deleteGroup,
    addMember,
    ensureMemberByName,
    upsertSyncedGroup,
    toggleMemberAI,
    removeMember,
    getLeaderboard,
    saveTableSnapshot,
    getSavedTable,
    deleteSavedTable,
    settleTableToGroup,
    resetStoreForTest,
  };
})(typeof window !== 'undefined' ? window : globalThis);
