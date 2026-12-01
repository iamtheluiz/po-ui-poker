import { createAppServer } from './app.js';

const { httpServer } = createAppServer();
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST || '0.0.0.0';

httpServer.listen(port, host, () => {
  console.log(`PO Poker em http://127.0.0.1:${port} (escutando em ${host}:${port})`);
});
