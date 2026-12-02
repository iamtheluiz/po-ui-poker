import { Injectable, signal } from '@angular/core';

const SOBER_KEY = 'poker:sober';
const SOUND_KEY = 'poker:sound';

function readBoolean(key: string, fallback: boolean): boolean {
  const value = localStorage.getItem(key);
  if (value === null) return fallback;
  return value === 'true';
}

@Injectable({ providedIn: 'root' })
export class PreferencesStore {
  readonly sober = signal(readBoolean(SOBER_KEY, false));
  readonly sound = signal(readBoolean(SOUND_KEY, true));

  constructor() {
    this.apply();
  }

  setSober(value: boolean): void {
    this.sober.set(value);
    localStorage.setItem(SOBER_KEY, String(value));
    this.apply();
  }

  setSound(value: boolean): void {
    this.sound.set(value);
    localStorage.setItem(SOUND_KEY, String(value));
    this.apply();
  }

  private apply(): void {
    document.documentElement.dataset['effects'] = this.sober() ? 'sober' : 'full';
    document.documentElement.dataset['sound'] = this.sound() ? 'on' : 'off';
  }
}
