import { Component, EventEmitter, Input, Output } from '@angular/core';
import { PoContainerModule, PoTagModule, PoTagType } from '@po-ui/ng-components';
import type { PublicRoom } from '@shared/protocol';
import { ParticipantCardComponent } from '../participant-card/participant-card.component';

@Component({
  selector: 'app-participants',
  imports: [PoContainerModule, PoTagModule, ParticipantCardComponent],
  templateUrl: './participants.component.html',
  styleUrl: './participants.component.scss',
})
export class ParticipantsComponent {
  @Input({ required: true }) room!: PublicRoom;
  @Input() youId?: string;
  @Output() readonly react = new EventEmitter<{ emoji: string; targetId: string }>();

  protected readonly infoType = PoTagType.Info;

  get votedLabel(): string {
    const voted = this.room.participants.filter(participant => participant.hasVoted).length;
    return `${voted} de ${this.room.participants.length} votaram`;
  }

  get onlineLabel(): string {
    return `${this.room.participants.filter(participant => participant.online).length} online`;
  }

  get allVoted(): boolean {
    if (this.room.revealed) return false;
    const online = this.room.participants.filter(participant => participant.online);
    return online.length > 1 && online.every(participant => participant.hasVoted);
  }
}
