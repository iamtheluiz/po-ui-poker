import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home.page';
import { RoomPage } from './pages/room/room.page';

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'room/:code', component: RoomPage },
  { path: '**', redirectTo: '' },
];
