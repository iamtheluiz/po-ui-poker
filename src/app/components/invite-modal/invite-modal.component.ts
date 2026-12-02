import {
  ChangeDetectorRef,
  Component,
  Input,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import {
  PoButtonModule,
  PoModalComponent,
  PoModalModule,
  PoNotificationService,
} from '@po-ui/ng-components';
import { toDataURL } from 'qrcode';

@Component({
  selector: 'app-invite-modal',
  imports: [PoButtonModule, PoModalModule],
  templateUrl: './invite-modal.component.html',
  styleUrl: './invite-modal.component.scss',
})
export class InviteModalComponent {
  @Input({ required: true }) code = '';

  @ViewChild('modal') private modal!: PoModalComponent;

  private readonly notifications = inject(PoNotificationService);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly qr = signal('');
  protected readonly link = signal('');

  async open(): Promise<void> {
    const url = `${window.location.origin}/room/${this.code}`;
    this.link.set(url);
    try {
      this.qr.set(
        await toDataURL(url, {
          width: 240,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#171a2e', light: '#ffffff' },
        }),
      );
    } catch {
      this.qr.set('');
    }
    this.modal.open();
    this.cdr.detectChanges();
  }

  async copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.link());
      this.notifications.success('Link copiado!');
    } catch {
      window.prompt('Copie o link da sala:', this.link());
    }
  }
}
