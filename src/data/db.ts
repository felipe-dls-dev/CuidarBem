// Banco de dados local (IndexedDB via Dexie). Nada sai do navegador.

import Dexie, { type Table } from 'dexie';
import type {
  Allergy,
  Appointment,
  Baby,
  Diaper,
  Encounter,
  Exam,
  Feeding,
  GlucoseReading,
  GrowthMeasurement,
  HealthEvent,
  ImportLog,
  MedicationDose,
  MilestoneRecord,
  Mother,
  MoodEntry,
  Pregnancy,
  Question,
  Sleep,
  Stamped,
  Temperature,
  Tooth,
  Vaccine,
} from '../domain/types';

export const DB_NAME = 'cuidar-bem';

/** Identificador novo para um registro. `crypto.randomUUID` só existe em páginas seguras; o resto é o plano B. */
export function newUid(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Tabelas de registros clínicos: cada linha tem dono (mãe ou bebê) e origem (família ou profissional). */
export const RECORD_TABLES = [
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
export type RecordTableName = (typeof RECORD_TABLES)[number];

export class CuidarBemDB extends Dexie {
  mothers!: Table<Mother, number>;
  babies!: Table<Baby, number>;
  pregnancies!: Table<Pregnancy, number>;
  encounters!: Table<Encounter, number>;
  importLogs!: Table<ImportLog, number>;
  growth!: Table<GrowthMeasurement, number>;
  vaccines!: Table<Vaccine, number>;
  appointments!: Table<Appointment, number>;
  healthEvents!: Table<HealthEvent, number>;
  feedings!: Table<Feeding, number>;
  medications!: Table<MedicationDose, number>;
  sleeps!: Table<Sleep, number>;
  diapers!: Table<Diaper, number>;
  temperatures!: Table<Temperature, number>;
  allergies!: Table<Allergy, number>;
  milestones!: Table<MilestoneRecord, number>;
  teeth!: Table<Tooth, number>;
  questions!: Table<Question, number>;
  glucose!: Table<GlucoseReading, number>;
  exams!: Table<Exam, number>;
  moods!: Table<MoodEntry, number>;

  constructor(name: string = DB_NAME) {
    super(name);
    const owned = '++id, [ownerType+ownerId], uid';
    this.version(1).stores({
      mothers: '++id, name, sourceUid',
      babies: '++id, motherId, birthDate, sourceUid',
      pregnancies: '++id, motherId, status',
      encounters: '++id, [ownerType+ownerId], date',
      importLogs: '++id, at',
      growth: owned,
      vaccines: owned,
      appointments: owned,
      healthEvents: owned,
      feedings: owned,
      medications: owned,
      sleeps: owned,
      diapers: owned,
      temperatures: owned,
      allergies: owned,
      milestones: owned,
      teeth: owned,
      questions: owned,
      glucose: owned,
      exams: owned,
      moods: owned,
    });

    // As marcas são postas aqui, no banco, e não em cada tela: ninguém precisa lembrar de gravá-las.
    for (const table of [...RECORD_TABLES, 'mothers', 'babies', 'pregnancies', 'encounters'] as const) {
      this.table(table).hook('creating', (_key, row: Stamped) => {
        if (!row.uid) row.uid = newUid();
        if (row.updatedAt === undefined) row.updatedAt = Date.now();
      });
      this.table(table).hook('updating', (changes: Partial<Stamped>, _key, row: Stamped) => ({
        uid: changes.uid ?? row.uid ?? newUid(),
        updatedAt: Date.now(),
      }));
    }
  }

  /** As tabelas de registros clínicos, para código que trata todas do mesmo jeito. */
  get recordTables(): Table<{ id?: number; ownerType: string; ownerId: number; origin: string; uid?: string }, number>[] {
    return RECORD_TABLES.map((name) => this.table(name));
  }

  /** Todas as tabelas (para cópia de segurança e para apagar tudo). */
  get allTables(): Table<unknown, number>[] {
    return this.tables as Table<unknown, number>[];
  }
}

export const db = new CuidarBemDB();
