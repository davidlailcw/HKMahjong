import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

interface PeerDescriptor {
  peerId: string;
  displayName: string;
  isHost: boolean;
}

interface PublicRoomListing {
  roomCode: string;
  hostName: string;
  playerCount: number;
  ruleSummary: string;
}

interface ClientPacket {
  type: string;
  roomCode?: string;
  peerId?: string;
  displayName?: string;
  isPublic?: boolean;
  targetPeerId?: string;
  payloadBase64?: string;
  ruleSummary?: string;
}

interface ConnectedPeer {
  peerId: string;
  displayName: string;
  socket: WebSocket;
  roomCode: string | null;
}

interface Room {
  code: string;
  hostPeerId: string;
  isPublic: boolean;
  ruleSummary: string;
  peers: Map<string, ConnectedPeer>;
}

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!existing.has(code)) return code;
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

function sendJSON(socket: WebSocket, obj: Record<string, unknown>): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(obj));
  }
}

export function createMahjongServer(port = Number(process.env.PORT ?? 8080)) {
  const rooms = new Map<string, Room>();
  const socketToPeer = new Map<WebSocket, ConnectedPeer>();

  const httpServer = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ok',
          activeRooms: rooms.size,
          connectedClients: socketToPeer.size
        })
      );
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('HKMahjong Online Multiplayer WebSocket Server\n');
  });

  const wss = new WebSocketServer({ server: httpServer });

  function buildPeerList(room: Room): PeerDescriptor[] {
    return Array.from(room.peers.values()).map((p) => ({
      peerId: p.peerId,
      displayName: p.displayName,
      isHost: p.peerId === room.hostPeerId
    }));
  }

  function listPublicRooms(): PublicRoomListing[] {
    const list: PublicRoomListing[] = [];
    for (const room of rooms.values()) {
      if (room.isPublic && room.peers.size < 4) {
        const host = room.peers.get(room.hostPeerId);
        list.push({
          roomCode: room.code,
          hostName: host?.displayName ?? '房主',
          playerCount: room.peers.size,
          ruleSummary: room.ruleSummary
        });
      }
    }
    return list;
  }

  function leaveCurrentRoom(peer: ConnectedPeer): void {
    if (!peer.roomCode) return;
    const room = rooms.get(peer.roomCode);
    peer.roomCode = null;
    if (!room) return;

    room.peers.delete(peer.peerId);
    for (const other of room.peers.values()) {
      sendJSON(other.socket, {
        type: 'peer_left',
        roomCode: room.code,
        peerId: peer.peerId
      });
    }

    if (room.peers.size === 0) {
      rooms.delete(room.code);
      return;
    }

    if (room.hostPeerId === peer.peerId) {
      const nextHost = room.peers.values().next().value;
      if (nextHost) {
        room.hostPeerId = nextHost.peerId;
        for (const member of room.peers.values()) {
          sendJSON(member.socket, {
            type: 'host_migrated',
            roomCode: room.code,
            peerId: nextHost.peerId
          });
        }
      }
    }
  }

  function ensurePeer(socket: WebSocket, packet: ClientPacket): ConnectedPeer {
    const existing = socketToPeer.get(socket);
    if (existing) {
      if (packet.displayName) existing.displayName = packet.displayName;
      return existing;
    }
    const peer: ConnectedPeer = {
      peerId: packet.peerId || `peer-${Math.random().toString(36).slice(2, 10)}`,
      displayName: packet.displayName || '雀友',
      socket,
      roomCode: null
    };
    socketToPeer.set(socket, peer);
    return peer;
  }

  function createRoomFor(peer: ConnectedPeer, isPublic: boolean, ruleSummary: string): Room {
    leaveCurrentRoom(peer);
    const code = generateRoomCode(new Set(rooms.keys()));
    const room: Room = {
      code,
      hostPeerId: peer.peerId,
      isPublic,
      ruleSummary,
      peers: new Map([[peer.peerId, peer]])
    };
    rooms.set(code, room);
    peer.roomCode = code;

    sendJSON(peer.socket, {
      type: 'room_joined',
      roomCode: code,
      isHost: true,
      peers: buildPeerList(room)
    });
    return room;
  }

  function joinRoomFor(peer: ConnectedPeer, roomCode: string): void {
    const room = rooms.get(roomCode.toUpperCase());
    if (!room) {
      sendJSON(peer.socket, { type: 'error', message: `找不到房間 ${roomCode}` });
      return;
    }
    if (room.peers.size >= 4 && !room.peers.has(peer.peerId)) {
      sendJSON(peer.socket, { type: 'error', message: '房間已滿（4/4）' });
      return;
    }

    leaveCurrentRoom(peer);
    room.peers.set(peer.peerId, peer);
    peer.roomCode = room.code;

    sendJSON(peer.socket, {
      type: 'room_joined',
      roomCode: room.code,
      isHost: room.hostPeerId === peer.peerId,
      peers: buildPeerList(room)
    });

    for (const other of room.peers.values()) {
      if (other.peerId !== peer.peerId) {
        sendJSON(other.socket, {
          type: 'peer_joined',
          roomCode: room.code,
          peerId: peer.peerId,
          displayName: peer.displayName
        });
      }
    }
  }

  wss.on('connection', (socket) => {
    socket.on('message', (raw) => {
      let packet: ClientPacket;
      try {
        packet = JSON.parse(raw.toString('utf8')) as ClientPacket;
      } catch {
        sendJSON(socket, { type: 'error', message: 'Invalid JSON packet' });
        return;
      }

      const peer = ensurePeer(socket, packet);

      switch (packet.type) {
        case 'create_room': {
          createRoomFor(
            peer,
            packet.isPublic ?? true,
            packet.ruleSummary ?? '花牌144張・三番起糊'
          );
          break;
        }

        case 'join_room': {
          if (!packet.roomCode) {
            sendJSON(socket, { type: 'error', message: '請輸入房間碼' });
            return;
          }
          joinRoomFor(peer, packet.roomCode);
          break;
        }

        case 'quick_match': {
          const openPublic = Array.from(rooms.values()).find(
            (r) => r.isPublic && r.peers.size < 4 && !r.peers.has(peer.peerId)
          );
          if (openPublic) {
            joinRoomFor(peer, openPublic.code);
          } else {
            createRoomFor(peer, true, packet.ruleSummary ?? '花牌144張・三番起糊');
          }
          break;
        }

        case 'list_rooms': {
          sendJSON(socket, {
            type: 'rooms_list',
            rooms: listPublicRooms()
          });
          break;
        }

        case 'relay': {
          if (!peer.roomCode || !packet.targetPeerId || !packet.payloadBase64) return;
          const room = rooms.get(peer.roomCode);
          const target = room?.peers.get(packet.targetPeerId);
          if (target) {
            sendJSON(target.socket, {
              type: 'relay',
              roomCode: peer.roomCode,
              fromPeerId: peer.peerId,
              payloadBase64: packet.payloadBase64
            });
          }
          break;
        }

        case 'broadcast': {
          if (!peer.roomCode || !packet.payloadBase64) return;
          const room = rooms.get(peer.roomCode);
          if (!room) return;
          for (const other of room.peers.values()) {
            if (other.peerId !== peer.peerId) {
              sendJSON(other.socket, {
                type: 'relay',
                roomCode: peer.roomCode,
                fromPeerId: peer.peerId,
                payloadBase64: packet.payloadBase64
              });
            }
          }
          break;
        }

        default:
          sendJSON(socket, { type: 'error', message: `Unknown packet type: ${packet.type}` });
      }
    });

    socket.on('close', () => {
      const peer = socketToPeer.get(socket);
      if (peer) {
        leaveCurrentRoom(peer);
        socketToPeer.delete(socket);
      }
    });
  });

  return {
    httpServer,
    wss,
    start(): Promise<number> {
      return new Promise((resolve) => {
        httpServer.listen(port, () => {
          const addr = httpServer.address();
          const boundPort = typeof addr === 'object' && addr ? addr.port : port;
          resolve(boundPort);
        });
      });
    },
    stop(): Promise<void> {
      return new Promise((resolve) => {
        wss.close(() => {
          httpServer.close(() => resolve());
        });
      });
    }
  };
}

// Run standalone when invoked directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT ?? 8080);
  const srv = createMahjongServer(port);
  srv.start().then((bound) => {
    console.log(`[HKMahjong Server] Listening on ws://0.0.0.0:${bound} (health: /health)`);
  });
}
