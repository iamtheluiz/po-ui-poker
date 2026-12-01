import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { PoNotificationService } from '@po-ui/ng-components';
import type { DeckId } from '@shared/decks';
import type {
  Joined,
  PublicRoom,
  ReactionEvent,
  Snapshot,
} from '@shared/protocol';
import { clearSession, saveName, saveSession } from './session';
import { SocketService } from './socket.service';

export type RoomStatus = 'idle' | 'joining' | 'joined' | 'offline';

export interface ActiveReaction {
  id: string;
  emoji: string;
  fromName: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
  spin: number;
  drift: number;
}

interface Session {
  code: string;
  name: string;
  token: string;
}

const REACTION_HIT_MS = 690;
const REACTION_CLEAR_MS = 1300;
const HIT_SHAKE_MS = 360;

function visibleRect(element: Element | null): DOMRect | null {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  if (
    rect.bottom <= 0 ||
    rect.top >= window.innerHeight ||
    rect.right <= 0 ||
    rect.left >= window.innerWidth
  ) {
    return null;
  }
  return rect;
}

@Injectable({ providedIn: 'root' })
export class RoomStore {
  private readonly socketService = inject(SocketService);
  private readonly notifications = inject(PoNotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly socket = this.socketService.socket;

  readonly status = signal<RoomStatus>('idle');
  readonly room = signal<PublicRoom | undefined>(undefined);
  readonly youId = signal<string | undefined>(undefined);
  readonly reactions = signal<ActiveReaction[]>([]);

  private session: Session | null = null;
  private readonly reactionTimers = new Map<string, number>();
  private readonly hitTimers = new Map<string, number>();

  constructor() {
    this.socket.on('room:state', snapshot => this.apply(snapshot));
    this.socket.on('reaction', event => this.handleReaction(event));
    this.socket.on('connect', () => void this.rejoin());
    this.socket.on('disconnect', () => {
      if (this.session) this.status.set('offline');
    });

    this.socket.connect();

    this.destroyRef.onDestroy(() => {
      this.socket.off('room:state');
      this.socket.off('reaction');
      this.socket.off('connect');
      this.socket.off('disconnect');
      for (const timer of this.reactionTimers.values()) window.clearTimeout(timer);
      for (const timer of this.hitTimers.values()) window.clearTimeout(timer);
    });
  }

  async createRoom(
    name: string,
    deckId: DeckId,
    customValues?: string[],
  ): Promise<string | null> {
    if (this.status() === 'joining') return null;
    this.status.set('joining');
    const result = await this.socketService.request<Joined>('room:create', {
      name,
      deckId,
      customValues,
    });
    if (!result.ok) {
      this.status.set('idle');
      this.notifications.error(result.error);
      return null;
    }
    this.remember(result.data, name);
    return result.data.snapshot.room.code;
  }

  async joinRoom(code: string, name: string, token?: string): Promise<boolean> {
    if (this.status() === 'joining') return false;
    this.status.set('joining');
    const normalized = code.trim().toUpperCase();
    const result = await this.socketService.request<Joined>('room:join', {
      code: normalized,
      name,
      token,
    });
    if (!result.ok) {
      this.status.set('idle');
      this.notifications.error(result.error);
      clearSession(normalized);
      return false;
    }
    this.remember(result.data, name);
    return true;
  }

  async leaveRoom(): Promise<void> {
    const session = this.session;
    await this.socketService.request<null>('room:leave');
    if (session) clearSession(session.code);
    this.session = null;
    this.room.set(undefined);
    this.youId.set(undefined);
    this.status.set('idle');
  }

  async vote(value: string): Promise<void> {
    await this.action('room:vote', { value });
  }

  async reveal(): Promise<void> {
    await this.action('room:reveal');
  }

  async nextRound(): Promise<void> {
    await this.action('room:next-round');
  }

  async addIssue(title: string): Promise<boolean> {
    const result = await this.socketService.request<null>('issue:add', { title });
    if (!result.ok) {
      this.notifications.error(result.error);
      return false;
    }
    return true;
  }

  async selectIssue(issueId: string): Promise<void> {
    await this.action('issue:select', { issueId });
  }

  async deleteIssue(issueId: string): Promise<void> {
    await this.action('issue:delete', { issueId });
  }

  react(emoji: string, targetId?: string): void {
    void this.socketService.request<null>('reaction', { emoji, targetId }).then(result => {
      if (!result.ok) this.notifications.error(result.error);
    });
  }

  private async action(event: string, payload?: unknown): Promise<void> {
    const result = await this.socketService.request<null>(event, payload);
    if (!result.ok) this.notifications.error(result.error);
  }

  private remember(joined: Joined, name: string): void {
    const cleanName = name.trim();
    const session: Session = {
      code: joined.snapshot.room.code,
      name: cleanName,
      token: joined.token,
    };
    this.session = session;
    saveName(cleanName);
    saveSession(session.code, { name: cleanName, token: joined.token });
    this.apply(joined.snapshot);
  }

  private apply(snapshot: Snapshot): void {
    if (this.session && this.session.code !== snapshot.room.code) return;
    this.room.set(snapshot.room);
    this.youId.set(snapshot.youId);
    this.status.set('joined');
  }

  private async rejoin(): Promise<void> {
    const session = this.session;
    if (!session) return;
    const result = await this.socketService.request<Joined>('room:join', {
      code: session.code,
      name: session.name,
      token: session.token,
    });
    if (result.ok) {
      this.remember(result.data, session.name);
      return;
    }
    if (result.error === 'Sala não encontrada') {
      clearSession(session.code);
      this.session = null;
      this.room.set(undefined);
      this.youId.set(undefined);
      this.status.set('idle');
    }
    this.notifications.error(result.error);
  }

  private handleReaction(event: ReactionEvent): void {
    const target = event.targetId
      ? document.querySelector<HTMLElement>(`[data-participant="${event.targetId}"]`)
      : null;
    const targetRect = visibleRect(target);

    let endX = window.innerWidth / 2;
    let endY = window.innerHeight * 0.45;
    let startX: number;
    let startY: number;

    if (targetRect) {
      const edgeX =
        targetRect.left + targetRect.width / 2 < window.innerWidth / 2
          ? window.innerWidth + 24
          : -24;
      const edgeY = Math.min(
        Math.max(targetRect.top + targetRect.height / 2 + 100, 120),
        window.innerHeight - 100,
      );
      const corners = [
        { x: targetRect.left, y: targetRect.top },
        { x: targetRect.right, y: targetRect.top },
        { x: targetRect.left, y: targetRect.bottom },
        { x: targetRect.right, y: targetRect.bottom },
      ];
      const hit = corners.reduce((closest, corner) => {
        const distance = (corner.x - edgeX) ** 2 + (corner.y - edgeY) ** 2;
        const best = (closest.x - edgeX) ** 2 + (closest.y - edgeY) ** 2;
        return distance < best ? corner : closest;
      });
      endX = hit.x;
      endY = hit.y;
      startX = edgeX;
      startY = edgeY + (Math.random() - 0.5) * 60;
    } else {
      const table = visibleRect(
        document.querySelector('.room-main') ?? document.querySelector('.table'),
      );
      if (table) {
        endX = table.left + table.width / 2;
        endY = Math.min(table.top + 140, window.innerHeight - 180);
      }
      startX = endX < window.innerWidth / 2 ? window.innerWidth + 24 : -24;
      startY = endY + 100 + (Math.random() - 0.5) * 60;
    }

    startY = Math.min(Math.max(startY, 100), window.innerHeight - 80);

    const reaction: ActiveReaction = {
      id: event.id,
      emoji: event.emoji,
      fromName: event.fromName,
      x: startX,
      y: startY,
      tx: endX - startX,
      ty: endY - startY,
      spin: 260 + Math.round(Math.random() * 300),
      drift: Math.round((Math.random() - 0.5) * 34),
    };

    this.reactions.update(list => [...list, reaction]);

    if (target && targetRect) {
      const key = event.targetId!;
      const previousHit = this.hitTimers.get(key);
      if (previousHit) window.clearTimeout(previousHit);
      const hitTimer = window.setTimeout(() => {
        this.hitTimers.delete(key);
        if (!target.isConnected) return;
        target.classList.remove('hit');
        void target.offsetWidth;
        target.classList.add('hit');
        window.setTimeout(() => target.classList.remove('hit'), HIT_SHAKE_MS);
      }, REACTION_HIT_MS);
      this.hitTimers.set(key, hitTimer);
    }

    const timer = window.setTimeout(() => {
      this.reactions.update(list => list.filter(item => item.id !== event.id));
      this.reactionTimers.delete(event.id);
    }, REACTION_CLEAR_MS);
    this.reactionTimers.set(event.id, timer);
  }
}
