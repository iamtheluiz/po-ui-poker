import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicRoom } from '../shared/protocol.js';
import { recapCsv, recapMarkdown } from '../shared/recap.js';

const room: PublicRoom = {
  code: 'ABC123',
  deckId: 'fibonacci',
  deck: ['0', '1', '2', '3', '5', '8', '?'],
  revealed: true,
  round: 2,
  hostId: 'host',
  locked: false,
  version: 2,
  issues: [
    {
      id: 'one',
      title: 'Checkout, carrinho',
      estimate: '5',
      result: {
        estimate: '5',
        average: 5,
        median: 5,
        consensus: true,
        votes: 2,
      },
    },
    {
      id: 'two',
      title: 'Tela "nova"',
      estimate: '3',
      result: {
        estimate: '3',
        average: 2.8,
        median: 2,
        consensus: false,
        votes: 3,
      },
    },
    { id: 'three', title: 'Ainda não revelada' },
  ],
  participants: [],
};

test('recap Markdown inclui apenas histórias reveladas', () => {
  const markdown = recapMarkdown(room);
  assert.match(markdown, /Sala ABC123/);
  assert.match(markdown, /Checkout, carrinho/);
  assert.match(markdown, /Tela "nova"/);
  assert.doesNotMatch(markdown, /Ainda não revelada/);
  assert.match(markdown, /2\.8/);
});

test('recap CSV escapa vírgulas e aspas', () => {
  const csv = recapCsv(room);
  assert.match(csv, /"Checkout, carrinho"/);
  assert.match(csv, /"Tela ""nova"""/);
  assert.doesNotMatch(csv, /Ainda não revelada/);
});
