// Importação do arquivo do Crescer Bem para o banco do Cuidar Bem.
//
// Regras:
//  - Idempotente: importar o mesmo arquivo (ou uma versão mais nova dele) de novo não duplica nada. Cada registro tem um
//    `uid` que vem do arquivo; sem ele (cópias antigas), o app calcula um a partir do conteúdo, que não muda.
//  - A família não apaga nada daqui: um registro que sumiu do arquivo novo continua no prontuário.
//  - Não sobrescreve o que o profissional já preencheu: em pacientes que já existem, só campos vazios são completados
//    (as observações da família são a exceção: são sempre as últimas que ela escreveu).
//  - Paciente que já existe é reconhecido pelo identificador do Crescer Bem ou por nome + data de nascimento, então
//    dá para cadastrar o bebê à mão e importar os dados depois.
//  - Tudo numa única transação: se algo falhar, nada é gravado.

import type { CuidarBemDB } from '../data/db';
import type { Baby, LocalDate, Mother, OwnerType, Pregnancy } from '../domain/types';
import { CATEGORIES, CATEGORY_OF_SOURCE, type CategoryKey } from './categories';
import { MOTHER_OWNER, SOURCE_TABLES, type ParsedBackup, type Row, type SourceTable } from './crescerBem';

const RECORD_SOURCES: readonly SourceTable[] = SOURCE_TABLES.filter((t) => t !== 'babies' && t !== 'mother' && t !== 'pregnancies');

// --- Utilitários ---

export const normalizeName = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** Hash de 53 bits (cyrb53): estável e rápido; serve para criar identificadores a partir do conteúdo. */
function hash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** JSON com as chaves em ordem, para comparar objetos pelo conteúdo. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const withoutVolatile = (row: Row): Row => {
  const { id: _id, uid: _uid, updatedAt: _updatedAt, ...rest } = row;
  return rest;
};

/** Identificador estável de uma linha do arquivo: o `uid` dela ou, se não tiver, um calculado do conteúdo. */
const rowUid = (kind: string, row: Row, scope: string): string => (typeof row.uid === 'string' && row.uid ? row.uid : `legacy:${kind}:${hash(scope + stable(withoutVolatile(row)))}`);

const babyUid = (row: Row): string => (typeof row.uid === 'string' && row.uid ? row.uid : `legacy:baby:${hash(`${normalizeName(String(row.name))}|${row.birthDate}`)}`);

const isEmpty = (v: unknown): boolean => v === undefined || v === null || v === '';

/** Campos de `patch` que o paciente existente ainda não tem. */
function missingFields<T extends object>(existing: T, patch: Partial<T>): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(patch) as (keyof T)[]) {
    if (isEmpty(existing[key]) && !isEmpty(patch[key])) out[key] = patch[key];
  }
  return out;
}

const familyNotesOf = (row: Row): string | null => {
  const parts: string[] = [];
  if (typeof row.notes === 'string' && row.notes.trim()) parts.push(row.notes.trim());
  if (typeof row.emergencyNote === 'string' && row.emergencyNote.trim()) parts.push(`Cartão de emergência: ${row.emergencyNote.trim()}`);
  return parts.length > 0 ? parts.join('\n') : null;
};

// --- Quem é quem ---

async function matchBaby(d: CuidarBemDB, row: Row): Promise<Baby | null> {
  const uid = babyUid(row);
  const byUid = await d.babies.where('sourceUid').equals(uid).first();
  if (byUid) return byUid;
  const name = normalizeName(String(row.name));
  const sameDay = await d.babies.where('birthDate').equals(String(row.birthDate)).toArray();
  return sameDay.find((b) => normalizeName(b.name) === name) ?? null;
}

const needsMother = (parsed: ParsedBackup): boolean => parsed.tables.mother.length > 0 || parsed.tables.pregnancies.length > 0;

const motherName = (parsed: ParsedBackup): string => {
  const given = parsed.tables.mother[0]?.name;
  if (typeof given === 'string' && given.trim()) return given.trim();
  const first = parsed.tables.babies[0]?.name;
  return typeof first === 'string' ? `Mãe de ${first}` : 'Mãe (nome não informado)';
};

async function matchMother(d: CuidarBemDB, parsed: ParsedBackup, babyMatches: (Baby | null)[]): Promise<Mother | null> {
  if (!needsMother(parsed)) return null;
  const row = parsed.tables.mother[0];
  if (row && typeof row.uid === 'string') {
    const byUid = await d.mothers.where('sourceUid').equals(row.uid).first();
    if (byUid) return byUid;
  }
  for (const baby of babyMatches) {
    if (baby?.motherId != null) {
      const mother = await d.mothers.get(baby.motherId);
      if (mother) return mother;
    }
  }
  if (typeof row?.name === 'string' && row.name.trim()) {
    const name = normalizeName(row.name);
    const all = await d.mothers.toArray();
    return all.find((m) => !m.sourceUid && normalizeName(m.name) === name) ?? null;
  }
  return null;
}

// --- Pré-visualização ---

