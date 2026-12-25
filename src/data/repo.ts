// Consultas e exclusões que juntam várias tabelas.

import { babyAlerts, motherAlerts, type Alert, type BabyBundle, type MotherBundle } from '../domain/alerts';
import type { Table } from 'dexie';
import type {
  Allergy,
  Appointment,
  Baby,
  Encounter,
  Feeding,
  HealthEvent,
  LocalDate,
  MedicationDose,
  MilestoneRecord,
  Mother,
  OwnerType,
  Pregnancy,
  Sleep,
  Temperature,
  Tooth,
} from '../domain/types';
import { db as defaultDb, RECORD_TABLES, type CuidarBemDB } from './db';

const owned = <T>(table: Table<T, number>, type: OwnerType, id: number): Promise<T[]> => table.where('[ownerType+ownerId]').equals([type, id]).toArray();

export interface BabyFile extends BabyBundle {
  mother: Mother | null;
  appointments: Appointment[];
  feedings: Feeding[];
  medications: MedicationDose[];
  sleeps: Sleep[];
  allergies: Allergy[];
  milestones: MilestoneRecord[];
  teeth: Tooth[];
  encounters: Encounter[];
}

export async function loadBabyFile(id: number, d: CuidarBemDB = defaultDb): Promise<BabyFile | null> {
  const baby = await d.babies.get(id);
  if (!baby) return null;
  const [mother, growth, vaccines, appointments, healthEvents, feedings, medications, sleeps, diapers, temperatures, allergies, milestones, teeth, questions, encounters] = await Promise.all([
    baby.motherId != null ? d.mothers.get(baby.motherId) : Promise.resolve(undefined),
    owned(d.growth, 'BABY', id),
    owned(d.vaccines, 'BABY', id),
    owned(d.appointments, 'BABY', id),
    owned(d.healthEvents, 'BABY', id),
    owned(d.feedings, 'BABY', id),
    owned(d.medications, 'BABY', id),
    owned(d.sleeps, 'BABY', id),
    owned(d.diapers, 'BABY', id),
    owned(d.temperatures, 'BABY', id),
    owned(d.allergies, 'BABY', id),
    owned(d.milestones, 'BABY', id),
    owned(d.teeth, 'BABY', id),
    owned(d.questions, 'BABY', id),
    owned(d.encounters, 'BABY', id),
  ]);
  return { baby, mother: mother ?? null, growth, vaccines, appointments, healthEvents, feedings, medications, sleeps, diapers, temperatures, allergies, milestones, teeth, questions, encounters };
}

export interface MotherFile extends MotherBundle {
  pregnancies: Pregnancy[];
  babies: Baby[];
  appointments: Appointment[];
  allergies: Allergy[];
  healthEvents: HealthEvent[];
  temperatures: Temperature[];
  encounters: Encounter[];
}

/** A gestação "atual": a ativa mais recente; sem ativa, a mais recente de todas. */
export function currentPregnancy(pregnancies: Pregnancy[]): Pregnancy | null {
  const byRecent = [...pregnancies].sort((a, b) => (a.dueDate < b.dueDate ? 1 : -1));
  return byRecent.find((p) => p.status === 'ACTIVE') ?? byRecent[0] ?? null;
}

export async function loadMotherFile(id: number, d: CuidarBemDB = defaultDb): Promise<MotherFile | null> {
  const mother = await d.mothers.get(id);
  if (!mother) return null;
  const [pregnancies, babies, growth, vaccines, appointments, glucose, exams, moods, questions, allergies, healthEvents, temperatures, encounters] = await Promise.all([
    d.pregnancies.where('motherId').equals(id).toArray(),
    d.babies.where('motherId').equals(id).toArray(),
    owned(d.growth, 'MOTHER', id),
    owned(d.vaccines, 'MOTHER', id),
    owned(d.appointments, 'MOTHER', id),
    owned(d.glucose, 'MOTHER', id),
    owned(d.exams, 'MOTHER', id),
    owned(d.moods, 'MOTHER', id),
    owned(d.questions, 'MOTHER', id),
    owned(d.allergies, 'MOTHER', id),
    owned(d.healthEvents, 'MOTHER', id),
    owned(d.temperatures, 'MOTHER', id),
    owned(d.encounters, 'MOTHER', id),
  ]);
  return { mother, pregnancy: currentPregnancy(pregnancies), pregnancies, babies, growth, vaccines, appointments, glucose, exams, moods, questions, allergies, healthEvents, temperatures, encounters };
}

