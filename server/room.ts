import { randomInt, randomUUID } from 'node:crypto';
import { deckValues, isDeckId, type DeckId } from '../shared/decks.js';
import type {
  CreatePayload,
  IssueResult,
  JoinPayload,
  PublicRoom,
  PublicRoomTimer,
  Snapshot,
  TimerStartPayload,
} from '../shared/protocol.js';
import { computeStats, mostVoted } from '../shared/stats.js';

export class RuleError extends Error {}

export interface Participant {
  id: string;
  token: string;
  name: string;
  socketId?: string;
  online: boolean;
  isHost: boolean;
  vote?: string;
  joinedAt: number;
}

export interface Issue {
  id: string;
  title: string;
  estimate?: string;
  result?: IssueResult;
}

export interface RoomTimer {
  mode: PublicRoomTimer['mode'];
  durationMs?: number;
  baseMs: number;
  startedAt?: number;
  running: boolean;
}

export interface Room {
  code: string;
  deckId: DeckId;
  deck: string[];
  hostId: string;
  participants: Participant[];
  issues: Issue[];
  currentIssueId?: string;
  revealed: boolean;
  round: number;
  locked: boolean;
  timer?: RoomTimer;
  version: number;
  createdAt: number;
  updatedAt: number;
}

const rooms = new Map<string, Room>();
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PARTICIPANTS = 50;

function requireText(value: unknown, label: string, max: number): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > max) {
    throw new RuleError(`${label} deve ter de 1 a ${max} caracteres`);
  }
  return text;
}

