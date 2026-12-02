import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deckValues } from '../shared/decks.js';
import { isEmoji } from '../shared/emojis.js';
import { computeStats, mostVoted } from '../shared/stats.js';
import { RateLimiter } from '../server/rate.js';
import {
  addIssue,
  bindParticipant,
  castVote,
  cleanupRooms,
  createRoom,
  deleteIssue,
  joinRoom,
  nextRound,
  removeParticipant,
  revealVotes,
  RuleError,
  selectIssue,
  snapshot,
  transferHost,
  unbindParticipant,
} from '../server/room.js';

function setup() {
  const { room, participant: host } = createRoom({ name: 'Host', deckId: 'fibonacci' });
  const { participant: voter } = joinRoom({ code: room.code, name: 'Voter' });
  return { room, host, voter };
}

test('creates a room with a clean code and a host', () => {
  const { room, participant } = createRoom({ name: '  Ana  ', deckId: 'tshirt' });
  assert.match(room.code, /^[A-Z2-9]{6}$/);
  assert.equal(participant.name, 'Ana');
  assert.equal(participant.isHost, true);
  assert.equal(room.hostId, participant.id);
  assert.deepEqual(room.deck, ['XS', 'S', 'M', 'L', 'XL', 'XXL', '?']);
});

test('fours deck counts by 4 up to 80 and ends with coffee', () => {
  const { room } = createRoom({ name: 'Ana', deckId: 'fours' });
  assert.deepEqual(room.deck, [
    '0',
    '4',
    '8',
    '12',
    '16',
    '20',
    '24',
    '28',
    '32',
    '36',
    '40',
    '44',
    '48',
    '52',
    '56',
    '60',
    '64',
    '68',
    '72',
    '76',
    '80',
    '☕',
  ]);
});

test('rejects invalid names and custom decks', () => {
  assert.throws(() => createRoom({ name: '   ', deckId: 'fibonacci' }), RuleError);
  assert.throws(
    () => createRoom({ name: 'Ana', deckId: 'custom', customValues: ['0'] }),
    RuleError,
  );
  assert.equal(deckValues('custom', ['0', '1', '0']).length, 2);
});

test('token rejoins the same participant', () => {
  const { room, voter } = setup();
  const { participant } = joinRoom({ code: room.code, name: 'Outro nome', token: voter.token });
  assert.equal(participant.id, voter.id);
  assert.equal(participant.name, 'Voter');
});

test('votes are hidden from others until reveal', () => {
  const { room, host, voter } = setup();
  castVote(room, voter.id, '5');

  const hostView = snapshot(room, host.id).room.participants.find(p => p.id === voter.id)!;
  assert.equal(hostView.hasVoted, true);
  assert.equal(hostView.vote, undefined);

  const voterView = snapshot(room, voter.id).room.participants.find(p => p.id === voter.id)!;
  assert.equal(voterView.vote, '5');
});

test('only the host reveals and starts the next round', () => {
  const { room, host, voter } = setup();
  castVote(room, voter.id, '8');
  assert.throws(() => revealVotes(room, voter.id), RuleError);

  revealVotes(room, host.id);
  assert.equal(room.revealed, true);
  const revealed = snapshot(room, host.id).room.participants.find(p => p.id === voter.id)!;
  assert.equal(revealed.vote, '8');

  assert.throws(() => nextRound(room, voter.id), RuleError);
  nextRound(room, host.id);
  assert.equal(room.revealed, false);
  assert.equal(
    snapshot(room, voter.id).room.participants.find(p => p.id === voter.id)?.vote,
    undefined,
  );
});

test('reveal saves the most voted card as the estimate', () => {
  const { room, host, voter } = setup();
  addIssue(room, host.id, 'Checkout');
  bindParticipant(room, host.id, 'host-socket');
  bindParticipant(room, voter.id, 'voter-socket');
  castVote(room, host.id, '5');
  castVote(room, voter.id, '5');
  revealVotes(room, host.id);
  assert.equal(room.issues[0].estimate, '5');
});

