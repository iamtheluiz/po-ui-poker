import { Injectable, inject } from '@angular/core';
import { PreferencesStore } from './preferences-store.service';

type SoundEvent = 'votes' | 'timer';

@Injectable({ providedIn: 'root' })
export class SoundService {
  private readonly preferences = inject(PreferencesStore);
  private context?: AudioContext;

  constructor() {
    const unlock = () => this.ensureContext();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  play(event: SoundEvent): void {
    if (!this.preferences.sound()) return;
    const context = this.ensureContext();
    if (!context) return;
    if (context.state === 'suspended') void context.resume();

    const notes = event === 'votes' ? [740, 988] : [660, 520, 392];
    notes.forEach((frequency, index) => {
      const start = context.currentTime + index * 0.11;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.22);
    });
  }

  private ensureContext(): AudioContext | undefined {
    if (this.context) return this.context;
    if (typeof AudioContext === 'undefined') return undefined;
    this.context = new AudioContext();
    return this.context;
  }
}
