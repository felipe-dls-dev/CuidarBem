// Leitura do arquivo de cópia de segurança do Crescer Bem (versão web).
//
// O arquivo é um JSON `{ format: 'crescer-bem-backup', version, exportedAt, encrypted, ... }`. Com senha, o conteúdo vem
// cifrado (PBKDF2-SHA256 + AES-GCM); sem senha, os dados vêm em `data`. O formato é o de `web/src/backup/backup.ts` do
// Crescer Bem. Aqui só lemos as tabelas que importam para o atendimento. Cartas, visitas, nomes de bebê, plano de parto,
// lista da maternidade, contadores, rotina, fotos e o diário de momentos NÃO são lidos: são íntimos da família e não
// têm uso clínico (coleta mínima).
//
// O arquivo vem de fora, então nada é confiado: cada linha é conferida campo a campo e só os campos conhecidos passam.
// Linha inválida é descartada e contada (o relatório da importação diz quantas), em vez de derrubar a importação inteira.

import { decryptText, type EncryptedPayload } from '../backup/crypto';
import { parseDate } from '../domain/dates';
import {
  ACCEPTANCES,
  ALL_MEASUREMENT_TYPES,
  ALLERGY_KINDS,
  APPOINTMENT_STATUSES,
  BREAST_SIDES,
  DATING_METHODS,
  EXAM_PERIODS,
  FEEDING_TYPES,
  FOOD_TEXTURES,
  GLUCOSE_MOMENTS,
  INTENSITIES,
  MEDICATION_STATUSES,
  PREGNANCY_STATUSES,
  SEXES,
  STOOL_COLORS,
  STOOL_CONSISTENCIES,
  SYMPTOMS,
  VACCINE_STATUSES,
} from '../domain/types';

export const CRESCER_BEM_FORMAT = 'crescer-bem-backup';
/** Última versão do formato que este importador conhece (a do Crescer Bem na época desta versão do Cuidar Bem). */
export const KNOWN_BACKUP_VERSION = 25;
/** No arquivo do Crescer Bem, a mãe é o "dono" -1 dos registros. */
export const MOTHER_OWNER = -1;

export class InvalidBackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidBackupError';
  }
}

export type Row = Record<string, unknown>;

/** Tabelas do arquivo que o Cuidar Bem lê. */
export const SOURCE_TABLES = [
  'babies',
  'mother',
  'pregnancies',
  'growth',
  'vaccines',
  'appointments',
  'healthEvents',
  'feedings',
  'medications',
  'sleeps',
  'diapers',
  'temperatures',
  'allergies',
  'milestones',
  'teeth',
  'questions',
  'glucose',
  'exams',
  'moods',
] as const;
export type SourceTable = (typeof SOURCE_TABLES)[number];

export interface ParsedBackup {
  version: number;
  exportedAt: string;
  tables: Record<SourceTable, Row[]>;
  /** Linhas descartadas por estarem inválidas ou apontarem para um bebê que não está no arquivo. */
  skippedRows: number;
  warnings: string[];
}

interface Envelope {
  format: string;
  version: number;
  exportedAt?: string;
  encrypted: boolean;
  data?: unknown;
}

// ---------------------------------------------------------------------------
// Validadores: cada um responde "este valor serve?"
// ---------------------------------------------------------------------------

type Check = (value: unknown) => boolean;
const isString: Check = (v) => typeof v === 'string';
const isNum: Check = (v) => typeof v === 'number' && Number.isFinite(v);
const isInt: Check = (v) => typeof v === 'number' && Number.isInteger(v);
const isId: Check = (v) => typeof v === 'number' && Number.isInteger(v) && v > 0;
const isBool: Check = (v) => typeof v === 'boolean';
const isOwnerId: Check = (v) => isId(v) || v === MOTHER_OWNER;
const oneOf =
  (options: readonly string[]): Check =>
  (v) =>
    typeof v === 'string' && options.includes(v);
const isDate: Check = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const { year, month, day } = parseDate(v);
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
};
const isTime: Check = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isDateTime: Check = (v) => typeof v === 'string' && isDate(v.slice(0, 10)) && v[10] === 'T' && isTime(v.slice(11));
const optional =
  (check: Check): Check =>
  (v) =>
    v === undefined || v === null || check(v);
const listOf =
  (check: Check): Check =>
  (v) =>
    Array.isArray(v) && v.every(check);
/** Dente de leite pelo código FDI: 51 a 55, 61 a 65, 71 a 75 e 81 a 85. */
const isToothCode: Check = (v) => typeof v === 'number' && Number.isInteger(v) && [5, 6, 7, 8].includes(Math.floor(v / 10)) && v % 10 >= 1 && v % 10 <= 5;

type Spec = Record<string, Check>;

