// HKMahjong Cloud Auth & Sync Module (Zero-Build ESM, Offline-First)
// Integrates Firebase Auth (Google Provider) + Cloud Firestore (`users/{uid}`)
// via lazy ESM CDN imports so offline guest mode never blocks or throws.

// ==================== 1. FIREBASE CONFIGURATION ====================
// Replace these placeholders with your Firebase Console Web App config.
// (Can also be overridden via `window.HK_FIREBASE_CONFIG` before module load.)
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCDxOqVZqprXHjVLD2xDGDGaIVMm_WzBrU',
  authDomain: 'crucial-wharf-vtpdm.firebaseapp.com',
  projectId: 'crucial-wharf-vtpdm',
  storageBucket: 'crucial-wharf-vtpdm.firebasestorage.app',
  messagingSenderId: '1038406666933',
  appId: '1:1038406666933:web:438f75e4b2fd2659274cfc',
  firestoreDatabaseId: 'hkmahjong-db',
};

const FIREBASE_SDK_VERSION = '11.6.0';
const FIREBASE_CDN_BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;

// ==================== 2. STORAGE KEYS & CONSTANTS ====================
const KEYS = {
  PLAYER_NAME: 'hkmahjong.playerName.v1',
  PLAYER_AVATAR: 'hkmahjong.playerAvatar.v1',
  PLAYER_BEST_FAN: 'hkmahjong.playerBestFan.v1',
  TURN_TIME: 'hkmahjong.turnTimeSec',
  POPUP_SPEED: 'hkmahjong.popupSpeed',
  SHOW_WALLS_3D: 'hkmahjong.showWalls3D',
  SYNC_META: 'hkmahjong.syncMeta.v1',
  REDIRECT_PENDING: 'hkmahjong.authRedirectPending.v1',
};

const VALID_POPUP_SPEEDS = new Set(['short', 'medium', 'long']);
const VALID_TURN_TIMES = new Set([0, 10, 30, 60]);
const SYNC_DEBOUNCE_MS = 1800;
const MAX_AVATAR_DATA_URL_BYTES = 120 * 1024;
const MAX_FIRESTORE_DOC_BYTES = 850 * 1024;
const MAX_LINKED_CLIENT_IDS = 20;

// ==================== 3. CONFIG & ENVIRONMENT HELPERS ====================
export function getActiveFirebaseConfig() {
  const override = (typeof window !== 'undefined' && window.HK_FIREBASE_CONFIG && typeof window.HK_FIREBASE_CONFIG === 'object')
    ? window.HK_FIREBASE_CONFIG
    : null;
  return Object.assign({}, FIREBASE_CONFIG, override || {});
}

export function isFirebaseConfigured(cfg = getActiveFirebaseConfig()) {
  if (!cfg || typeof cfg !== 'object') return false;
  const required = ['apiKey', 'authDomain', 'projectId', 'appId'];
  return required.every((k) => {
    const v = String(cfg[k] || '').trim();
    if (!v || v.length < 4) return false;
    if (/^(YOUR_|REPLACE_|<|TODO)/i.test(v)) return false;
    return true;
  });
}

export function detectInAppBrowser(userAgent) {
  const ua = String(userAgent != null ? userAgent : (typeof navigator !== 'undefined' ? navigator.userAgent : '') || '');
  if (/WhatsApp/i.test(ua)) return { isInApp: true, appName: 'WhatsApp' };
  if (/\bLine\//i.test(ua)) return { isInApp: true, appName: 'LINE' };
  if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(ua)) return { isInApp: true, appName: 'Facebook' };
  if (/Instagram/i.test(ua)) return { isInApp: true, appName: 'Instagram' };
  if (/MicroMessenger/i.test(ua)) return { isInApp: true, appName: 'WeChat' };
  if (/Barcelona/i.test(ua)) return { isInApp: true, appName: 'Threads' };
  if (/;\s*wv\)/i.test(ua)) return { isInApp: true, appName: '內建瀏覽器' };

  const isStandalone = isStandaloneDisplayMode();
  const isIosUa = /(iPhone|iPad|iPod)/i.test(ua);
  if (isIosUa && !isStandalone && /AppleWebKit/i.test(ua) && !/Safari\//i.test(ua) && !/CriOS\//i.test(ua) && !/FxiOS\//i.test(ua)) {
    return { isInApp: true, appName: '內建瀏覽器' };
  }
  return { isInApp: false, appName: '' };
}

export function isStandaloneDisplayMode() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.navigator && window.navigator.standalone === true) return true;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) return true;
  } catch (_) {}
  return false;
}

export function isIosDevice(userAgent) {
  const ua = String(userAgent != null ? userAgent : (typeof navigator !== 'undefined' ? navigator.userAgent : '') || '');
  if (/(iPhone|iPad|iPod)/i.test(ua)) return true;
  try {
    if (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) {
      return true;
    }
  } catch (_) {}
  return false;
}

export function isIosStandalonePwa() {
  return isStandaloneDisplayMode() && isIosDevice();
}

function isOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

function notifyToast(msg) {
  try {
    if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
      window.showToast(msg);
    }
  } catch (_) {}
}

// ==================== 4. SYNC METADATA & LOCAL READ/WRITE ====================
function defaultSyncMeta() {
  return {
    profileUpdatedAt: 0,
    bestFanUpdatedAt: 0,
    prefsUpdatedAt: 0,
    groupsUpdatedAt: 0,
    lastSyncAt: 0,
    dirty: false,
    cachedAccount: null,
    linkedClientIds: [],
  };
}

