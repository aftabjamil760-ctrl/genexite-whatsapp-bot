import { parse } from 'csv-parse/sync';

const list = (value) => String(value || '').split('|').map((v) => v.trim()).filter(Boolean);

export function parseSeed(csv) {
  return parse(csv, { columns: true, skip_empty_lines: true, bom: true }).map((r) => ({
    qaId: r.id, category: r.category, intent: r.intent,
    sampleQuestions: list(r.sample_questions), keywords: list(r.keywords),
    answer: r.answer, status: r.status, active: true,
  }));
}
