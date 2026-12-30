// Zero-Dependency Real-Time Multiplayer & Group Sync Transport for HKMahjong PWA (v10)
// - Works on iPhone 4G/5G CGNAT & Wi-Fi via MQTT 3.1.1 over TLS WebSocket (WSS)
// - Broker prefix encoded in 6-char Group/Room code:
//     'E' = EMQX (wss://broker.emqx.io:8084/mqtt)
//     'H' = HiveMQ (wss://broker.hivemq.com:8884/mqtt)
//     'M' = Mosquitto (wss://test.mosquitto.org:8081/mqtt)
//     'L' = Local BroadcastChannel + localStorage retained bus (offline / E2E testing)
// - Features: SUBACK handshake wait (zero race conditions), MQTT Retained Messages,
//   wildcard subscriptions, iOS visibilitychange zombie-socket instant reconnect.
(function (global) {
  'use strict';

  const BROKERS = {
    E: 'wss://broker.emqx.io:8084/mqtt',
    H: 'wss://broker.hivemq.com:8884/mqtt',
    M: 'wss://test.mosquitto.org:8081/mqtt',
  };
  const CLIENT_ID_KEY = 'hkmahjong.clientId.v1';
  const PLAYER_NAME_KEY = 'hkmahjong.playerName.v1';
  const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

  const te = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  const td = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;

  function utf8Encode(str) {
    if (te) return te.encode(str);
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        const c2 = str.charCodeAt(++i);
        const cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return new Uint8Array(out);
  }

  function utf8Decode(bytes) {
    if (td) return td.decode(bytes);
    let out = '', i = 0;
    while (i < bytes.length) {
      const b = bytes[i++];
      if (b < 0x80) out += String.fromCharCode(b);
      else if (b < 0xe0) out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[i++] & 0x3f));
      else if (b < 0xf0) out += String.fromCharCode(((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
      else {
        const cp = (((b & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f)) - 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
      }
    }
    return out;
  }

  // ---- MQTT 3.1.1 Binary Codec ----
  function encodeVarInt(len) {
    const out = [];
    let x = len;
    do {
      let b = x % 128;
      x = Math.floor(x / 128);
      if (x > 0) b |= 0x80;
      out.push(b);
    } while (x > 0);
    return out;
  }

  function encodeMqttString(str) {
    const b = utf8Encode(str);
    const res = new Uint8Array(2 + b.length);
    res[0] = (b.length >> 8) & 0xff;
    res[1] = b.length & 0xff;
    res.set(b, 2);
    return res;
  }

  function concatBytes(parts) {
    let total = 0;
    for (const p of parts) total += p.length;
    const out = new Uint8Array(total);
    let off = 0;
    for (const p of parts) { out.set(p, off); off += p.length; }
    return out;
  }

  function buildPacket(headerByte, bodyBytes) {
    const rem = new Uint8Array(encodeVarInt(bodyBytes.length));
    const out = new Uint8Array(1 + rem.length + bodyBytes.length);
    out[0] = headerByte;
    out.set(rem, 1);
    out.set(bodyBytes, 1 + rem.length);
    return out;
  }

  function encodeConnect(clientId, keepAliveSec = 25) {
    const proto = encodeMqttString('MQTT');
    const hdr = new Uint8Array([4, 0x02, (keepAliveSec >> 8) & 0xff, keepAliveSec & 0xff]); // v3.1.1, CleanSession=1
    const cid = encodeMqttString(clientId);
    return buildPacket(0x10, concatBytes([proto, hdr, cid]));
  }

  function encodeSubscribe(packetId, topic) {
    const pid = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
    const t = encodeMqttString(topic);
    const qos = new Uint8Array([0]); // QoS 0
    return buildPacket(0x82, concatBytes([pid, t, qos]));
  }

  function encodePublish(topic, payloadStr, retain = false) {
    const t = encodeMqttString(topic);
    const p = payloadStr ? utf8Encode(payloadStr) : new Uint8Array(0);
    return buildPacket(retain ? 0x31 : 0x30, concatBytes([t, p])); // QoS 0, optional RETAIN
  }

  function encodePingreq() { return new Uint8Array([0xc0, 0x00]); }
  function encodeDisconnect() { return new Uint8Array([0xe0, 0x00]); }

  function createMqttParser(onPacket) {
    let buf = new Uint8Array(0);
    return function feed(chunk) {
      const incoming = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
      if (buf.length === 0) buf = incoming;
      else buf = concatBytes([buf, incoming]);

      while (buf.length >= 2) {
        const type = buf[0] >> 4;
        const flags = buf[0] & 0x0f;
        let mult = 1, remLen = 0, pos = 1, complete = false;
        while (pos < buf.length && pos <= 4) {
          const b = buf[pos++];
          remLen += (b & 0x7f) * mult;
          if ((b & 0x80) === 0) { complete = true; break; }
          mult *= 128;
        }
        if (!complete || buf.length < pos + remLen) break;
        const body = buf.subarray(pos, pos + remLen);
        buf = buf.subarray(pos + remLen);

        if (type === 2) { // CONNACK
          onPacket({ type: 'connack', returnCode: body.length >= 2 ? body[1] : 0 });
        } else if (type === 3) { // PUBLISH
          const qos = (flags >> 1) & 0x03;
          const retain = !!(flags & 0x01);
          if (body.length >= 2) {
            const tLen = (body[0] << 8) | body[1];
            const topic = utf8Decode(body.subarray(2, 2 + tLen));
            let payOff = 2 + tLen;
            if (qos > 0) payOff += 2;
            const payload = utf8Decode(body.subarray(payOff));
            onPacket({ type: 'publish', topic, payload, retain });
          }
        } else if (type === 9) { // SUBACK
          const packetId = body.length >= 2 ? ((body[0] << 8) | body[1]) : 0;
          onPacket({ type: 'suback', packetId });
        } else if (type === 13) { // PINGRESP
          onPacket({ type: 'pingresp' });
        }
      }
    };
  }

  function mqttTopicMatches(filter, topic) {
    if (filter === topic) return true;
    const fParts = filter.split('/');
    const tParts = topic.split('/');
    for (let i = 0; i < fParts.length; i++) {
      if (fParts[i] === '#') return true;
      if (i >= tParts.length) return false;
      if (fParts[i] !== '+' && fParts[i] !== tParts[i]) return false;
    }
    return fParts.length === tParts.length;
  }

  // ---- Identity & Code Helpers ----
  function randomStr(len) {
    let s = '';
    for (let i = 0; i < len; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    return s;
  }

  function getClientId() {
    if (global.HKNet && global.HKNet._overrideClientId) return global.HKNet._overrideClientId;
    try {
      let cid = localStorage.getItem(CLIENT_ID_KEY);
      if (!cid || cid.length < 6) {
        cid = 'hk_' + Date.now().toString(36).slice(-4) + randomStr(6).toLowerCase();
        localStorage.setItem(CLIENT_ID_KEY, cid);
      }
      return cid;
    } catch (_) {
      return 'hk_' + randomStr(8).toLowerCase();
    }
  }

  function getSavedPlayerName() {
    if (global.HKNet && global.HKNet._overridePlayerName) return global.HKNet._overridePlayerName;
    try { return localStorage.getItem(PLAYER_NAME_KEY) || ''; } catch (_) { return ''; }
  }
  function savePlayerName(name) {
    try { if (name && name.trim()) localStorage.setItem(PLAYER_NAME_KEY, name.trim().slice(0, 12)); } catch (_) {}
  }

  function generateCode(prefix = 'E') {
    const p = (prefix === 'H' || prefix === 'M' || prefix === 'L') ? prefix : 'E';
    return p + randomStr(5);
  }

  function normalizeRoomCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  }

  // Smart extractor: accepts 6-char code OR full invite URL OR pasted WhatsApp text!
  function extractCode(raw) {
    const str = String(raw || '').trim();
    if (!str) return '';
    // Try URL query params ?group=XXXXXX or ?room=XXXXXX
    const qMatch = str.match(/[?&#](?:group|room)=([A-Za-z0-9]{4,8})/i);
    if (qMatch) return qMatch[1].toUpperCase();
    // Try finding a valid 6-char broker-prefixed code anywhere in pasted message
    const cMatch = str.toUpperCase().match(/\b([EHML][23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5})\b/);
    if (cMatch) return cMatch[1];
    return normalizeRoomCode(str);
  }

  // ---- Local BroadcastChannel + Retained Store Transport (Prefix 'L') ----
  function loadLocalRetained(ns) {
    try {
      const raw = localStorage.getItem('hkmj_local_ret_' + ns);
      return raw ? JSON.parse(raw) : {};
    } catch (_) { return {}; }
  }
  function saveLocalRetained(ns, map) {
    try { localStorage.setItem('hkmj_local_ret_' + ns, JSON.stringify(map)); } catch (_) {}
  }

  function openLocalTransport(nsKey, subs, onMsg, onStatus) {
    if (typeof BroadcastChannel === 'undefined') {
      return Promise.reject(new Error('BroadcastChannel unavailable'));
    }
    const bc = new BroadcastChannel('hkmj_local_' + nsKey);
    let closed = false;
    const matchesAny = (topic) => subs.some(f => mqttTopicMatches(f, topic));

    bc.onmessage = (ev) => {
      if (closed || !ev.data) return;
      const { topic, payload } = ev.data;
      if (matchesAny(topic)) {
        try { onMsg(topic, payload === '' ? null : JSON.parse(payload)); } catch (_) {}
      }
    };
    if (onStatus) onStatus('connected', '本機測試通道');

    const handle = {
      publish(topic, obj, retain = false) {
        if (closed) return;
        const payload = (obj === '' || obj === null || obj === undefined) ? '' : JSON.stringify(obj);
        if (retain) {
          const store = loadLocalRetained(nsKey);
          if (payload === '') delete store[topic];
          else store[topic] = payload;
          saveLocalRetained(nsKey, store);
        }
        try { bc.postMessage({ topic, payload }); } catch (_) {}
      },
      close() {
        closed = true;
        try { bc.close(); } catch (_) {}
      },
      isConnected() { return !closed; },
    };

    // Deliver existing retained messages matching subs right after connect (just like MQTT broker!)
    setTimeout(() => {
      if (closed) return;
      const store = loadLocalRetained(nsKey);
      for (const topic of Object.keys(store)) {
        if (matchesAny(topic)) {
          try { onMsg(topic, store[topic] === '' ? null : JSON.parse(store[topic])); } catch (_) {}
        }
      }
    }, 10);

    return Promise.resolve(handle);
  }

  // ---- MQTT-over-WSS Transport with SUBACK Wait, Retained Pub, Heartbeat & iOS Resume Reconnect ----
  function openMqttTransport(brokerUrl, clientId, subs, onMsg, onStatus, onReconnect) {
    return new Promise((resolve, reject) => {
      let ws = null;
      let closed = false;
      let connectedOnce = false;
      let isConnected = false;
      let pingTimer = null;
      let pongTimeout = null;
      let reconTimer = null;
      let connectTimeout = null;
      let subackFallbackTimer = null;
      let pktId = 1;
      let outQueue = [];

      const clearTimers = () => {
        clearInterval(pingTimer); pingTimer = null;
        clearTimeout(pongTimeout); pongTimeout = null;
        clearTimeout(reconTimer); reconTimer = null;
        clearTimeout(connectTimeout); connectTimeout = null;
        clearTimeout(subackFallbackTimer); subackFallbackTimer = null;
      };

      const flushQueue = () => {
        while (outQueue.length > 0 && ws && ws.readyState === 1 && isConnected) {
          const item = outQueue.shift();
          try {
            ws.send(encodePublish(item.topic, item.payload, item.retain));
          } catch (_) {
            outQueue.unshift(item);
            forceReconnectNow();
            break;
          }
        }
      };

      const forceReconnectNow = () => {
        if (closed) return;
        clearTimers();
        isConnected = false;
        if (ws) {
          const old = ws; ws = null;
          try { old.onclose = null; old.onerror = null; old.onmessage = null; old.close(); } catch (_) {}
        }
        connect();
      };

      // iOS Safari / PWA foreground resume check: catch silently frozen TCP sockets!
      const onVisibilityOrOnline = () => {
        if (closed) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (!ws || ws.readyState !== 1) {
          if (connectedOnce) forceReconnectNow();
          return;
        }
        // Probe live socket with PINGREQ; if no PINGRESP in 1.8s, reconnect immediately
        try {
          ws.send(encodePingreq());
          clearTimeout(pongTimeout);
          pongTimeout = setTimeout(() => {
            if (!closed) forceReconnectNow();
          }, 1800);
        } catch (_) {
          forceReconnectNow();
        }
      };

      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityOrOnline);
      if (typeof window !== 'undefined') window.addEventListener('online', onVisibilityOrOnline);

      const connect = () => {
        if (closed) return;
        clearTimers();
        isConnected = false;
        if (onStatus) onStatus(connectedOnce ? 'reconnecting' : 'connecting', brokerUrl);

        let pendingSubIds = new Set();
        let finalizedThisConn = false;

        const finishSubscribed = () => {
          if (finalizedThisConn || closed) return;
          finalizedThisConn = true;
          clearTimeout(connectTimeout);
          clearTimeout(subackFallbackTimer);
          isConnected = true;
          pingTimer = setInterval(() => {
            if (ws && ws.readyState === 1) {
              try {
                ws.send(encodePingreq());
                clearTimeout(pongTimeout);
                pongTimeout = setTimeout(() => { if (!closed) forceReconnectNow(); }, 4500);
              } catch (_) {}
            }
          }, 20000);
          flushQueue();
          if (onStatus) onStatus('connected', brokerUrl);
          if (!connectedOnce) {
            connectedOnce = true;
            resolve(handle);
          } else if (onReconnect) {
            try { onReconnect(); } catch (_) {}
          }
        };

        try {
          ws = new WebSocket(brokerUrl, 'mqtt');
          ws.binaryType = 'arraybuffer';
        } catch (err) {
          if (!connectedOnce) { cleanupListeners(); reject(err); return; }
          reconTimer = setTimeout(connect, 2200);
          return;
        }

        const parser = createMqttParser((pkt) => {
          if (pkt.type === 'connack') {
            if (pkt.returnCode !== 0) {
              clearTimeout(connectTimeout);
              if (!connectedOnce) { cleanupListeners(); reject(new Error('MQTT CONNACK rc=' + pkt.returnCode)); }
              return;
            }
            if (!subs || subs.length === 0) {
              finishSubscribed();
              return;
            }
            pendingSubIds = new Set();
            for (const topic of subs) {
              const id = (pktId++ & 0xffff) || 1;
              pendingSubIds.add(id);
              try { ws.send(encodeSubscribe(id, topic)); } catch (_) {}
            }
            // Fallback in case a broker handles SUBSCRIBE without matching packetId
            subackFallbackTimer = setTimeout(finishSubscribed, 1100);
          } else if (pkt.type === 'suback') {
            pendingSubIds.delete(pkt.packetId);
            if (pendingSubIds.size === 0) finishSubscribed();
          } else if (pkt.type === 'pingresp') {
            clearTimeout(pongTimeout); pongTimeout = null;
          } else if (pkt.type === 'publish') {
            if (pkt.payload === '') {
              try { onMsg(pkt.topic, null); } catch (_) {}
            } else {
              try { onMsg(pkt.topic, JSON.parse(pkt.payload)); } catch (_) {}
            }
          }
        });

        connectTimeout = setTimeout(() => {
          if (!isConnected) {
            try { ws.close(); } catch (_) {}
            if (!connectedOnce) { cleanupListeners(); reject(new Error('Broker timeout: ' + brokerUrl)); }
          }
        }, 6500);

        ws.onopen = () => {
          const uniqCid = clientId + '_' + randomStr(4).toLowerCase();
          try { ws.send(encodeConnect(uniqCid, 30)); } catch (_) {}
        };
        ws.onmessage = (ev) => {
          if (ev.data instanceof ArrayBuffer) parser(new Uint8Array(ev.data));
          else if (typeof Blob !== 'undefined' && ev.data instanceof Blob) {
            ev.data.arrayBuffer().then(ab => parser(new Uint8Array(ab))).catch(() => {});
          }
        };
        ws.onerror = () => {};
        ws.onclose = () => {
          clearTimers();
          isConnected = false;
          if (closed) return;
          if (!connectedOnce) {
            cleanupListeners();
            reject(new Error('WebSocket closed before CONNACK'));
            return;
          }
          if (onStatus) onStatus('reconnecting', brokerUrl);
          reconTimer = setTimeout(connect, 1800);
        };
      };

      const cleanupListeners = () => {
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityOrOnline);
        if (typeof window !== 'undefined') window.removeEventListener('online', onVisibilityOrOnline);
      };

      const handle = {
        publish(topic, obj, retain = false) {
          if (closed) return;
          const payload = (obj === '' || obj === null || obj === undefined) ? '' : JSON.stringify(obj);
          if (ws && ws.readyState === 1 && isConnected) {
            try {
              ws.send(encodePublish(topic, payload, retain));
              return;
            } catch (_) {
              outQueue.push({ topic, payload, retain });
              if (outQueue.length > 36) outQueue.shift();
              forceReconnectNow();
              return;
            }
          }
          outQueue.push({ topic, payload, retain });
          if (outQueue.length > 36) outQueue.shift();
        },
        close() {
          closed = true;
          isConnected = false;
          clearTimers();
          cleanupListeners();
          if (ws) {
            try { if (ws.readyState === 1) ws.send(encodeDisconnect()); } catch (_) {}
            try { ws.close(); } catch (_) {}
            ws = null;
          }
        },
        isConnected() { return isConnected && !closed; },
      };

      connect();
    });
  }

  // ---- High-Level Group Bus API (Persistent Group Sync, Retained Manifest, Live Room List) ----
  async function openGroupChannel(rawSyncCode, onEvent, onStatus, onReconnect) {
    const syncCode = extractCode(rawSyncCode);
    if (syncCode.length < 4) throw new Error('無效的群組碼');
    const clientId = getClientId();
    const prefix = syncCode[0];
    const baseTopic = `hkmj/v10/g/${syncCode}`;
    const subs = [`${baseTopic}/#`];

    const handleTopicMsg = (topic, data) => {
      const rel = topic.startsWith(baseTopic + '/') ? topic.slice(baseTopic.length + 1) : '';
      if (!rel) return;
      if (rel === 'manifest') {
        onEvent({ kind: 'manifest', data });
      } else if (rel.startsWith('member/')) {
        onEvent({ kind: 'member', key: rel.slice(7), data });
      } else if (rel.startsWith('room/')) {
        onEvent({ kind: 'room', key: rel.slice(5), data });
      } else if (rel.startsWith('history/')) {
        onEvent({ kind: 'history', key: rel.slice(8), data });
      }
    };

    let tr;
    if (prefix === 'L') {
      tr = await openLocalTransport('grp_' + syncCode, subs, handleTopicMsg, onStatus);
    } else {
      const brokerUrl = BROKERS[prefix] || BROKERS.E;
      tr = await openMqttTransport(brokerUrl, clientId, subs, handleTopicMsg, onStatus, onReconnect);
    }

    return {
      syncCode,
      prefix,
      clientId,
      publishManifest(manifestObj) {
        tr.publish(`${baseTopic}/manifest`, manifestObj, true);
      },
      publishMember(memberClientId, memberObj) {
        tr.publish(`${baseTopic}/member/${memberClientId}`, memberObj, true);
      },
      publishRoomCard(roomCode, cardObj) {
        tr.publish(`${baseTopic}/room/${roomCode}`, cardObj, true);
      },
      clearRoomCard(roomCode) {
        tr.publish(`${baseTopic}/room/${roomCode}`, '', true);
      },
      publishHistory(tableId, recordObj) {
        tr.publish(`${baseTopic}/history/${tableId}`, recordObj, true);
      },
      close() { tr.close(); },
      isConnected() { return tr.isConnected(); },
    };
  }

  // Pick a working broker prefix when creating a new group (auto-failover E -> H -> M)
  async function connectNewGroupChannel(preferredPrefix, onEvent, onStatus, onReconnect) {
    if (preferredPrefix === 'L') {
      const code = generateCode('L');
      return openGroupChannel(code, onEvent, onStatus, onReconnect);
    }
    const order = preferredPrefix === 'H' ? ['H', 'E', 'M'] : (preferredPrefix === 'M' ? ['M', 'E', 'H'] : ['E', 'H', 'M']);
    let lastErr = null;
    for (const p of order) {
      const code = generateCode(p);
      try {
        return await openGroupChannel(code, onEvent, onStatus, onReconnect);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('無法連線至群組中繼伺服器，請檢查網路');
  }

  // ---- High-Level Room Channel API (Host-Authoritative 4-Player Table) ----
  async function createHostChannel(preferredPrefix, onMessage, onStatus, onReconnect) {
    const clientId = getClientId();
    if (preferredPrefix === 'L') {
      const roomCode = generateCode('L');
      const toHost = `hkmj/v10/r/${roomCode}/tohost`;
      const tr = await openLocalTransport('rm_' + roomCode, [toHost], (_t, msg) => { if (msg) onMessage(msg); }, onStatus);
      return wrapHost(roomCode, clientId, tr);
    }

    const order = preferredPrefix === 'H' ? ['H', 'E', 'M'] : (preferredPrefix === 'M' ? ['M', 'E', 'H'] : ['E', 'H', 'M']);
    let lastErr = null;
    for (const prefix of order) {
      const roomCode = generateCode(prefix);
      const toHost = `hkmj/v10/r/${roomCode}/tohost`;
      try {
        const tr = await openMqttTransport(BROKERS[prefix], clientId, [toHost], (_t, msg) => { if (msg) onMessage(msg); }, onStatus, onReconnect);
        return wrapHost(roomCode, clientId, tr);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('無法連線至聯機中繼伺服器，請檢查網路');
  }

  function wrapHost(roomCode, clientId, tr) {
    return {
      role: 'host',
      roomCode,
      clientId,
      sendToClient(targetClientId, msg) {
        tr.publish(`hkmj/v10/r/${roomCode}/to/${targetClientId}`, msg, false);
      },
      broadcast(msg, retain = false) {
        tr.publish(`hkmj/v10/r/${roomCode}/bcast`, msg, retain);
      },
      clearRetained() {
        tr.publish(`hkmj/v10/r/${roomCode}/bcast`, '', true);
      },
      close() { tr.close(); },
      isConnected() { return tr.isConnected(); },
    };
  }

  async function joinGuestChannel(rawCode, onMessage, onStatus, onReconnect) {
    const roomCode = extractCode(rawCode);
    if (roomCode.length < 4) throw new Error('請輸入有效的房間碼');
    const clientId = getClientId();
    const prefix = roomCode[0];
    const subs = [
      `hkmj/v10/r/${roomCode}/bcast`,
      `hkmj/v10/r/${roomCode}/to/${clientId}`,
    ];

    let tr;
    if (prefix === 'L') {
      tr = await openLocalTransport('rm_' + roomCode, subs, (_t, msg) => { if (msg) onMessage(msg); }, onStatus);
    } else {
      const brokerUrl = BROKERS[prefix] || BROKERS.E;
      tr = await openMqttTransport(brokerUrl, clientId, subs, (_t, msg) => { if (msg) onMessage(msg); }, onStatus, onReconnect);
    }

    return {
      role: 'guest',
      roomCode,
      clientId,
      sendToHost(msg) {
        tr.publish(`hkmj/v10/r/${roomCode}/tohost`, Object.assign({ from: clientId }, msg), false);
      },
      close() { tr.close(); },
      isConnected() { return tr.isConnected(); },
    };
  }

  global.HKNet = {
    BROKERS,
    getClientId,
    getSavedPlayerName,
    savePlayerName,
    generateCode,
    generateRoomCode: generateCode,
    normalizeRoomCode,
    extractCode,
    openGroupChannel,
    connectNewGroupChannel,
    createHostChannel,
    joinGuestChannel,
    _codec: {
      encodeConnect,
      encodeSubscribe,
      encodePublish,
      encodePingreq,
      encodeDisconnect,
      createMqttParser,
      mqttTopicMatches,
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
