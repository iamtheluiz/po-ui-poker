import { Component, EventEmitter, Input, Output } from '@angular/core';
import { EMOJIS } from '@shared/emojis';

@Component({
  selector: 'app-emoji-bar',
  templateUrl: './emoji-bar.component.html',
  styleUrl: './emoji-bar.component.scss',
})
export class EmojiBarComponent {
  @Input() grid = false;
  @Output() readonly pick = new EventEmitter<string>();

  protected readonly emojis = EMOJIS;
}