export interface PersonPreview {
  name: string;
  /** Paciente que já existe e será completado (em vez de criar outro). */
  match: { id: number; name: string } | null;
  note: string | null;
}

export interface ImportPreview {
  version: number;
  exportedAt: string;
  warnings: string[];
  skippedRows: number;
  mother: PersonPreview | null;
  babies: PersonPreview[];
  /** Quantos registros cada categoria tem no arquivo. */
  counts: Record<CategoryKey, number>;
}

export async function previewImport(parsed: ParsedBackup, d: CuidarBemDB): Promise<ImportPreview> {
  const babyMatches = await Promise.all(parsed.tables.babies.map((row) => matchBaby(d, row)));
  const motherMatch = await matchMother(d, parsed, babyMatches);
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.sources.reduce((n, s) => n + parsed.tables[s].length, 0)])) as Record<CategoryKey, number>;
  const row = parsed.tables.mother[0];
  return {
    version: parsed.version,
    exportedAt: parsed.exportedAt,
    warnings: parsed.warnings,
    skippedRows: parsed.skippedRows,
    mother: needsMother(parsed)
      ? {
          name: motherName(parsed),
          match: motherMatch ? { id: motherMatch.id!, name: motherMatch.name } : null,
          note: row && typeof row.name === 'string' && row.name.trim() ? 'No Crescer Bem a mãe usa só um apelido: complete o nome e os dados de contato depois.' : 'O arquivo não traz o nome da mãe: complete o cadastro depois.',
        }
      : null,
    babies: parsed.tables.babies.map((b, i) => ({
      name: String(b.name),
      match: babyMatches[i] ? { id: babyMatches[i]!.id!, name: babyMatches[i]!.name } : null,
      note: null,
    })),
    counts,
  };
}

// --- Aplicar ---

export interface ImportOptions {
  categories: ReadonlySet<CategoryKey>;
  /** Dia em que o profissional confirmou ter a autorização da paciente. */
  consentDate: LocalDate;
  fileName?: string | null;
  /** Relógio injetável para os testes. */
  now?: number;
}

export interface ImportResult {
  motherId: number | null;
  babyIds: number[];
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
}

