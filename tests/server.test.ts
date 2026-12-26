import { after, afterEach, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { io as createClient, type Socket as ClientSocket } from 'socket.io-client';
import { startServer, resetServerStateForTests, type ApexServerHandle } from '../server.ts';

let server: ApexServerHandle;
const clients: ClientSocket[] = [];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectClient(): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(`http://127.0.0.1:${server.port}`, {
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
      timeout: 3000,
    });
    clients.push(socket);
    const timer = setTimeout(() => reject(new Error('connect timeout')), 4000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitFor<T = any>(
  socket: ClientSocket,
  event: string,
  predicate: (payload: T) => boolean = () => true,
  timeoutMs = 4000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`timeout waiting for ${event}`));
    }, timeoutMs);
    const handler = (payload: T) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

function emitJoin(socket: ClientSocket, playerName: string, roomId = 'APEX-1'): void {
  socket.emit('lobby:join', {
    roomId,
    playerName,
    carModel: 'viper',
    paintColor: '#ff2e55',
    upgrades: { engine: 1, turbo: 1, handling: 1, armor: 1 },
  });
}

before(async () => {
  server = await startServer({ port: 0, serveFrontend: false });
});

after(async () => {
  for (const client of clients.splice(0)) client.disconnect();
  await server.close();
});

beforeEach(() => {
  resetServerStateForTests();
});

afterEach(async () => {
  for (const client of clients.splice(0)) {
    client.removeAllListeners();
    client.disconnect();
  }
  await sleep(30);
});

