import {
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  Output,
  ViewChild,
  inject,
} from '@angular/core';
import {
  PoButtonModule,
  PoDialogService,
  PoDividerModule,
  PoModalComponent,
  PoModalModule,
  PoTagModule,
  PoTagType,
} from '@po-ui/ng-components';
import type { PublicParticipant, PublicRoom } from '@shared/protocol';

@Component({
  selector: 'app-host-controls',
  imports: [PoButtonModule, PoDividerModule, PoModalModule, PoTagModule],
  templateUrl: './host-controls.component.html',
  styleUrl: './host-controls.component.scss',
})
export class HostControlsComponent {
  @Input({ required: true }) room!: PublicRoom;
  @Output() readonly lock = new EventEmitter<boolean>();
  @Output() readonly remove = new EventEmitter<string>();
  @Output() readonly transfer = new EventEmitter<string>();

  @ViewChild('modal') private modal!: PoModalComponent;

  private readonly dialog = inject(PoDialogService);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly warningType = PoTagType.Warning;
  protected readonly infoType = PoTagType.Info;

  open(): void {
    this.modal.open();
    this.cdr.detectChanges();
  }

  confirmRemove(participant: PublicParticipant): void {
    this.dialog.confirm({
      title: 'Remover participante',
      message: `Remover ${participant.name} da sala?`,
      confirm: () => this.remove.emit(participant.id),
    });
  }

  transferHost(participant: PublicParticipant): void {
    this.transfer.emit(participant.id);
  }
}
