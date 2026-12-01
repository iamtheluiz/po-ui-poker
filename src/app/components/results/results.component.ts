import { Component, Input } from '@angular/core';
import {
  PoContainerModule,
  PoDividerModule,
  PoInfoModule,
  PoProgressModule,
  PoTagModule,
  PoTagType,
} from '@po-ui/ng-components';
import type { PublicRoom } from '@shared/protocol';
import { computeStats } from '@shared/stats';
import { ConfettiComponent } from '../confetti/confetti.component';

@Component({
  selector: 'app-results',
  imports: [
    PoContainerModule,
    PoDividerModule,
    PoInfoModule,
    PoProgressModule,
    PoTagModule,
    ConfettiComponent,
  ],
  templateUrl: './results.component.html',
  styleUrl: './results.component.scss',
})
export class ResultsComponent {
  @Input({ required: true }) room!: PublicRoom;

  protected readonly successType = PoTagType.Success;
  private readonly numberFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

  get stats() {
    const votes = this.room.participants
      .map(participant => participant.vote)
      .filter((vote): vote is string => Boolean(vote));
    return computeStats(votes, this.room.deck);
  }

  get averageLabel(): string {
    return this.stats.average !== undefined ? this.numberFormat.format(this.stats.average) : '—';
  }

  get medianLabel(): string {
    return this.stats.median !== undefined ? this.numberFormat.format(this.stats.median) : '—';
  }

  percent(count: number): number {
    return this.stats.count ? Math.round((count / this.stats.count) * 100) : 0;
  }
}
