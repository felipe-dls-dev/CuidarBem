// Modelo de dados do Cuidar Bem (visão do profissional).
//
// Parte dos registros vem do Crescer Bem (importados do arquivo que a mãe entrega) e parte é digitada pelo profissional.
// Todo registro diz quem o informou (`origin`): a família ou o profissional. Registros da família não são editados aqui,
// para o prontuário sempre mostrar o que a família de fato disse.
//
// Datas e horas são texto ISO sem fuso (ordenam como texto e não dependem do fuso do computador):
//   LocalDate "2026-11-19"   LocalTime "14:30"   LocalDateTime "2026-11-19T14:30"

export type LocalDate = string;
export type LocalTime = string;
export type LocalDateTime = string;

/** Quem informou o registro. */
export type Origin = 'FAMILY' | 'PROFESSIONAL';
export const originLabel: Record<Origin, string> = { FAMILY: 'Informado pela família', PROFESSIONAL: 'Registrado pelo profissional' };

/** De quem é o registro: da mãe ou de um bebê. */
export const OWNER_TYPES = ['MOTHER', 'BABY'] as const;
export type OwnerType = (typeof OWNER_TYPES)[number];

/** Marcas que o banco põe sozinho: identificador estável (une o que vem de importações repetidas) e hora da última gravação. */
export interface Stamped {
  uid?: string;
  updatedAt?: number;
}

/** Todo registro clínico: dono, origem e marcas. */
export interface Record_ extends Stamped {
  id?: number;
  ownerType: OwnerType;
  ownerId: number;
  origin: Origin;
}

// ---------------------------------------------------------------------------
// Listas de valores (iguais às do Crescer Bem: o arquivo importado usa estes mesmos códigos)
// ---------------------------------------------------------------------------

export const SEXES = ['FEMALE', 'MALE'] as const;
export type Sex = (typeof SEXES)[number];

export const MEASUREMENT_TYPES = ['WEIGHT', 'HEIGHT', 'HEAD_CIRCUMFERENCE'] as const;
export type BodyMeasurementType = (typeof MEASUREMENT_TYPES)[number];
export const PRENATAL_MEASUREMENT_TYPES = ['BLOOD_PRESSURE', 'UTERINE_HEIGHT', 'FETAL_HEART_RATE'] as const;
export type PrenatalMeasurementType = (typeof PRENATAL_MEASUREMENT_TYPES)[number];
export const ALL_MEASUREMENT_TYPES = [...MEASUREMENT_TYPES, ...PRENATAL_MEASUREMENT_TYPES] as const;
export type MeasurementType = (typeof ALL_MEASUREMENT_TYPES)[number];

