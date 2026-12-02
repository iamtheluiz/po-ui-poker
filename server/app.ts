import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import { isEmoji } from '../shared/emojis.js';
import type {
  Ack,
  AckErr,
  ClientToServerEvents,
  CreatePayload,
  JoinPayload,
  Joined,
  LockPayload,
  ParticipantTargetPayload,
  ReactionEvent,
  ReactionPayload,
  ServerToClientEvents,
  Snapshot,
  TimerStartPayload,
  VotePayload,
  IssueAddPayload,
  IssueSelectPayload,
} from '../shared/protocol.js';
import { RateLimiter } from './rate.js';
import {
  bindParticipant,
  castVote,
  cleanupRooms,
  createRoom,
  deleteIssue,
  getRoom,
  joinRoom,
  nextRound,
  removeParticipant,
  revealVotes,
  RuleError,
  selectIssue,
  snapshot,
  startTimer,
  resumeTimer,
  pauseTimer,
  resetTimer,
  setRoomLocked,
  kickParticipant,
  transferHostTo,
  transferHost,
  unbindParticipant,
  addIssue,
  type Room,
} from './room.js';

interface SocketData {
  code?: string;
  participantId?: string;
}

const HOST_GRACE_MS = 15_000;
const ROOM_TTL_MS = 12 * 60 * 60 * 1000;

