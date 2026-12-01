import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  ViewChild,
} from '@angular/core';
import {
  PoContainerModule,
  PoPopoverComponent,
  PoPopoverModule,
  PoTagModule,
  PoTagType,
} from '@po-ui/ng-components';
import type { PublicParticipant } from '@shared/protocol';
import { EmojiBarComponent } from '../emoji-bar/emoji-bar.component';

@Component({
  selector: 'app-participant-card',
  imports: [PoContainerModule, PoPopoverModule, PoTagModule, EmojiBarComponent],
  templateUrl: './participant-card.component.html',
  styleUrl: './participant-card.component.scss',
})
export class ParticipantCardComponent {
  @Input({ required: true }) participant!: PublicParticipant;
  @Input() you = false;
  @Input() revealed = false;
  @Output() readonly react = new EventEmitter<{ emoji: string; targetId: string }>();

  @ViewChild('emojiTrigger') private emojiTrigger!: ElementRef<HTMLButtonElement>;
  @ViewChild('emojiPopover') private emojiPopover!: PoPopoverComponent;

  protected readonly infoType = PoTagType.Info;
  protected popoverOpen = false;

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
    if (this.revealed) return this.participant.vote ?? '—';
    return this.participant.hasVoted ? 'votou' : 'aguardando';
  }

  get statusType(): PoTagType {
    if (this.revealed) {
      return this.participant.vote ? PoTagType.Info : PoTagType.Neutral;
    }
    return this.participant.hasVoted ? PoTagType.Success : PoTagType.Neutral;
  }

  pick(emoji: string): void {
    this.react.emit({ emoji, targetId: this.participant.id });
  }
}
