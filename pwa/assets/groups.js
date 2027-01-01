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
      updatedAt: Date.now(),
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

  function isUntouchedDefaultGroup(g) {
    if (!g || g.id !== 'grp_default_hk') return false;
    if (Array.isArray(g.history) && g.history.length > 0) return false;
    if (Array.isArray(g.savedTables) && g.savedTables.length > 0) return false;
    const mems = Array.isArray(g.members) ? g.members.filter(m => m && !m.isAI) : [];
    if (mems.length !== 1) return false;
    const m = mems[0];
    return (Number(m.tablesPlayed) || 0) === 0
      && (Number(m.totalScore) || 0) === 0
      && (Number(m.roundsWon) || 0) === 0
      && (Number(m.selfDraws) || 0) === 0;
  }

  const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

  function pruneDeletedGroups(map) {
    const out = {};
    if (!map || typeof map !== 'object') return out;
    const cutoff = Date.now() - TOMBSTONE_TTL_MS;
    for (const [k, ts] of Object.entries(map)) {
      const n = Number(ts);
      if (k && Number.isFinite(n) && n > cutoff) out[k] = Math.round(n);
    }
    return out;
  }

  function migrateGroup(g) {
    if (!g.syncCode || String(g.syncCode).length < 4) g.syncCode = genSyncCode('E');
    if (!g.ownerClientId) g.ownerClientId = getMyClientId() || 'local_owner';
    if (!Number.isFinite(Number(g.createdAt))) g.createdAt = Date.now();
    if (!Number.isFinite(Number(g.updatedAt))) g.updatedAt = g.createdAt || Date.now();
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

  const _changeListeners = new Set();

  function onStoreChange(fn) {
    if (typeof fn !== 'function') return () => {};
    _changeListeners.add(fn);
    return () => _changeListeners.delete(fn);
  }

  function notifyStoreChange(reason) {
    for (const fn of _changeListeners) {
      try { fn({ reason: reason || 'update', store: _store }); } catch (_) {}
    }
  }

  function loadStore() {
    try {
      if (typeof localStorage === 'undefined') return { version: 8, groups: [defaultGroup()], deletedGroups: {} };
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) {
        const init = { version: 8, groups: [defaultGroup()], deletedGroups: {} };
        saveStore(init, { silent: true });
        return init;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.groups) || parsed.groups.length === 0) {
        const init = { version: 8, groups: [defaultGroup()], deletedGroups: {} };
        saveStore(init, { silent: true });
        return init;
      }
      parsed.groups.forEach(migrateGroup);
      parsed.deletedGroups = pruneDeletedGroups(parsed.deletedGroups);
      if ((parsed.version || 0) < 8) {
        parsed.version = 8;
        saveStore(parsed, { silent: true });
      }
      return parsed;
    } catch (_) {
      return { version: 8, groups: [defaultGroup()], deletedGroups: {} };
    }
  }

  function saveStore(store, opts = {}) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORE_KEY, JSON.stringify(store));
      }
    } catch (_) {}
    if (!opts || !opts.silent) {
      notifyStoreChange(opts && opts.reason ? opts.reason : 'save');
    }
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
    g.updatedAt = Date.now();
    saveStore(_store, { reason: 'setGroupSyncCode' });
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

    const now = Date.now();
    const g = {
      id: opts.id || uid('grp'),
      syncCode,
      ownerClientId: cid,
      ownerName: hostName,
      name: clean,
      createdAt: now,
      updatedAt: now,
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
    if (_store.deletedGroups) {
      delete _store.deletedGroups[g.id];
      if (g.syncCode) delete _store.deletedGroups['code:' + g.syncCode.toUpperCase()];
    }
    saveStore(_store, { reason: 'createGroup' });
    return g;
  }

  function deleteGroup(groupId) {
    const target = getGroup(groupId);
    if (target && !isUntouchedDefaultGroup(target)) {
      if (!_store.deletedGroups || typeof _store.deletedGroups !== 'object') _store.deletedGroups = {};
      const now = Date.now();
      _store.deletedGroups[target.id] = now;
      if (target.syncCode) _store.deletedGroups['code:' + String(target.syncCode).toUpperCase()] = now;
      _store.deletedGroups = pruneDeletedGroups(_store.deletedGroups);
    }
    _store.groups = _store.groups.filter(g => g.id !== groupId);
    if (_store.groups.length === 0) _store.groups.push(defaultGroup());
    saveStore(_store, { reason: 'deleteGroup' });
  }

  function addMember(groupId, name, _unusedIsAI = false, clientId = null) {
    const g = getGroup(groupId);
    if (!g) return null;
    const clean = (name || '').trim().slice(0, 14);
    if (!clean) return null;
    const existing = g.members.find(x => (clientId && x.clientId === clientId) || x.name === clean);
    if (existing) {
      if (clientId && !existing.clientId) {
        existing.clientId = clientId;
        g.updatedAt = Date.now();
        saveStore(_store, { reason: 'addMember' });
      }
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
    g.updatedAt = Date.now();
    saveStore(_store, { reason: 'addMember' });
    return m;
  }

  function removeMember(groupId, memberId) {
    const g = getGroup(groupId);
    if (!g || g.members.length <= 1) return false;
    g.members = g.members.filter(x => x.id !== memberId);
    g.updatedAt = Date.now();
    saveStore(_store, { reason: 'removeMember' });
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
    g.updatedAt = Date.now();
    saveStore(_store, { reason: 'saveTableSnapshot' });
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
    g.updatedAt = Date.now();
    saveStore(_store, { reason: 'deleteSavedTable' });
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

    const now = Date.now();
    const record = {
      id: uid('hist'),
      tableId,
      settledAt: now,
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
    g.updatedAt = now;
    saveStore(_store, { reason: 'settleTableToGroup' });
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
      if (changed) {
        g.updatedAt = Date.now();
        saveStore(_store, { reason: 'ensureMemberByName' });
      }
      return m;
    }
    return addMember(groupId, clean, false, clientId);
  }

  function applyHistoryRecordToGroup(g, record) {
    if (!g || !record || !record.tableId) return false;
    if (g.history.some(h => h && h.tableId === record.tableId)) return false;

    const results = Array.isArray(record.results) ? record.results : [];
    for (const r of results) {
      if (!r || r.isAI) continue; // AI fillers never enter Group Leaderboard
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
    g.savedTables = (g.savedTables || []).filter(t => t && t.tableId !== record.tableId);
    return true;
  }

  // Idempotent merge of a remote settled match history record across group devices (human members only!)
  function mergeRemoteHistory(groupId, record) {
    const g = getGroup(groupId);
    if (!applyHistoryRecordToGroup(g, record)) return false;
    g.updatedAt = Date.now();
    saveStore(_store, { reason: 'mergeRemoteHistory' });
    return true;
  }

  // Join or update a Group from a remote MQTT retained manifest (human members only!)
  function mergeRemoteManifest(syncCode, manifest) {
    const code = String(syncCode || (manifest && manifest.syncCode) || '').toUpperCase().trim();
    if (!code) return null;
    let g = getGroupBySyncCode(code);
    if (!g && manifest && manifest.id) g = getGroup(manifest.id);

    const now = Date.now();
    if (!g) {
      g = {
        id: (manifest && manifest.id) || ('grp_' + code.toLowerCase()),
        syncCode: code,
        ownerClientId: (manifest && manifest.ownerClientId) || '',
        ownerName: (manifest && manifest.ownerName) || '群主',
        name: (manifest && manifest.name) || `麻雀群組 ${code}`,
        createdAt: (manifest && manifest.createdAt) || now,
        updatedAt: (manifest && manifest.updatedAt) || now,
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
      g.updatedAt = Math.max(g.updatedAt || 0, Number(manifest.updatedAt) || now);
    }

    if (_store.deletedGroups) {
      delete _store.deletedGroups[g.id];
      delete _store.deletedGroups['code:' + code];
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
      for (const h of sorted) applyHistoryRecordToGroup(g, h);
    }

    saveStore(_store, { reason: 'mergeRemoteManifest' });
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
      updatedAt: snapshot.updatedAt || Date.now(),
      defaultConfig: Object.assign({
        minFan: 3, maxFan: 13, useFlowers: true, allowDealerStreak: false, totalWindRounds: 4, showHints: false,
      }, snapshot.defaultConfig || {}),
      members: Array.isArray(snapshot.members) ? snapshot.members.filter(m => m && !m.isAI).map(m => ({ ...m, isAI: false })) : [],
      savedTables: idx >= 0 ? (_store.groups[idx].savedTables || []) : [],
      history: Array.isArray(snapshot.history) ? snapshot.history.map(h => ({ ...h })) : [],
    });
    if (idx >= 0) _store.groups[idx] = clean;
    else _store.groups.unshift(clean);
    saveStore(_store, { reason: 'upsertSyncedGroup' });
    return clean;
  }

  function deepClone(obj) {
    try { return JSON.parse(JSON.stringify(obj)); } catch (_) { return obj; }
  }

  function isDeletedByTombstone(g, tombstones) {
    if (!g || !tombstones) return false;
    const gTs = Number(g.updatedAt || g.createdAt || 0);
    const idDel = Number(tombstones[g.id] || 0);
    const codeKey = g.syncCode ? ('code:' + String(g.syncCode).toUpperCase().trim()) : '';
    const codeDel = codeKey ? Number(tombstones[codeKey] || 0) : 0;
    const delTs = Math.max(idDel, codeDel);
    return delTs > 0 && delTs > gTs;
  }

  function exportCloudSnapshot() {
    _store.deletedGroups = pruneDeletedGroups(_store.deletedGroups);
    return deepClone({
      version: _store.version || 8,
      groups: _store.groups,
      deletedGroups: _store.deletedGroups,
    });
  }

  // Lossless cross-device union merge for Google Cloud Backup (silent save to avoid upload loop)
  function mergeCloudSnapshot(cloudGroupsInput, cloudDeletedInput) {
    const cloudGroups = Array.isArray(cloudGroupsInput) ? cloudGroupsInput : [];
    const mergedDeleted = pruneDeletedGroups(_store.deletedGroups);
    const incomingDeleted = pruneDeletedGroups(cloudDeletedInput);
    for (const [k, ts] of Object.entries(incomingDeleted)) {
      if (!mergedDeleted[k] || ts > mergedDeleted[k]) mergedDeleted[k] = ts;
    }

    const beforeSerialized = JSON.stringify({ groups: _store.groups, deletedGroups: _store.deletedGroups || {} });

    // Remove local groups explicitly deleted more recently on another device
    _store.groups = _store.groups.filter(g => !isDeletedByTombstone(g, mergedDeleted));

    // If local only holds an untouched default placeholder and cloud already has real groups, drop placeholder
    const cloudHasRealGroups = cloudGroups.some(cg => cg && !isDeletedByTombstone(cg, mergedDeleted) && !isUntouchedDefaultGroup(cg));
    if (cloudHasRealGroups && _store.groups.length === 1 && isUntouchedDefaultGroup(_store.groups[0])) {
      const cloudHasDefault = cloudGroups.some(cg => cg && cg.id === 'grp_default_hk' && !isDeletedByTombstone(cg, mergedDeleted));
      if (!cloudHasDefault) {
        _store.groups = [];
      }
    }

    for (const rawCg of cloudGroups) {
      if (!rawCg || typeof rawCg !== 'object') continue;
      const cg = migrateGroup(deepClone(rawCg));
      if (isDeletedByTombstone(cg, mergedDeleted)) continue;

      const cgCode = String(cg.syncCode || '').toUpperCase().trim();
      let loc = cgCode
        ? _store.groups.find(g => String(g.syncCode || '').toUpperCase().trim() === cgCode)
        : null;
      if (!loc && cg.id) {
        loc = _store.groups.find(g => g.id === cg.id);
      }

      if (!loc) {
        // Skip adding an untouched default group if local already has real groups
        if (isUntouchedDefaultGroup(cg) && _store.groups.some(g => !isUntouchedDefaultGroup(g))) {
          continue;
        }
        _store.groups.push(cg);
        continue;
      }

      // Matched existing group: perform lossless union merge
      const locUntouched = isUntouchedDefaultGroup(loc);
      const cgUntouched = isUntouchedDefaultGroup(cg);
      if (locUntouched && !cgUntouched) {
        loc.syncCode = cg.syncCode;
        loc.name = cg.name;
        loc.ownerClientId = cg.ownerClientId;
        loc.ownerName = cg.ownerName;
        loc.createdAt = cg.createdAt;
        loc.updatedAt = cg.updatedAt;
        loc.defaultConfig = Object.assign({}, loc.defaultConfig, cg.defaultConfig || {});
        loc.members = cg.members.slice();
        loc.history = cg.history.slice();
        loc.savedTables = cg.savedTables.slice();
        continue;
      }
      if (!locUntouched && cgUntouched) {
        continue;
      }

      if ((cg.updatedAt || 0) > (loc.updatedAt || 0)) {
        if (cg.name) loc.name = cg.name;
        if (cg.ownerClientId) loc.ownerClientId = cg.ownerClientId;
        if (cg.ownerName) loc.ownerName = cg.ownerName;
        if (cg.defaultConfig) loc.defaultConfig = Object.assign({}, loc.defaultConfig, cg.defaultConfig);
        loc.updatedAt = cg.updatedAt;
      }
      if (cg.createdAt && (!loc.createdAt || cg.createdAt < loc.createdAt)) {
        loc.createdAt = cg.createdAt;
      }

      // Determine missing history records from cloud so we never double-count member totals
      const existingTableIds = new Set((loc.history || []).map(h => h && h.tableId).filter(Boolean));
      const missingHistory = (cg.history || [])
        .filter(h => h && h.tableId && !existingTableIds.has(h.tableId))
        .sort((a, b) => (a.settledAt || 0) - (b.settledAt || 0));

      // Union human members (subtracting missingHistory contribution for brand-new members before replay)
      for (const rm of (cg.members || [])) {
        if (!rm || !rm.name || rm.isAI) continue;
        let lm = loc.members.find(m =>
          (rm.clientId && m.clientId === rm.clientId) ||
          (rm.id && m.id === rm.id) ||
          m.name === rm.name
        );
        if (!lm) {
          let subScore = 0, subTables = 0, subWins = 0, subSelf = 0;
          for (const mh of missingHistory) {
            const r = (mh.results || []).find(x =>
              x && !x.isAI && (
                (rm.clientId && x.clientId === rm.clientId) ||
                (rm.id && x.memberId === rm.id) ||
                x.name === rm.name
              )
            );
            if (r) {
              subScore += Number(r.delta) || 0;
              subTables += 1;
              subWins += Number(r.wins) || 0;
              subSelf += Number(r.selfDraws) || 0;
            }
          }
          loc.members.push({
            id: rm.id || uid('mem'),
            clientId: rm.clientId || null,
            name: rm.name,
            isAI: false,
            totalScore: (Number(rm.totalScore) || 0) - subScore,
            tablesPlayed: Math.max(0, (Number(rm.tablesPlayed) || 0) - subTables),
            roundsWon: Math.max(0, (Number(rm.roundsWon) || 0) - subWins),
            selfDraws: Math.max(0, (Number(rm.selfDraws) || 0) - subSelf),
          });
        } else {
          if (rm.clientId && !lm.clientId) lm.clientId = rm.clientId;
          lm.isAI = false;
        }
      }

      // Replay missing settled history records idempotently
      for (const mh of missingHistory) {
        applyHistoryRecordToGroup(loc, mh);
      }

      // Merge savedTables by tableId (keep newest savedAt, discard already-settled tables)
      const finalSettledIds = new Set((loc.history || []).map(h => h && h.tableId).filter(Boolean));
      const savedMap = new Map();
      for (const st of (loc.savedTables || [])) {
        if (st && st.tableId && !finalSettledIds.has(st.tableId)) savedMap.set(st.tableId, st);
      }
      for (const st of (cg.savedTables || [])) {
        if (!st || !st.tableId || finalSettledIds.has(st.tableId)) continue;
        const prev = savedMap.get(st.tableId);
        if (!prev || (Number(st.savedAt) || 0) > (Number(prev.savedAt) || 0)) {
          savedMap.set(st.tableId, st);
        }
      }
      loc.savedTables = Array.from(savedMap.values())
        .sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0));
    }

    if (_store.groups.length === 0) {
      _store.groups.push(defaultGroup());
    } else {
      // Keep most recently updated groups first
      _store.groups.sort((a, b) => (Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0)));
    }
    _store.deletedGroups = mergedDeleted;
    _store.version = 8;

    const afterSerialized = JSON.stringify({ groups: _store.groups, deletedGroups: _store.deletedGroups || {} });
    const changed = beforeSerialized !== afterSerialized;
    saveStore(_store, { silent: true, reason: 'mergeCloudSnapshot' });
    return { changed, groups: _store.groups, deletedGroups: _store.deletedGroups };
  }

  function resetStoreForTest() {
    _store = { version: 8, groups: [defaultGroup()], deletedGroups: {} };
    saveStore(_store, { silent: true });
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
    onStoreChange,
    exportCloudSnapshot,
    mergeCloudSnapshot,
    isUntouchedDefaultGroup,
    resetStoreForTest,
  };
})(typeof window !== 'undefined' ? window : globalThis);