function loadSyncMeta() {
  try {
    const raw = localStorage.getItem(KEYS.SYNC_META);
    if (!raw) return defaultSyncMeta();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaultSyncMeta();
    return Object.assign(defaultSyncMeta(), parsed, {
      linkedClientIds: Array.isArray(parsed.linkedClientIds)
        ? parsed.linkedClientIds.filter(Boolean).slice(0, MAX_LINKED_CLIENT_IDS)
        : [],
    });
  } catch (_) {
    return defaultSyncMeta();
  }
}

function saveSyncMeta(meta) {
  try {
    localStorage.setItem(KEYS.SYNC_META, JSON.stringify(meta));
  } catch (_) {}
}

function getLocalClientId() {
  try {
    if (typeof window !== 'undefined' && window.HKNet && typeof window.HKNet.getClientId === 'function') {
      return String(window.HKNet.getClientId() || '').trim();
    }
  } catch (_) {}
  return '';
}

function getUtf8ByteLength(str) {
  const s = String(str || '');
  try {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
  } catch (_) {}
  return s.length * 2;
}

function readLocalBestFan() {
  try {
    const raw = localStorage.getItem(KEYS.PLAYER_BEST_FAN);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (p && Number.isFinite(Number(p.fan)) && Number(p.fan) > 0) {
      return { fan: Math.round(Number(p.fan)), isLimit: !!p.isLimit };
    }
  } catch (_) {}
  return null;
}

function readLocalPrefs() {
  let turnTimeSec = 30;
  let popupSpeed = 'medium';
  let showWalls3D = true;
  try {
    const rawTt = localStorage.getItem(KEYS.TURN_TIME);
    if (rawTt != null && rawTt !== '') {
      const n = Number(rawTt);
      if (VALID_TURN_TIMES.has(n)) turnTimeSec = n;
    }
    const rawPs = localStorage.getItem(KEYS.POPUP_SPEED);
    if (rawPs && VALID_POPUP_SPEEDS.has(rawPs)) popupSpeed = rawPs;
    const rawWalls = localStorage.getItem(KEYS.SHOW_WALLS_3D);
    if (rawWalls != null) showWalls3D = rawWalls !== '0';
  } catch (_) {}
  return { turnTimeSec, popupSpeed, showWalls3D };
}

function readLocalSnapshot(meta = loadSyncMeta()) {
  let playerName = '';
  let playerAvatar = '';
  try {
    playerName = String(localStorage.getItem(KEYS.PLAYER_NAME) || '').trim().slice(0, 12);
    playerAvatar = String(localStorage.getItem(KEYS.PLAYER_AVATAR) || '').trim();
  } catch (_) {}

  const bestFan = readLocalBestFan();
  const prefs = readLocalPrefs();
  const groupSnap = (typeof window !== 'undefined' && window.HKGroups && typeof window.HKGroups.exportCloudSnapshot === 'function')
    ? window.HKGroups.exportCloudSnapshot()
    : { groups: [], deletedGroups: {} };

  const cid = getLocalClientId();
  const linkedSet = new Set(Array.isArray(meta.linkedClientIds) ? meta.linkedClientIds.filter(Boolean) : []);
  if (cid) linkedSet.add(cid);

  // Infer baseline timestamps for pre-existing guest data created before syncMeta existed
  const hasExistingProfile = !!(playerName || playerAvatar);
  const profileUpdatedAt = meta.profileUpdatedAt || (hasExistingProfile ? 1 : 0);
  const bestFanUpdatedAt = meta.bestFanUpdatedAt || (bestFan ? 1 : 0);
  let hasSavedPrefs = false;
  try {
    hasSavedPrefs = localStorage.getItem(KEYS.TURN_TIME) != null
      || localStorage.getItem(KEYS.POPUP_SPEED) != null
      || localStorage.getItem(KEYS.SHOW_WALLS_3D) != null;
  } catch (_) {}
  const prefsUpdatedAt = meta.prefsUpdatedAt || (hasSavedPrefs ? 1 : 0);

  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    profile: {
      playerName,
      playerAvatar,
      updatedAt: profileUpdatedAt,
    },
    bestFan: bestFan
      ? { fan: bestFan.fan, isLimit: !!bestFan.isLimit, updatedAt: bestFanUpdatedAt }
      : { fan: 0, isLimit: false, updatedAt: 0 },
    prefs: {
      turnTimeSec: prefs.turnTimeSec,
      popupSpeed: prefs.popupSpeed,
      showWalls3D: prefs.showWalls3D,
      updatedAt: prefsUpdatedAt,
    },
    linkedClientIds: Array.from(linkedSet).slice(-MAX_LINKED_CLIENT_IDS),
    groups: Array.isArray(groupSnap.groups) ? groupSnap.groups : [],
    deletedGroups: (groupSnap.deletedGroups && typeof groupSnap.deletedGroups === 'object') ? groupSnap.deletedGroups : {},
  };
}

