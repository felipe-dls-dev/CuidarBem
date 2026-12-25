// Faixas plausíveis para evitar erro de digitação (vírgula fora do lugar, unidade trocada). Não são faixas de normalidade:
// só barram o que é impossível ou quase certamente um engano.

import type { MeasurementType } from './types';

export interface Range {
  min: number;
  max: number;
}

export const BABY_RANGES: Partial<Record<MeasurementType, Range>> = {
  WEIGHT: { min: 0.3, max: 25 }, // kg
  HEIGHT: { min: 25, max: 125 }, // cm
  HEAD_CIRCUMFERENCE: { min: 20, max: 56 }, // cm
};

export const MOTHER_RANGES: Partial<Record<MeasurementType, Range>> = {
  WEIGHT: { min: 30, max: 250 }, // kg
  BLOOD_PRESSURE: { min: 50, max: 260 }, // máxima, mmHg
  UTERINE_HEIGHT: { min: 5, max: 50 }, // cm
  FETAL_HEART_RATE: { min: 60, max: 220 }, // bpm
};

export const DIASTOLIC_RANGE: Range = { min: 30, max: 160 };

export const inRange = (value: number, range: Range): boolean => value >= range.min && value <= range.max;
