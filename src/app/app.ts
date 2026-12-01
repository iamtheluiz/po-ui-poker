import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppHeaderComponent } from './components/app-header/app-header.component';
import { RoomStore } from './core/room-store.service';
import { ThemeStore } from './core/theme-store.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, AppHeaderComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  // Instancia os stores na raiz: socket conectado e tema aplicado desde o início.
  private readonly roomStore = inject(RoomStore);
  private readonly themeStore = inject(ThemeStore);
}