// ==================== 5. PURE LOSSLESS MERGE LOGIC ====================
export function pickHigherBestFan(localBf, cloudBf) {
  const lFan = (localBf && Number.isFinite(Number(localBf.fan)) && Number(localBf.fan) > 0) ? Math.round(Number(localBf.fan)) : 0;
  const cFan = (cloudBf && Number.isFinite(Number(cloudBf.fan)) && Number(cloudBf.fan) > 0) ? Math.round(Number(cloudBf.fan)) : 0;
  const lLimit = !!(localBf && localBf.isLimit);
  const cLimit = !!(cloudBf && cloudBf.isLimit);
  if (lFan === 0 && cFan === 0) return { fan: 0, isLimit: false, updatedAt: 0 };
  if (cFan > lFan) return { fan: cFan, isLimit: cLimit, updatedAt: Math.max(Number(cloudBf.updatedAt) || 0, Number(localBf && localBf.updatedAt) || 0) };
  if (lFan > cFan) return { fan: lFan, isLimit: lLimit, updatedAt: Math.max(Number(localBf.updatedAt) || 0, Number(cloudBf && cloudBf.updatedAt) || 0) };
  return {
    fan: lFan,
    isLimit: lLimit || cLimit,
    updatedAt: Math.max(Number(localBf && localBf.updatedAt) || 0, Number(cloudBf && cloudBf.updatedAt) || 0),
  };
}

export function mergeProfileSection(localProf, cloudProf) {
  const l = localProf || { playerName: '', playerAvatar: '', updatedAt: 0 };
  const c = cloudProf || { playerName: '', playerAvatar: '', updatedAt: 0 };
  const lTs = Number(l.updatedAt) || 0;
  const cTs = Number(c.updatedAt) || 0;
  const cloudWins = cTs > lTs || (lTs <= 1 && cTs > 1);
  const primary = cloudWins ? c : l;
  const fallback = cloudWins ? l : c;

  const playerName = String(primary.playerName || '').trim().slice(0, 12)
    || String(fallback.playerName || '').trim().slice(0, 12);
  const playerAvatar = String(primary.playerAvatar || '').trim()
    || String(fallback.playerAvatar || '').trim();

  return {
    playerName,
    playerAvatar,
    updatedAt: Math.max(lTs, cTs),
  };
}

export function mergePrefsSection(localPrefs, cloudPrefs) {
  const l = localPrefs || { turnTimeSec: 30, popupSpeed: 'medium', showWalls3D: true, updatedAt: 0 };
  const c = cloudPrefs || { turnTimeSec: 30, popupSpeed: 'medium', showWalls3D: true, updatedAt: 0 };
  const lTs = Number(l.updatedAt) || 0;
  const cTs = Number(c.updatedAt) || 0;
  const cloudWins = cTs > lTs || (lTs <= 1 && cTs > 1);
  const src = cloudWins ? c : l;
  const turnTimeSec = VALID_TURN_TIMES.has(Number(src.turnTimeSec)) ? Number(src.turnTimeSec) : 30;
  const popupSpeed = VALID_POPUP_SPEEDS.has(src.popupSpeed) ? src.popupSpeed : 'medium';
  const showWalls3D = src.showWalls3D !== undefined ? !!src.showWalls3D : true;
  return {
    turnTimeSec,
    popupSpeed,
    showWalls3D,
    updatedAt: Math.max(lTs, cTs),
  };
}

export function enforceFirestorePayloadLimit(doc) {
  const copy = JSON.parse(JSON.stringify(doc));
  // Align field types & collection bounds with firestore.rules
  copy.schemaVersion = 1;
  copy.updatedAt = Math.max(0, Number(copy.updatedAt) || Date.now());
  if (copy.profile) {
    copy.profile.playerName = String(copy.profile.playerName || '').trim().slice(0, 32);
    copy.profile.playerAvatar = String(copy.profile.playerAvatar || '').trim();
    copy.profile.updatedAt = Math.max(0, Number(copy.profile.updatedAt) || 0);
    // Guard custom avatar Data URL size
    if (copy.profile.playerAvatar.startsWith('data:') && getUtf8ByteLength(copy.profile.playerAvatar) > MAX_AVATAR_DATA_URL_BYTES) {
      copy.profile.playerAvatar = '';
    }
  }
  if (copy.bestFan) {
    copy.bestFan.fan = Math.max(0, Math.min(100, Math.round(Number(copy.bestFan.fan) || 0)));
    copy.bestFan.isLimit = !!copy.bestFan.isLimit;
    copy.bestFan.updatedAt = Math.max(0, Number(copy.bestFan.updatedAt) || 0);
  }
  if (copy.prefs) {
    const tt = Math.round(Number(copy.prefs.turnTimeSec));
    copy.prefs.turnTimeSec = VALID_TURN_TIMES.has(tt) ? tt : 30;
    copy.prefs.popupSpeed = VALID_POPUP_SPEEDS.has(copy.prefs.popupSpeed) ? copy.prefs.popupSpeed : 'medium';
    copy.prefs.showWalls3D = !!copy.prefs.showWalls3D;
    copy.prefs.updatedAt = Math.max(0, Number(copy.prefs.updatedAt) || 0);
  }
  copy.linkedClientIds = Array.from(new Set(
    (Array.isArray(copy.linkedClientIds) ? copy.linkedClientIds : []).map(x => String(x || '').trim()).filter(Boolean)
  )).slice(-MAX_LINKED_CLIENT_IDS);

  if (!Array.isArray(copy.groups)) copy.groups = [];
  if (copy.groups.length > 100) copy.groups = copy.groups.slice(0, 100);

  if (!copy.deletedGroups || typeof copy.deletedGroups !== 'object' || Array.isArray(copy.deletedGroups)) {
    copy.deletedGroups = {};
  } else {
    const entries = Object.entries(copy.deletedGroups);
    if (entries.length > 200) {
      entries.sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0));
      copy.deletedGroups = Object.fromEntries(entries.slice(0, 200));
    }
  }

  if (getUtf8ByteLength(JSON.stringify(copy)) <= MAX_FIRESTORE_DOC_BYTES) return copy;

  // Progressively trim oldest savedTables snapshots while preserving all group members & match history
  if (Array.isArray(copy.groups)) {
    while (getUtf8ByteLength(JSON.stringify(copy)) > MAX_FIRESTORE_DOC_BYTES) {
      let oldestGrp = null;
      let oldestIdx = -1;
      let oldestTs = Infinity;
      for (const g of copy.groups) {
        if (!g || !Array.isArray(g.savedTables) || g.savedTables.length === 0) continue;
        for (let i = 0; i < g.savedTables.length; i++) {
          const ts = Number(g.savedTables[i] && g.savedTables[i].savedAt) || 0;
          if (ts < oldestTs) {
            oldestTs = ts;
            oldestGrp = g;
            oldestIdx = i;
          }
        }
      }
      if (!oldestGrp || oldestIdx < 0) break;
      oldestGrp.savedTables.splice(oldestIdx, 1);
    }
  }
  return copy;
}

