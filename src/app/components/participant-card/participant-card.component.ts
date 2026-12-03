import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import {
  PoContainerModule,
  PoPopoverComponent,
  PoPopoverModule,
  PoTagModule,
  PoTagType,
} from '@po-ui/ng-components';
import type { PublicParticipant } from '@shared/protocol';
import { PreferencesStore } from '../../core/preferences-store.service';
import { EmojiBarComponent } from '../emoji-bar/emoji-bar.component';

@Component({
  selector: 'app-participant-card',
  imports: [PoContainerModule, PoPopoverModule, PoTagModule, EmojiBarComponent],
  templateUrl: './participant-card.component.html',
  styleUrl: './participant-card.component.scss',
})
export class ParticipantCardComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) participant!: PublicParticipant;
  @Input() you = false;
  @Input() revealed = false;
  @Input() revealDelay = 0;
  @Input() wave = false;
  @Input() waveDelay = 0;
  @Output() readonly react = new EventEmitter<{ emoji: string; targetId: string }>();

  @ViewChild('emojiTrigger') private emojiTrigger!: ElementRef<HTMLButtonElement>;
  @ViewChild('emojiPopover') private emojiPopover!: PoPopoverComponent;

  private readonly preferences = inject(PreferencesStore);
  private readonly showVote = signal(false);
  private revealTimer?: number;

  protected readonly infoType = PoTagType.Info;
  protected popoverOpen = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['revealed'] && !changes['revealDelay']) return;
    if (this.revealTimer) window.clearTimeout(this.revealTimer);
    if (!this.revealed) {
      this.showVote.set(false);
      return;
    }

    const delay = this.instantReveal() ? 0 : Math.max(0, this.revealDelay);
    if (delay === 0) {
      this.showVote.set(true);
    } else {
      this.revealTimer = window.setTimeout(() => this.showVote.set(true), delay);
    }
  }

  ngOnDestroy(): void {
    if (this.revealTimer) window.clearTimeout(this.revealTimer);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.popoverOpen) return;

    const target = event.target;
    if (!(target instanceof Node)) return;
    if (this.emojiTrigger?.nativeElement.contains(target)) return;
    if (this.emojiPopover?.popoverElement?.nativeElement.contains(target)) return;

    this.emojiPopover.close();
  }

  get initials(): string {
    return (
      this.participant.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part[0]?.toUpperCase())
        .join('') || '?'
    );
  }

  get statusLabel(): string {
    if (this.showVote()) return this.participant.vote ?? '—';
    return this.participant.hasVoted ? 'votou' : 'aguardando';
  }

  get statusType(): PoTagType {
    if (this.showVote()) {
      return this.participant.vote ? PoTagType.Info : PoTagType.Neutral;
    }
    return this.participant.hasVoted ? PoTagType.Success : PoTagType.Neutral;
  }

  pick(emoji: string): void {
    this.react.emit({ emoji, targetId: this.participant.id });
  }

  private instantReveal(): boolean {
    return (
      this.preferences.sober() ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
