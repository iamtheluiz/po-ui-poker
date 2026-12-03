import { Injectable, inject } from '@angular/core';
import { PreferencesStore } from './preferences-store.service';

export type SoundEvent =
  | 'impact'
  | 'fire'
  | 'train'
  | 'rocket'
  | 'money'
  | 'sleep'
  | 'love'
  | 'target'
  | 'party'
  | 'votes'
  | 'timer'
  | 'reveal';

const NOTES: Record<SoundEvent, number[]> = {
  impact: [220],
  fire: [180, 260],
  train: [392, 494],
  rocket: [988, 740],
  money: [1046, 1318],
  sleep: [392, 330],
  love: [523, 659],
  target: [880],
  party: [523, 659, 784],
  votes: [740, 988],
  timer: [660, 520, 392],
  reveal: [220, 330, 440, 550],
};

const EFFECT_EVENTS = new Set<SoundEvent>([
  'impact',
  'fire',
  'train',
  'rocket',
  'money',
  'sleep',
  'love',
  'target',
  'party',
]);

@Injectable({ providedIn: 'root' })
export class SoundService {
  private readonly preferences = inject(PreferencesStore);
  private context?: AudioContext;
  private lastEffectAt = 0;

  constructor() {
    const unlock = () => this.ensureContext();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  play(event: SoundEvent): void {
    if (!this.preferences.sound()) return;
    if (EFFECT_EVENTS.has(event)) {
      const now = performance.now();
      if (now - this.lastEffectAt < 120) return;
      this.lastEffectAt = now;
    }
    const context = this.ensureContext();
    if (!context) return;
    if (context.state === 'suspended') void context.resume();

    const notes = NOTES[event];
    notes.forEach((frequency, index) => {
      const start = context.currentTime + index * 0.11;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.07, start + 0.02);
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
