import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createMahjongServer } from './server.js';

function connectClient(url: string): Promise<{ ws: WebSocket; nextMessage: () => Promise<Record<string, unknown>> }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue: Record<string, unknown>[] = [];
    const waiters: Array<(msg: Record<string, unknown>) => void> = [];

    ws.on('message', (raw) => {
      const parsed = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
      const waiter = waiters.shift();
      if (waiter) {
        waiter(parsed);
      } else {
        queue.push(parsed);
      }
    });

    ws.once('open', () => {
      resolve({
        ws,
        nextMessage: () =>
          new Promise((res) => {
            const queued = queue.shift();
            if (queued) {
              res(queued);
            } else {
              waiters.push(res);
            }
          })
      });
    });

    ws.once('error', reject);
  });
}

test('Room creation, join, private per-seat relay, broadcast, and host migration', async () => {
  const srv = createMahjongServer(0);
  const port = await srv.start();
  const url = `ws://127.0.0.1:${port}`;

  try {
    const host = await connectClient(url);
    const guest1 = await connectClient(url);
    const guest2 = await connectClient(url);

    // 1. Host creates a public room
    host.ws.send(JSON.stringify({
      type: 'create_room',
      peerId: 'p-host',
      displayName: '東家房主',
      isPublic: true,
      ruleSummary: '花牌144張・三番起糊'
    }));
    const created = await host.nextMessage();
    assert.equal(created.type, 'room_joined');
    assert.equal(created.isHost, true);
    const roomCode = created.roomCode as string;
    assert.equal(roomCode.length, 6);

    // 2. Guest 1 lists public rooms & joins by room code
    guest1.ws.send(JSON.stringify({ type: 'list_rooms', peerId: 'p-g1' }));
    const listMsg = await guest1.nextMessage();
    assert.equal(listMsg.type, 'rooms_list');
    assert.equal((listMsg.rooms as Array<{ roomCode: string }>)[0].roomCode, roomCode);

    guest1.ws.send(JSON.stringify({
      type: 'join_room',
      roomCode,
      peerId: 'p-g1',
      displayName: '南家阿強'
    }));
    const g1Joined = await guest1.nextMessage();
    assert.equal(g1Joined.type, 'room_joined');
    assert.equal(g1Joined.isHost, false);
    const hostSawG1 = await host.nextMessage();
    assert.equal(hostSawG1.type, 'peer_joined');
    assert.equal(hostSawG1.peerId, 'p-g1');

    // 3. Guest 2 quick-matches directly into the open room
    guest2.ws.send(JSON.stringify({
      type: 'quick_match',
      peerId: 'p-g2',
      displayName: '西家阿珍'
    }));
    const g2Joined = await guest2.nextMessage();
    assert.equal(g2Joined.type, 'room_joined');
    assert.equal(g2Joined.roomCode, roomCode);
    await host.nextMessage();   // peer_joined p-g2
    await guest1.nextMessage(); // peer_joined p-g2

    // 4. Private targeted relay (Host sends private hand ONLY to Guest 1; Guest 2 must NOT receive it)
    const secretPayload = Buffer.from(JSON.stringify({ hand: ['1萬', '9萬'] })).toString('base64');
    host.ws.send(JSON.stringify({
      type: 'relay',
      roomCode,
      peerId: 'p-host',
      targetPeerId: 'p-g1',
      payloadBase64: secretPayload
    }));
    const g1Private = await guest1.nextMessage();
    assert.equal(g1Private.type, 'relay');
    assert.equal(g1Private.fromPeerId, 'p-host');
    assert.equal(g1Private.payloadBase64, secretPayload);

    // 5. Broadcast reaches both guests (verifying Guest 2 did NOT receive the earlier private message first)
    const publicPayload = Buffer.from(JSON.stringify({ announcement: '碰!' })).toString('base64');
    host.ws.send(JSON.stringify({
      type: 'broadcast',
      roomCode,
      peerId: 'p-host',
      payloadBase64: publicPayload
    }));
    const g1Pub = await guest1.nextMessage();
    const g2Pub = await guest2.nextMessage();
    assert.equal(g1Pub.payloadBase64, publicPayload);
    assert.equal(g2Pub.payloadBase64, publicPayload);

    // 6. Host disconnects -> remaining guests receive peer_left and host_migrated
    host.ws.close();
    const g1Left = await guest1.nextMessage();
    assert.equal(g1Left.type, 'peer_left');
    assert.equal(g1Left.peerId, 'p-host');
    const g1Migrated = await guest1.nextMessage();
    assert.equal(g1Migrated.type, 'host_migrated');
    assert.equal(g1Migrated.peerId, 'p-g1');

    guest1.ws.close();
    guest2.ws.close();
  } finally {
    await srv.stop();
  }
});
