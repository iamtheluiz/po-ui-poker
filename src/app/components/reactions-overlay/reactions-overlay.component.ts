import { Component, Input } from '@angular/core';
import type { ActiveReaction } from '../../core/room-store.service';

@Component({
  selector: 'app-reactions-overlay',
  templateUrl: './reactions-overlay.component.html',
  styleUrl: './reactions-overlay.component.scss',
})
export class ReactionsOverlayComponent {
  @Input({ required: true }) reactions!: ActiveReaction[];

  styleFor(reaction: ActiveReaction): string {
    return [
      `left:${reaction.x}px`,
      `top:${reaction.y}px`,
      `--dx:${reaction.tx}px`,
      `--dy:${reaction.ty}px`,
      `--spin:${reaction.spin}deg`,
      `--drift:${reaction.drift}px`,
    ].join(';');
  }
}
