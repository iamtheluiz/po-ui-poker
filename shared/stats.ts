export interface VoteStats {
  count: number;
  numericCount: number;
  average?: number;
  median?: number;
  consensus: boolean;
  distribution: { value: string; count: number }[];
}

export function numericValue(value: string): number | undefined {
  if (value === '½') return 0.5;
  if (value === '?' || value === '☕') return undefined;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function computeStats(votes: string[], deck: string[]): VoteStats {
  const numbers = votes
    .map(numericValue)
    .filter((value): value is number => value !== undefined)
    .sort((a, b) => a - b);

  const average = numbers.length
    ? numbers.reduce((total, value) => total + value, 0) / numbers.length
    : undefined;

  const middle = Math.floor(numbers.length / 2);
  const median = !numbers.length
    ? undefined
    : numbers.length % 2
      ? numbers[middle]
      : (numbers[middle - 1] + numbers[middle]) / 2;

  const counts = new Map<string, number>();
  for (const vote of votes) counts.set(vote, (counts.get(vote) ?? 0) + 1);

  return {
    count: votes.length,
    numericCount: numbers.length,
    average,
    median,
    consensus: votes.length >= 2 && votes.every(vote => vote === votes[0]),
    distribution: deck
      .filter(value => counts.has(value))
      .map(value => ({ value, count: counts.get(value)! })),
  };
}

export function mostVoted(votes: string[], deck: string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const vote of votes) counts.set(vote, (counts.get(vote) ?? 0) + 1);

  let best: string | undefined;
  let bestCount = 0;
  for (const value of deck) {
    const count = counts.get(value) ?? 0;
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}
