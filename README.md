# PO Poker

[![CI](https://github.com/iamtheluiz/po-ui-poker/actions/workflows/ci.yml/badge.svg)](https://github.com/iamtheluiz/po-ui-poker/actions/workflows/ci.yml)

Planning poker em tempo real com os componentes e o tema do [PO UI](https://po-ui.io). Salas por link, votos ocultos até a revelação, média/mediana/consenso, backlog e emojis para jogar nos colegas.

**Demo:** https://po-ui-poker.onrender.com

Projeto independente, não oficial do PO UI/TOTVS.

> O Render Free hiberna após 15 minutos sem tráfego. A primeira conexão depois disso pode levar alguns segundos para acordar.

## Preview

### Home

![Home do PO Poker](docs/home.png)

### Sala em uso

![Sala com resultado e backlog](docs/room.png)

### Modo apresentador

![Modo apresentador com timer, votos e resultado](docs/presenter.png)

### Reações

![Efeitos de reação dos emojis](docs/reactions.gif)

### Reveal

![Revelação de votos com confete](docs/reveal.gif)

## Rodar

Requisito: **Node 24.15+** (o Angular 22 exige essa versão; `22.22.3+` também funciona).

```bash
npm install
npm run dev
# http://localhost:4200
```

O Angular (`ng serve`) e o servidor Node escutam em `0.0.0.0`: na rede, use `http://SEU-IP:4200`. O Angular encaminha `/socket.io` para o servidor Node na porta 3001. O firewall do Windows pode pedir para liberar o Node na primeira vez.

## Produção

```bash
npm run build
npm start
# http://localhost:3001
```

O build do Angular vai para `dist/browser` e o `npm start` serve esse build junto com o Socket.IO no mesmo processo, sem CORS, escutando em `0.0.0.0` na porta 3001 (ou na definida em `PORT`).

## Docker

```bash
docker build -t po-ui-poker .
docker run --rm -p 3000:3000 po-ui-poker
```

## Deploy no Render (gratuito)

O repositório inclui `render.yaml`, um Blueprint com Web Service Docker no plano free:

1. Conecte o repositório `iamtheluiz/po-ui-poker` ao Render.
2. Em **New > Blueprint**, selecione o repositório e aplique o `render.yaml`.
3. O Render builda o `Dockerfile` e expõe a URL pública; o health check é `/health`.

O deploy atual está em **https://po-ui-poker.onrender.com**. O `render.yaml` habilita `autoDeploy`; confirme que a opção continua ativa no painel do Render.

Limitações do plano free: a instância dorme após 15 minutos sem HTTP nem mensagens WebSocket e acorda na próxima conexão. As salas continuam em memória e em uma única instância.

## Testes

```bash
npm test        # domínio + rodada completa com dois clientes Socket.IO
npm run typecheck
npm run e2e     # build + Playwright
```

O E2E cobre o fluxo crítico no navegador: criar sala, entrar como segundo participante, timer, onda de votos, voto oculto, reveal em sequência, recap, QR, modo apresentador, reconexão e transferência de host. O CI roda typecheck, testes de servidor, build e Playwright em cada push/PR para `main`.

## Funcionalidades

- Criar sala com deck Fibonacci, Fibonacci modificado, T-shirt, potências de 2, sequência de 4 (0–80) ou personalizado.
- Entrar por código/link, sem conta; o código da sala é o segredo.
- Host revela, inicia a próxima rodada e gerencia o backlog; só o host adiciona, seleciona e remove histórias.
- Controles de host: travar/destravar a sala, transferir host explicitamente e remover participantes.
- Timer por história com contagem regressiva (1/3/5/10 min) ou cronômetro, iniciar/pausar/retomar/resetar e alerta “Todos votaram”.
- Cartas de votação em `po-widget` clicáveis, mantendo seleção, atalhos e animações de hover.
- Votos ficam ocultos no servidor até o reveal; a estimativa (carta mais votada) é salva na história.
- Reveal em sequência: os cards viram um após o outro e o resultado/confete só aparece depois da última carta.
- Média, mediana, consenso e distribuição dos votos.
- Combos de reações: repetir o mesmo emoji em poucos segundos mostra `x2`, `x3`… no arremesso.
- Sons sintetizados para os efeitos dos emojis (fogo, trem, foguete, moedas, coração etc.) e para “todos votaram”/fim do timer.
- Onda de avatares quando todos os participantes online votam.
- Reconexão por token no `localStorage` (F5 mantém o assento); host passa para o participante online mais antigo depois de 15s offline.
- Emojis globais e direcionados a um participante, sem limite de frequência; o emoji entra pela borda da tela, bate em um ponto aleatório da lateral do card com impacto seco (o card treme), quica e cai. Confete no consenso; respeita `prefers-reduced-motion`.
- Cada emoji tem um efeito de impacto: fogo, trem, foguete, dinheiro, sono, amor, alvo ou festa.
- A lista de emojis do card fica aberta depois de escolher; fecha com clique fora, no × ou com Esc.
- Convite por QR code e link copiável.
- Resumo da sessão com histórias reveladas, estimativa, média, mediana, consenso e votos; copiar Markdown ou CSV.
- Modo apresentador em tela cheia, com timer, votos, resultado e Revelar/Próxima rodada; sem gerenciamento, backlog ou configurações.
- Aparência no **header**: popover de ajustes com tema claro/escuro e acessibilidade AAA/AA via `PoThemeService` + `poThemeDefault`. Padrão light/AAA, preferência salva no navegador.
- Preferências de movimento e som: modo sóbrio (sem confete/efeitos) e som ligado por padrão para efeitos, “todos votaram” e fim do timer.
- Home de apresentação inspirada no portal do PO UI, com hero, preview da mesa, formulários e seção "Como jogar".
- Links compartilhados com metadados Open Graph/Twitter Card e imagem 1200×630 para Discord, WhatsApp e afins.
- Atalhos `1`–`9` para as primeiras cartas, foco visível e `aria-live` no resultado.

## Stack

- **Angular 22.3** com standalone components e signals.
- **PO UI 22.1**: `po-header`, `po-page-default`, `po-container`, `po-field` (`po-input`/`po-select`/`po-switch`), `po-button`, `po-tag`, `po-info`, `po-progress`, `po-popover`, `po-widget`, `po-modal`, `po-dialog`, `po-divider`, `po-link`, `po-radio-group` e `PoNotificationService`.
- `qrcode` para gerar o QR code do convite.
- `PoThemeService` com `poThemeDefault`: light/dark e acessibilidade AAA/AA; o CSS base do EVO vem de `@po-ui/style` e o serviço aplica os ajustes por componente.
- Node 24.15+ + Express 5 + Socket.IO 4.
- `@po-ui/style` 22.1: tema, tokens e fontes oficiais (MonaSans/Aleo).
- Salas em memória (`Map` + TTL de 12h), uma instância.
- Playwright para E2E e GitHub Actions para CI.

## Estrutura

```
src/app/
  core/        socket, room-store (signals), sessão
  pages/       Home e Room
  components/  AppHeader, Participants, ParticipantCard, Deck, Results, Backlog, EmojiBar, ReactionsOverlay, Confetti
server/
  room.ts      regras puras da sala (votos, host, backlog)
  app.ts       Express + Socket.IO + validação/rate limit de ações
shared/        tipos do protocolo, decks, estatísticas, emojis
e2e/           fluxo crítico com Playwright
docs/          prints e GIFs da vitrine
tests/         node:test + socket.io-client
.github/       workflow de CI
```

## Limites conhecidos

- Salas são voláteis: reiniciar o servidor apaga tudo; TTL de 12h; sem Redis/multi-instância.
- Sem contas, histórico persistente entre sessões, chat, observadores ou integrações (Jira/Azure). É o MVP.
- O modo apresentador usa a mesma sessão/aba do host; um link somente leitura para TV/outro dispositivo fica para uma próxima onda.
- O app escuta em `0.0.0.0`; na rede, qualquer pessoa com o link/código entra. Não exponha fora de uma rede confiável.
- Abrir o link em outra aba do mesmo navegador reusa o token do assento. Para testar dois participantes, use uma janela anônima ou outro navegador.
- A animação entra pela borda oposta ao destinatário e mira um ponto aleatório da lateral do card; se ele estiver fora da tela, cai no centro da mesa.
- Reações não têm rate limit (decisão de produto); o servidor valida apenas o emoji e o destinatário.
- O tema completo do PO UI adiciona peso ao bundle (≈3 MB raw, ≈600 kB de transferência inicial); os budgets do Angular foram ajustados para isso.

## Autor

Feito por [Luiz Gustavo](https://github.com/iamtheluiz).
