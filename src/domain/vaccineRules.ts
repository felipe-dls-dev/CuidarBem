// Calendário de vacinas: o que se espera por idade e o que está registrado.
//
// O calendário abaixo é o mesmo do Crescer Bem: uma versão SIMPLIFICADA do Calendário Nacional de Vacinação para os
// primeiros 15 meses, mantida em sincronia com o app da família. Não traz os reforços de 4 anos nem as campanhas.
// O Cuidar Bem confere "o que está registrado", nunca "o que a criança tomou": a ausência de registro pode ser só falta
// de anotação. A caderneta de vacinação e o PNI vigente são a referência oficial.

import { isAfter, isBefore, minusDays, plusDays, plusMonths } from './dates';
import type { Baby, LocalDate, Vaccine } from './types';

export interface SuggestedVaccine {
  name: string;
  dose: string;
  ageMonths: number;
}

const s = (name: string, dose: string, ageMonths: number): SuggestedVaccine => ({ name, dose, ageMonths });

export const VACCINE_SCHEDULE: readonly SuggestedVaccine[] = [
  s('BCG', 'Dose única', 0),
  s('Hepatite B', 'Dose ao nascer', 0),
  s('Penta (DTP/Hib/Hepatite B)', '1ª dose', 2),
  s('VIP (poliomielite inativada)', '1ª dose', 2),
  s('Pneumocócica 10-valente', '1ª dose', 2),
  s('Rotavírus', '1ª dose', 2),
  s('Meningocócica C', '1ª dose', 3),
  s('Penta (DTP/Hib/Hepatite B)', '2ª dose', 4),
  s('VIP (poliomielite inativada)', '2ª dose', 4),
  s('Pneumocócica 10-valente', '2ª dose', 4),
  s('Rotavírus', '2ª dose', 4),
  s('Meningocócica C', '2ª dose', 5),
  s('Penta (DTP/Hib/Hepatite B)', '3ª dose', 6),
  s('VIP (poliomielite inativada)', '3ª dose', 6),
  s('Febre amarela', '1 dose', 9),
  s('Tríplice viral (sarampo, caxumba, rubéola)', '1ª dose', 12),
  s('Pneumocócica 10-valente', 'Reforço', 12),
  s('Meningocócica C', 'Reforço', 12),
  s('DTP (tríplice bacteriana)', '1º reforço', 15),
  s('Hepatite A', 'Dose única', 15),
  s('Tetra viral (sarampo, caxumba, rubéola, varicela)', 'Dose única', 15),
];

export const VACCINE_NOTE =
  'Calendário simplificado (0 a 15 meses), igual ao do Crescer Bem. Confira com a caderneta de vacinação e o Calendário Nacional vigente. ' +
  'Prematuros seguem a idade cronológica; a BCG é aplicada quando o peso é de 2 kg ou mais.';

export const vaccineKey = (name: string, dose: string | null | undefined): string => `${name.trim().toLowerCase()}|${(dose ?? '').trim().toLowerCase()}`;

/** Dias depois da data prevista a partir dos quais a falta de registro vira "atrasada". */
export const VACCINE_OVERDUE_AFTER_DAYS = 30;

export type VaccineLineStatus = 'APPLIED' | 'NOT_APPLICABLE' | 'PLANNED' | 'DUE' | 'OVERDUE';

export const vaccineLineStatusLabel: Record<VaccineLineStatus, string> = {
  APPLIED: 'Aplicada',
  NOT_APPLICABLE: 'Não se aplica',
  PLANNED: 'Ainda não é a idade',
  DUE: 'Na idade (sem registro)',
  OVERDUE: 'Sem registro após o prazo',
};

export interface VaccineLine {
  suggested: SuggestedVaccine;
  dueDate: LocalDate;
  record: Vaccine | null;
  status: VaccineLineStatus;
}

export interface VaccineChecklist {
  lines: VaccineLine[];
  /** Vacinas registradas que não estão no calendário simplificado. */
  others: Vaccine[];
}