test('bad socket payloads never crash the server and sanitize into defaults', async () => {
  const socket = await connectClient();

  socket.emit('lobby:join' as any, null);
  socket.emit('lobby:join' as any, 'not-an-object');
  socket.emit('lobby:join' as any, 42);
  socket.emit('chat:send' as any, null);
  socket.emit('chat:send' as any, { text: { nested: true } });
  socket.emit('presence:sync' as any, null);
  socket.emit('presence:sync' as any, { uid: [], email: {}, playerName: 7, idToken: 5 });
  socket.emit('lobby:update_car' as any, null);
  socket.emit('lobby:update_car' as any, { playerName: {}, carModel: 5, paintColor: [] });
  socket.emit('arena:join_next' as any, null);
  socket.emit('race:start' as any, null);
  socket.emit('race:finished' as any, null);
  socket.emit('race:cup_submit_standings' as any, null);
  socket.emit('admin:kick_player' as any, { targetId: { x: 1 } });
  await sleep(80);

  socket.emit('lobby:join' as any, {
    roomId: 42,
    playerName: { bad: true },
    carModel: [],
    paintColor: null,
    upgrades: 'bad',
  });
  const state = await waitFor<any>(socket, 'lobby:state', (s) => s.roomId === 'APEX-1');
  assert.equal(state.players[0].name, 'RACER');
  assert.equal(state.players[0].paintColor, '#ff3b5c');
  assert.deepEqual(state.players[0].upgrades, { engine: 1, turbo: 1, handling: 1, armor: 1 });

  const res = await fetch(`http://127.0.0.1:${server.port}/api/health`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as { ok: boolean };
  assert.equal(body.ok, true);
  assert.equal(socket.connected, true);
});

test('chat queues messages sent inside 320ms instead of dropping them', async () => {
  const socket = await connectClient();
  emitJoin(socket, 'Chatter');
  await waitFor<any>(socket, 'lobby:state', (s) => s.players.some((p: any) => p.name === 'Chatter'));

  const received: Array<{ text: string; at: number }> = [];
  socket.on('chat:message', (msg: any) => {
    if (msg.senderId === socket.id) received.push({ text: msg.text, at: Date.now() });
  });
  socket.emit('chat:send', { text: 'first' });
  socket.emit('chat:send', { text: 'second' });
  socket.emit('chat:send', { text: 'third' });

  const deadline = Date.now() + 2500;
  while (received.length < 3 && Date.now() < deadline) {
    await sleep(25);
  }
  assert.deepEqual(
    received.map((m) => m.text),
    ['first', 'second', 'third'],
  );
  assert.ok(received[1].at - received[0].at >= 220, `expected throttle spacing, got ${received[1].at - received[0].at}ms`);
  assert.ok(received[2].at - received[1].at >= 220, `expected throttle spacing, got ${received[2].at - received[1].at}ms`);
});

test('name king347 or spoofed creator email gets no server admin without a verified token', async () => {
  const socket = await connectClient();
  socket.emit('presence:sync', {
    uid: 'fake-uid',
    playerName: 'king347',
    email: 'lukas.raganitsch@icloud.com',
    screen: 'title',
  });
  await sleep(100);

  const dirPromise = waitFor<any>(
    socket,
    'presence:directory',
    (p) => Array.isArray(p.players) && p.players.some((pl: any) => pl.socketId === socket.id),
  );
  socket.emit('presence:request_directory');
  const dir = await dirPromise;
  const self = dir.players.find((p: any) => p.socketId === socket.id);
  assert.equal(self.isAdmin, false);

  let gotAdminList = false;
  const onAdminList = () => {
    gotAdminList = true;
  };
  socket.on('admin:players_list', onAdminList);
  socket.emit('admin:request_players');
  await sleep(180);
  assert.equal(gotAdminList, false);
  socket.off('admin:players_list', onAdminList);
});

test('non-host race:start is rejected with a notice and the host can still start', async () => {
  const host = await connectClient();
  const guest = await connectClient();
  emitJoin(host, 'Host');
  await waitFor<any>(host, 'lobby:state', (s) => s.players.some((p: any) => p.name === 'Host'));
  emitJoin(guest, 'Guest');
  const twoPlayers = await waitFor<any>(guest, 'lobby:state', (s) => s.players.length === 2);
  assert.equal(twoPlayers.hostId, host.id);

  host.emit('arena:vote_map', { mapId: 'canyon' });
  await sleep(40);
  const noticePromise = waitFor<any>(guest, 'arena:notice', (p) => /host/i.test(String(p.text)));
  guest.emit('race:start', {});
  const notice = await noticePromise;
  assert.match(notice.text, /Only the room host/i);

  let guestStartedEarly = false;
  guest.once('race:started', () => {
    guestStartedEarly = true;
  });
  await sleep(100);
  assert.equal(guestStartedEarly, false);

  const startedPromise = waitFor<any>(host, 'race:started');
  host.emit('race:start', {});
  const started = await startedPromise;
  assert.equal(started.roomId, 'APEX-1');
});

test('race:finished claim for another racer id is rejected (anti-spoof)', async () => {
  const host = await connectClient();
  emitJoin(host, 'Host');
  await waitFor<any>(host, 'lobby:state', (s) => s.players.some((p: any) => p.name === 'Host'));
  const originalHostId = host.id;

  host.emit('arena:vote_map', { mapId: 'canyon' });
  const startedPromise = waitFor<any>(host, 'race:started');
  host.emit('race:start', {});
  const started = await startedPromise;

  const reconnected = await connectClient();
  emitJoin(reconnected, 'Host');
  await sleep(40);
  reconnected.emit('race:finished', { racerId: originalHostId, roomId: started.roomId });
  // Host is still racing: no join window may open from the spoofed claim.
  const spoofOpened = await Promise.race([
    waitFor<any>(host, 'arena:state', (s) => s.phase === 'joining').then(() => true),
    sleep(300).then(() => false),
  ]);
  assert.equal(spoofOpened, false);
  // The host's own finish report still opens the join window.
  const joiningPromise = waitFor<any>(host, 'arena:state', (s) => s.phase === 'joining');
  host.emit('race:finished', {});
  const joining = await joiningPromise;
  assert.equal(joining.phase, 'joining');
});

test('cup standings reject duplicate submissions and duplicate ids in one round', async () => {
  const host = await connectClient();
  emitJoin(host, 'Host');
  await waitFor<any>(host, 'lobby:state', (s) => s.players.some((p: any) => p.name === 'Host'));

  host.emit('arena:set_mode', { mode: 'cup', aiDifficulty: 'pro' });
  host.emit('arena:vote_map', { mapId: 'canyon' });
  const startedPromise = waitFor<any>(host, 'race:started');
  host.emit('race:start', {});
  await startedPromise;

  const cupPromise = waitFor<any>(host, 'cup:state');
  host.emit('race:cup_submit_standings', {
    standings: [
      { id: 'racer-a', name: 'Host', place: 1, paintColor: '#ff0000' },
      { id: 'racer-a', name: 'Host', place: 2, paintColor: '#ff0000' },
      { id: 'racer-b', name: 'KAIRO-X', place: 2, paintColor: '#00ff00' },
    ],
  });
  const cup = await cupPromise;
  assert.deepEqual(
    cup.standings.map((s: any) => [s.id, s.points]),
    [
      ['racer-a', 10],
      ['racer-b', 7],
    ],
  );

  let extraCupState = false;
  const onCup = () => {
    extraCupState = true;
  };
  host.on('cup:state', onCup);
  host.emit('race:cup_submit_standings', {
    standings: [{ id: 'racer-a', name: 'Host', place: 1, paintColor: '#ff0000' }],
  });
  await sleep(180);
  assert.equal(extraCupState, false);
  host.off('cup:state', onCup);
});
