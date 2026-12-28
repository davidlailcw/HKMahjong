// Mahjong Groups, Members, Cumulative Leaderboard, Exact Table Save/Resume & Multi-Device Sync Store (v10)
// 100% localStorage offline persistent store — zero external requests.
(function (global) {
  'use strict';

  const STORE_KEY = 'hkmahjong.groups.v5';
  const STARTING_CHIPS = 2500;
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

  function defaultGroup() {
    const cid = getMyClientId();
    return {
      id: 'grp_default_hk',
      syncCode: genSyncCode('E'),
      ownerClientId: cid || 'local_owner',
      ownerName: '玩家',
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
        { id: 'mem_host', clientId: cid || null, name: '玩家', isAI: false, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 },
        { id: 'mem_andrea', clientId: null, name: 'Andrea', isAI: true, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 },
        { id: 'mem_maria', clientId: null, name: 'Maria', isAI: true, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 },
        { id: 'mem_jackson', clientId: null, name: 'Jackson', isAI: true, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 },
      ],
      savedTables: [],
      history: [],
    };
  }

  function migrateGroup(g) {
    if (!g.syncCode || String(g.syncCode).length < 4) g.syncCode = genSyncCode('E');
    if (!g.ownerClientId) g.ownerClientId = getMyClientId() || 'local_owner';
    if (!g.ownerName) {
      const firstHuman = Array.isArray(g.members) ? g.members.find(m => !m.isAI) : null;
      g.ownerName = firstHuman ? firstHuman.name : '群主';
    }
    if (!Array.isArray(g.members)) g.members = [];
    if (!Array.isArray(g.savedTables)) g.savedTables = [];
    if (!Array.isArray(g.history)) g.history = [];
    return g;
  }

  function loadStore() {
    try {
      if (typeof localStorage === 'undefined') return { version: 6, groups: [defaultGroup()] };
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) {
        const init = { version: 6, groups: [defaultGroup()] };
        saveStore(init);
        return init;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.groups) || parsed.groups.length === 0) {
        const init = { version: 6, groups: [defaultGroup()] };
        saveStore(init);
        return init;
      }
      parsed.groups.forEach(migrateGroup);
      return parsed;
    } catch (_) {
      return { version: 6, groups: [defaultGroup()] };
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
    const hostName = (opts.hostName || '玩家').trim() || '玩家';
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
    const defaults = ['Andrea', 'Maria', 'Jackson'];
    let di = 0;
    while (members.length < 4 && di < defaults.length) {
      const nm = defaults[di++];
      if (!members.some(m => m.name === nm)) {
        members.push({ id: uid('mem'), clientId: null, name: nm, isAI: true, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 });
      }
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

  function addMember(groupId, name, isAI = false, clientId = null) {
    const g = getGroup(groupId);
    if (!g) return null;
    const clean = (name || '').trim();
    if (!clean) return null;
    const m = {
      id: uid('mem'),
      clientId: clientId || null,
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
      let mem = g.members.find(m => (s.clientId && m.clientId === s.clientId) || m.id === s.memberId || m.name === s.name);
      if (!mem && s.name) {
        mem = addMember(groupId, s.name, !!s.isAI, s.clientId || null);
      }
      if (mem) {
        mem.totalScore += delta;
        mem.tablesPlayed += 1;
        mem.roundsWon += (s.wins || 0);
        mem.selfDraws += (s.selfDraws || 0);
      }
      results.push({
        memberId: mem ? mem.id : s.memberId,
        clientId: s.clientId || (mem ? mem.clientId : null),
        name: s.name,
        isAI: !!s.isAI,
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
    g.savedTables = g.savedTables.filter(t => t.tableId !== tableId);
    saveStore(_store);
    return record;
  }

  function ensureMemberByName(groupId, name, isAI = false, clientId = null) {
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
      if (!isAI && m.isAI) { m.isAI = false; changed = true; }
      if (changed) saveStore(_store);
      return m;
    }
    return addMember(groupId, clean, isAI, clientId);
  }

  // Idempotent merge of a remote settled match history record across group devices
  function mergeRemoteHistory(groupId, record) {
    const g = getGroup(groupId);
    if (!g || !record || !record.tableId) return false;
    if (g.history.some(h => h.tableId === record.tableId)) return false;

    const results = Array.isArray(record.results) ? record.results : [];
    for (const r of results) {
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
          isAI: !!r.isAI,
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

  // Join or update a Group from a remote MQTT retained manifest (works even if Group Owner is offline!)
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
        if (!rm || !rm.name) continue;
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
            isAI: !!rm.isAI,
            totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0,
          });
        } else {
          if (rm.clientId && !loc.clientId) loc.clientId = rm.clientId;
          if (!rm.isAI && loc.isAI) loc.isAI = false;
        }
      }
    }

    // Merge history idempotently so scores match across all devices without double counting
    if (manifest && Array.isArray(manifest.history)) {
      const sorted = manifest.history.slice().sort((a, b) => (a.settledAt || 0) - (b.settledAt || 0));
      for (const h of sorted) mergeRemoteHistory(g.id, h);
    }

    // Ensure at least 3 AI fallback entries exist if brand new empty group
    const defaults = ['Andrea', 'Maria', 'Jackson'];
    for (const nm of defaults) {
      if (g.members.length >= 4) break;
      if (!g.members.some(m => m.name === nm)) {
        g.members.push({ id: uid('mem'), clientId: null, name: nm, isAI: true, totalScore: 0, tablesPlayed: 0, roundsWon: 0, selfDraws: 0 });
      }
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
      members: Array.isArray(snapshot.members) ? snapshot.members.map(m => ({ ...m })) : [],
      savedTables: idx >= 0 ? (_store.groups[idx].savedTables || []) : [],
      history: Array.isArray(snapshot.history) ? snapshot.history.map(h => ({ ...h })) : [],
    });
    if (idx >= 0) _store.groups[idx] = clean;
    else _store.groups.unshift(clean);
    saveStore(_store);
    return clean;
  }

  function resetStoreForTest() {
    _store = { version: 6, groups: [defaultGroup()] };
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