const SPECS: Record<SourceTable, Spec> = {
  babies: {
    id: isId,
    name: isString,
    birthDate: isDate,
    birthTime: optional(isTime),
    sex: optional(oneOf(SEXES)),
    bloodType: optional(isString),
    notes: optional(isString),
    gestationalWeeksAtBirth: optional(isInt),
    emergencyNote: optional(isString),
  },
  mother: {
    id: isId,
    name: optional(isString),
    bloodType: optional(isString),
    notes: optional(isString),
    emergencyNote: optional(isString),
    heightCm: optional(isNum),
    tracksGlucose: optional(isBool),
    glucoseTargets: optional(listOf((v) => !!v && typeof v === 'object' && oneOf(GLUCOSE_MOMENTS)((v as { moment?: unknown }).moment) && isInt((v as { maxMgdl?: unknown }).maxMgdl))),
  },
  pregnancies: {
    id: isId,
    status: oneOf(PREGNANCY_STATUSES),
    babyName: optional(isString),
    babiesCount: isInt,
    method: oneOf(DATING_METHODS),
    lmp: optional(isDate),
    ultrasoundDate: optional(isDate),
    ultrasoundWeeks: optional(isInt),
    ultrasoundDays: optional(isInt),
    dueDate: isDate,
    notes: optional(isString),
    preWeightKg: optional(isNum),
    babyIds: optional(listOf(isId)),
    endedAt: optional(isDate),
  },
  growth: { id: isId, babyId: isOwnerId, date: isDate, type: oneOf(ALL_MEASUREMENT_TYPES), value: isNum, value2: optional(isNum), place: optional(isString), notes: optional(isString) },
  vaccines: {
    id: isId,
    babyId: isOwnerId,
    name: isString,
    dose: optional(isString),
    recommendedAgeMonths: optional(isInt),
    scheduledDate: optional(isDate),
    appliedDate: optional(isDate),
    status: oneOf(VACCINE_STATUSES),
    lot: optional(isString),
    place: optional(isString),
    reaction: optional(isString),
    notes: optional(isString),
  },
  appointments: {
    id: isId,
    babyId: isOwnerId,
    title: isString,
    dateTime: isDateTime,
    status: oneOf(APPOINTMENT_STATUSES),
    professional: optional(isString),
    place: optional(isString),
    reason: optional(isString),
    guidance: optional(isString),
    notes: optional(isString),
  },
  healthEvents: {
    id: isId,
    babyId: isOwnerId,
    dateTime: isDateTime,
    symptoms: listOf(oneOf(SYMPTOMS)),
    otherSymptom: optional(isString),
    intensity: oneOf(INTENSITIES),
    temperatureCelsius: optional(isNum),
    duration: optional(isString),
    actionsTaken: optional(isString),
    soughtCare: isBool,
    notes: optional(isString),
  },
  feedings: {
    id: isId,
    babyId: isOwnerId,
    dateTime: isDateTime,
    type: oneOf(FEEDING_TYPES),
    breastSide: optional(oneOf(BREAST_SIDES)),
    durationMinutes: optional(isNum),
    leftMinutes: optional(isNum),
    rightMinutes: optional(isNum),
    amountMl: optional(isNum),
    food: optional(isString),
    texture: optional(oneOf(FOOD_TEXTURES)),
    acceptance: optional(oneOf(ACCEPTANCES)),
    firstTime: isBool,
    reaction: optional(isString),
    notes: optional(isString),
  },
  medications: {
    id: isId,
    babyId: isOwnerId,
    name: isString,
    dosage: optional(isString),
    scheduledAt: isDateTime,
    status: oneOf(MEDICATION_STATUSES),
    givenAt: optional(isDateTime),
    notes: optional(isString),
    seriesId: optional(isInt),
  },
  sleeps: { id: isId, babyId: isOwnerId, start: isDateTime, end: isDateTime, notes: optional(isString) },
  diapers: {
    id: isId,
    babyId: isOwnerId,
    dateTime: isDateTime,
    pee: isBool,
    poop: isBool,
    stoolColor: optional(oneOf(STOOL_COLORS)),
    stoolConsistency: optional(oneOf(STOOL_CONSISTENCIES)),
    notes: optional(isString),
  },
  temperatures: { id: isId, babyId: isOwnerId, dateTime: isDateTime, celsius: isNum, notes: optional(isString) },
  allergies: { id: isId, babyId: isOwnerId, kind: oneOf(ALLERGY_KINDS), name: isString, reaction: optional(isString) },
  milestones: { id: isId, babyId: isId, key: isString, achievedDate: isDate },
  teeth: { id: isId, babyId: isOwnerId, code: isToothCode, date: isDate },
  questions: {
    id: isId,
    babyId: isOwnerId,
    text: isString,
    createdAt: isDateTime,
    answer: optional(isString),
    answeredAt: optional(isDateTime),
    appointmentId: optional(isId),
  },
  glucose: { id: isId, babyId: isOwnerId, dateTime: isDateTime, mgdl: isInt, moment: oneOf(GLUCOSE_MOMENTS), notes: optional(isString) },
  exams: {
    id: isId,
    babyId: isOwnerId,
    key: optional(isString),
    name: isString,
    period: oneOf(EXAM_PERIODS),
    requestedDate: optional(isDate),
    doneDate: optional(isDate),
    result: optional(isString),
    notes: optional(isString),
  },
  moods: { id: isId, babyId: isOwnerId, date: isDate, mood: isInt, energy: optional(isInt), needsHelp: isBool, notes: optional(isString) },
};

