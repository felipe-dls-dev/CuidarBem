// Rótulos em português usados pela interface e pelo relatório.

import type {
  Acceptance,
  AllergyKind,
  AppointmentStatus,
  BreastSide,
  DeliveryType,
  EncounterKind,
  ExamPeriodKey,
  FeedingType,
  FoodTexture,
  GaMethod,
  GlucoseMoment,
  Intensity,
  MeasurementType,
  MedicationStatus,
  ScreeningKey,
  ScreeningStatus,
  Sex,
  StoolColor,
  StoolConsistency,
  Symptom,
} from './types';

export const sexLabel: Record<Sex, string> = { FEMALE: 'Feminino', MALE: 'Masculino' };

export const measurementLabel: Record<MeasurementType, string> = {
  WEIGHT: 'Peso',
  HEIGHT: 'Comprimento/altura',
  HEAD_CIRCUMFERENCE: 'Perímetro cefálico',
  BLOOD_PRESSURE: 'Pressão arterial',
  UTERINE_HEIGHT: 'Altura uterina',
  FETAL_HEART_RATE: 'BCF (batimentos do bebê)',
};
export const measurementUnit: Record<MeasurementType, string> = {
  WEIGHT: 'kg',
  HEIGHT: 'cm',
  HEAD_CIRCUMFERENCE: 'cm',
  BLOOD_PRESSURE: 'mmHg',
  UTERINE_HEIGHT: 'cm',
  FETAL_HEART_RATE: 'bpm',
};
export const measurementDecimals: Record<MeasurementType, number> = {
  WEIGHT: 3,
  HEIGHT: 1,
  HEAD_CIRCUMFERENCE: 1,
  BLOOD_PRESSURE: 0,
  UTERINE_HEIGHT: 1,
  FETAL_HEART_RATE: 0,
};

export const appointmentStatusLabel: Record<AppointmentStatus, string> = { SCHEDULED: 'Agendada', DONE: 'Realizada', CANCELED: 'Cancelada' };
export const medicationStatusLabel: Record<MedicationStatus, string> = { SCHEDULED: 'Agendado', GIVEN: 'Dado', SKIPPED: 'Não dado' };
export const intensityLabel: Record<Intensity, string> = { MILD: 'Leve', MODERATE: 'Moderada', STRONG: 'Forte' };

export const symptomLabel: Record<Symptom, string> = {
  FEVER: 'Febre',
  COUGH: 'Tosse',
  RUNNY_NOSE: 'Coriza',
  VOMITING: 'Vômito',
  DIARRHEA: 'Diarreia',
  COLIC: 'Cólica',
  IRRITABILITY: 'Irritabilidade',
  SLEEP_CHANGES: 'Sono alterado',
  SKIN_RASH: 'Pele (assadura, manchas)',
  FEEDING_REFUSAL: 'Recusa alimentar',
  BREATHING_DIFFICULTY: 'Dificuldade para respirar',
  OTHER: 'Outro',
};

export const feedingTypeLabel: Record<FeedingType, string> = {
  BREAST_MILK: 'Leite materno',
  FORMULA: 'Fórmula',
  FRUIT: 'Fruta',
  SOLID_MEAL: 'Papa salgada / refeição',
  WATER: 'Água',
  OTHER: 'Outro',
};
export const breastSideLabel: Record<BreastSide, string> = { LEFT: 'Esquerdo', RIGHT: 'Direito', BOTH: 'Os dois' };
export const foodTextureLabel: Record<FoodTexture, string> = { PUREE: 'Papa / purê', MASHED: 'Amassado', PIECES: 'Em pedaços' };
export const acceptanceLabel: Record<Acceptance, string> = { GOOD: 'Aceitou bem', LITTLE: 'Aceitou pouco', REFUSED: 'Recusou' };

export const stoolColorLabel: Record<StoolColor, string> = {
  DARK: 'Escura',
  YELLOW: 'Amarelada',
  GREEN: 'Esverdeada',
  BROWN: 'Marrom',
  PALE: 'Clara (esbranquiçada ou acinzentada)',
};
export const stoolConsistencyLabel: Record<StoolConsistency, string> = { LIQUID: 'Líquida', PASTY: 'Pastosa', FIRM: 'Firme', HARD: 'Dura' };

export const allergyKindLabel: Record<AllergyKind, string> = { MEDICATION: 'Medicamento', FOOD: 'Alimento', OTHER: 'Outra' };

export const glucoseMomentLabel: Record<GlucoseMoment, string> = {
  FASTING: 'Jejum',
  BEFORE_MEAL: 'Antes da refeição',
  AFTER_1H: '1 h após a refeição',
  AFTER_2H: '2 h após a refeição',
  OTHER: 'Outro momento',
};
export const examPeriodLabel: Record<ExamPeriodKey, string> = { T1: '1º trimestre', T2: '2º trimestre', T3: '3º trimestre', BIRTH: 'Parto', OTHER: 'Outro' };

export const deliveryTypeLabel: Record<DeliveryType, string> = { VAGINAL: 'Vaginal', CESAREAN: 'Cesárea', FORCEPS: 'Fórceps ou vácuo' };
export const gaMethodLabel: Record<GaMethod, string> = {
  LMP: 'Data da última menstruação (DUM)',
  ULTRASOUND: 'Ultrassom',
  NEONATAL_EXAM: 'Exame do recém-nascido (Capurro/Ballard)',
};

export const screeningLabel: Record<ScreeningKey, string> = {
  HEEL_PRICK: 'Teste do pezinho',
  HEARING: 'Teste da orelhinha',
  RED_REFLEX: 'Teste do olhinho',
  HEART: 'Teste do coraçãozinho',
  TONGUE: 'Teste da linguinha',
};
export const screeningStatusLabel: Record<ScreeningStatus, string> = { NORMAL: 'Normal', ALTERED: 'Alterado', PENDING: 'Pendente' };

export const encounterKindLabel: Record<EncounterKind, string> = {
  PRENATAL: 'Pré-natal',
  POSTPARTUM: 'Puerpério',
  CHILDCARE: 'Puericultura',
  NEONATAL: 'Recém-nascido',
  OTHER: 'Outro',
};

export const yesNo = (value: boolean): string => (value ? 'Sim' : 'Não');

// Humor da mãe (mesma escala do Crescer Bem: 5 a 1; energia 3 a 1).
export const moodLabel: Record<number, string> = { 5: 'Muito bem', 4: 'Bem', 3: 'Mais ou menos', 2: 'Mal', 1: 'Muito mal' };
export const energyLabel: Record<number, string> = { 3: 'Com energia', 2: 'Cansada', 1: 'Muito cansada' };
