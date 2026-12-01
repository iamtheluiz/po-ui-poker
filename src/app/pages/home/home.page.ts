import { Component, ViewChild, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  PoButtonModule,
  PoContainerModule,
  PoFieldModule,
  PoInputComponent,
  PoLinkModule,
  PoTagModule,
  PoTagType,
} from '@po-ui/ng-components';
import { DECK_LABELS, parseCustomValues, type DeckId } from '@shared/decks';
import { RoomStore } from '../../core/room-store.service';
import { loadName } from '../../core/session';

@Component({
  selector: 'app-home',
  imports: [
    FormsModule,
    PoButtonModule,
    PoContainerModule,
    PoFieldModule,
    PoLinkModule,
    PoTagModule,
  ],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  private readonly store = inject(RoomStore);
  private readonly router = inject(Router);

  @ViewChild('nameInput') private nameInput?: PoInputComponent;
  @ViewChild('codeInput') private codeInput?: PoInputComponent;

  protected readonly infoType = PoTagType.Info;
  protected readonly busy = computed(() => this.store.status() === 'joining');
  protected readonly room = this.store.room;

  protected name = loadName();
  protected deckId: DeckId = 'fibonacci';
  protected custom = '';
  protected code = '';

  protected readonly deckOptions = (Object.entries(DECK_LABELS) as [DeckId, string][]).map(
    ([value, label]) => ({ label, value }),
  );

  protected readonly steps = [
    {
      number: '01',
      title: 'Crie a sala',
      text: 'Escolha o deck Fibonacci, T-shirt ou outro e compartilhe o link com o time.',
    },
    {
      number: '02',
      title: 'Vote em segredo',
      text: 'Cada pessoa escolhe uma carta. Ninguém vê os votos antes do reveal.',
    },
    {
      number: '03',
      title: 'Revele e combine',
      text: 'O host revela a rodada, o resultado mostra média e consenso, e a próxima história começa.',
    },
  ];

  get customInvalid(): boolean {
    return this.deckId === 'custom' && parseCustomValues(this.custom).length < 2;
  }

  scrollToCreate(): void {
    document.getElementById('home-play')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => this.nameInput?.focus(), 250);
  }

  scrollToJoin(): void {
    document.getElementById('home-join')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => this.codeInput?.focus(), 250);
  }

  create(): void {
    if (!this.name.trim() || this.customInvalid) return;
    const values =
      this.deckId === 'custom' ? parseCustomValues(this.custom) : undefined;
    void this.store.createRoom(this.name, this.deckId, values).then(code => {
      if (code) void this.router.navigate(['/room', code]);
    });
  }

  join(): void {
    const code = this.code.trim().toUpperCase();
    if (!this.name.trim() || code.length !== 6) return;
    void this.store.joinRoom(code, this.name).then(joined => {
      if (joined) void this.router.navigate(['/room', code]);
    });
  }

  normalizeCode(): void {
    this.code = this.code
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
  }

  continueToRoom(code: string): void {
    void this.router.navigate(['/room', code]);
  }
}
