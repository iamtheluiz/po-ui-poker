import { Component, EventEmitter, Input, Output } from '@angular/core';
import {
  PoButtonModule,
  PoTagModule,
  PoTagType,
} from '@po-ui/ng-components';
import type { PublicIssue, PublicRoom } from '@shared/protocol';
import { RoomTimerComponent, type TimerStart } from '../room-timer/room-timer.component';

@Component({
  selector: 'app-presenter',
  imports: [PoButtonModule, PoTagModule, RoomTimerComponent],
  templateUrl: './presenter.component.html',
  styleUrl: './presenter.component.scss',
})
export class PresenterComponent {
  @Input({ required: true }) room!: PublicRoom;
  @Input() isHost = false;
  @Input() disabled = false;
  @Input() revealReady = true;

  @Output() readonly close = new EventEmitter<void>();
  @Output() readonly reveal = new EventEmitter<void>();
  @Output() readonly nextRound = new EventEmitter<void>();
  @Output() readonly timerStart = new EventEmitter<TimerStart>();
  @Output() readonly timerResume = new EventEmitter<void>();
  @Output() readonly timerPause = new EventEmitter<void>();
  @Output() readonly timerReset = new EventEmitter<void>();

  protected readonly successType = PoTagType.Success;
  protected readonly infoType = PoTagType.Info;
  protected readonly neutralType = PoTagType.Neutral;

  get currentIssue(): PublicIssue | undefined {
    return this.room.issues.find(issue => issue.id === this.room.currentIssueId);
  }

  get votedCount(): number {
    return this.room.participants.filter(participant => participant.hasVoted).length;
  }

  get onlineCount(): number {
    return this.room.participants.filter(participant => participant.online).length;
  }

  get allVoted(): boolean {
    const online = this.room.participants.filter(participant => participant.online);
    return !this.room.revealed && online.length > 1 && online.every(participant => participant.hasVoted);
  }
}