function applyMergedToLocal(merged, meta) {
  try {
    if (merged.profile.playerName) {
      localStorage.setItem(KEYS.PLAYER_NAME, merged.profile.playerName);
    }
    if (merged.profile.playerAvatar) {
      localStorage.setItem(KEYS.PLAYER_AVATAR, merged.profile.playerAvatar);
    }
    if (merged.bestFan && merged.bestFan.fan > 0) {
      localStorage.setItem(KEYS.PLAYER_BEST_FAN, JSON.stringify({
        fan: merged.bestFan.fan,
        isLimit: !!merged.bestFan.isLimit,
      }));
    }
    localStorage.setItem(KEYS.TURN_TIME, String(merged.prefs.turnTimeSec));
    localStorage.setItem(KEYS.POPUP_SPEED, String(merged.prefs.popupSpeed));
    localStorage.setItem(KEYS.SHOW_WALLS_3D, merged.prefs.showWalls3D ? '1' : '0');
  } catch (_) {}

  meta.profileUpdatedAt = merged.profile.updatedAt || meta.profileUpdatedAt;
  meta.bestFanUpdatedAt = (merged.bestFan && merged.bestFan.updatedAt) || meta.bestFanUpdatedAt;
  meta.prefsUpdatedAt = merged.prefs.updatedAt || meta.prefsUpdatedAt;
  meta.linkedClientIds = Array.isArray(merged.linkedClientIds)
    ? merged.linkedClientIds.slice(-MAX_LINKED_CLIENT_IDS)
    : [];
  saveSyncMeta(meta);

  // Refresh host app in-memory preferences & all UI views
  try {
    if (typeof window !== 'undefined' && window.HKProfileSyncBridge && typeof window.HKProfileSyncBridge.applySyncedState === 'function') {
      window.HKProfileSyncBridge.applySyncedState({
        prefs: merged.prefs,
        profile: merged.profile,
        bestFan: merged.bestFan,
      });
    }
  } catch (_) {}
}

// ==================== 6. FIREBASE RUNTIME & STATE ====================
let fb = null; // { app, auth, db, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged, doc, getDoc, setDoc }
let fbInitPromise = null;
let currentUser = null;
let syncInFlight = null;
let debounceTimer = null;
let syncMeta = loadSyncMeta();

const uiState = {
  mode: 'guest', // 'guest' | 'loading' | 'bound'
  loadingText: '正在連接 Google 帳號…',
  syncing: false,
  errorText: '',
  webviewAppName: '',
  accountLabel: '',
  lastSyncAt: syncMeta.lastSyncAt || 0,
  offlinePending: false,
};

if (syncMeta.cachedAccount && syncMeta.cachedAccount.uid) {
  uiState.mode = 'bound';
  uiState.accountLabel = syncMeta.cachedAccount.email || syncMeta.cachedAccount.displayName || 'Google 帳號';
  uiState.lastSyncAt = syncMeta.lastSyncAt || 0;
  uiState.offlinePending = !isOnline() || !!syncMeta.dirty;
}

