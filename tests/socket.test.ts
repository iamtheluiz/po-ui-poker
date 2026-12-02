import assert from 'node:assert/strict';
import { test } from 'node:test';
import { io as ioClient, type Socket } from 'socket.io-client';
import { createAppServer } from '../server/app.js';
import type {
  Ack,
  ClientToServerEvents,
  Joined,
  ReactionEvent,
  ServerToClientEvents,
  Snapshot,
} from '../shared/protocol.js';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

function emit<T>(socket: Client, event: string, payload?: unknown): Promise<Ack<T>> {
  const send = socket.emit.bind(socket) as unknown as (
    event: string,
    ...args: unknown[]
  ) => void;
  return new Promise(resolve => {
    const timeout = setTimeout(() => resolve({ ok: false, error: 'timeout' }), 3000);
    const done = (result: Ack<T>) => {
      clearTimeout(timeout);
      resolve(result);
    };
    if (payload === undefined) send(event, done);
    else send(event, payload, done);
  });
}

function waitConnect(socket: Client): Promise<void> {
  if (socket.connected) return Promise.resolve();
  return new Promise(resolve => socket.once('connect', () => resolve()));
}

function waitState(socket: Client, predicate: (snapshot: Snapshot) => boolean): Promise<Snapshot> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off('room:state', handler);
      reject(new Error('timeout waiting for state'));
    }, 3000);
    const handler = (snapshot: Snapshot) => {
      if (!predicate(snapshot)) return;
      clearTimeout(timeout);
      socket.off('room:state', handler);
      resolve(snapshot);
    };
    socket.on('room:state', handler);
  });
}

test('two clients play a full round over socket.io', async () => {
  const server = createAppServer();
  await new Promise<void>(resolve => server.httpServer.listen(0, resolve));
  const address = server.httpServer.address();
  assert.ok(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}`;

  const host = ioClient(url, { transports: ['websocket'], forceNew: true }) as Client;
  const voter = ioClient(url, { transports: ['websocket'], forceNew: true }) as Client;

  try {
    await Promise.all([waitConnect(host), waitConnect(voter)]);

    const created = await emit<Joined>(host, 'room:create', {
      name: 'Host',
      deckId: 'fibonacci',
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const code = created.data.snapshot.room.code;
    const joined = await emit<Joined>(voter, 'room:join', { code, name: 'Voter' });
    assert.equal(joined.ok, true);
    if (!joined.ok) return;

    const deniedIssue = await emit<null>(voter, 'issue:add', { title: 'Só o host adiciona' });
    assert.equal(deniedIssue.ok, false);

    const addedIssue = await emit<null>(host, 'issue:add', { title: 'Checkout' });
    assert.equal(addedIssue.ok, true);

    const timerStarted = await emit<null>(host, 'timer:start', { mode: 'stopwatch' });
    assert.equal(timerStarted.ok, true);
    const timerView = await waitState(
      voter,
      snapshot => snapshot.room.timer?.mode === 'stopwatch' && snapshot.room.timer.running,
    );
    assert.equal(timerView.room.timer?.mode, 'stopwatch');

    const voterId = joined.data.snapshot.youId;
    const hostSawVote = waitState(
      host,
      snapshot =>
        snapshot.room.participants.find(participant => participant.name === 'Voter')?.hasVoted ===
        true,
    );
    const voterSawVote = waitState(
      voter,
      snapshot =>
        snapshot.room.participants.find(participant => participant.id === voterId)?.vote === '5',
    );

    const voted = await emit<null>(voter, 'room:vote', { value: '5' });
    assert.equal(voted.ok, true);

    const [hostView, voterView] = await Promise.all([hostSawVote, voterSawVote]);
    assert.equal(hostView.room.participants.find(participant => participant.id === voterId)?.vote, undefined);
    assert.equal(voterView.room.participants.find(participant => participant.id === voterId)?.vote, '5');

    const voterSawReveal = waitState(voter, snapshot => snapshot.room.revealed);
    const revealed = await emit<null>(host, 'room:reveal');
    assert.equal(revealed.ok, true);

    const revealedView = await voterSawReveal;
    assert.equal(
      revealedView.room.participants.find(participant => participant.id === voterId)?.vote,
      '5',
    );
    assert.equal(revealedView.room.timer?.running, false);

    const reaction = new Promise<ReactionEvent>(resolve => voter.once('reaction', resolve));
    const reacted = await emit<null>(host, 'reaction', { emoji: '🔥', targetId: voterId });
    assert.equal(reacted.ok, true);

    const event = await reaction;
    assert.equal(event.emoji, '🔥');
    assert.equal(event.fromName, 'Host');
    assert.equal(event.targetId, voterId);

    // Sem limite de reações: oito seguidas têm que passar (antes o limite era 5/10s).
    for (let index = 0; index < 8; index++) {
      const extra = await emit<null>(host, 'reaction', { emoji: '🎉', targetId: voterId });
      assert.equal(extra.ok, true);
    }

    const kicked = new Promise<{ code: string }>(resolve =>
      voter.once('room:kicked', resolve),
    );
    const kickAck = await emit<null>(host, 'room:remove', { participantId: voterId });
    assert.equal(kickAck.ok, true);
    assert.equal((await kicked).code, code);
  } finally {
    host.disconnect();
    voter.disconnect();
    await server.close();
  }
});