test('rejects cards outside the deck and after reveal', () => {
  const { room, host, voter } = setup();
  assert.throws(() => castVote(room, voter.id, '99'), RuleError);
  castVote(room, voter.id, '3');
  revealVotes(room, host.id);
  assert.throws(() => castVote(room, voter.id, '5'), RuleError);
});

test('only the host adds issues; everyone can view them', () => {
  const { room, host, voter } = setup();
  assert.throws(() => addIssue(room, voter.id, 'Primeira'), RuleError);
  addIssue(room, host.id, 'Primeira');
  addIssue(room, host.id, 'Segunda');
  assert.equal(room.issues.length, 2);
  assert.equal(room.currentIssueId, room.issues[0].id);
  assert.equal(room.round, 1);

  assert.throws(() => selectIssue(room, voter.id, room.issues[1].id), RuleError);
  selectIssue(room, host.id, room.issues[1].id);
  assert.equal(room.currentIssueId, room.issues[1].id);

  assert.throws(() => deleteIssue(room, voter.id, room.issues[1].id), RuleError);
  deleteIssue(room, host.id, room.issues[1].id);
  assert.equal(room.issues.length, 1);
  assert.equal(room.currentIssueId, room.issues[0].id);
});

test('host moves to the oldest online participant', () => {
  const { room, host, voter } = setup();
  bindParticipant(room, host.id, 'host-socket');
  bindParticipant(room, voter.id, 'voter-socket');
  unbindParticipant(room, host.id, 'host-socket');
  transferHost(room);
  assert.equal(room.hostId, voter.id);
  assert.equal(room.participants.find(p => p.id === voter.id)?.isHost, true);
});

test('removing the last participant drops the room', () => {
  const { room, host } = setup();
  assert.equal(removeParticipant(room, host.id), false);
  assert.equal(removeParticipant(room, room.participants[0].id), true);
});

test('stats ignore non-numeric cards and detect consensus', () => {
  const deck = ['0', '1', '3', '5', '8', '?', '☕'];
  const stats = computeStats(['0', '1', '3', '5', '5', '?', '☕'], deck);
  assert.equal(stats.count, 7);
  assert.equal(stats.numericCount, 5);
  assert.equal(stats.average, 2.8);
  assert.equal(stats.median, 3);
  assert.equal(stats.consensus, false);
  assert.deepEqual(stats.distribution, [
    { value: '0', count: 1 },
    { value: '1', count: 1 },
    { value: '3', count: 1 },
    { value: '5', count: 2 },
    { value: '?', count: 1 },
    { value: '☕', count: 1 },
  ]);
  assert.equal(mostVoted(['5', '5', '3'], deck), '5');
  assert.equal(computeStats(['5', '5'], deck).consensus, true);
  assert.equal(computeStats(['5'], deck).consensus, false);
});

test('reaction whitelist includes the new options', () => {
  assert.equal(isEmoji('👀'), true);
  assert.equal(isEmoji('💰'), true);
  assert.equal(isEmoji('🎯'), true);
  assert.equal(isEmoji('🚂'), true);
  assert.equal(isEmoji('💩'), false);
  assert.equal(isEmoji('🦄'), false);
});

test('rate limiter blocks the sixth event inside the window', () => {
  const limiter = new RateLimiter();
  for (let index = 0; index < 5; index++) {
    assert.equal(limiter.take('socket', 5, 10_000, index), true);
  }
  assert.equal(limiter.take('socket', 5, 10_000, 6), false);
  assert.equal(limiter.take('socket', 5, 10_000, 10_001), true);
});

test('cleanup only drops idle rooms with everyone offline', () => {
  const { room } = setup();
  room.updatedAt = 1;
  assert.equal(cleanupRooms(0, Date.now()), 0);
  for (const participant of room.participants) participant.online = false;
  assert.equal(cleanupRooms(0, Date.now()), 1);
});
