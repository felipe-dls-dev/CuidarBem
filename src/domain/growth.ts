// Crescimento do bebê sobre os padrões da OMS (0 a 24 meses): escore z, percentil, idade corrigida e velocidade.
//
// Método LMS da OMS: dado o mês, os parâmetros L, M e S descrevem a distribuição.
//   valor para um escore z:  M * (1 + L*S*z)^(1/L)
//   escore z de uma medida:  ((x / M)^L - 1) / (L*S)
// Os parâmetros são mensais; entre dois meses o app interpola linearmente (nas primeiras semanas, onde a curva é mais
// inclinada, isto dá uma diferença pequena em relação às tabelas diárias da OMS).
//
// Prematuros (menos de 37 semanas) usam a idade corrigida na curva, até os 24 meses. Medidas feitas antes do termo
// corrigido (idade corrigida negativa) NÃO são colocadas na curva da OMS: o padrão da OMS parte do nascimento a termo.
// Para elas, use uma curva de crescimento intrauterino (Fenton ou INTERGROWTH-21st), que o app ainda não traz.
//
// Referência de apoio ao raciocínio clínico. Nunca é diagnóstico.

import { daysBetween } from './dates';
import { gaDays, PRETERM_BELOW_WEEKS, TERM_DAYS } from './neonatal';
import { WHO_LMS, type LmsRow } from './whoStandards';
import type { Baby, BodyMeasurementType, GrowthMeasurement, LocalDate, Origin, Sex } from './types';

export const DAYS_PER_MONTH = 30.4375;
export const MAX_CURVE_MONTHS = 24;

/** Linhas z desenhadas no gráfico (as da curva de crescimento da Caderneta da Criança e da OMS). */
export const Z_LINES = [-3, -2, 0, 2, 3] as const;

type Lms = { L: number; M: number; S: number };

const SERIES: Record<BodyMeasurementType, 'wfa' | 'lhfa' | 'hcfa'> = { WEIGHT: 'wfa', HEIGHT: 'lhfa', HEAD_CIRCUMFERENCE: 'hcfa' };

export const curveRows = (type: BodyMeasurementType, sex: Sex): readonly LmsRow[] =>
  WHO_LMS[`${SERIES[type]}_${sex === 'FEMALE' ? 'girls' : 'boys'}` as keyof typeof WHO_LMS];

/** Parâmetros no mês (fracionário), por interpolação linear entre os meses vizinhos. */
export function lmsAt(rows: readonly LmsRow[], month: number): Lms {
  const m = Math.min(Math.max(month, 0), rows.length - 1);
  const i = Math.min(Math.floor(m), rows.length - 2);
  const t = m - i;
  const a = rows[i];
  const b = rows[i + 1];
  return { L: a[1] + (b[1] - a[1]) * t, M: a[2] + (b[2] - a[2]) * t, S: a[3] + (b[3] - a[3]) * t };
}

export function valueAtZ({ L, M, S }: Lms, z: number): number {
  return L === 0 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L);
}

export function zScore({ L, M, S }: Lms, value: number): number {
  return L === 0 ? Math.log(value / M) / S : (Math.pow(value / M, L) - 1) / (L * S);
}

/** Distribuição normal acumulada (Abramowitz e Stegun 7.1.26, erro menor que 1,5e-7). */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

export interface ZCurvePoint {
  x: number;
  /** Valor da medida em cada linha z, na ordem de [Z_LINES]. */
  values: number[];
}

/** As linhas z de -3 a +3 do mês 0 ao 24, de mês em mês. */
export function zCurves(type: BodyMeasurementType, sex: Sex): ZCurvePoint[] {
  return curveRows(type, sex).map((r) => ({ x: r[0], values: Z_LINES.map((z) => valueAtZ({ L: r[1], M: r[2], S: r[3] }, z)) }));
}

export interface CurveAge {
  /** Meses na escala da curva: idade corrigida se o bebê nasceu antes de 37 semanas, senão a cronológica. Pode ser negativo. */
  months: number;
  corrected: boolean;
  chronologicalDays: number;
}

export function curveAge(baby: Pick<Baby, 'birthDate' | 'gestationalWeeksAtBirth' | 'gestationalDaysAtBirth'>, on: LocalDate): CurveAge {
  const days = daysBetween(baby.birthDate, on);
  const ga = gaDays(baby);
  if (ga !== null && ga < PRETERM_BELOW_WEEKS * 7) {
    return { months: (days - (TERM_DAYS - ga)) / DAYS_PER_MONTH, corrected: true, chronologicalDays: days };
  }
  return { months: days / DAYS_PER_MONTH, corrected: false, chronologicalDays: days };
}

/** Posição de uma medida: onde ela cai em relação ao padrão. */
export interface Position {
  z: number;
  percentile: number;
}

export function positionOf(type: BodyMeasurementType, sex: Sex, months: number, value: number): Position | null {
  if (months < 0 || months > MAX_CURVE_MONTHS || !(value > 0)) return null;
  const z = zScore(lmsAt(curveRows(type, sex), months), value);
  return { z, percentile: normalCdf(z) * 100 };
}

export type RowStatus = 'OK' | 'BEFORE_TERM' | 'AFTER_RANGE' | 'NO_SEX';

