import type { PublicRoom } from './protocol.js';

function usefulIssues(room: PublicRoom) {
  return room.issues.filter(
    issue => issue.result && (issue.result.votes ?? 0) > 0,
  );
}

function number(value?: number): string {
  if (value === undefined) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

export function recapMarkdown(room: PublicRoom): string {
  const lines = [
    `# PO Poker — Sala ${room.code}`,
    '',
    '| História | Estimativa | Média | Mediana | Consenso | Votos |',
    '| --- | --- | --- | --- | --- | --- |',
  ];

  for (const issue of usefulIssues(room)) {
    const result = issue.result!;
    lines.push(
      `| ${issue.title.replaceAll('|', '\\|')} | ${result.estimate ?? '—'} | ${number(result.average)} | ${number(result.median)} | ${result.consensus ? 'Sim' : 'Não'} | ${result.votes} |`,
    );
  }

  return lines.join('\n');
}

export function recapCsv(room: PublicRoom): string {
  const lines = ['Historia,Estimativa,Media,Mediana,Consenso,Votos'];
  for (const issue of usefulIssues(room)) {
    const result = issue.result!;
    lines.push(
      [
        csvCell(issue.title),
        csvCell(result.estimate ?? ''),
        csvCell(number(result.average)),
        csvCell(number(result.median)),
        csvCell(result.consensus ? 'Sim' : 'Não'),
        csvCell(String(result.votes)),
      ].join(','),
    );
  }
  return lines.join('\n');
}