/** Confere o calendário com os registros de um bebê. Um registro "aplicado" tem preferência sobre um "previsto" da mesma vacina. */
export function vaccineChecklist(baby: Pick<Baby, 'birthDate'>, vaccines: Vaccine[], today: LocalDate): VaccineChecklist {
  const byKey = new Map<string, Vaccine>();
  for (const v of vaccines) {
    const key = vaccineKey(v.name, v.dose);
    const current = byKey.get(key);
    if (!current || (v.status === 'APPLIED' && current.status !== 'APPLIED')) byKey.set(key, v);
  }
  const known = new Set(VACCINE_SCHEDULE.map((x) => vaccineKey(x.name, x.dose)));
  const lines = VACCINE_SCHEDULE.map<VaccineLine>((suggested) => {
    const dueDate = plusMonths(baby.birthDate, suggested.ageMonths);
    const record = byKey.get(vaccineKey(suggested.name, suggested.dose)) ?? null;
    let status: VaccineLineStatus;
    if (record?.status === 'APPLIED') status = 'APPLIED';
    else if (record?.status === 'NOT_APPLICABLE') status = 'NOT_APPLICABLE';
    else if (isAfter(dueDate, today)) status = 'PLANNED';
    else if (isBefore(dueDate, minusDays(today, VACCINE_OVERDUE_AFTER_DAYS))) status = 'OVERDUE';
    else status = 'DUE';
    return { suggested, dueDate, record, status };
  });
  const others = vaccines.filter((v) => !known.has(vaccineKey(v.name, v.dose)));
  return { lines, others };
}

export const vaccineTitle = (v: Pick<Vaccine, 'name' | 'dose'>): string => (v.dose && v.dose.trim() ? `${v.name} · ${v.dose}` : v.name);

// --- Gestante ---

export const PREGNANCY_VACCINES_SOURCE = 'Caderneta Brasileira da Gestante (Ministério da Saúde, 2026), seção 4.3 "Vacinas no pré-natal"';

export interface PregnancyVaccine {
  name: string;
  dose: string;
  /** Semana de gestação a partir da qual a caderneta indica (null: em qualquer fase). */
  fromWeek: number | null;
  note: string;
}

export const PREGNANCY_VACCINES: readonly PregnancyVaccine[] = [
  { name: 'dTpa (difteria, tétano e coqueluche)', dose: 'A cada gestação', fromWeek: 20, note: 'A partir da 20ª semana, a cada gestação.' },
  { name: 'VSR (vírus sincicial respiratório)', dose: 'Dose única a cada gestação', fromWeek: 28, note: 'A partir da 28ª semana. Protege o bebê nos primeiros meses.' },
  { name: 'Influenza (gripe)', dose: 'Uma dose por temporada', fromWeek: null, note: 'Em qualquer fase. Se não tomar na gestação, até 45 dias após o parto.' },
  { name: 'Covid-19', dose: '1 dose a cada gestação', fromWeek: null, note: 'Conforme a vacina disponível e o intervalo da última dose.' },
  { name: 'Hepatite B', dose: 'Completar o esquema (3 doses)', fromWeek: null, note: 'Se o esquema não estiver completo, iniciar ou completar na gestação.' },
];

export interface PregnancyVaccineLine {
  vaccine: PregnancyVaccine;
  /** Data da semana indicada (a partir da DPP); null quando vale para qualquer fase. */
  fromDate: LocalDate | null;
  record: Vaccine | null;
  status: 'APPLIED' | 'NOT_APPLICABLE' | 'PLANNED' | 'DUE';
}

/** Vacinas da gestante conferidas com os registros. `dueDate` é a DPP da gestação atual. */
export function pregnancyVaccineChecklist(vaccines: Vaccine[], dueDate: LocalDate, today: LocalDate): PregnancyVaccineLine[] {
  const lmp = minusDaysFromDue(dueDate);
  return PREGNANCY_VACCINES.map((vaccine) => {
    const key = vaccineKey(vaccine.name, vaccine.dose);
    const matches = vaccines.filter((v) => vaccineKey(v.name, v.dose) === key);
    const record = matches.find((v) => v.status === 'APPLIED') ?? matches[0] ?? null;
    const fromDate = vaccine.fromWeek === null ? null : plusDays(lmp, vaccine.fromWeek * 7);
    let status: PregnancyVaccineLine['status'];
    if (record?.status === 'APPLIED') status = 'APPLIED';
    else if (record?.status === 'NOT_APPLICABLE') status = 'NOT_APPLICABLE';
    else if (fromDate !== null && isAfter(fromDate, today)) status = 'PLANNED';
    else status = 'DUE';
    return { vaccine, fromDate, record, status };
  });
}

const minusDaysFromDue = (dueDate: LocalDate): LocalDate => minusDays(dueDate, 280);