export interface GrowthRow {
  date: LocalDate;
  origin: Origin;
  /** A medida veio do cadastro de nascimento (e não de uma medição posterior). */
  atBirth: boolean;
  value: number;
  /** Idade cronológica em dias. */
  ageDays: number;
  /** Idade na escala da curva (corrigida, se prematuro). */
  curveMonths: number;
  corrected: boolean;
  status: RowStatus;
  z: number | null;
  percentile: number | null;
  /** Variação do escore z desde a medida anterior que está na curva. */
  deltaZ: number | null;
  /** Ganho (g/dia) desde a medida anterior; só no peso. */
  gramsPerDay: number | null;
  daysSincePrevious: number | null;
}

const BIRTH_VALUE: Record<BodyMeasurementType, (b: Baby) => number | null> = {
  WEIGHT: (b) => (b.birthWeightG != null ? b.birthWeightG / 1000 : null),
  HEIGHT: (b) => b.birthLengthCm ?? null,
  HEAD_CIRCUMFERENCE: (b) => b.birthHeadCm ?? null,
};

/** Linhas da tabela de crescimento, da mais antiga para a mais nova. Inclui a medida do nascimento, se cadastrada. */
export function growthRows(baby: Baby, type: BodyMeasurementType, measurements: GrowthMeasurement[]): GrowthRow[] {
  const sex = baby.sex ?? null;
  const source: { date: LocalDate; origin: Origin; value: number; atBirth: boolean }[] = measurements
    .filter((m) => m.type === type && m.value > 0)
    .map((m) => ({ date: m.date, origin: m.origin, value: m.value, atBirth: false }));
  const birth = BIRTH_VALUE[type](baby);
  // Se já existe uma medida do mesmo dia do nascimento, ela vale mais que o cadastro (não repete o ponto).
  if (birth !== null && birth > 0 && !source.some((s) => s.date === baby.birthDate)) {
    source.push({ date: baby.birthDate, origin: 'PROFESSIONAL', value: birth, atBirth: true });
  }
  source.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const rows: GrowthRow[] = [];
  let previous: GrowthRow | null = null;
  for (const s of source) {
    const age = curveAge(baby, s.date);
    let status: RowStatus = 'OK';
    let position: Position | null = null;
    if (!sex) status = 'NO_SEX';
    else if (age.months < 0) status = 'BEFORE_TERM';
    else if (age.months > MAX_CURVE_MONTHS) status = 'AFTER_RANGE';
    else position = positionOf(type, sex, age.months, s.value);

    const days = previous ? daysBetween(previous.date, s.date) : null;
    const row: GrowthRow = {
      date: s.date,
      origin: s.origin,
      atBirth: s.atBirth,
      value: s.value,
      ageDays: age.chronologicalDays,
      curveMonths: age.months,
      corrected: age.corrected,
      status,
      z: position?.z ?? null,
      percentile: position?.percentile ?? null,
      deltaZ: position && previous?.z != null ? position.z - previous.z : null,
      gramsPerDay: type === 'WEIGHT' && previous && days !== null && days > 0 ? ((s.value - previous.value) * 1000) / days : null,
      daysSincePrevious: days,
    };
    rows.push(row);
    previous = row;
  }
  return rows;
}

export type ZLevel = 'ADEQUATE' | 'ATTENTION' | 'ALERT';

export interface ZReading {
  level: ZLevel;
  text: string;
}

/**
 * Faixas de escore z como a Caderneta da Criança (Ministério da Saúde) e a OMS descrevem:
 * peso e comprimento/altura para a idade: abaixo de -3 muito baixo, de -3 a -2 baixo, de -2 a +2 adequado, acima de +2 elevado (só no peso);
 * perímetro cefálico: fora de -2 a +2 merece avaliação.
 */
export function readZ(type: BodyMeasurementType, z: number): ZReading {
  switch (type) {
    case 'WEIGHT':
      if (z < -3) return { level: 'ALERT', text: 'Peso muito baixo para a idade (z abaixo de −3)' };
      if (z < -2) return { level: 'ATTENTION', text: 'Peso baixo para a idade (z de −3 a −2)' };
      if (z > 2) return { level: 'ATTENTION', text: 'Peso elevado para a idade (z acima de +2)' };
      return { level: 'ADEQUATE', text: 'Peso adequado para a idade' };
    case 'HEIGHT':
      if (z < -3) return { level: 'ALERT', text: 'Comprimento/altura muito baixo para a idade (z abaixo de −3)' };
      if (z < -2) return { level: 'ATTENTION', text: 'Comprimento/altura baixo para a idade (z de −3 a −2)' };
      return { level: 'ADEQUATE', text: 'Comprimento/altura adequado para a idade' };
    case 'HEAD_CIRCUMFERENCE':
      if (z < -2) return { level: 'ALERT', text: 'Perímetro cefálico abaixo de −2 z' };
      if (z > 2) return { level: 'ALERT', text: 'Perímetro cefálico acima de +2 z' };
      return { level: 'ADEQUATE', text: 'Perímetro cefálico entre −2 e +2 z' };
  }
}

/** Percentil em texto: "p50", "p3,5", "< p0,1". */
export function percentileText(percentile: number): string {
  if (percentile < 0.1) return '< p0,1';
  if (percentile > 99.9) return '> p99,9';
  const rounded = percentile < 10 || percentile > 90 ? Math.round(percentile * 10) / 10 : Math.round(percentile);
  return `p${String(rounded).replace('.', ',')}`;
}

export function zText(z: number): string {
  if (z < -3.99) return '< −4';
  if (z > 3.99) return '> +4';
  return `${z < 0 ? '−' : z > 0 ? '+' : ''}${Math.abs(z).toFixed(2).replace('.', ',')}`;
}
