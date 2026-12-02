import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppHeaderComponent } from './components/app-header/app-header.component';
import { PreferencesStore } from './core/preferences-store.service';
import { RoomStore } from './core/room-store.service';
import { ThemeStore } from './core/theme-store.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, AppHeaderComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  // Instancia os stores na raiz: socket conectado e preferências aplicadas desde o início.
  private readonly roomStore = inject(RoomStore);
  private readonly themeStore = inject(ThemeStore);
  private readonly preferencesStore = inject(PreferencesStore);
}