async function ensureFirebaseReady() {
  if (fb) return fb;
  const cfg = getActiveFirebaseConfig();
  if (!isFirebaseConfigured(cfg)) {
    const err = new Error('FIREBASE_NOT_CONFIGURED');
    err.code = 'hk/not-configured';
    throw err;
  }
  if (!isOnline()) {
    const err = new Error('OFFLINE');
    err.code = 'hk/offline';
    throw err;
  }
  if (fbInitPromise) return fbInitPromise;

  fbInitPromise = (async () => {
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${FIREBASE_CDN_BASE}/firebase-app.js`),
      import(`${FIREBASE_CDN_BASE}/firebase-auth.js`),
      import(`${FIREBASE_CDN_BASE}/firebase-firestore.js`),
    ]);
    const existingApps = typeof appMod.getApps === 'function' ? appMod.getApps() : [];
    const app = existingApps.length > 0 ? appMod.getApp() : appMod.initializeApp(cfg);
    const auth = authMod.getAuth(app);
    const db = cfg.firestoreDatabaseId
      ? fsMod.getFirestore(app, cfg.firestoreDatabaseId)
      : fsMod.getFirestore(app);
    fb = {
      app,
      auth,
      db,
      GoogleAuthProvider: authMod.GoogleAuthProvider,
      signInWithPopup: authMod.signInWithPopup,
      signInWithRedirect: authMod.signInWithRedirect,
      getRedirectResult: authMod.getRedirectResult,
      signOut: authMod.signOut,
      onAuthStateChanged: authMod.onAuthStateChanged,
      doc: fsMod.doc,
      getDoc: fsMod.getDoc,
      setDoc: fsMod.setDoc,
    };
    return fb;
  })();

  try {
    return await fbInitPromise;
  } catch (err) {
    fbInitPromise = null;
    throw err;
  }
}

function logFirestorePermissionError(error, operationType, path) {
  const code = String((error && error.code) || '');
  const msg = error instanceof Error ? error.message : String(error);
  if (code !== 'permission-denied' && !/Missing or insufficient permissions/i.test(msg)) return;
  const u = (fb && fb.auth && fb.auth.currentUser) || currentUser;
  const errInfo = {
    error: msg,
    operationType,
    path,
    authInfo: {
      userId: u ? u.uid : null,
      email: u ? u.email : null,
      emailVerified: u ? u.emailVerified : null,
      isAnonymous: u ? u.isAnonymous : null,
      tenantId: u ? u.tenantId : null,
      providerInfo: u && Array.isArray(u.providerData)
        ? u.providerData.map(p => ({ providerId: p.providerId, email: p.email }))
        : [],
    },
  };
  try { console.error('Firestore Error: ', JSON.stringify(errInfo)); } catch (_) {}
}

// ==================== 7. CLOUD SYNC ENGINE ====================
async function performCloudSync({ silent = false, showLoading = false } = {}) {
  if (!currentUser) return false;
  if (!isOnline()) {
    syncMeta.dirty = true;
    saveSyncMeta(syncMeta);
    uiState.offlinePending = true;
    renderSyncCardUI();
    if (!silent) notifyToast('目前離線，恢復連線後將自動同步至雲端');
    return false;
  }
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    uiState.syncing = true;
    if (showLoading) {
      uiState.mode = 'loading';
      uiState.loadingText = '正在同步雲端資料…';
    }
    renderSyncCardUI();

    const docPath = `users/${currentUser.uid}`;
    let activeOp = 'get';
    try {
      const sdk = await ensureFirebaseReady();
      const userRef = sdk.doc(sdk.db, 'users', currentUser.uid);
      const snap = await sdk.getDoc(userRef);
      const localSnap = readLocalSnapshot(syncMeta);

      let finalDoc;
      let shouldUpload = true;

      if (!snap.exists()) {
        // First-time cloud backup: upload local guest data as-is
        finalDoc = Object.assign({ uid: currentUser.uid }, localSnap);
        shouldUpload = true;
      } else {
        const cloudData = snap.data() || {};
        // 1. Lossless union merge for groups (via HKGroups to keep in-memory _store synced)
        let mergedGroupsResult = { changed: false, groups: localSnap.groups, deletedGroups: localSnap.deletedGroups };
        if (typeof window !== 'undefined' && window.HKGroups && typeof window.HKGroups.mergeCloudSnapshot === 'function') {
          mergedGroupsResult = window.HKGroups.mergeCloudSnapshot(cloudData.groups || [], cloudData.deletedGroups || {});
        }

        // 2. Merge profile, bestFan, prefs, linkedClientIds
        const mergedProfile = mergeProfileSection(localSnap.profile, cloudData.profile);
        const mergedBestFan = pickHigherBestFan(localSnap.bestFan, cloudData.bestFan);
        const mergedPrefs = mergePrefsSection(localSnap.prefs, cloudData.prefs);
        const linkedSet = new Set([
          ...(Array.isArray(cloudData.linkedClientIds) ? cloudData.linkedClientIds : []),
          ...(Array.isArray(localSnap.linkedClientIds) ? localSnap.linkedClientIds : []),
        ].filter(Boolean));

        finalDoc = {
          uid: currentUser.uid,
          schemaVersion: 1,
          updatedAt: Date.now(),
          profile: mergedProfile,
          bestFan: mergedBestFan,
          prefs: mergedPrefs,
          linkedClientIds: Array.from(linkedSet).slice(-MAX_LINKED_CLIENT_IDS),
          groups: mergedGroupsResult.groups,
          deletedGroups: mergedGroupsResult.deletedGroups,
        };

        // Write merged state back to localStorage and refresh all UI views
        applyMergedToLocal(finalDoc, syncMeta);

        // Compare semantic payload to avoid redundant Firestore writes when already identical
        const comparable = (d) => JSON.stringify({
          uid: d.uid,
          profile: d.profile,
          bestFan: d.bestFan,
          prefs: d.prefs,
          linkedClientIds: d.linkedClientIds,
          groups: d.groups,
          deletedGroups: d.deletedGroups,
        });
        shouldUpload = !!syncMeta.dirty || comparable(finalDoc) !== comparable({
          uid: cloudData.uid,
          profile: cloudData.profile,
          bestFan: cloudData.bestFan,
          prefs: cloudData.prefs,
          linkedClientIds: cloudData.linkedClientIds,
          groups: cloudData.groups,
          deletedGroups: cloudData.deletedGroups,
        });
      }

      if (shouldUpload) {
        activeOp = 'write';
        const safePayload = enforceFirestorePayloadLimit(finalDoc);
        await sdk.setDoc(userRef, safePayload, { merge: false });
      }

      const now = Date.now();
      syncMeta.lastSyncAt = now;
      syncMeta.dirty = false;
      syncMeta.cachedAccount = {
        uid: currentUser.uid,
        email: currentUser.email || '',
        displayName: currentUser.displayName || '',
      };
      saveSyncMeta(syncMeta);

      uiState.mode = 'bound';
      uiState.syncing = false;
      uiState.offlinePending = false;
      uiState.errorText = '';
      uiState.lastSyncAt = now;
      uiState.accountLabel = currentUser.email || currentUser.displayName || 'Google 帳號';
      renderSyncCardUI();

      if (!silent) notifyToast('雲端資料已同步完成');
      return true;
    } catch (err) {
      logFirestorePermissionError(err, activeOp, docPath);
      syncMeta.dirty = true;
      saveSyncMeta(syncMeta);
      uiState.mode = currentUser ? 'bound' : 'guest';
      uiState.syncing = false;
      uiState.offlinePending = true;
      renderSyncCardUI();
      if (!silent) {
        const msg = formatSyncError(err);
        notifyToast(msg);
      }
      return false;
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

function scheduleSync(section = 'all') {
  const now = Date.now();
  if (section === 'profile' || section === 'all') syncMeta.profileUpdatedAt = now;
  if (section === 'bestFan' || section === 'all') syncMeta.bestFanUpdatedAt = now;
  if (section === 'prefs' || section === 'all') syncMeta.prefsUpdatedAt = now;
  if (section === 'groups' || section === 'all') syncMeta.groupsUpdatedAt = now;
  syncMeta.dirty = true;
  saveSyncMeta(syncMeta);

  if (!currentUser && !(syncMeta.cachedAccount && syncMeta.cachedAccount.uid)) return;
  if (!isOnline()) {
    uiState.offlinePending = true;
    renderSyncCardUI();
    return;
  }
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    if (currentUser) {
      performCloudSync({ silent: true, showLoading: false });
    }
  }, SYNC_DEBOUNCE_MS);
}

// ==================== 8. GOOGLE BIND / SIGN-OUT FLOWS ====================
function formatSyncError(err) {
  const code = String((err && err.code) || '');
  if (code === 'hk/not-configured') return '尚未設定 Firebase 專案金鑰，目前資料僅存於本機';
  if (code === 'hk/offline' || code === 'unavailable' || code === 'auth/network-request-failed') {
    return '網路連線不穩，恢復連線後將自動補同步';
  }
  if (code === 'permission-denied') return '雲端權限驗證失敗，請重新登入 Google 帳號';
  if (code === 'auth/unauthorized-domain') return '此網域尚未加入 Firebase Authorized Domains';
  if (code === 'auth/popup-blocked') return '瀏覽器阻擋登入視窗，已改為頁面跳轉登入';
  if (code === 'auth/disallowed-useragent') return '請改用 Safari 或 Chrome 開啟後再登入 Google';
  return '雲端同步暫時失敗，本機資料已安全保留';
}

async function bindGoogle() {
  if (uiState.mode === 'loading' || uiState.syncing) return;

  // 1. Intercept In-App WebViews (WhatsApp, LINE, Facebook, Instagram, WeChat, etc.)
  const webview = detectInAppBrowser();
  if (webview.isInApp) {
    uiState.webviewAppName = webview.appName;
    uiState.errorText = '';
    renderSyncCardUI();
    notifyToast(`偵測到 ${webview.appName} 內建瀏覽器，請改用 Safari／Chrome 開啟後再登入`);
    return;
  }

  // 2. Check Firebase configuration cleanly without throwing
  if (!isFirebaseConfigured()) {
    uiState.errorText = '尚未填入 Firebase 專案設定（pwa/assets/auth-sync.js），離線訪客模式可正常遊玩';
    renderSyncCardUI();
    notifyToast('尚未設定 Firebase 金鑰，請先於 auth-sync.js 填入專案設定');
    return;
  }

  // 3. Offline check
  if (!isOnline()) {
    notifyToast('目前處於離線狀態，請連線後再綁定 Google 帳號');
    return;
  }

  // 4. Normalize 127.0.0.1 -> localhost (Firebase Auth pre-authorizes localhost, not 127.0.0.1)
  try {
    if (typeof window !== 'undefined' && window.location && window.location.hostname === '127.0.0.1') {
      const target = new URL(window.location.href);
      target.hostname = 'localhost';
      window.location.replace(target.toString());
      return;
    }
  } catch (_) {}

  uiState.mode = 'loading';
  uiState.loadingText = '正在連接 Google 帳號…';
  uiState.errorText = '';
  uiState.webviewAppName = '';
  renderSyncCardUI();

  try {
    const sdk = await ensureFirebaseReady();
    attachAuthListenerIfNeeded(sdk);

    const provider = new sdk.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    // iOS Standalone PWA prefers signInWithRedirect
    if (isIosStandalonePwa()) {
      try { sessionStorage.setItem(KEYS.REDIRECT_PENDING, String(Date.now())); } catch (_) {}
      uiState.loadingText = '正在前往 Google 驗證頁面…';
      renderSyncCardUI();
      await sdk.signInWithRedirect(sdk.auth, provider);
      return;
    }

    try {
      const cred = await sdk.signInWithPopup(sdk.auth, provider);
      if (cred && cred.user) {
        currentUser = cred.user;
        await performCloudSync({ silent: false, showLoading: true });
      }
    } catch (popupErr) {
      const code = String((popupErr && popupErr.code) || '');
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        uiState.mode = currentUser ? 'bound' : 'guest';
        renderSyncCardUI();
        return;
      }
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try { sessionStorage.setItem(KEYS.REDIRECT_PENDING, String(Date.now())); } catch (_) {}
        uiState.loadingText = '視窗被阻擋，改為頁面跳轉登入…';
        renderSyncCardUI();
        await sdk.signInWithRedirect(sdk.auth, provider);
        return;
      }
      throw popupErr;
    }
  } catch (err) {
    uiState.mode = currentUser ? 'bound' : 'guest';
    uiState.errorText = formatSyncError(err);
    renderSyncCardUI();
    notifyToast(uiState.errorText);
  }
}

async function signOutGoogle() {
  clearTimeout(debounceTimer);
  uiState.mode = 'loading';
  uiState.loadingText = '正在登出…';
  renderSyncCardUI();

  try {
    if (fb && fb.auth) {
      await fb.signOut(fb.auth);
    }
  } catch (_) {}

  currentUser = null;
  syncMeta.cachedAccount = null;
  syncMeta.dirty = false;
  saveSyncMeta(syncMeta);

  uiState.mode = 'guest';
  uiState.syncing = false;
  uiState.offlinePending = false;
  uiState.accountLabel = '';
  uiState.errorText = '';
  renderSyncCardUI();
  notifyToast('已登出並切回訪客模式（本機資料已保留）');
}

async function syncNow() {
  if (!currentUser) {
    if (isFirebaseConfigured() && isOnline()) {
      try {
        const sdk = await ensureFirebaseReady();
        if (sdk.auth.currentUser) currentUser = sdk.auth.currentUser;
      } catch (_) {}
    }
  }
  if (!currentUser) {
    notifyToast('請先重新連線或綁定 Google 帳號後再同步');
    return false;
  }
  return performCloudSync({ silent: false, showLoading: false });
}

// ==================== 9. AUTH SESSION BOOTSTRAP ====================
let authListenerAttached = false;

function attachAuthListenerIfNeeded(sdk) {
  if (authListenerAttached || !sdk) return;
  authListenerAttached = true;

  sdk.onAuthStateChanged(sdk.auth, (user) => {
    if (user) {
      currentUser = user;
      syncMeta.cachedAccount = {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
      };
      saveSyncMeta(syncMeta);

      uiState.mode = 'bound';
      uiState.accountLabel = user.email || user.displayName || 'Google 帳號';
      uiState.errorText = '';
      renderSyncCardUI();
      performCloudSync({ silent: true, showLoading: false });
    } else {
      currentUser = null;
      if (isOnline()) {
        syncMeta.cachedAccount = null;
        saveSyncMeta(syncMeta);
        uiState.mode = 'guest';
        uiState.accountLabel = '';
        uiState.offlinePending = false;
        renderSyncCardUI();
      }
    }
  });
}

async function bootstrapAuthSession() {
  if (!isFirebaseConfigured() || !isOnline()) return;

  let hasRedirectPending = false;
  try {
    hasRedirectPending = !!sessionStorage.getItem(KEYS.REDIRECT_PENDING);
  } catch (_) {}

  if (hasRedirectPending) {
    uiState.mode = 'loading';
    uiState.loadingText = '正在完成 Google 登入驗證…';
    renderSyncCardUI();
  }

  try {
    const sdk = await ensureFirebaseReady();
    attachAuthListenerIfNeeded(sdk);

    const res = await sdk.getRedirectResult(sdk.auth);
    if (hasRedirectPending) {
      try { sessionStorage.removeItem(KEYS.REDIRECT_PENDING); } catch (_) {}
    }
    if (res && res.user) {
      currentUser = res.user;
      await performCloudSync({ silent: false, showLoading: true });
    } else if (hasRedirectPending && !sdk.auth.currentUser) {
      uiState.mode = 'guest';
      uiState.errorText = '無法完成跳轉登入（iOS 主畫面模式可能受瀏覽器 Cookie 限制），請以 Safari 開啟登入一次';
      renderSyncCardUI();
    }
  } catch (err) {
    if (hasRedirectPending) {
      try { sessionStorage.removeItem(KEYS.REDIRECT_PENDING); } catch (_) {}
      uiState.mode = currentUser ? 'bound' : 'guest';
      uiState.errorText = formatSyncError(err);
      renderSyncCardUI();
    }
  }
}

// ==================== 10. UI RENDERING (#modal-profile .pf-sync-card) ====================
function formatSyncTime(ts) {
  if (!ts || !Number.isFinite(Number(ts))) return '尚未同步';
  const diffSec = Math.floor((Date.now() - Number(ts)) / 1000);
  if (diffSec < 60) return '剛剛';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分鐘前`;
  const d = new Date(Number(ts));
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return `今日 ${hh}:${mm}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}

function copyCurrentPageUrl() {
  const url = typeof location !== 'undefined' ? location.href : '';
  if (!url) return;
  const fallbackCopy = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    } catch (_) {}
  };
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).catch(fallbackCopy);
  } else {
    fallbackCopy();
  }
  notifyToast('已複製網址，請貼到 Safari 或 Chrome 開啟');
}

function renderSyncCardUI() {
  if (typeof document === 'undefined') return;
  const guestView = document.getElementById('pf-sync-guest-view');
  const loadingView = document.getElementById('pf-sync-loading-view');
  const boundView = document.getElementById('pf-sync-bound-view');
  const statsFoot = document.getElementById('pf-stats-foot');
  if (!guestView || !loadingView || !boundView) return;

  guestView.classList.toggle('hidden', uiState.mode !== 'guest');
  loadingView.classList.toggle('hidden', uiState.mode !== 'loading');
  boundView.classList.toggle('hidden', uiState.mode !== 'bound');

  const bindBtn = document.getElementById('btn-profile-google-bind');
  if (bindBtn) bindBtn.disabled = uiState.mode === 'loading' || uiState.syncing;

  const loadingTextEl = document.getElementById('pf-sync-loading-text');
  if (loadingTextEl) loadingTextEl.textContent = uiState.loadingText || '同步中…';

  // In-app WebView alert or inline error notice in guest view
  const webviewBox = document.getElementById('pf-webview-alert');
  const webviewText = document.getElementById('pf-webview-text');
  if (webviewBox && webviewText) {
    if (uiState.webviewAppName) {
      webviewText.textContent = `偵測到 ${uiState.webviewAppName} 內建瀏覽器，Google 登入可能遭拒，請改用 Safari／Chrome 開啟`;
      webviewBox.classList.remove('hidden');
    } else {
      webviewBox.classList.add('hidden');
    }
  }

  const errEl = document.getElementById('pf-sync-error');
  if (errEl) {
    if (uiState.errorText) {
      errEl.textContent = uiState.errorText;
      errEl.classList.remove('hidden');
    } else {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
  }

  // Bound account state
  const accEl = document.getElementById('pf-bound-account');
  if (accEl) accEl.textContent = uiState.accountLabel || 'Google 帳號';

  const timeEl = document.getElementById('pf-bound-sync-time');
  if (timeEl) {
    if (uiState.syncing) {
      timeEl.textContent = '雲端同步中…';
    } else if (!isOnline()) {
      timeEl.textContent = uiState.lastSyncAt
        ? `離線待同步・上次 ${formatSyncTime(uiState.lastSyncAt)}`
        : '離線模式・恢復連線後自動同步';
    } else if (uiState.offlinePending) {
      timeEl.textContent = `待補同步・上次 ${formatSyncTime(uiState.lastSyncAt)}`;
    } else {
      timeEl.textContent = `上次同步：${formatSyncTime(uiState.lastSyncAt)}`;
    }
  }

  const syncNowBtn = document.getElementById('btn-profile-sync-now');
  const signOutBtn = document.getElementById('btn-profile-sign-out');
  if (syncNowBtn) {
    syncNowBtn.disabled = uiState.syncing;
    syncNowBtn.textContent = uiState.syncing ? '同步中…' : '立即同步';
  }
  if (signOutBtn) signOutBtn.disabled = uiState.syncing;

  if (statsFoot) {
    statsFoot.textContent = uiState.mode === 'bound'
      ? '已啟用 Google 雲端備份，戰績跨裝置自動同步'
      : '本地數據自動儲存，綁定帳號後永不丟失';
  }
}

function wireSyncUiControls() {
  if (typeof document === 'undefined') return;
  const btnSyncNow = document.getElementById('btn-profile-sync-now');
  if (btnSyncNow) btnSyncNow.onclick = () => syncNow();
  const btnSignOut = document.getElementById('btn-profile-sign-out');
  if (btnSignOut) btnSignOut.onclick = () => signOutGoogle();
  const btnCopyUrl = document.getElementById('btn-pf-copy-url');
  if (btnCopyUrl) btnCopyUrl.onclick = () => copyCurrentPageUrl();
  renderSyncCardUI();
}

// ==================== 11. PUBLIC HOOK & EVENT LISTENERS ====================
const api = {
  provider: 'firebase-google',
  isConfigured: () => isFirebaseConfigured(),
  bindGoogle,
  syncNow,
  signOut: signOutGoogle,
  scheduleSync,
  refreshUI: renderSyncCardUI,
  getState() {
    return Object.assign({}, uiState, {
      uid: currentUser ? currentUser.uid : (syncMeta.cachedAccount && syncMeta.cachedAccount.uid) || null,
      configured: isFirebaseConfigured(),
    });
  },
  getLinkedClientIds() {
    return Array.isArray(syncMeta.linkedClientIds) ? syncMeta.linkedClientIds.slice() : [];
  },
  _test: {
    detectInAppBrowser,
    pickHigherBestFan,
    mergeProfileSection,
    mergePrefsSection,
    enforceFirestorePayloadLimit,
    setUiState(patch) {
      Object.assign(uiState, patch || {});
      renderSyncCardUI();
    },
  },
};

if (typeof window !== 'undefined') {
  window.HKProfileAuth = api;

  if (window.HKGroups && typeof window.HKGroups.onStoreChange === 'function') {
    window.HKGroups.onStoreChange(() => scheduleSync('groups'));
  }

  window.addEventListener('online', () => {
    if (uiState.mode === 'bound') {
      uiState.offlinePending = !!syncMeta.dirty;
      renderSyncCardUI();
    }
    if (isFirebaseConfigured()) {
      if (currentUser && syncMeta.dirty) {
        performCloudSync({ silent: true, showLoading: false });
      } else if (!authListenerAttached) {
        bootstrapAuthSession();
      }
    }
  });

  window.addEventListener('offline', () => {
    if (uiState.mode === 'bound') {
      uiState.offlinePending = true;
      renderSyncCardUI();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wireSyncUiControls);
  } else {
    wireSyncUiControls();
  }

  // Kick off background auth restore & redirect completion without blocking page render
  bootstrapAuthSession();
}

export default api;
