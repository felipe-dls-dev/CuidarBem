// Formatação no padrão brasileiro (datas dd/MM/aaaa, vírgula decimal).

import { dateOf, parseDate, timeOf } from './dates';
import { measurementDecimals, measurementUnit } from './labels';
import type { LocalDate, LocalDateTime, MeasurementType } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export const Formats = {
  /** "17/11/2026" */
  date(value: LocalDate): string {
    const { year, month, day } = parseDate(value);
    return `${pad(day)}/${pad(month)}/${year}`;
  },

  /** "17/11" */
  shortDate(value: LocalDate): string {
    const { month, day } = parseDate(value);
    return `${pad(day)}/${pad(month)}`;
  },

  dateTime(value: LocalDateTime): string {
    return `${Formats.date(dateOf(value))} ${timeOf(value)}`;
  },

  /** Instante em ISO com fuso ("2026-12-25T03:49:36.295Z") no horário e formato locais: "25/12/2026 00:49". */
  instant(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const p = (n: number) => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  },

  decimal(value: number, decimals: number): string {
    return value.toFixed(Math.max(0, decimals)).replace('.', ',');
  },

  /** Com sinal explícito (+ ou −); zero fica sem sinal. */
  signed(value: number, decimals: number): string {
    const text = Formats.decimal(Math.abs(value), decimals);
    return `${value > 0 ? '+' : value < 0 ? '−' : ''}${text}`;
  },

  /** Ex.: "3,450 kg", "52,0 cm"; a pressão leva a mínima em [value2]: "120/80 mmHg". */
  measurement(type: MeasurementType, value: number, value2?: number | null): string {
    if (type === 'BLOOD_PRESSURE') {
      const low = value2 == null ? '' : `/${Formats.decimal(value2, 0)}`;
      return `${Formats.decimal(value, 0)}${low} ${measurementUnit[type]}`;
    }
    return `${Formats.decimal(value, measurementDecimals[type])} ${measurementUnit[type]}`;
  },

  /** Aceita "3,45" e "3.45". Retorna null para texto vazio ou inválido. */
  parseDecimal(text: string): number | null {
    const cleaned = text.trim().replace(',', '.');
    if (cleaned === '' || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
    const value = Number(cleaned);
    return Number.isFinite(value) ? value : null;
  },

  parseInt(text: string): number | null {
    const cleaned = text.trim();
    return /^[+-]?\d+$/.test(cleaned) ? Number(cleaned) : null;
  },

  /** Peso em gramas, com ponto de milhar: "3.450 g". */
  grams(value: number): string {
    return `${Math.round(value).toLocaleString('pt-BR')} g`;
  },
};

export function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}
