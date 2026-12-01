import { Injectable } from '@angular/core';
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@shared/protocol';

const sendAck = (socket: Socket, event: string, payload: unknown, done: (result: unknown) => void) => {
  const send = socket.emit.bind(socket) as (event: string, ...args: unknown[]) => void;
  if (payload === undefined) send(event, done);
  else send(event, payload, done);
};

@Injectable({ providedIn: 'root' })
export class SocketService {
  readonly socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({ autoConnect: false });

  request<T>(event: string, payload?: unknown): Promise<Ack<T>> {
    return new Promise(resolve => {
      let settled = false;
      let onConnect: (() => void) | null = null;

      const finish = (result: Ack<T>) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (onConnect) this.socket.off('connect', onConnect);
        resolve(result);
      };

      const timer = window.setTimeout(
        () => finish({ ok: false, error: 'O servidor não respondeu' }),
        5000,
      );

      const emitNow = () => {
        if (!this.socket.connected) {
          finish({ ok: false, error: 'Sem conexão com o servidor' });
          return;
        }
        sendAck(this.socket, event, payload, result => finish(result as Ack<T>));
      };

      if (this.socket.connected) {
        emitNow();
        return;
      }

      this.socket.connect();
      onConnect = () => {
        onConnect = null;
        emitNow();
      };
      this.socket.once('connect', onConnect);
    });
  }
}
