export const DECKS = {
  fibonacci: ['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '?', '☕'],
  modified: ['0', '½', '1', '2', '3', '5', '8', '13', '20', '40', '100', '?'],
  tshirt: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '?'],
  powers: ['1', '2', '4', '8', '16', '32', '64', '?'],
  fours: [
    '0',
    '4',
    '8',
    '12',
    '16',
    '20',
    '24',
    '28',
    '32',
    '36',
    '40',
    '44',
    '48',
    '52',
    '56',
    '60',
    '64',
    '68',
    '72',
    '76',
    '80',
    '☕',
  ],
} as const;

export type BuiltInDeckId = keyof typeof DECKS;
export type DeckId = BuiltInDeckId | 'custom';

export const DECK_LABELS: Record<DeckId, string> = {
  fibonacci: 'Fibonacci',
  modified: 'Fibonacci modificado',
  tshirt: 'Tamanhos (T-shirt)',
  powers: 'Potências de 2',
  fours: 'Sequência de 4',
  custom: 'Personalizado',
};

export function isDeckId(value: unknown): value is DeckId {
  return typeof value === 'string' && (value === 'custom' || Object.hasOwn(DECKS, value));
}

export function parseCustomValues(input: string): string[] {
  return input
    .split(',')
    .map(value => value.trim())
    .filter(Boolean)
    .slice(0, 20);
}

export function deckValues(id: DeckId, custom?: string[]): string[] | null {
  if (id !== 'custom') {
    return DECKS[id] ? [...DECKS[id]] : null;
  }
  const values = [...new Set((custom ?? []).map(value => value.trim()).filter(Boolean))];
  if (values.length < 2 || values.length > 20) return null;
  if (values.some(value => value.length > 8)) return null;
  return values;
}