// ---------------------------------------------------------------------------
// Painel
// ---------------------------------------------------------------------------

export interface BabyRow {
  baby: Baby;
  alerts: Alert[];
}

export interface FamilyRow {
  mother: Mother | null;
  pregnancy: Pregnancy | null;
  alerts: Alert[];
  babies: BabyRow[];
}

/** Todas as famílias com os sinais de atenção de cada pessoa. Bebês sem mãe cadastrada ficam em uma linha sem mãe. */
export async function loadDashboard(today: LocalDate, d: CuidarBemDB = defaultDb): Promise<FamilyRow[]> {
  const [mothers, babies] = await Promise.all([d.mothers.toArray(), d.babies.toArray()]);
  const rows: FamilyRow[] = [];
  const babyRow = async (baby: Baby): Promise<BabyRow> => {
    const file = await loadBabyFile(baby.id!, d);
    return { baby, alerts: file ? babyAlerts(file, today) : [] };
  };
  for (const mother of mothers) {
    const file = await loadMotherFile(mother.id!, d);
    rows.push({
      mother,
      pregnancy: file?.pregnancy ?? null,
      alerts: file ? motherAlerts(file, today) : [],
      babies: await Promise.all(babies.filter((b) => b.motherId === mother.id).map(babyRow)),
    });
  }
  for (const baby of babies.filter((b) => b.motherId == null || !mothers.some((m) => m.id === b.motherId))) {
    rows.push({ mother: null, pregnancy: null, alerts: [], babies: [await babyRow(baby)] });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Exclusão
// ---------------------------------------------------------------------------

async function deleteOwned(d: CuidarBemDB, type: OwnerType, id: number): Promise<void> {
  for (const name of RECORD_TABLES) await d.table(name).where('[ownerType+ownerId]').equals([type, id]).delete();
  await d.encounters.where('[ownerType+ownerId]').equals([type, id]).delete();
}

/** Apaga o bebê e tudo que pertence a ele. */
export async function deleteBaby(id: number, d: CuidarBemDB = defaultDb): Promise<void> {
  await d.transaction('rw', d.allTables, async () => {
    await deleteOwned(d, 'BABY', id);
    await d.babies.delete(id);
    const pregnancies = await d.pregnancies.toArray();
    for (const p of pregnancies) {
      if (p.babyIds?.includes(id)) await d.pregnancies.update(p.id!, { babyIds: p.babyIds.filter((x) => x !== id) });
    }
  });
}

/** Apaga a mãe, as gestações e os registros dela. Os bebês são apagados junto ou só desligados dela. */
export async function deleteMother(id: number, withBabies: boolean, d: CuidarBemDB = defaultDb): Promise<void> {
  const babies = await d.babies.where('motherId').equals(id).toArray();
  if (withBabies) for (const b of babies) await deleteBaby(b.id!, d);
  await d.transaction('rw', d.allTables, async () => {
    if (!withBabies) await d.babies.where('motherId').equals(id).modify({ motherId: null });
    await deleteOwned(d, 'MOTHER', id);
    await d.pregnancies.where('motherId').equals(id).delete();
    await d.mothers.delete(id);
  });
}

/** Apaga tudo (para recomeçar ou antes de entregar o computador). */
export async function clearEverything(d: CuidarBemDB = defaultDb): Promise<void> {
  await d.transaction('rw', d.allTables, async () => {
    for (const table of d.allTables) await table.clear();
  });
}
