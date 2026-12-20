import type Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';

export type DictionaryEntry = {
  id: string;
  word: string;
  phonetic: string;
  definitions: string;
  examples: string;
  tags: string;
  source_type: string;
  source_context: string;
  added_at: string;
  repetitions: number;
  ease_factor: number;
  interval_days: number;
  next_review_at: string | null;
  last_review_at: string | null;
  review_count: number;
  correct_count: number;
  mastery_level: number;
  is_archived: number;
};

type EcdictRow = {
  word: string;
  phonetic: string;
  definition: string;
  translation: string;
  pos: string;
  collins: number;
  oxford: number;
  tag: string;
  bnc: number;
  frq: number;
  exchange: string;
  detail: string;
  audio: string;
};

const CSV_COLUMNS = [
  'word',
  'phonetic',
  'definition',
  'translation',
  'pos',
  'collins',
  'oxford',
  'tag',
  'bnc',
  'frq',
  'exchange',
  'detail',
  'audio',
];

function normalizeWord(word: string): string {
  return word.trim().toLowerCase();
}

function detectDefaultCsvPath(): string {
  const candidates = [
    path.resolve(process.cwd(), '../ECDICT/ecdict.csv'),
    path.resolve(process.cwd(), 'ECDICT/ecdict.csv'),
    path.resolve(app.getAppPath(), '../ECDICT/ecdict.csv'),
    path.resolve(app.getAppPath(), '../../ECDICT/ecdict.csv'),
  ];
  return candidates.find(p => fs.existsSync(p)) || candidates[0];
}

function getSetting(db: Database.Database, key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as any;
  return row?.value ?? fallback;
}