function normalizeCode(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

function newCode(): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let index = 0; index < 6; index++) {
      code += ALPHABET[randomInt(ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  throw new RuleError('Não foi possível gerar um código de sala');
}

function touch(room: Room): void {
  room.version += 1;
  room.updatedAt = Date.now();
}

function addParticipant(room: Room, name: string, token?: string, isHost = false): Participant {
  if (room.participants.length >= MAX_PARTICIPANTS) {
    throw new RuleError('A sala está cheia (50 participantes)');
  }
  const participant: Participant = {
    id: randomUUID(),
    token: token ?? randomUUID(),
    name,
    online: true,
    isHost,
    joinedAt: Date.now(),
  };
  room.participants.push(participant);
  touch(room);
  return participant;
}

export function createRoom(payload: CreatePayload): { room: Room; participant: Participant } {
  const name = requireText(payload?.name, 'Nome', 40);
  if (!isDeckId(payload?.deckId)) throw new RuleError('Deck inválido');
  const deck = deckValues(payload.deckId, payload.customValues);
  if (!deck) throw new RuleError('Deck personalizado inválido (2 a 20 cartas, até 8 caracteres)');

  const room: Room = {
    code: newCode(),
    deckId: payload.deckId,
    deck,
    hostId: '',
    participants: [],
    issues: [],
    revealed: false,
    round: 1,
    locked: false,
    version: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const participant = addParticipant(room, name, undefined, true);
  room.hostId = participant.id;
  rooms.set(room.code, room);
  return { room, participant };
}

export function getRoom(code: string): Room | undefined {
  return rooms.get(normalizeCode(code));
}

export function joinRoom(payload: JoinPayload): { room: Room; participant: Participant } {
  const room = getRoom(payload?.code);
  if (!room) throw new RuleError('Sala não encontrada');

  if (payload.token) {
    const existing = room.participants.find(participant => participant.token === payload.token);
    if (existing) {
      return { room, participant: existing };
    }
  }

  if (room.locked) throw new RuleError('Sala bloqueada pelo host');

  const participant = addParticipant(room, requireText(payload?.name, 'Nome', 40));
  return { room, participant };
}

export function bindParticipant(room: Room, participantId: string, socketId: string): void {
  const participant = room.participants.find(item => item.id === participantId);
  if (!participant) throw new RuleError('Participante não encontrado');
  participant.socketId = socketId;
  participant.online = true;
  touch(room);
}

export function unbindParticipant(room: Room, participantId: string, socketId: string): boolean {
  const participant = room.participants.find(item => item.id === participantId);
  if (!participant || participant.socketId !== socketId) return false;
  participant.socketId = undefined;
  participant.online = false;
  touch(room);
  return true;
}

export function transferHost(room: Room): void {
  if (room.participants.some(participant => participant.isHost && participant.online)) return;
  const next = room.participants
    .filter(participant => participant.online)
    .sort((a, b) => a.joinedAt - b.joinedAt)[0];
  if (!next) return;

  for (const participant of room.participants) participant.isHost = false;
  next.isHost = true;
  room.hostId = next.id;
  touch(room);
}

export function removeParticipant(room: Room, participantId: string): boolean {
  const participant = room.participants.find(item => item.id === participantId);
  if (!participant) return false;
  room.participants = room.participants.filter(item => item.id !== participantId);
  if (participant.isHost) {
    room.hostId = '';
    transferHost(room);
  }
  touch(room);
  if (!room.participants.length) {
    rooms.delete(room.code);
    return true;
  }
  return false;
}

function mustParticipant(room: Room, participantId: string): Participant {
  const participant = room.participants.find(item => item.id === participantId);
  if (!participant) throw new RuleError('Você não está nesta sala');
  return participant;
}

function mustHost(room: Room, participantId: string): Participant {
  const participant = mustParticipant(room, participantId);
  if (!participant.isHost) throw new RuleError('Apenas o host pode fazer isso');
  return participant;
}

function timerElapsed(timer: RoomTimer): number {
  return timer.running ? Math.max(0, Date.now() - (timer.startedAt ?? Date.now())) : 0;
}

function timerView(timer: RoomTimer): PublicRoomTimer {
  const elapsed = timerElapsed(timer);
  if (timer.mode === 'countdown') {
    return {
      mode: 'countdown',
      durationMs: timer.durationMs ?? 0,
      remainingMs: Math.max(0, timer.baseMs - elapsed),
      running: timer.running,
    };
  }
  return { mode: 'stopwatch', elapsedMs: timer.baseMs + elapsed, running: timer.running };
}

function stopTimer(room: Room): void {
  const timer = room.timer;
  if (!timer?.running) return;
  const elapsed = timerElapsed(timer);
  timer.baseMs =
    timer.mode === 'countdown'
      ? Math.max(0, timer.baseMs - elapsed)
      : timer.baseMs + elapsed;
  timer.running = false;
  timer.startedAt = undefined;
}

function clearTimer(room: Room): void {
  room.timer = undefined;
}

export function setRoomLocked(room: Room, participantId: string, locked: unknown): void {
  mustHost(room, participantId);
  const next = Boolean(locked);
  if (room.locked === next) return;
  room.locked = next;
  touch(room);
}

export function transferHostTo(
  room: Room,
  participantId: string,
  targetId: string,
): Participant {
  mustHost(room, participantId);
  const target = room.participants.find(participant => participant.id === targetId);
  if (!target) throw new RuleError('Participante não encontrado');
  if (!target.online) throw new RuleError('Só é possível transferir para alguém online');
  if (target.id === participantId) return target;

  for (const participant of room.participants) participant.isHost = false;
  target.isHost = true;
  room.hostId = target.id;
  touch(room);
  return target;
}

export function kickParticipant(
  room: Room,
  participantId: string,
  targetId: string,
): Participant {
  mustHost(room, participantId);
  if (participantId === targetId) {
    throw new RuleError('Transfira o host antes de remover a si mesmo');
  }
  const target = room.participants.find(participant => participant.id === targetId);
  if (!target) throw new RuleError('Participante não encontrado');
  room.participants = room.participants.filter(participant => participant.id !== targetId);
  touch(room);
  return target;
}

export function startTimer(
  room: Room,
  participantId: string,
  payload: TimerStartPayload,
): void {
  mustHost(room, participantId);
  if (!room.currentIssueId) throw new RuleError('Selecione uma história antes de iniciar o timer');
  if (room.timer?.running) throw new RuleError('O timer já está em andamento');

  const now = Date.now();
  if (payload?.mode === 'stopwatch') {
    room.timer = { mode: 'stopwatch', baseMs: 0, startedAt: now, running: true };
  } else if (payload?.mode === 'countdown') {
    const durationMs = Number(payload.durationMs);
    if (!Number.isFinite(durationMs) || durationMs < 30_000 || durationMs > 30 * 60_000) {
      throw new RuleError('Duração do timer inválida');
    }
    room.timer = {
      mode: 'countdown',
      durationMs,
      baseMs: durationMs,
      startedAt: now,
      running: true,
    };
  } else {
    throw new RuleError('Modo de timer inválido');
  }
  touch(room);
}

export function pauseTimer(room: Room, participantId: string): void {
  mustHost(room, participantId);
  if (!room.timer) throw new RuleError('O timer não foi iniciado');
  if (!room.timer.running) return;
  stopTimer(room);
  touch(room);
}

export function resumeTimer(room: Room, participantId: string): void {
  mustHost(room, participantId);
  const timer = room.timer;
  if (!timer) throw new RuleError('O timer não foi iniciado');
  if (timer.running) return;
  timer.startedAt = Date.now();
  timer.running = true;
  touch(room);
}

export function resetTimer(room: Room, participantId: string): void {
  mustHost(room, participantId);
  if (!room.timer) return;
  clearTimer(room);
  touch(room);
}

function resetRound(room: Room): void {
  for (const participant of room.participants) participant.vote = undefined;
  room.revealed = false;
  room.round += 1;
}

export function castVote(room: Room, participantId: string, value: unknown): void {
  const participant = mustParticipant(room, participantId);
  if (room.revealed) throw new RuleError('A rodada já foi revelada');
  if (typeof value !== 'string' || !room.deck.includes(value)) {
    throw new RuleError('Carta inválida');
  }
  participant.vote = value;
  touch(room);
}

export function revealVotes(room: Room, participantId: string): void {
  mustHost(room, participantId);
  if (room.revealed) throw new RuleError('A rodada já foi revelada');

  const current = room.issues.find(issue => issue.id === room.currentIssueId);
  const votes = room.participants
    .map(participant => participant.vote)
    .filter((vote): vote is string => Boolean(vote));
  if (current) {
    const stats = computeStats(votes, room.deck);
    const estimate = mostVoted(votes, room.deck);
    if (estimate) current.estimate = estimate;
    if (votes.length) {
      current.result = {
        estimate,
        average: stats.average,
        median: stats.median,
        consensus: stats.consensus,
        votes: stats.count,
      };
    }
  }

  stopTimer(room);
  room.revealed = true;
  touch(room);
}

export function nextRound(room: Room, participantId: string): void {
  mustHost(room, participantId);
  clearTimer(room);
  resetRound(room);
  touch(room);
}

export function addIssue(room: Room, participantId: string, title: unknown): void {
  mustHost(room, participantId);
  const issue: Issue = { id: randomUUID(), title: requireText(title, 'História', 200) };
  room.issues.push(issue);
  if (!room.currentIssueId) {
    room.currentIssueId = issue.id;
    clearTimer(room);
    // Só reinicia a rodada se já havia votos ou revelação; começar a primeira história não é uma rodada nova.
    if (room.revealed || room.participants.some(participant => participant.vote)) resetRound(room);
  }
  touch(room);
}

export function selectIssue(room: Room, participantId: string, issueId: unknown): void {
  mustHost(room, participantId);
  const issue = room.issues.find(item => item.id === issueId);
  if (!issue) throw new RuleError('História não encontrada');
  room.currentIssueId = issue.id;
  clearTimer(room);
  resetRound(room);
  touch(room);
}

export function deleteIssue(room: Room, participantId: string, issueId: unknown): void {
  mustHost(room, participantId);
  if (!room.issues.some(item => item.id === issueId)) throw new RuleError('História não encontrada');
  room.issues = room.issues.filter(item => item.id !== issueId);
  if (room.currentIssueId === issueId) {
    room.currentIssueId = room.issues[0]?.id;
    clearTimer(room);
    resetRound(room);
  }
  touch(room);
}

export function snapshot(room: Room, viewerId: string): Snapshot {
  const publicRoom: PublicRoom = {
    code: room.code,
    deckId: room.deckId,
    deck: [...room.deck],
    revealed: room.revealed,
    round: room.round,
    hostId: room.hostId,
    locked: room.locked,
    timer: room.timer ? timerView(room.timer) : undefined,
    currentIssueId: room.currentIssueId,
    issues: room.issues.map(issue => ({
      ...issue,
      result: issue.result ? { ...issue.result } : undefined,
    })),
    participants: room.participants.map(participant => ({
      id: participant.id,
      name: participant.name,
      online: participant.online,
      isHost: participant.isHost,
      hasVoted: Boolean(participant.vote),
      vote: room.revealed || participant.id === viewerId ? participant.vote : undefined,
    })),
    version: room.version,
  };
  return { room: publicRoom, youId: viewerId };
}

export function cleanupRooms(maxAgeMs: number, now = Date.now()): number {
  let removed = 0;
  for (const [code, room] of rooms) {
    if (now - room.updatedAt <= maxAgeMs) continue;
    if (room.participants.some(participant => participant.online)) continue;
    rooms.delete(code);
    removed += 1;
  }
  return removed;
}

export function roomCount(): number {
  return rooms.size;
}