export const VACCINE_STATUSES = ['SCHEDULED', 'APPLIED', 'NOT_APPLICABLE'] as const;
export type VaccineStatus = (typeof VACCINE_STATUSES)[number];
export const APPOINTMENT_STATUSES = ['SCHEDULED', 'DONE', 'CANCELED'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export const INTENSITIES = ['MILD', 'MODERATE', 'STRONG'] as const;
export type Intensity = (typeof INTENSITIES)[number];
export const SYMPTOMS = ['FEVER', 'COUGH', 'RUNNY_NOSE', 'VOMITING', 'DIARRHEA', 'COLIC', 'IRRITABILITY', 'SLEEP_CHANGES', 'SKIN_RASH', 'FEEDING_REFUSAL', 'BREATHING_DIFFICULTY', 'OTHER'] as const;
export type Symptom = (typeof SYMPTOMS)[number];
export const FEEDING_TYPES = ['BREAST_MILK', 'FORMULA', 'FRUIT', 'SOLID_MEAL', 'WATER', 'OTHER'] as const;
export type FeedingType = (typeof FEEDING_TYPES)[number];
export const BREAST_SIDES = ['LEFT', 'RIGHT', 'BOTH'] as const;
export type BreastSide = (typeof BREAST_SIDES)[number];
export const FOOD_TEXTURES = ['PUREE', 'MASHED', 'PIECES'] as const;
export type FoodTexture = (typeof FOOD_TEXTURES)[number];
export const ACCEPTANCES = ['GOOD', 'LITTLE', 'REFUSED'] as const;
export type Acceptance = (typeof ACCEPTANCES)[number];
export const STOOL_COLORS = ['DARK', 'YELLOW', 'GREEN', 'BROWN', 'PALE'] as const;
export type StoolColor = (typeof STOOL_COLORS)[number];
export const STOOL_CONSISTENCIES = ['LIQUID', 'PASTY', 'FIRM', 'HARD'] as const;
export type StoolConsistency = (typeof STOOL_CONSISTENCIES)[number];
export const MEDICATION_STATUSES = ['SCHEDULED', 'GIVEN', 'SKIPPED'] as const;
export type MedicationStatus = (typeof MEDICATION_STATUSES)[number];
export const ALLERGY_KINDS = ['MEDICATION', 'FOOD', 'OTHER'] as const;
export type AllergyKind = (typeof ALLERGY_KINDS)[number];
export const GLUCOSE_MOMENTS = ['FASTING', 'BEFORE_MEAL', 'AFTER_1H', 'AFTER_2H', 'OTHER'] as const;
export type GlucoseMoment = (typeof GLUCOSE_MOMENTS)[number];
export const EXAM_PERIODS = ['T1', 'T2', 'T3', 'BIRTH', 'OTHER'] as const;
export type ExamPeriodKey = (typeof EXAM_PERIODS)[number];
export const DATING_METHODS = ['LMP', 'ULTRASOUND', 'DUE_DATE'] as const;
export type DatingMethodKey = (typeof DATING_METHODS)[number];
export const PREGNANCY_STATUSES = ['ACTIVE', 'BORN', 'ENDED'] as const;
export type PregnancyStatus = (typeof PREGNANCY_STATUSES)[number];

// ---------------------------------------------------------------------------
// Pessoas
// ---------------------------------------------------------------------------

export interface GlucoseTarget {
  moment: GlucoseMoment;
  maxMgdl: number;
}

/** A mãe (gestante ou puérpera). O Crescer Bem só guarda um apelido; aqui o profissional completa a identificação. */
export interface Mother extends Stamped {
  id?: number;
  /** Identificador da mãe no arquivo do Crescer Bem de onde veio (une importações repetidas). */
  sourceUid?: string | null;
  name: string;
  birthDate?: LocalDate | null;
  phone?: string | null;
  /** Número do prontuário ou do cartão SUS, como o serviço usa. */
  recordNumber?: string | null;
  bloodType?: string | null;
  heightCm?: number | null;
  /** Condições de saúde que importam para a gestação e o pós-parto (texto livre: hipertensão, diabetes, tireoide...). */
  comorbidities?: string | null;
  /** Medicamentos em uso (texto livre). */
  medicationsInUse?: string | null;
  /** Histórico obstétrico: gestações (G), partos (P), cesáreas e abortos. */
  gravida?: number | null;
  para?: number | null;
  cesareans?: number | null;
  abortions?: number | null;
  /** Observações do profissional. */
  notes?: string | null;
  /** O que a família escreveu no Crescer Bem (observações e cartão de emergência). Vem da importação; não é editado aqui. */
  familyNotes?: string | null;
  glucoseTargets?: GlucoseTarget[];
  /** Dia em que a paciente autorizou o uso dos dados e o que foi combinado. */
  consentDate?: LocalDate | null;
  consentNote?: string | null;
  createdAt: number;
}

export const DELIVERY_TYPES = ['VAGINAL', 'CESAREAN', 'FORCEPS'] as const;
export type DeliveryType = (typeof DELIVERY_TYPES)[number];

/** Como a idade gestacional ao nascer foi obtida. */
export const GA_METHODS = ['LMP', 'ULTRASOUND', 'NEONATAL_EXAM'] as const;
export type GaMethod = (typeof GA_METHODS)[number];

/** Triagens neonatais: teste do pezinho, da orelhinha, do olhinho, do coraçãozinho e da linguinha. */
export const SCREENING_KEYS = ['HEEL_PRICK', 'HEARING', 'RED_REFLEX', 'HEART', 'TONGUE'] as const;
export type ScreeningKey = (typeof SCREENING_KEYS)[number];
export const SCREENING_STATUSES = ['NORMAL', 'ALTERED', 'PENDING'] as const;
export type ScreeningStatus = (typeof SCREENING_STATUSES)[number];
export interface Screening {
  status: ScreeningStatus;
  date?: LocalDate | null;
  note?: string | null;
}

export interface Baby extends Stamped {
  id?: number;
  motherId?: number | null;
  sourceUid?: string | null;
  name: string;
  birthDate: LocalDate;
  birthTime?: LocalTime | null;
  sex?: Sex | null;
  bloodType?: string | null;
  /** Idade gestacional ao nascer: semanas completas e dias (0 a 6). */
  gestationalWeeksAtBirth?: number | null;
  gestationalDaysAtBirth?: number | null;
  gaMethod?: GaMethod | null;
  /** Peso em gramas, comprimento e perímetro cefálico em cm, ao nascer. */
  birthWeightG?: number | null;
  birthLengthCm?: number | null;
  birthHeadCm?: number | null;
  apgar1?: number | null;
  apgar5?: number | null;
  deliveryType?: DeliveryType | null;
  /** Gêmeo ou trigêmeo. */
  multipleBirth?: boolean;
  screenings?: Partial<Record<ScreeningKey, Screening>>;
  /** Intercorrências neonatais, internação em UTI, etc. (texto livre). */
  neonatalNotes?: string | null;
  /** Observações do profissional. */
  notes?: string | null;
  /** O que a família escreveu no Crescer Bem (observações e cartão de emergência). Vem da importação; não é editado aqui. */
  familyNotes?: string | null;
  createdAt: number;
}

/** Gestação. A idade gestacional sai da data provável do parto (DPP). */
export interface Pregnancy extends Stamped {
  id?: number;
  motherId: number;
  sourceUid?: string | null;
  status: PregnancyStatus;
  babiesCount: number;
  method: DatingMethodKey;
  lmp?: LocalDate | null;
  ultrasoundDate?: LocalDate | null;
  ultrasoundWeeks?: number | null;
  ultrasoundDays?: number | null;
  dueDate: LocalDate;
  preWeightKg?: number | null;
  /** Classificação de risco feita pelo profissional. */
  risk?: 'HABITUAL' | 'HIGH' | null;
  riskNote?: string | null;
  notes?: string | null;
  /** Bebês desta gestação já cadastrados. */
  babyIds?: number[];
  endedAt?: LocalDate | null;
}

// ---------------------------------------------------------------------------
// Registros clínicos
// ---------------------------------------------------------------------------

export interface GrowthMeasurement extends Record_ {
  date: LocalDate;
  type: MeasurementType;
  /** Peso em kg; altura, perímetro cefálico e altura uterina em cm; pressão máxima em mmHg; batimentos em bpm. */
  value: number;
  /** Só na pressão arterial: a mínima. */
  value2?: number | null;
  place?: string | null;
  notes?: string | null;
}

export interface Vaccine extends Record_ {
  name: string;
  dose?: string | null;
  recommendedAgeMonths?: number | null;
  scheduledDate?: LocalDate | null;
  appliedDate?: LocalDate | null;
  status: VaccineStatus;
  lot?: string | null;
  place?: string | null;
  reaction?: string | null;
  notes?: string | null;
}

export interface Appointment extends Record_ {
  title: string;
  dateTime: LocalDateTime;
  status: AppointmentStatus;
  professional?: string | null;
  place?: string | null;
  reason?: string | null;
  guidance?: string | null;
  notes?: string | null;
}

export interface HealthEvent extends Record_ {
  dateTime: LocalDateTime;
  symptoms: Symptom[];
  otherSymptom?: string | null;
  intensity: Intensity;
  temperatureCelsius?: number | null;
  duration?: string | null;
  actionsTaken?: string | null;
  soughtCare: boolean;
  notes?: string | null;
}

export interface Feeding extends Record_ {
  dateTime: LocalDateTime;
  type: FeedingType;
  breastSide?: BreastSide | null;
  durationMinutes?: number | null;
  leftMinutes?: number | null;
  rightMinutes?: number | null;
  amountMl?: number | null;
  food?: string | null;
  texture?: FoodTexture | null;
  acceptance?: Acceptance | null;
  firstTime: boolean;
  reaction?: string | null;
  notes?: string | null;
}

export interface MedicationDose extends Record_ {
  name: string;
  dosage?: string | null;
  scheduledAt: LocalDateTime;
  status: MedicationStatus;
  givenAt?: LocalDateTime | null;
  notes?: string | null;
  seriesId?: number | null;
}

export interface Sleep extends Record_ {
  start: LocalDateTime;
  end: LocalDateTime;
  notes?: string | null;
}

export interface Diaper extends Record_ {
  dateTime: LocalDateTime;
  pee: boolean;
  poop: boolean;
  stoolColor?: StoolColor | null;
  stoolConsistency?: StoolConsistency | null;
  notes?: string | null;
}

export interface Temperature extends Record_ {
  dateTime: LocalDateTime;
  celsius: number;
  notes?: string | null;
}

export interface Allergy extends Record_ {
  kind: AllergyKind;
  name: string;
  reaction?: string | null;
}

export interface MilestoneRecord extends Record_ {
  key: string;
  achievedDate: LocalDate;
}

export interface Tooth extends Record_ {
  code: number;
  date: LocalDate;
}

/** Pergunta que a família anotou para fazer ao profissional. */
export interface Question extends Record_ {
  text: string;
  createdAt: LocalDateTime;
  answer?: string | null;
  answeredAt?: LocalDateTime | null;
}

export interface GlucoseReading extends Record_ {
  dateTime: LocalDateTime;
  mgdl: number;
  moment: GlucoseMoment;
  notes?: string | null;
}

export interface Exam extends Record_ {
  key?: string | null;
  name: string;
  period: ExamPeriodKey;
  requestedDate?: LocalDate | null;
  doneDate?: LocalDate | null;
  result?: string | null;
  notes?: string | null;
}

/** Humor da mãe. Diário pessoal: só entra se a mãe autorizar (ver import/categories.ts). */
export interface MoodEntry extends Record_ {
  date: LocalDate;
  mood: number;
  energy?: number | null;
  needsHelp: boolean;
  notes?: string | null;
}

// ---------------------------------------------------------------------------
// Atendimentos (evolução clínica) e registro das importações
// ---------------------------------------------------------------------------

export const ENCOUNTER_KINDS = ['PRENATAL', 'POSTPARTUM', 'CHILDCARE', 'NEONATAL', 'OTHER'] as const;
export type EncounterKind = (typeof ENCOUNTER_KINDS)[number];

/** Um atendimento do profissional, no formato SOAP (subjetivo, objetivo, avaliação, plano). Sempre do profissional. */
export interface Encounter extends Stamped {
  id?: number;
  ownerType: OwnerType;
  ownerId: number;
  date: LocalDate;
  kind: EncounterKind;
  professional?: string | null;
  subjective?: string | null;
  objective?: string | null;
  assessment?: string | null;
  plan?: string | null;
  returnDate?: LocalDate | null;
}

export interface ImportLog {
  id?: number;
  at: string;
  fileName?: string | null;
  /** Quando a família gerou a cópia no Crescer Bem. */
  exportedAt: string;
  /** Dia em que o profissional confirmou ter a autorização da paciente para usar o arquivo. */
  consentDate: LocalDate;
  /** Categorias importadas (as chaves de import/categories.ts). */
  categories: string[];
  motherId?: number | null;
  babyIds: number[];
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
}
