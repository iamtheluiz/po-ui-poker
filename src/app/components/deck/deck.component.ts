import { Component, EventEmitter, Input, Output } from '@angular/core';
import { PoWidgetModule } from '@po-ui/ng-components';
import type { PublicRoom } from '@shared/protocol';

@Component({
  selector: 'app-deck',
  imports: [PoWidgetModule],
  templateUrl: './deck.component.html',
  styleUrl: './deck.component.scss',
})
export class DeckComponent {
  @Input({ required: true }) room!: PublicRoom;
  @Input() youId?: string;
  @Input() disabled = false;
  @Output() readonly vote = new EventEmitter<string>();

  get youVote(): string | undefined {
    return this.room.participants.find(participant => participant.id === this.youId)?.vote;
  }
}