export function createAppServer() {
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = createServer(app);
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >(httpServer);
  const limiter = new RateLimiter();
  const hostTimers = new Map<string, NodeJS.Timeout>();

  app.get('/health', (_request, response) => {
    response.json({ ok: true });
  });

  const distCandidates = [
    path.join(process.cwd(), 'dist', 'po-ui-poker', 'browser'),
    path.join(process.cwd(), 'dist', 'browser'),
    path.join(process.cwd(), 'dist'),
  ];
  const dist = distCandidates.find(candidate => existsSync(path.join(candidate, 'index.html')));
  if (dist) {
    const indexHtml = readFileSync(path.join(dist, 'index.html'), 'utf8');
    app.use(express.static(dist, { index: false }));
    app.use((request, response, next) => {
      if (request.method !== 'GET' || request.path.startsWith('/socket.io')) return next();

      const host = request.get('host') ?? 'localhost';
      let origin = 'http://localhost';
      try {
        origin = new URL(`${request.protocol}://${host}`).origin;
      } catch {
        // Host inválido: mantém a origem local em vez de refletir o valor recebido.
      }

      const pageUrl = `${origin}${encodeURI(request.path)}`;
      response
        .type('html')
        .send(
          indexHtml
            .replaceAll('__ORIGIN__', origin)
            .replaceAll('__URL__', pageUrl),
        );
    });
  }

  function broadcast(room: Room): void {
    for (const participant of room.participants) {
      if (!participant.socketId) continue;
      io.sockets.sockets
        .get(participant.socketId)
        ?.emit('room:state', snapshot(room, participant.id));
    }
  }

  function fail(ack: (result: AckErr) => void, message: string): void {
    ack({ ok: false, error: message });
  }

  function errorMessage(error: unknown): string {
    if (error instanceof RuleError) return error.message;
    console.error(error);
    return 'Erro inesperado';
  }

  function allow(socket: Socket, ack: (result: AckErr) => void, key: string, limit: number): boolean {
    if (typeof ack !== 'function') return false;
    if (limiter.take(`${key}:${socket.id}`, limit, 10_000)) return true;
    fail(ack, 'Muitas ações em pouco tempo. Aguarde alguns segundos.');
    return false;
  }

  function run<T>(
    ack: (result: Ack<T>) => void,
    action: () => { room?: Room; data: T },
  ): void {
    if (typeof ack !== 'function') return;
    try {
      const { room, data } = action();
      ack({ ok: true, data });
      if (room) broadcast(room);
    } catch (error) {
      ack({ ok: false, error: errorMessage(error) });
    }
  }

  function clearHostTimer(code: string, participantId: string): void {
    const key = `${code}:${participantId}`;
    const timer = hostTimers.get(key);
    if (timer) {
      clearTimeout(timer);
      hostTimers.delete(key);
    }
  }

  function scheduleHostTransfer(room: Room, participantId: string): void {
    const participant = room.participants.find(item => item.id === participantId);
    if (!participant?.isHost) return;
    const key = `${room.code}:${participantId}`;
    clearHostTimer(room.code, participantId);
    const timer = setTimeout(() => {
      hostTimers.delete(key);
      const current = getRoom(room.code);
      const host = current?.participants.find(item => item.id === participantId);
      if (!current || !host || host.online || !host.isHost) return;
      transferHost(current);
      broadcast(current);
    }, HOST_GRACE_MS);
    timer.unref?.();
    hostTimers.set(key, timer);
  }

  function currentRoom(socket: Socket): Room | undefined {
    return socket.data.code ? getRoom(socket.data.code) : undefined;
  }

  function detach(socket: Socket, remove: boolean): Room | undefined {
    const { code, participantId } = socket.data;
    socket.data.code = undefined;
    socket.data.participantId = undefined;
    if (!code || !participantId) return undefined;

    clearHostTimer(code, participantId);
    socket.leave(code);
    const room = getRoom(code);
    if (!room) return undefined;

    if (remove) {
      const empty = removeParticipant(room, participantId);
      return empty ? undefined : room;
    }

    const changed = unbindParticipant(room, participantId, socket.id);
    if (changed) scheduleHostTransfer(room, participantId);
    return changed ? room : undefined;
  }

  function bind(socket: Socket, room: Room, participantId: string): void {
    if (socket.data.code && socket.data.code !== room.code) {
      const old = detach(socket, true);
      if (old) broadcast(old);
    }
    const previousSocketId = room.participants.find(item => item.id === participantId)?.socketId;
    if (previousSocketId && previousSocketId !== socket.id) {
      io.sockets.sockets.get(previousSocketId)?.disconnect(true);
    }
    clearHostTimer(room.code, participantId);
    bindParticipant(room, participantId, socket.id);
    socket.data.code = room.code;
    socket.data.participantId = participantId;
    void socket.join(room.code);

    // Se o host caiu e outro participante (re)entrou, o timer de transferência precisa existir.
    const host = room.participants.find(participant => participant.isHost);
    if (host && !host.online) scheduleHostTransfer(room, host.id);
  }

  io.on('connection', socket => {
    socket.on('room:create', (payload: CreatePayload, ack) => {
      if (!allow(socket, ack, 'action', 20)) return;
      run<Joined>(ack, () => {
        const { room, participant } = createRoom(payload);
        bind(socket, room, participant.id);
        return {
          room,
          data: { snapshot: snapshot(room, participant.id), token: participant.token },
        };
      });
    });

    socket.on('room:join', (payload: JoinPayload, ack) => {
      if (!allow(socket, ack, 'action', 20)) return;
      run<Joined>(ack, () => {
        const { room, participant } = joinRoom(payload);
        bind(socket, room, participant.id);
        return {
          room,
          data: { snapshot: snapshot(room, participant.id), token: participant.token },
        };
      });
    });

    socket.on('room:leave', ack => {
      if (typeof ack !== 'function') return;
      const room = currentRoom(socket);
      const { participantId } = socket.data;
      if (!room || !participantId) {
        ack({ ok: true, data: null });
        return;
      }
      const empty = removeParticipant(room, participantId);
      clearHostTimer(room.code, participantId);
      socket.data.code = undefined;
      socket.data.participantId = undefined;
      void socket.leave(room.code);
      limiter.clear(socket.id);
      ack({ ok: true, data: null });
      if (!empty) broadcast(room);
    });

    socket.on('room:vote', (payload: VotePayload, ack) => {
      if (!allow(socket, ack, 'action', 20)) return;
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        castVote(room, socket.data.participantId, payload?.value);
        return { room, data: null };
      });
    });

    socket.on('room:reveal', ack => {
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        revealVotes(room, socket.data.participantId);
        return { room, data: null };
      });
    });

    socket.on('room:next-round', ack => {
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        nextRound(room, socket.data.participantId);
        return { room, data: null };
      });
    });

    socket.on('room:lock', (payload: LockPayload, ack) => {
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        setRoomLocked(room, socket.data.participantId, payload?.locked);
        return { room, data: null };
      });
    });

    socket.on('room:remove', (payload: ParticipantTargetPayload, ack) => {
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        const target = kickParticipant(room, socket.data.participantId, payload?.participantId);
        const targetSocket = target.socketId ? io.sockets.sockets.get(target.socketId) : undefined;
        if (targetSocket) {
          targetSocket.emit('room:kicked', { code: room.code });
          targetSocket.data.code = undefined;
          targetSocket.data.participantId = undefined;
          void targetSocket.leave(room.code);
        }
        return { room, data: null };
      });
    });

    socket.on('room:transfer-host', (payload: ParticipantTargetPayload, ack) => {
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        transferHostTo(room, socket.data.participantId, payload?.participantId);
        return { room, data: null };
      });
    });

    socket.on('timer:start', (payload: TimerStartPayload, ack) => {
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        startTimer(room, socket.data.participantId, payload);
        return { room, data: null };
      });
    });

    socket.on('timer:pause', ack => {
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        pauseTimer(room, socket.data.participantId);
        return { room, data: null };
      });
    });

    socket.on('timer:resume', ack => {
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        resumeTimer(room, socket.data.participantId);
        return { room, data: null };
      });
    });

    socket.on('timer:reset', ack => {
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        resetTimer(room, socket.data.participantId);
        return { room, data: null };
      });
    });

    socket.on('issue:add', (payload: IssueAddPayload, ack) => {
      if (!allow(socket, ack, 'action', 20)) return;
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        addIssue(room, socket.data.participantId, payload?.title);
        return { room, data: null };
      });
    });

    socket.on('issue:select', (payload: IssueSelectPayload, ack) => {
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        selectIssue(room, socket.data.participantId, payload?.issueId);
        return { room, data: null };
      });
    });

    socket.on('issue:delete', (payload: IssueSelectPayload, ack) => {
      run<null>(ack, () => {
        const room = currentRoom(socket);
        if (!room || !socket.data.participantId) throw new RuleError('Você não está em uma sala');
        deleteIssue(room, socket.data.participantId, payload?.issueId);
        return { room, data: null };
      });
    });

    socket.on('reaction', (payload: ReactionPayload, ack) => {
      // Sem limite de reações: a app roda em infraestrutura própria (decisão do produto).
      run<null>(ack, () => {
        const room = currentRoom(socket);
        const participantId = socket.data.participantId;
        if (!room || !participantId) throw new RuleError('Você não está em uma sala');
        const participant = room.participants.find(item => item.id === participantId);
        if (!participant) throw new RuleError('Você não está em uma sala');
        if (!isEmoji(payload?.emoji)) throw new RuleError('Emoji inválido');

        const targetId =
          typeof payload.targetId === 'string' &&
          room.participants.some(item => item.id === payload.targetId)
            ? payload.targetId
            : undefined;

        const event: ReactionEvent = {
          id: randomUUID(),
          emoji: payload.emoji,
          fromName: participant.name,
          targetId,
        };
        io.to(room.code).emit('reaction', event);
        return { data: null };
      });
    });

    socket.on('disconnect', () => {
      const room = detach(socket, false);
      if (room) broadcast(room);
      limiter.clear(socket.id);
    });
  });

  const cleanup = setInterval(() => cleanupRooms(ROOM_TTL_MS), 60 * 60 * 1000);
  cleanup.unref();

  const close = (): Promise<void> =>
    new Promise(resolve => {
      clearInterval(cleanup);
      for (const timer of hostTimers.values()) clearTimeout(timer);
      hostTimers.clear();
      io.close(() => resolve());
    });

  return { app, httpServer, io, close };
}
