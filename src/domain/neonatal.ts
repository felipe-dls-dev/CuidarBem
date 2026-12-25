// Dados do nascimento: idade gestacional, classificação, idade corrigida.
//
// Referências usadas (definições amplamente adotadas, sem interpretação própria):
//  - Prematuridade (OMS): extremo < 28 semanas; muito prematuro 28 a < 32; moderado a tardio 32 a < 37.
//    O app separa o "moderado" (32 a 33+6) do "tardio" (34 a 36+6), como a literatura neonatal costuma fazer.
//  - Termo (ACOG): precoce 37+0 a 38+6; termo 39+0 a 40+6; tardio 41+0 a 41+6; pós-termo a partir de 42+0.
//  - Peso ao nascer (OMS): baixo peso < 2.500 g; muito baixo < 1.500 g; extremo baixo < 1.000 g.
// Só descreve. Quem classifica e conduz é o profissional.

import { daysBetween, periodBetween, plusDays } from './dates';
import { plural } from './formats';
import type { Baby, LocalDate } from './types';

/** Gestação a termo: 40 semanas (280 dias). A idade corrigida desconta o que faltou para isso. */
export const TERM_DAYS = 280;
export const PRETERM_BELOW_WEEKS = 37;

export type GaInput = Pick<Baby, 'gestationalWeeksAtBirth' | 'gestationalDaysAtBirth'>;

/** Dias de gestação ao nascer, ou null se a idade gestacional não foi informada. */
export function gaDays(baby: GaInput): number | null {
  const weeks = baby.gestationalWeeksAtBirth;
  if (weeks == null) return null;
  return weeks * 7 + (baby.gestationalDaysAtBirth ?? 0);
}

/** "34 semanas e 2 dias" / "39 semanas". */
export function describeGa(baby: GaInput): string | null {
  const weeks = baby.gestationalWeeksAtBirth;
  if (weeks == null) return null;
  const days = baby.gestationalDaysAtBirth ?? 0;
  return days > 0 ? `${plural(weeks, 'semana', 'semanas')} e ${plural(days, 'dia', 'dias')}` : plural(weeks, 'semana', 'semanas');
}

/** "34+2" (o jeito curto que a equipe escreve). */
export function shortGa(baby: GaInput): string | null {
  const weeks = baby.gestationalWeeksAtBirth;
  if (weeks == null) return null;
  const days = baby.gestationalDaysAtBirth ?? 0;
  return days > 0 ? `${weeks}+${days}` : `${weeks}`;
}

export function isPreterm(baby: GaInput): boolean {
  const days = gaDays(baby);
  return days !== null && days < PRETERM_BELOW_WEEKS * 7;
}

export type GaClass = 'EXTREME_PRETERM' | 'VERY_PRETERM' | 'MODERATE_PRETERM' | 'LATE_PRETERM' | 'EARLY_TERM' | 'TERM' | 'LATE_TERM' | 'POST_TERM';

export const gaClassLabel: Record<GaClass, string> = {
  EXTREME_PRETERM: 'Prematuro extremo (menos de 28 semanas)',
  VERY_PRETERM: 'Muito prematuro (28 a 31+6)',
  MODERATE_PRETERM: 'Prematuro moderado (32 a 33+6)',
  LATE_PRETERM: 'Prematuro tardio (34 a 36+6)',
  EARLY_TERM: 'Termo precoce (37 a 38+6)',
  TERM: 'Termo (39 a 40+6)',
  LATE_TERM: 'Termo tardio (41 a 41+6)',
  POST_TERM: 'Pós-termo (42 semanas ou mais)',
};

export function classifyGa(baby: GaInput): GaClass | null {
  const weeks = baby.gestationalWeeksAtBirth;
  if (weeks == null) return null;
  if (weeks < 28) return 'EXTREME_PRETERM';
  if (weeks < 32) return 'VERY_PRETERM';
  if (weeks < 34) return 'MODERATE_PRETERM';
  if (weeks < 37) return 'LATE_PRETERM';
  if (weeks < 39) return 'EARLY_TERM';
  if (weeks < 41) return 'TERM';
  if (weeks < 42) return 'LATE_TERM';
  return 'POST_TERM';
}

export type BirthWeightClass = 'EXTREME_LOW' | 'VERY_LOW' | 'LOW';

export const birthWeightClassLabel: Record<BirthWeightClass, string> = {
  EXTREME_LOW: 'Extremo baixo peso (menos de 1.000 g)',
  VERY_LOW: 'Muito baixo peso (menos de 1.500 g)',
  LOW: 'Baixo peso ao nascer (menos de 2.500 g)',
};

/** Null quando o peso é de 2.500 g ou mais (ou não foi informado). */
export function classifyBirthWeight(grams: number | null | undefined): BirthWeightClass | null {
  if (grams == null) return null;
  if (grams < 1000) return 'EXTREME_LOW';
  if (grams < 1500) return 'VERY_LOW';
  if (grams < 2500) return 'LOW';
  return null;
}

/** Apgar: 7 a 10 é o esperado; abaixo de 7 merece atenção. Null se não foi informado. */
export function apgarNote(score: number | null | undefined): string | null {
  if (score == null) return null;
  if (score >= 7) return 'Dentro do esperado (7 a 10)';
  if (score >= 4) return 'Abaixo de 7 (4 a 6)';
  return 'Abaixo de 4 (0 a 3)';
}

/** Idade em texto: "12 dias", "3 meses e 12 dias", "1 ano e 2 meses". */
export function ageText(from: LocalDate, on: LocalDate): string {
  if (on < from) return 'ainda não nasceu';
  const { years, months, days } = periodBetween(from, on);
  if (years > 0) return months > 0 ? `${plural(years, 'ano', 'anos')} e ${plural(months, 'mês', 'meses')}` : plural(years, 'ano', 'anos');
  if (months > 0) return days > 0 ? `${plural(months, 'mês', 'meses')} e ${plural(days, 'dia', 'dias')}` : plural(months, 'mês', 'meses');
  return plural(days, 'dia', 'dias');
}

/** Dia em que o bebê completaria 40 semanas de gestação (o "nascimento corrigido"). Null se não é prematuro. */
export function correctedBirthDate(baby: Pick<Baby, 'birthDate'> & GaInput): LocalDate | null {
  const days = gaDays(baby);
  if (days === null || days >= PRETERM_BELOW_WEEKS * 7) return null;
  return plusDays(baby.birthDate, TERM_DAYS - days);
}

export interface AgeSummary {
  chronological: string;
  /** Só para prematuros. */
  corrected: string | null;
}

/** Idade cronológica e, no prematuro, a corrigida. */
export function ageSummary(baby: Pick<Baby, 'birthDate'> & GaInput, on: LocalDate): AgeSummary {
  const chronological = ageText(baby.birthDate, on);
  const termDate = correctedBirthDate(baby);
  if (!termDate) return { chronological, corrected: null };
  if (on < termDate) return { chronological, corrected: `faltam ${plural(daysBetween(on, termDate), 'dia', 'dias')} para completar 40 semanas` };
  return { chronological, corrected: ageText(termDate, on) };
}

/** Semanas de gestação (completas) na data do nascimento, a partir da DPP, para preencher o cadastro. */
export function gaAtBirthFromDue(dueDate: LocalDate, birthDate: LocalDate): { weeks: number; days: number } | null {
  const total = TERM_DAYS - daysBetween(birthDate, dueDate);
  if (total < 154 || total > 301) return null; // fora de 22 a 43 semanas: a DPP provavelmente não é desta gestação
  return { weeks: Math.floor(total / 7), days: total % 7 };
}
