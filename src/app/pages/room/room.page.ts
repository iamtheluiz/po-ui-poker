import {
  Component,
  DestroyRef,
  HostListener,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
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
import { HostControlsComponent } from '../../components/host-controls/host-controls.component';
import { InviteModalComponent } from '../../components/invite-modal/invite-modal.component';
import { ParticipantsComponent } from '../../components/participants/participants.component';
import { PresenterComponent } from '../../components/presenter/presenter.component';
import { ReactionsOverlayComponent } from '../../components/reactions-overlay/reactions-overlay.component';
import { ResultsComponent } from '../../components/results/results.component';
import { RoomTimerComponent, type TimerStart } from '../../components/room-timer/room-timer.component';
import { SessionRecapComponent } from '../../components/session-recap/session-recap.component';
import { RoomStore } from '../../core/room-store.service';
import { SoundService } from '../../core/sound.service';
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
    HostControlsComponent,
    InviteModalComponent,
    ParticipantsComponent,
    PresenterComponent,
    ReactionsOverlayComponent,
    ResultsComponent,
    RoomTimerComponent,
    SessionRecapComponent,
  ],
  templateUrl: './room.page.html',
  styleUrl: './room.page.scss',
})
export class RoomPage {
  private readonly store = inject(RoomStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly notifications = inject(PoNotificationService);
  private readonly sound = inject(SoundService);
  private readonly destroyRef = inject(DestroyRef);

  @ViewChild('recap') private recap!: SessionRecapComponent;
  @ViewChild('invite') private invite!: InviteModalComponent;
  @ViewChild('hostControls') private hostControls!: HostControlsComponent;

  protected readonly code = signal('');
  protected readonly presenting = signal(false);
  protected readonly showResults = signal(false);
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
  protected readonly allVoted = computed(() => {
    const room = this.roomForMe();
    if (!room || room.revealed) return false;
    const online = room.participants.filter(participant => participant.online);
    return online.length > 1 && online.every(participant => participant.hasVoted);
  });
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
      actions.push({ label: 'Gerenciar', action: () => this.hostControls.open() });
    }

    actions.push({ label: 'Apresentar', action: () => this.presenting.set(true) });
    actions.push({ label: 'Convidar', action: () => void this.invite.open() });
    actions.push({ label: 'Resumo', action: () => this.recap.open() });
    actions.push({ label: 'Sair', type: 'danger', action: () => void this.leave() });
    return actions;
  });

  protected readonly warningType = PoTagType.Warning;
  protected readonly successType = PoTagType.Success;
  protected gateName = loadName();
  private tried = false;
  private lastAllVotedRound = -1;
  private lastRevealRound = -1;
  private revealTimer?: number;

  constructor() {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const code = (params.get('code') ?? '').toUpperCase();
        if (code !== this.code()) {
          this.code.set(code);
          this.tried = false;
          this.lastAllVotedRound = -1;
          this.lastRevealRound = -1;
          this.showResults.set(false);
          this.clearRevealTimer();
        }
        void this.tryAutoJoin();
      });

    effect(() => {
      const room = this.roomForMe();
      if (!room || !this.allVoted()) return;
      if (this.lastAllVotedRound === room.round) return;
      this.lastAllVotedRound = room.round;
      this.notifications.success('Todos os participantes online já votaram.');
      this.sound.play('votes');
    });

    effect(() => {
      const room = this.roomForMe();
      if (!room) {
        this.showResults.set(false);
        this.lastRevealRound = -1;
        this.clearRevealTimer();
        return;
      }
      if (!room.revealed) {
        this.showResults.set(false);
        this.lastRevealRound = -1;
        this.clearRevealTimer();
        return;
      }
      if (this.lastRevealRound === room.round) return;

      this.lastRevealRound = room.round;
      this.showResults.set(false);
      this.sound.play('reveal');
      const delay = Math.min(
        1800,
        Math.max(650, (room.participants.length - 1) * 120 + 650),
      );
      this.clearRevealTimer();
      this.revealTimer = window.setTimeout(() => {
        this.revealTimer = undefined;
        this.showResults.set(true);
      }, delay);
    });

    this.destroyRef.onDestroy(() => this.clearRevealTimer());
  }

  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.presenting()) {
      this.presenting.set(false);
      return;
    }
    if (this.presenting()) return;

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

  reveal(): void {
    void this.store.reveal();
  }

  nextRound(): void {
    void this.store.nextRound();
  }

  onReact(event: { emoji: string; targetId?: string }): void {
    this.store.react(event.emoji, event.targetId);
  }

  onTimerStart(payload: TimerStart): void {
    void this.store.startTimer(payload);
  }

  onTimerPause(): void {
    void this.store.pauseTimer();
  }

  onTimerResume(): void {
    void this.store.resumeTimer();
  }

  onTimerReset(): void {
    void this.store.resetTimer();
  }

  onTimerEnd(): void {
    this.sound.play('timer');
    this.notifications.warning('Tempo esgotado!');
  }

  onLock(locked: boolean): void {
    void this.store.lockRoom(locked);
  }

  onRemove(participantId: string): void {
    void this.store.removeParticipant(participantId);
  }

  onTransfer(participantId: string): void {
    void this.store.transferHost(participantId);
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

  private clearRevealTimer(): void {
    if (!this.revealTimer) return;
    window.clearTimeout(this.revealTimer);
    this.revealTimer = undefined;
  }
}
