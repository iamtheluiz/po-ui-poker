import { Injectable, inject, signal } from '@angular/core';
import {
  PoThemeA11yEnum,
  PoThemeService,
  PoThemeTypeEnum,
  poThemeDefault,
} from '@po-ui/ng-components';

const TYPE_KEY = 'poker:theme-type';
const A11Y_KEY = 'poker:theme-a11y';

@Injectable({ providedIn: 'root' })
export class ThemeStore {
  private readonly themeService = inject(PoThemeService);

  readonly type = signal<PoThemeTypeEnum>(this.readType());
  readonly a11y = signal<PoThemeA11yEnum>(this.readA11y());

  constructor() {
    this.apply();
  }

  setType(type: PoThemeTypeEnum): void {
    if (this.type() === type) return;
    this.type.set(type);
    localStorage.setItem(TYPE_KEY, type === PoThemeTypeEnum.dark ? 'dark' : 'light');
    this.apply();
  }

  setA11y(a11y: PoThemeA11yEnum): void {
    if (this.a11y() === a11y) return;
    this.a11y.set(a11y);
    localStorage.setItem(A11Y_KEY, a11y);
    this.apply();
  }

  private apply(): void {
    void this.themeService.setTheme(
      poThemeDefault,
      this.type(),
      this.a11y(),
      true,
    );
  }

  private readType(): PoThemeTypeEnum {
    return localStorage.getItem(TYPE_KEY) === 'dark'
      ? PoThemeTypeEnum.dark
      : PoThemeTypeEnum.light;
  }

  private readA11y(): PoThemeA11yEnum {
    return localStorage.getItem(A11Y_KEY) === 'AA'
      ? PoThemeA11yEnum.AA
      : PoThemeA11yEnum.AAA;
  }
}
