import {
  ChangeDetectorRef,
  Component,
  Input,
  ViewChild,
  inject,
} from '@angular/core';
import {
  PoButtonModule,
  PoModalComponent,
  PoModalModule,
  PoTagModule,
  PoTagType,
} from '@po-ui/ng-components';
import type { PublicRoom } from '@shared/protocol';
import { recapCsv, recapMarkdown } from '@shared/recap';
import { PoNotificationService } from '@po-ui/ng-components';

@Component({
  selector: 'app-session-recap',
  imports: [PoButtonModule, PoModalModule, PoTagModule],
  templateUrl: './session-recap.component.html',
  styleUrl: './session-recap.component.scss',
})
export class SessionRecapComponent {
  @Input({ required: true }) room!: PublicRoom;
  @ViewChild('modal') private modal!: PoModalComponent;

  private readonly notifications = inject(PoNotificationService);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly successType = PoTagType.Success;
  protected readonly neutralType = PoTagType.Neutral;

  get issues() {
    return this.room.issues.filter(issue => (issue.result?.votes ?? 0) > 0);
  }

  open(): void {
    this.modal.open();
    this.cdr.detectChanges();
  }

  async copyMarkdown(): Promise<void> {
    await this.copy(recapMarkdown(this.room), 'Resumo Markdown copiado!');
  }

  async copyCsv(): Promise<void> {
    await this.copy(recapCsv(this.room), 'Resumo CSV copiado!');
  }

  private async copy(text: string, message: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.notifications.success(message);
    } catch {
      window.prompt('Copie o resumo:', text);
    }
  }
}
