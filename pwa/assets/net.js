// Zero-Dependency Real-Time Multiplayer Transport for HKMahjong PWA
// - Works on iPhone 4G/5G CGNAT & Wi-Fi via MQTT 3.1.1 over TLS WebSocket (WSS)
// - Broker prefix encoded in 6-char room code: 'E' = EMQX (8084/mqtt), 'H' = HiveMQ (8884/mqtt), 'L' = Local BroadcastChannel
// - 100% offline-cached local file (no external CDN scripts required to boot PWA)
(function (global) {
  'use strict';

  const BROKERS = {
    E: 'wss://broker.emqx.io:8084/mqtt',
    H: 'wss://broker.hivemq.com:8884/mqtt',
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

  function encodeConnect(clientId, keepAliveSec = 30) {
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

  function encodePublish(topic, payloadStr) {
    const t = encodeMqttString(topic);
    const p = utf8Encode(payloadStr);
    return buildPacket(0x30, concatBytes([t, p])); // QoS 0, non-retained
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
          if (body.length >= 2) {
            const tLen = (body[0] << 8) | body[1];
            const topic = utf8Decode(body.subarray(2, 2 + tLen));
            let payOff = 2 + tLen;
            if (qos > 0) payOff += 2;
            const payload = utf8Decode(body.subarray(payOff));
            onPacket({ type: 'publish', topic, payload });
          }
        } else if (type === 9) { // SUBACK
          onPacket({ type: 'suback' });
        } else if (type === 13) { // PINGRESP
          onPacket({ type: 'pingresp' });
        }
      }
    };
  }

  // ---- Identity & Room Code Helpers ----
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
    try { return localStorage.getItem(PLAYER_NAME_KEY) || ''; } catch (_) { return ''; }
  }
  function savePlayerName(name) {
    try { if (name && name.trim()) localStorage.setItem(PLAYER_NAME_KEY, name.trim().slice(0, 12)); } catch (_) {}
  }

  function generateRoomCode(prefix = 'E') {
    const p = (prefix === 'H' || prefix === 'L') ? prefix : 'E';
    return p + randomStr(5);
  }

  function normalizeRoomCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  }

  // ---- Local BroadcastChannel Transport (Prefix 'L', for local same-origin multi-tab testing) ----
  function openLocalTransport(roomCode, subs, onMsg, onStatus) {
    if (typeof BroadcastChannel === 'undefined') {
      return Promise.reject(new Error('BroadcastChannel unavailable'));
    }
    const bc = new BroadcastChannel('hkmj_local_' + roomCode);
    let closed = false;
    bc.onmessage = (ev) => {
      if (closed || !ev.data) return;
      const { topic, payload } = ev.data;
      if (subs.includes(topic)) {
        try { onMsg(topic, JSON.parse(payload)); } catch (_) {}
      }
    };
    if (onStatus) onStatus('connected', '本機測試通道');
    return Promise.resolve({
      publish(topic, obj) {
        if (closed) return;
        try { bc.postMessage({ topic, payload: JSON.stringify(obj) }); } catch (_) {}
      },
      close() {
        closed = true;
        try { bc.close(); } catch (_) {}
      },
      isConnected() { return !closed; },
    });
  }

  // ---- MQTT-over-WSS Transport with Heartbeat & Auto-Reconnect ----
  function openMqttTransport(brokerUrl, clientId, subs, onMsg, onStatus) {
    return new Promise((resolve, reject) => {
      let ws = null;
      let closed = false;
      let connectedOnce = false;
      let isConnected = false;
      let pingTimer = null;
      let reconTimer = null;
      let connectTimeout = null;
      let pktId = 1;
      let outQueue = [];

      const clearTimers = () => {
        clearInterval(pingTimer); pingTimer = null;
        clearTimeout(reconTimer); reconTimer = null;
        clearTimeout(connectTimeout); connectTimeout = null;
      };

      const flushQueue = () => {
        while (outQueue.length > 0 && ws && ws.readyState === 1 && isConnected) {
          const item = outQueue.shift();
          try { ws.send(encodePublish(item.topic, item.payload)); } catch (_) {}
        }
      };

      const connect = () => {
        if (closed) return;
        clearTimers();
        isConnected = false;
        if (onStatus) onStatus(connectedOnce ? 'reconnecting' : 'connecting', brokerUrl);

        try {
          ws = new WebSocket(brokerUrl, 'mqtt');
          ws.binaryType = 'arraybuffer';
        } catch (err) {
          if (!connectedOnce) { reject(err); return; }
          reconTimer = setTimeout(connect, 2400);
          return;
        }

        const parser = createMqttParser((pkt) => {
          if (pkt.type === 'connack') {
            clearTimeout(connectTimeout);
            if (pkt.returnCode !== 0) {
              if (!connectedOnce) reject(new Error('MQTT CONNACK rc=' + pkt.returnCode));
              return;
            }
            isConnected = true;
            for (const topic of subs) {
              try { ws.send(encodeSubscribe(pktId++, topic)); } catch (_) {}
            }
            pingTimer = setInterval(() => {
              if (ws && ws.readyState === 1) {
                try { ws.send(encodePingreq()); } catch (_) {}
              }
            }, 24000);
            flushQueue();
            if (onStatus) onStatus('connected', brokerUrl);
            if (!connectedOnce) {
              connectedOnce = true;
              resolve(handle);
            }
          } else if (pkt.type === 'publish') {
            try { onMsg(pkt.topic, JSON.parse(pkt.payload)); } catch (_) {}
          }
        });

        connectTimeout = setTimeout(() => {
          if (!isConnected) {
            try { ws.close(); } catch (_) {}
            if (!connectedOnce) reject(new Error('Broker timeout: ' + brokerUrl));
          }
        }, 6000);

        ws.onopen = () => {
          const uniqCid = clientId + '_' + randomStr(4).toLowerCase();
          try { ws.send(encodeConnect(uniqCid, 35)); } catch (_) {}
        };
        ws.onmessage = (ev) => {
          if (ev.data instanceof ArrayBuffer) parser(new Uint8Array(ev.data));
          else if (typeof Blob !== 'undefined' && ev.data instanceof Blob) {
            ev.data.arrayBuffer().then(ab => parser(new Uint8Array(ab))).catch(() => {});
          }
        };
        ws.onerror = () => {};
        ws.onclose = () => {
          clearInterval(pingTimer); pingTimer = null;
          clearTimeout(connectTimeout); connectTimeout = null;
          isConnected = false;
          if (closed) return;
          if (!connectedOnce) {
            reject(new Error('WebSocket closed before CONNACK'));
            return;
          }
          if (onStatus) onStatus('reconnecting', brokerUrl);
          reconTimer = setTimeout(connect, 2200);
        };
      };

      const handle = {
        publish(topic, obj) {
          if (closed) return;
          const payload = JSON.stringify(obj);
          if (ws && ws.readyState === 1 && isConnected) {
            try { ws.send(encodePublish(topic, payload)); } catch (_) {}
          } else {
            outQueue.push({ topic, payload });
            if (outQueue.length > 24) outQueue.shift();
          }
        },
        close() {
          closed = true;
          isConnected = false;
          clearTimers();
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

  // ---- High-Level Room Channel API ----
  async function createHostChannel(preferredPrefix, onMessage, onStatus) {
    const clientId = getClientId();
    if (preferredPrefix === 'L') {
      const roomCode = generateRoomCode('L');
      const toHost = `hkmj/v9/${roomCode}/tohost`;
      const tr = await openLocalTransport(roomCode, [toHost], (_t, msg) => onMessage(msg), onStatus);
      return wrapHost(roomCode, clientId, tr);
    }

    const order = preferredPrefix === 'H' ? ['H', 'E'] : ['E', 'H'];
    let lastErr = null;
    for (const prefix of order) {
      const roomCode = generateRoomCode(prefix);
      const toHost = `hkmj/v9/${roomCode}/tohost`;
      try {
        const tr = await openMqttTransport(BROKERS[prefix], clientId, [toHost], (_t, msg) => onMessage(msg), onStatus);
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
        tr.publish(`hkmj/v9/${roomCode}/to/${targetClientId}`, msg);
      },
      broadcast(msg) {
        tr.publish(`hkmj/v9/${roomCode}/bcast`, msg);
      },
      close() { tr.close(); },
      isConnected() { return tr.isConnected(); },
    };
  }

  async function joinGuestChannel(rawCode, onMessage, onStatus) {
    const roomCode = normalizeRoomCode(rawCode);
    if (roomCode.length < 4) throw new Error('請輸入有效的房間碼');
    const clientId = getClientId();
    const prefix = roomCode[0];
    const subs = [
      `hkmj/v9/${roomCode}/bcast`,
      `hkmj/v9/${roomCode}/to/${clientId}`,
    ];

    let tr;
    if (prefix === 'L') {
      tr = await openLocalTransport(roomCode, subs, (_t, msg) => onMessage(msg), onStatus);
    } else {
      const brokerUrl = BROKERS[prefix] || BROKERS.E;
      tr = await openMqttTransport(brokerUrl, clientId, subs, (_t, msg) => onMessage(msg), onStatus);
    }

    return {
      role: 'guest',
      roomCode,
      clientId,
      sendToHost(msg) {
        tr.publish(`hkmj/v9/${roomCode}/tohost`, Object.assign({ from: clientId }, msg));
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
    generateRoomCode,
    normalizeRoomCode,
    createHostChannel,
    joinGuestChannel,
    // Export codec for unit testing
    _codec: {
      encodeConnect,
      encodeSubscribe,
      encodePublish,
      encodePingreq,
      encodeDisconnect,
      createMqttParser,
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
