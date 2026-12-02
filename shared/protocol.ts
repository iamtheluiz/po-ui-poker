import type { DeckId } from './decks.js';

export interface PublicParticipant {
  id: string;
  name: string;
  online: boolean;
  isHost: boolean;
  hasVoted: boolean;
  vote?: string;
}

export interface IssueResult {
  estimate?: string;
  average?: number;
  median?: number;
  consensus: boolean;
  votes: number;
}

export interface PublicIssue {
  id: string;
  title: string;
  estimate?: string;
  result?: IssueResult;
}

export type RoomTimerMode = 'countdown' | 'stopwatch';

export type PublicRoomTimer =
  | {
      mode: 'countdown';
      durationMs: number;
      remainingMs: number;
      running: boolean;
    }
  | {
      mode: 'stopwatch';
      elapsedMs: number;
      running: boolean;
    };

export interface PublicRoom {
  code: string;
  deckId: DeckId;
  deck: string[];
  revealed: boolean;
  round: number;
  hostId: string;
  locked: boolean;
  timer?: PublicRoomTimer;
  currentIssueId?: string;
  issues: PublicIssue[];
  participants: PublicParticipant[];
  version: number;
}

export interface Snapshot {
  room: PublicRoom;
  youId: string;
}

export interface Joined {
  snapshot: Snapshot;
  token: string;
}

export interface AckOk<T> {
  ok: true;
  data: T;
}

export interface AckErr {
  ok: false;
  error: string;
}

export type Ack<T> = AckOk<T> | AckErr;

export interface CreatePayload {
  name: string;
  deckId: DeckId;
  customValues?: string[];
}

export interface JoinPayload {
  code: string;
  name: string;
  token?: string;
}

export interface IssueAddPayload {
  title: string;
}

export interface IssueSelectPayload {
  issueId: string;
}

export interface VotePayload {
  value: string;
}

export interface ReactionPayload {
  emoji: string;
  targetId?: string;
}

export interface ReactionEvent {
  id: string;
  emoji: string;
  fromName: string;
  targetId?: string;
}

export interface LockPayload {
  locked: boolean;
}

export interface ParticipantTargetPayload {
  participantId: string;
}

export type TimerStartPayload =
  | { mode: 'countdown'; durationMs: number }
  | { mode: 'stopwatch' };

export interface ClientToServerEvents {
  'room:create': (payload: CreatePayload, ack: (result: Ack<Joined>) => void) => void;
  'room:join': (payload: JoinPayload, ack: (result: Ack<Joined>) => void) => void;
  'room:leave': (ack: (result: Ack<null>) => void) => void;
  'room:vote': (payload: VotePayload, ack: (result: Ack<null>) => void) => void;
  'room:reveal': (ack: (result: Ack<null>) => void) => void;
  'room:next-round': (ack: (result: Ack<null>) => void) => void;
  'room:lock': (payload: LockPayload, ack: (result: Ack<null>) => void) => void;
  'room:remove': (payload: ParticipantTargetPayload, ack: (result: Ack<null>) => void) => void;
  'room:transfer-host': (
    payload: ParticipantTargetPayload,
    ack: (result: Ack<null>) => void,
  ) => void;
  'timer:start': (payload: TimerStartPayload, ack: (result: Ack<null>) => void) => void;
  'timer:resume': (ack: (result: Ack<null>) => void) => void;
  'timer:pause': (ack: (result: Ack<null>) => void) => void;
  'timer:reset': (ack: (result: Ack<null>) => void) => void;
  'issue:add': (payload: IssueAddPayload, ack: (result: Ack<null>) => void) => void;
  'issue:select': (payload: IssueSelectPayload, ack: (result: Ack<null>) => void) => void;
  'issue:delete': (payload: IssueSelectPayload, ack: (result: Ack<null>) => void) => void;
  reaction: (payload: ReactionPayload, ack: (result: Ack<null>) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (snapshot: Snapshot) => void;
  'room:kicked': (event: { code: string }) => void;
  reaction: (event: ReactionEvent) => void;
}