export async function applyImport(parsed: ParsedBackup, options: ImportOptions, d: CuidarBemDB): Promise<ImportResult> {
  const now = options.now ?? Date.now();
  const result: ImportResult = { motherId: null, babyIds: [], created: 0, updated: 0, unchanged: 0, skipped: parsed.skippedRows };

  await d.transaction('rw', d.allTables, async () => {
    const babyMatches = await Promise.all(parsed.tables.babies.map((row) => matchBaby(d, row)));
    const motherMatch = await matchMother(d, parsed, babyMatches);

    // --- Mãe ---
    let motherId: number | null = null;
    if (needsMother(parsed)) {
      const row = parsed.tables.mother[0];
      const sourceUid = typeof row?.uid === 'string' ? row.uid : null;
      const incoming = {
        bloodType: (row?.bloodType as string | undefined) ?? null,
        heightCm: (row?.heightCm as number | undefined) ?? null,
        glucoseTargets: options.categories.has('glucose') ? (row?.glucoseTargets as Mother['glucoseTargets']) : undefined,
      };
      if (motherMatch) {
        motherId = motherMatch.id!;
        const patch: Partial<Mother> = { ...missingFields(motherMatch, { ...incoming, sourceUid }), ...(motherMatch.consentDate ? {} : { consentDate: options.consentDate, consentNote: 'Autorizou o uso do arquivo do Crescer Bem.' }) };
        const notes = row ? familyNotesOf(row) : null;
        if (notes !== (motherMatch.familyNotes ?? null)) patch.familyNotes = notes;
        if (Object.keys(patch).length > 0) {
          await d.mothers.update(motherId, patch);
          result.updated++;
        } else result.unchanged++;
      } else {
        motherId = await d.mothers.add({
          name: motherName(parsed),
          sourceUid,
          ...incoming,
          familyNotes: row ? familyNotesOf(row) : null,
          consentDate: options.consentDate,
          consentNote: 'Autorizou o uso do arquivo do Crescer Bem.',
          createdAt: now,
        });
        result.created++;
      }
      result.motherId = motherId;
    }

    // --- Bebês ---
    const babyMap = new Map<number, number>();
    for (const [i, row] of parsed.tables.babies.entries()) {
      const match = babyMatches[i];
      const incoming = {
        birthTime: (row.birthTime as string | undefined) ?? null,
        sex: (row.sex as Baby['sex']) ?? null,
        bloodType: (row.bloodType as string | undefined) ?? null,
        gestationalWeeksAtBirth: (row.gestationalWeeksAtBirth as number | undefined) ?? null,
        motherId,
      };
      if (match) {
        babyMap.set(row.id as number, match.id!);
        const patch: Partial<Baby> = missingFields(match, { ...incoming, sourceUid: babyUid(row) });
        const notes = familyNotesOf(row);
        if (notes !== (match.familyNotes ?? null)) patch.familyNotes = notes;
        if (Object.keys(patch).length > 0) {
          await d.babies.update(match.id!, patch);
          result.updated++;
        } else result.unchanged++;
      } else {
        const id = await d.babies.add({
          sourceUid: babyUid(row),
          name: String(row.name),
          birthDate: String(row.birthDate),
          ...incoming,
          familyNotes: familyNotesOf(row),
          createdAt: now,
        });
        babyMap.set(row.id as number, id);
        result.created++;
      }
    }
    result.babyIds = [...babyMap.values()];

    // --- Gestações ---
    if (motherId !== null && options.categories.has('pregnancy')) {
      for (const row of parsed.tables.pregnancies) {
        const sourceUid = rowUid('pregnancy', row, String(motherId));
        const babyIds = ((row.babyIds as number[] | undefined) ?? []).map((id) => babyMap.get(id)).filter((id): id is number => id !== undefined);
        const fields = {
          status: row.status as Pregnancy['status'],
          babiesCount: row.babiesCount as number,
          method: row.method as Pregnancy['method'],
          lmp: (row.lmp as string | undefined) ?? null,
          ultrasoundDate: (row.ultrasoundDate as string | undefined) ?? null,
          ultrasoundWeeks: (row.ultrasoundWeeks as number | undefined) ?? null,
          ultrasoundDays: (row.ultrasoundDays as number | undefined) ?? null,
          dueDate: row.dueDate as string,
          preWeightKg: (row.preWeightKg as number | undefined) ?? null,
          endedAt: (row.endedAt as string | undefined) ?? null,
        };
        const existing =
          (await d.pregnancies.where('motherId').equals(motherId).filter((p) => p.sourceUid === sourceUid).first()) ??
          (await d.pregnancies.where('motherId').equals(motherId).filter((p) => !p.sourceUid && p.dueDate === fields.dueDate).first());
        if (!existing) {
          await d.pregnancies.add({ ...fields, motherId, sourceUid, babyIds });
          result.created++;
          continue;
        }
        // O que o profissional já preencheu (datação corrigida, risco, observações) fica. Da família só entram os campos que
        // faltam, o desfecho da gestação (nasceu ou encerrou) e os bebês ligados a ela.
        const mergedBabies = [...new Set([...(existing.babyIds ?? []), ...babyIds])];
        const patch: Partial<Pregnancy> = missingFields(existing, { lmp: fields.lmp, ultrasoundDate: fields.ultrasoundDate, ultrasoundWeeks: fields.ultrasoundWeeks, ultrasoundDays: fields.ultrasoundDays, preWeightKg: fields.preWeightKg, endedAt: fields.endedAt, sourceUid });
        if (existing.status === 'ACTIVE' && fields.status !== 'ACTIVE') patch.status = fields.status;
        if (mergedBabies.length !== (existing.babyIds ?? []).length) patch.babyIds = mergedBabies;
        if (Object.keys(patch).length > 0) {
          await d.pregnancies.update(existing.id!, patch);
          result.updated++;
        } else result.unchanged++;
      }
    }

    // --- Registros ---
    for (const table of RECORD_SOURCES) {
      const category = CATEGORY_OF_SOURCE[table];
      if (!category || !options.categories.has(category)) continue;
      const target = d.table(table);
      for (const row of parsed.tables[table]) {
        const fromMother = row.babyId === MOTHER_OWNER;
        const ownerId = fromMother ? motherId : (babyMap.get(row.babyId as number) ?? null);
        if (ownerId === null) {
          result.skipped++;
          continue;
        }
        const ownerType: OwnerType = fromMother ? 'MOTHER' : 'BABY';
        const scope = fromMother ? 'mother' : String(parsed.tables.babies.find((b) => b.id === row.babyId)?.uid ?? row.babyId);
        const uid = rowUid(table, row, scope);
        const { id: _id, babyId: _babyId, uid: _uid, updatedAt, appointmentId: _appointmentId, ...fields } = row;
        const incoming = { ...fields, ownerType, ownerId, origin: 'FAMILY' as const };

        const existing = (await target.where('uid').equals(uid).toArray()).find((r) => r.ownerType === ownerType && r.ownerId === ownerId);
        if (!existing) {
          await target.add({ ...incoming, uid, updatedAt: typeof updatedAt === 'number' ? updatedAt : now });
          result.created++;
        } else if (stable(withoutVolatile(existing as unknown as Row)) === stable(incoming)) {
          result.unchanged++;
        } else {
          await target.put({ ...incoming, id: existing.id, uid, updatedAt: typeof updatedAt === 'number' ? updatedAt : now });
          result.updated++;
        }
      }
    }

    await d.importLogs.add({
      at: new Date(now).toISOString(),
      fileName: options.fileName ?? null,
      exportedAt: parsed.exportedAt,
      consentDate: options.consentDate,
      categories: [...options.categories],
      motherId,
      babyIds: result.babyIds,
      created: result.created,
      updated: result.updated,
      unchanged: result.unchanged,
      skipped: result.skipped,
    });
  });

  return result;
}