function setSetting(db: Database.Database, key: string, value: string): void {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = ?
  `).run(key, value, now, value, now);
}

function parseCsvRecords(input: string, onRecord: (record: string[]) => void): void {
  let field = '';
  let record: string[] = [];
  let quoted = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (quoted) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      record.push(field);
      field = '';
    } else if (ch === '\n') {
      record.push(field.replace(/\r$/, ''));
      onRecord(record);
      record = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || record.length > 0) {
    record.push(field);
    onRecord(record);
  }
}

function toNumber(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function rowFromRecord(record: string[]): EcdictRow | null {
  if (record.length < CSV_COLUMNS.length) return null;
  const word = normalizeWord(record[0] || '');
  if (!word) return null;
  return {
    word,
    phonetic: record[1] || '',
    definition: record[2] || '',
    translation: record[3] || '',
    pos: record[4] || '',
    collins: toNumber(record[5] || ''),
    oxford: toNumber(record[6] || ''),
    tag: record[7] || '',
    bnc: toNumber(record[8] || ''),
    frq: toNumber(record[9] || ''),
    exchange: record[10] || '',
    detail: record[11] || '',
    audio: record[12] || '',
  };
}

function splitTranslations(text: string, posFallback = ''): Array<{ pos: string; meaning: string }> {
  const lines = text.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const defs = lines.map(line => {
    const match = line.match(/^([a-z.]+)\s+(.+)$/i);
    if (match) {
      return { pos: match[1], meaning: match[2].trim() };
    }
    return { pos: posFallback, meaning: line };
  }).filter(d => d.meaning);
  return defs.length ? defs : [];
}

function splitExamples(definition: string): string[] {
  return definition
    .split(/\n+/)
    .map(line => line.trim())
    .filter(line => /^[A-Z].*[.?!]$/.test(line))
    .slice(0, 3);
}

function toDictionaryEntry(row: any): DictionaryEntry {
  const definitions = splitTranslations(row.translation || row.definition || '', row.pos || '');
  const examples = splitExamples(row.definition || '');
  const tags = ['ecdict'];
  if (row.tag) tags.push(...String(row.tag).split(/\s+/).filter(Boolean).slice(0, 5));
  if (row.oxford) tags.push('oxford');
  if (row.collins) tags.push('collins');

  return {
    id: `ecdict:${row.word}`,
    word: row.word,
    phonetic: row.phonetic || '',
    definitions: JSON.stringify(definitions),
    examples: JSON.stringify(examples),
    tags: JSON.stringify(Array.from(new Set(tags))),
    source_type: 'ecdict',
    source_context: 'ECDICT offline dictionary',
    added_at: '',
    repetitions: 0,
    ease_factor: 2.5,
    interval_days: 1,
    next_review_at: null,
    last_review_at: null,
    review_count: 0,
    correct_count: 0,
    mastery_level: 0,
    is_archived: 0,
  };
}

export function ensureEcdictDefaults(db: Database.Database): void {
  const defaultPath = detectDefaultCsvPath();
  setSetting(db, 'ecdict_enabled', getSetting(db, 'ecdict_enabled', 'true'));
  setSetting(db, 'ecdict_csv_path', getSetting(db, 'ecdict_csv_path', defaultPath));
  setSetting(db, 'ecdict_auto_import', getSetting(db, 'ecdict_auto_import', 'true'));
}

export function autoImportEcdictIfNeeded(db: Database.Database): void {
  if (getSetting(db, 'ecdict_enabled', 'true') !== 'true') return;
  if (getSetting(db, 'ecdict_auto_import', 'true') !== 'true') return;
  const count = (db.prepare('SELECT COUNT(*) as count FROM dictionary_entries').get() as any)?.count || 0;
  if (count > 0) return;
  const csvPath = getSetting(db, 'ecdict_csv_path', detectDefaultCsvPath());
  if (!fs.existsSync(csvPath)) return;
  importEcdictCsv(db, csvPath);
}

export function getEcdictStatus(db: Database.Database): any {
  const csvPath = getSetting(db, 'ecdict_csv_path', detectDefaultCsvPath());
  const count = (db.prepare('SELECT COUNT(*) as count FROM dictionary_entries').get() as any)?.count || 0;
  return {
    enabled: getSetting(db, 'ecdict_enabled', 'true') === 'true',
    auto_import: getSetting(db, 'ecdict_auto_import', 'true') === 'true',
    csv_path: csvPath,
    csv_exists: fs.existsSync(csvPath),
    entry_count: count,
    last_import_at: getSetting(db, 'ecdict_last_import_at', ''),
  };
}

export function importEcdictCsv(db: Database.Database, csvPath?: string): any {
  const resolvedPath = csvPath || getSetting(db, 'ecdict_csv_path', detectDefaultCsvPath());
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`ECDICT CSV 不存在：${resolvedPath}`);
  }

  const startedAt = Date.now();
  const csv = fs.readFileSync(resolvedPath, 'utf-8');
  const insert = db.prepare(`
    INSERT OR REPLACE INTO dictionary_entries (
      word, phonetic, definition, translation, pos, collins, oxford, tag, bnc, frq, exchange, detail, audio
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let imported = 0;
  let skipped = 0;
  let isHeader = true;

  const transaction = db.transaction(() => {
    db.prepare('DELETE FROM dictionary_entries').run();
    parseCsvRecords(csv, record => {
      if (isHeader) {
        isHeader = false;
        return;
      }
      const row = rowFromRecord(record);
      if (!row) {
        skipped++;
        return;
      }
      insert.run(
        row.word,
        row.phonetic,
        row.definition,
        row.translation,
        row.pos,
        row.collins,
        row.oxford,
        row.tag,
        row.bnc,
        row.frq,
        row.exchange,
        row.detail,
        row.audio,
      );
      imported++;
    });
  });

  transaction();
  const now = new Date().toISOString();
  setSetting(db, 'ecdict_csv_path', resolvedPath);
  setSetting(db, 'ecdict_last_import_at', now);
  return { imported, skipped, ms: Date.now() - startedAt, csv_path: resolvedPath, imported_at: now };
}

export function searchEcdict(db: Database.Database, query: string, limit = 20): DictionaryEntry[] {
  if (getSetting(db, 'ecdict_enabled', 'true') !== 'true') return [];
  const q = normalizeWord(query);
  if (!q) return [];
  const rows = db.prepare(`
    SELECT * FROM dictionary_entries
    WHERE word LIKE ? OR word LIKE ?
    ORDER BY
      CASE WHEN word = ? THEN 0 WHEN word LIKE ? THEN 1 ELSE 2 END,
      collins DESC,
      oxford DESC,
      frq DESC,
      word ASC
    LIMIT ?
  `).all(`${q}%`, `%${q}%`, q, `${q}%`, limit) as any[];
  return rows.map(toDictionaryEntry).filter(entry => JSON.parse(entry.definitions || '[]').length > 0);
}

export function getEcdictEntry(db: Database.Database, word: string): DictionaryEntry | null {
  if (getSetting(db, 'ecdict_enabled', 'true') !== 'true') return null;
  const row = db.prepare('SELECT * FROM dictionary_entries WHERE word = ?').get(normalizeWord(word)) as any;
  return row ? toDictionaryEntry(row) : null;
}