// Toda linha pode trazer as marcas de gravação (cópias antigas não têm).
for (const spec of Object.values(SPECS)) {
  spec.uid = optional(isString);
  spec.updatedAt = optional(isNum);
}

/** Cópias antigas podem não ter estas tabelas. */
const MAY_BE_MISSING: SourceTable[] = SOURCE_TABLES.filter((t) => t !== 'babies');
/** Tabelas cujas linhas não apontam para um bebê. */
const OWNERLESS: SourceTable[] = ['babies', 'mother', 'pregnancies'];

/** Confere a linha e devolve só os campos conhecidos; null se algum campo está inválido. */
function cleanRow(row: unknown, spec: Spec): Row | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const clean: Row = {};
  for (const [field, check] of Object.entries(spec)) {
    const value = (row as Row)[field];
    if (!check(value)) return null;
    if (value !== undefined && value !== null) clean[field] = value;
  }
  return clean;
}

// ---------------------------------------------------------------------------
// Abrir o arquivo
// ---------------------------------------------------------------------------

function parseEnvelope(text: string): Envelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new InvalidBackupError('Este arquivo não parece ser uma cópia de segurança do Crescer Bem.');
  }
  const env = parsed as Partial<Envelope> | null;
  if (!env || typeof env !== 'object' || env.format !== CRESCER_BEM_FORMAT || typeof env.version !== 'number') {
    throw new InvalidBackupError('Este arquivo não parece ser uma cópia de segurança do Crescer Bem.');
  }
  return env as Envelope;
}

/** Diz se o arquivo precisa de senha (sem tentar abrir). */
export function needsPassword(text: string): boolean {
  return parseEnvelope(text).encrypted === true;
}

/** Abre o arquivo (decifrando, se preciso) e devolve as tabelas já conferidas. Não grava nada. */
export async function readCrescerBemBackup(text: string, password: string | null): Promise<ParsedBackup> {
  const env = parseEnvelope(text);
  const warnings: string[] = [];
  if (env.version > KNOWN_BACKUP_VERSION) {
    warnings.push(`Este arquivo foi gerado por uma versão mais nova do Crescer Bem (formato ${env.version}; este app conhece até o ${KNOWN_BACKUP_VERSION}). O que for novo será ignorado.`);
  }

  let data: unknown;
  if (env.encrypted) {
    if (password === null || password === '') throw new InvalidBackupError('Esta cópia está protegida por senha.');
    const plain = await decryptText(env as unknown as EncryptedPayload, password);
    try {
      data = JSON.parse(plain);
    } catch {
      throw new InvalidBackupError('A cópia de segurança está danificada.');
    }
  } else {
    data = env.data;
  }
  if (!data || typeof data !== 'object') throw new InvalidBackupError('A cópia de segurança está vazia ou danificada.');

  const raw = data as Record<string, unknown>;
  if (!Array.isArray(raw.babies)) throw new InvalidBackupError('A cópia de segurança está incompleta (falta a lista de bebês).');

  let skipped = 0;
  const tables = {} as Record<SourceTable, Row[]>;
  for (const table of SOURCE_TABLES) {
    const found = raw[table];
    if (found === undefined && MAY_BE_MISSING.includes(table)) {
      tables[table] = [];
      continue;
    }
    if (!Array.isArray(found)) throw new InvalidBackupError(`A cópia de segurança está incompleta (falta "${table}").`);
    const rows: Row[] = [];
    const seen = new Set<number>();
    for (const item of found) {
      const row = cleanRow(item, SPECS[table]);
      if (!row || seen.has(row.id as number)) {
        skipped++;
        continue;
      }
      seen.add(row.id as number);
      rows.push(row);
    }
    tables[table] = rows;
  }

  // Integridade: todo registro aponta para um bebê que está no arquivo (ou para a mãe, se há perfil dela).
  const owners = new Set<number>(tables.babies.map((b) => b.id as number));
  if (tables.mother.length > 0) owners.add(MOTHER_OWNER);
  for (const table of SOURCE_TABLES) {
    if (OWNERLESS.includes(table)) continue;
    const before = tables[table].length;
    tables[table] = tables[table].filter((r) => owners.has(r.babyId as number));
    skipped += before - tables[table].length;
  }
  if (tables.mother.length > 1) {
    tables.mother = tables.mother.slice(0, 1);
    warnings.push('O arquivo tem mais de um perfil de mãe; só o primeiro foi lido.');
  }
  if (skipped > 0) warnings.push(`${skipped} registro(s) do arquivo estavam inválidos ou soltos e foram ignorados.`);

  return { version: env.version, exportedAt: typeof env.exportedAt === 'string' ? env.exportedAt : '', tables, skippedRows: skipped, warnings };
}
