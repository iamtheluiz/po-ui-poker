import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  PoButtonModule,
  PoContainerModule,
  PoFieldModule,
  PoTagModule,
  PoTagType,
} from '@po-ui/ng-components';
import type { PublicRoomTimer } from '@shared/protocol';
import { formatClock } from '../../core/time';

export type TimerStart = { mode: 'countdown'; durationMs: number } | { mode: 'stopwatch' };

@Component({
  selector: 'app-room-timer',
  imports: [FormsModule, PoButtonModule, PoContainerModule, PoFieldModule, PoTagModule],
  templateUrl: './room-timer.component.html',
  styleUrl: './room-timer.component.scss',
})
export class RoomTimerComponent implements OnChanges, OnDestroy {
  @Input() timer?: PublicRoomTimer;
  @Input() isHost = false;
  @Input() disabled = false;
  @Input() hasIssue = false;
  @Input() compact = false;

  @Output() readonly start = new EventEmitter<TimerStart>();
  @Output() readonly resume = new EventEmitter<void>();
  @Output() readonly pause = new EventEmitter<void>();
  @Output() readonly reset = new EventEmitter<void>();
  @Output() readonly ended = new EventEmitter<void>();

  protected readonly warningType = PoTagType.Warning;
  protected readonly successType = PoTagType.Success;
  protected mode: 'countdown' | 'stopwatch' = 'countdown';
  protected durationMs = 300_000;

  protected readonly durationOptions = [
    { label: '1 minuto', value: 60_000 },
    { label: '3 minutos', value: 180_000 },
    { label: '5 minutos', value: 300_000 },
    { label: '10 minutos', value: 600_000 },
  ];

  private readonly clock = signal(0);
  private interval?: number;
  private receivedAt = Date.now();
  private endNotified = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['timer']) return;
    const timer = this.timer;
    this.receivedAt = Date.now();
    if (!timer || !timer.running || (timer.mode === 'countdown' && timer.remainingMs > 0)) {
      this.endNotified = false;
    }
    if (!timer) {
      this.stopTicker();
      return;
    }
    this.mode = timer.mode;
    if (timer.mode === 'countdown') this.durationMs = timer.durationMs;
    if (timer.running) this.startTicker();
    else this.stopTicker();
  }

  ngOnDestroy(): void {
    this.stopTicker();
  }

  get running(): boolean {
    return Boolean(this.timer?.running);
  }

  get modeLabel(): string {
    return this.mode === 'countdown' ? 'Contagem regressiva' : 'Cronômetro';
  }

  get display(): string {
    this.clock();
    const timer = this.timer;
    if (!timer) {
      return formatClock(this.mode === 'countdown' ? this.durationMs : 0);
    }
    const elapsed = timer.running ? Date.now() - this.receivedAt : 0;
    if (timer.mode === 'countdown') {
      return formatClock(Math.max(0, timer.remainingMs - elapsed));
    }
    return formatClock(timer.elapsedMs + elapsed);
  }

  startTimer(): void {
    if (this.mode === 'countdown') {
      this.start.emit({ mode: 'countdown', durationMs: Number(this.durationMs) });
    } else {
      this.start.emit({ mode: 'stopwatch' });
    }
  }

  private startTicker(): void {
    if (this.interval) return;
    this.clock.set(Date.now());
    this.interval = window.setInterval(() => {
      this.clock.set(Date.now());
      this.checkEnded();
    }, 250);
  }

  private checkEnded(): void {
    const timer = this.timer;
    if (!timer || timer.mode !== 'countdown' || !timer.running || this.endNotified) return;
    const remaining = timer.remainingMs - (Date.now() - this.receivedAt);
    if (remaining > 0) return;
    this.endNotified = true;
    this.ended.emit();
  }

  private stopTicker(): void {
    if (!this.interval) return;
    window.clearInterval(this.interval);
    this.interval = undefined;
  }
}
