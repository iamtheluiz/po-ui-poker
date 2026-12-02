import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  TemplateRef,
  ViewChild,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  PoDividerModule,
  PoHeaderModule,
  PoRadioGroupModule,
  PoSwitchModule,
  PoThemeA11yEnum,
  PoThemeTypeEnum,
  type PoHeaderActionTool,
  type PoHeaderBrand,
  type PoRadioGroupOption,
} from '@po-ui/ng-components';
import { PreferencesStore } from '../../core/preferences-store.service';
import { ThemeStore } from '../../core/theme-store.service';

@Component({
  selector: 'app-header',
  imports: [FormsModule, PoDividerModule, PoHeaderModule, PoRadioGroupModule, PoSwitchModule],
  templateUrl: './app-header.component.html',
  styleUrl: './app-header.component.scss',
})
export class AppHeaderComponent implements AfterViewInit {
  private readonly theme = inject(ThemeStore);
  private readonly preferences = inject(PreferencesStore);
  private readonly cdr = inject(ChangeDetectorRef);

  @ViewChild('appearance') private appearanceTemplate!: TemplateRef<unknown>;

  protected readonly brand: PoHeaderBrand = {
    title: 'PO Poker',
    logo: '/favicon.svg',
    smallLogo: '/favicon.svg',
    link: '/',
  };

  protected readonly themeOptions: PoRadioGroupOption[] = [
    { label: 'Claro', value: PoThemeTypeEnum.light },
    { label: 'Escuro', value: PoThemeTypeEnum.dark },
  ];

  protected readonly a11yOptions: PoRadioGroupOption[] = [
    { label: 'AAA', value: PoThemeA11yEnum.AAA },
    { label: 'AA', value: PoThemeA11yEnum.AA },
  ];

  protected actionsTools: PoHeaderActionTool[] = [];

  get themeType(): PoThemeTypeEnum {
    return this.theme.type();
  }

  get a11y(): PoThemeA11yEnum {
    return this.theme.a11y();
  }

  get sober(): boolean {
    return this.preferences.sober();
  }

  get sound(): boolean {
    return this.preferences.sound();
  }

  ngAfterViewInit(): void {
    this.actionsTools = [
      {
        label: 'Aparência',
        tooltip: 'Aparência e preferências',
        icon: 'an an-sliders-horizontal',
        popover: { content: this.appearanceTemplate, width: 340 },
      },
    ];
    // O template do po-header já foi renderizado; força a atualização do input p-actions-tools.
    this.cdr.detectChanges();
  }

  onTypeChange(value: unknown): void {
    this.theme.setType(this.optionValue(value) as PoThemeTypeEnum);
  }

  onA11yChange(value: unknown): void {
    this.theme.setA11y(this.optionValue(value) as PoThemeA11yEnum);
  }

  onSoberChange(value: boolean): void {
    this.preferences.setSober(Boolean(value));
  }

  onSoundChange(value: boolean): void {
    this.preferences.setSound(Boolean(value));
  }

  private optionValue(value: unknown): unknown {
    return typeof value === 'object' && value !== null && 'value' in value
      ? (value as { value: unknown }).value
      : value;
  }
}
