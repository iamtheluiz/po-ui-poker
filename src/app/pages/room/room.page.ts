import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  PoButtonModule,
  PoContainerModule,
  PoDividerModule,
  PoFieldModule,
  PoLinkModule,
  PoNotificationService,
  PoPageModule,
  PoTagModule,
  PoTagType,
  type PoPageAction,
} from '@po-ui/ng-components';
import type { PublicRoom } from '@shared/protocol';
import { BacklogComponent } from '../../components/backlog/backlog.component';
import { DeckComponent } from '../../components/deck/deck.component';
import { EmojiBarComponent } from '../../components/emoji-bar/emoji-bar.component';
import { ParticipantsComponent } from '../../components/participants/participants.component';
import { ReactionsOverlayComponent } from '../../components/reactions-overlay/reactions-overlay.component';
import { ResultsComponent } from '../../components/results/results.component';
import { RoomStore } from '../../core/room-store.service';
import { loadName, loadSession } from '../../core/session';

@Component({
  selector: 'app-room',
  imports: [
    FormsModule,
    PoButtonModule,
    PoContainerModule,
    PoDividerModule,
    PoFieldModule,
    PoLinkModule,
    PoPageModule,
    PoTagModule,
    BacklogComponent,
    DeckComponent,
    EmojiBarComponent,
    ParticipantsComponent,
    ReactionsOverlayComponent,
    ResultsComponent,
  ],
  templateUrl: './room.page.html',
  styleUrl: './room.page.scss',
})
export class RoomPage {
  private readonly store = inject(RoomStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly notifications = inject(PoNotificationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly code = signal('');
  protected readonly room = this.store.room;
  protected readonly youId = this.store.youId;
  protected readonly status = this.store.status;
  protected readonly reactions = this.store.reactions;
  protected readonly roomForMe = computed<PublicRoom | undefined>(() => {
    const room = this.room();
    return room?.code === this.code() ? room : undefined;
  });
  protected readonly you = computed(() =>
    this.roomForMe()?.participants.find(participant => participant.id === this.youId()),
  );
  protected readonly isHost = computed(() => Boolean(this.you()?.isHost));
  protected readonly currentIssue = computed(() => {
    const room = this.roomForMe();
    return room?.issues.find(issue => issue.id === room.currentIssueId);
  });
  protected readonly pageTitle = computed(
    () => this.currentIssue()?.title ?? 'Sem história selecionada',
  );
  protected readonly votedCount = computed(
    () => this.roomForMe()?.participants.filter(participant => participant.hasVoted).length ?? 0,
  );
  protected readonly onlineCount = computed(
    () => this.roomForMe()?.participants.filter(participant => participant.online).length ?? 0,
  );
  protected readonly subtitle = computed(() => {
    const room = this.roomForMe();
    if (!room) return '';
    return `Sala ${room.code} · Rodada ${room.round} · ${this.onlineCount()} online · ${this.votedCount()}/${room.participants.length} votaram`;
  });
  protected readonly pageActions = computed<PoPageAction[]>(() => {
    const room = this.roomForMe();
    if (!room) return [];
    const actions: PoPageAction[] = [];

    if (this.isHost()) {
      if (room.revealed) {
        actions.push({
          label: 'Próxima rodada',
          kind: 'primary',
          action: () => void this.store.nextRound(),
        });
      } else {
        actions.push({
          label: 'Revelar votos',
          kind: 'primary',
          disabled: this.votedCount() === 0,
          action: () => void this.store.reveal(),
        });
      }
    }

    actions.push({ label: 'Copiar link', action: () => void this.copyLink() });
    actions.push({ label: 'Sair', type: 'danger', action: () => void this.leave() });
    return actions;
  });

  protected readonly warningType = PoTagType.Warning;
  protected gateName = loadName();
  private tried = false;

  constructor() {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const code = (params.get('code') ?? '').toUpperCase();
        if (code !== this.code()) {
          this.code.set(code);
          this.tried = false;
        }
        void this.tryAutoJoin();
      });
  }

  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;

    const room = this.roomForMe();
    if (!room || room.revealed || this.status() === 'offline') return;

    const index = Number(event.key);
    if (!Number.isInteger(index) || index < 1 || index > 9) return;

    const value = room.deck[index - 1];
    if (value) void this.store.vote(value);
  }

  async enter(): Promise<void> {
    if (!this.gateName.trim() || this.status() === 'joining') return;
    await this.store.joinRoom(this.code(), this.gateName);
  }

  onGateKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void this.enter();
  }

  onVote(value: string): void {
    void this.store.vote(value);
  }

  onReact(event: { emoji: string; targetId?: string }): void {
    this.store.react(event.emoji, event.targetId);
  }

  async copyLink(): Promise<void> {
    const room = this.roomForMe();
    if (!room) return;
    const url = `${window.location.origin}/room/${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      this.notifications.success('Link copiado!');
    } catch {
      window.prompt('Copie o link da sala:', url);
    }
  }

  async leave(): Promise<void> {
    await this.store.leaveRoom();
    await this.router.navigate(['/']);
  }

  goHome(): void {
    void this.router.navigate(['/']);
  }

  private async tryAutoJoin(): Promise<void> {
    if (!this.code() || this.roomForMe() || this.status() === 'joining' || this.tried) return;
    this.tried = true;
    const saved = loadSession(this.code());
    if (saved) await this.store.joinRoom(this.code(), saved.name, saved.token);
  }
}
