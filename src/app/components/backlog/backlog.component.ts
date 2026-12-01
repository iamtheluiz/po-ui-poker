import { Component, Input, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  PoButtonModule,
  PoContainerModule,
  PoDividerModule,
  PoFieldModule,
  PoTagModule,
  PoTagType,
} from '@po-ui/ng-components';
import type { PublicRoom } from '@shared/protocol';
import { RoomStore } from '../../core/room-store.service';

@Component({
  selector: 'app-backlog',
  imports: [
    FormsModule,
    PoButtonModule,
    PoContainerModule,
    PoDividerModule,
    PoFieldModule,
    PoTagModule,
  ],
  templateUrl: './backlog.component.html',
  styleUrl: './backlog.component.scss',
})
export class BacklogComponent {
  @Input({ required: true }) room!: PublicRoom;
  @Input() isHost = false;

  private readonly store = inject(RoomStore);

  protected readonly infoType = PoTagType.Info;
  protected title = '';

  async submit(): Promise<void> {
    const text = this.title.trim();
    if (!text) return;
    if (await this.store.addIssue(text)) this.title = '';
  }

  onIssueKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void this.submit();
  }

  select(issueId: string): void {
    void this.store.selectIssue(issueId);
  }

  remove(issueId: string): void {
    void this.store.deleteIssue(issueId);
  }
}
