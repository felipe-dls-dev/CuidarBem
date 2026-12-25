// Sinais de atenção para o profissional, calculados a partir do que está registrado.
//
// Isto é APOIO à leitura do prontuário: destaca o que merece uma olhada. Não é triagem, não diagnostica e não substitui o
// julgamento clínico. Cada regra usa só limiares publicados (OMS, Caderneta da Criança, Caderneta da Gestante, PNI) e diz,
// no texto, de onde vem. O que o app não tem como saber (por exemplo, uma vacina tomada e não anotada) é dito como
// "sem registro", nunca como "faltou".

import { AttentionSigns } from './attentionSigns';
import { dateOf, daysBetween, minusDays } from './dates';
import { Formats, plural } from './formats';
import { glucoseMomentLabel, screeningLabel } from './labels';
import { Gestation } from './gestation';
import { ageSummary, apgarNote, classifyBirthWeight, classifyGa, birthWeightClassLabel, gaClassLabel, isPreterm, shortGa } from './neonatal';
import { growthRows, MAX_CURVE_MONTHS, percentileText, readZ, zText } from './growth';
import { FETAL_HEART_RATE_REFERENCE, pressureLevel } from './prenatal';
import { pregnancyVaccineChecklist, vaccineChecklist, vaccineTitle } from './vaccineRules';
import {
  MEASUREMENT_TYPES,
  SCREENING_KEYS,
  type Baby,
  type Diaper,
  type Exam,
  type GlucoseReading,
  type GrowthMeasurement,
  type HealthEvent,
  type LocalDate,
  type Mother,
  type MoodEntry,
  type Pregnancy,
  type Question,
  type Temperature,
  type Vaccine,
} from './types';

export type AlertLevel = 'HIGH' | 'ATTENTION' | 'INFO';

export const alertLevelLabel: Record<AlertLevel, string> = { HIGH: 'Prioridade', ATTENTION: 'Atenção', INFO: 'Informação' };

export interface Alert {
  id: string;
  level: AlertLevel;
  title: string;
  detail: string;
  date?: LocalDate;
}

const ORDER: Record<AlertLevel, number> = { HIGH: 0, ATTENTION: 1, INFO: 2 };
const sortAlerts = (alerts: Alert[]): Alert[] => alerts.sort((a, b) => ORDER[a.level] - ORDER[b.level]);

/** Janela (dias) dos sinais "recentes". */
export const RECENT_DAYS = 30;
const YOUNG_INFANT_DAYS = 90;
const FEVER_YOUNG_INFANT_CELSIUS = 38.0;

export interface BabyBundle {
  baby: Baby;
  growth: GrowthMeasurement[];
  vaccines: Vaccine[];
  healthEvents: HealthEvent[];
  temperatures: Temperature[];
  diapers: Diaper[];
  questions: Question[];
}

export function babyAlerts(b: BabyBundle, today: LocalDate): Alert[] {
  const { baby } = b;
  const out: Alert[] = [];
  const ageDays = daysBetween(baby.birthDate, today);
  const since = minusDays(today, RECENT_DAYS);

  // --- Nascimento ---
  if (isPreterm(baby)) {
    const cls = classifyGa(baby);
    const age = ageSummary(baby, today);
    out.push({
      id: 'preterm',
      level: 'INFO',
      title: `Nasceu prematuro (${shortGa(baby)} semanas)`,
      detail: `${cls ? gaClassLabel[cls] + '. ' : ''}Idade ${age.chronological}${age.corrected ? `; corrigida: ${age.corrected}` : ''}. As curvas usam a idade corrigida.`,
    });
  }
  const lowWeight = classifyBirthWeight(baby.birthWeightG);
  if (lowWeight) out.push({ id: 'low-birth-weight', level: 'INFO', title: birthWeightClassLabel[lowWeight], detail: `Peso ao nascer: ${Formats.grams(baby.birthWeightG ?? 0)}.` });
  if (baby.apgar5 != null && baby.apgar5 < 7) out.push({ id: 'apgar', level: 'INFO', title: `Apgar de 5º minuto ${baby.apgar5}`, detail: apgarNote(baby.apgar5) ?? '' });

  // --- Crescimento ---
  if (!baby.sex) {
    out.push({ id: 'no-sex', level: 'INFO', title: 'Sexo não informado', detail: 'A curva de crescimento da OMS é diferente para meninos e meninas. Informe o sexo para ver a posição das medidas.' });
  } else if (ageDays <= MAX_CURVE_MONTHS * 30.4375 + 31) {
    for (const type of MEASUREMENT_TYPES) {
      const last = [...growthRows(baby, type, b.growth)].reverse().find((r) => r.z !== null);
      if (!last || last.z === null || last.percentile === null) continue;
      const reading = readZ(type, last.z);
      if (reading.level === 'ADEQUATE') continue;
      out.push({
        id: `growth-${type}`,
        level: reading.level === 'ALERT' ? 'HIGH' : 'ATTENTION',
        title: reading.text,
        detail: `Medida de ${Formats.date(last.date)}: escore z ${zText(last.z)} (${percentileText(last.percentile)}) na curva da OMS${last.corrected ? ', pela idade corrigida' : ''}.`,
        date: last.date,
      });
    }
  } else {
    out.push({ id: 'beyond-who', level: 'INFO', title: 'Acima de 24 meses', detail: 'A curva da OMS usada aqui vai até 24 meses. Para idades maiores, use a curva da Caderneta da Criança.' });
  }
  if (baby.gestationalWeeksAtBirth == null && ageDays < 730) {
    out.push({ id: 'no-ga', level: 'INFO', title: 'Idade gestacional ao nascer não informada', detail: 'Sem ela o app não consegue corrigir a idade de um bebê prematuro. Se nasceu a termo, pode ignorar.' });
  }

  // --- Perda de peso e recuperação do peso de nascimento ---
  if (baby.birthWeightG) {
    const birthKg = baby.birthWeightG / 1000;
    const weights = b.growth.filter((m) => m.type === 'WEIGHT' && m.value > 0);
    const early = weights.filter((m) => daysBetween(baby.birthDate, m.date) >= 0 && daysBetween(baby.birthDate, m.date) <= 14);
    const lowest = early.reduce<GrowthMeasurement | null>((min, m) => (min === null || m.value < min.value ? m : min), null);
    if (lowest && lowest.value <= birthKg * 0.9) {
      const lossPct = ((birthKg - lowest.value) / birthKg) * 100;
      out.push({
        id: 'weight-loss',
        level: 'HIGH',
        title: 'Perda de 10% ou mais do peso de nascimento',
        detail: `Em ${Formats.date(lowest.date)}: ${Formats.measurement('WEIGHT', lowest.value)}, ${Formats.decimal(lossPct, 1)}% abaixo de ${Formats.grams(baby.birthWeightG)}. Perda de até 10% costuma ser esperada na primeira semana.`,
        date: lowest.date,
      });
    }
    const notRecovered = weights
      .filter((m) => {
        const d = daysBetween(baby.birthDate, m.date);
        return d >= 10 && d <= 28 && m.value < birthKg;
      })
      .sort((a, c) => (a.date < c.date ? 1 : -1))[0];
    if (notRecovered) {
      out.push({
        id: 'weight-not-recovered',
        level: 'ATTENTION',
        title: 'Peso de nascimento ainda não recuperado',
        detail: `Em ${Formats.date(notRecovered.date)} (${plural(daysBetween(baby.birthDate, notRecovered.date), 'dia', 'dias')} de vida): ${Formats.measurement('WEIGHT', notRecovered.value)}, abaixo de ${Formats.grams(baby.birthWeightG)}. A recuperação costuma ocorrer até cerca de 14 dias.`,
        date: notRecovered.date,
      });
    }
  }

  // --- Febre e sintomas recentes ---
  const feverLimit = FEVER_YOUNG_INFANT_CELSIUS;
  const youngFevers = b.temperatures.filter((t) => t.celsius >= feverLimit && dateOf(t.dateTime) >= since && daysBetween(baby.birthDate, dateOf(t.dateTime)) < YOUNG_INFANT_DAYS);
  if (youngFevers.length > 0) {
    const worst = youngFevers.reduce((m, t) => (t.celsius > m.celsius ? t : m));
    out.push({
      id: 'fever-young',
      level: 'HIGH',
      title: 'Febre em bebê com menos de 3 meses',
      detail: `${plural(youngFevers.length, 'medida', 'medidas')} de ${Formats.decimal(feverLimit, 1)} °C ou mais nos últimos ${RECENT_DAYS} dias; a maior: ${Formats.decimal(worst.celsius, 1)} °C em ${Formats.dateTime(worst.dateTime)}.`,
      date: dateOf(worst.dateTime),
    });
  }
  b.healthEvents
    .filter((e) => dateOf(e.dateTime) >= since)
    .forEach((e) => {
      const signs = AttentionSigns.evaluate(e, baby.birthDate);
      if (signs.length === 0) return;
      out.push({
        id: `event-${e.uid ?? e.id}`,
        level: signs.some((s) => s.startsWith('Febre em bebê') || s.startsWith('Dificuldade para respirar')) ? 'HIGH' : 'ATTENTION',
        title: `Sintoma registrado pela família em ${Formats.dateTime(e.dateTime)}`,
        detail: signs.join(' '),
        date: dateOf(e.dateTime),
      });
    });

  // --- Fezes claras ---
  const pale = b.diapers.filter((d) => d.poop && d.stoolColor === 'PALE' && dateOf(d.dateTime) >= since).sort((a, c) => (a.dateTime < c.dateTime ? 1 : -1));
  if (pale.length > 0) {
    out.push({
      id: 'stool-pale',
      level: 'HIGH',
      title: 'Fezes claras registradas',
      detail: `${plural(pale.length, 'registro', 'registros')} nos últimos ${RECENT_DAYS} dias (último em ${Formats.dateTime(pale[0].dateTime)}). A Caderneta da Criança orienta procurar o serviço de saúde sem demora quando a cor é suspeita.`,
      date: dateOf(pale[0].dateTime),
    });
  }

  // --- Triagem neonatal ---
  for (const key of SCREENING_KEYS) {
    const s = baby.screenings?.[key];
    if (s?.status === 'ALTERED') out.push({ id: `screening-${key}`, level: 'HIGH', title: `${screeningLabel[key]} alterado`, detail: s.note || 'Resultado alterado registrado. Confirme o seguimento.', date: s.date ?? undefined });
    else if (key === 'HEEL_PRICK' && (!s || s.status === 'PENDING') && ageDays > 30) {
      out.push({ id: 'screening-heel', level: 'ATTENTION', title: 'Teste do pezinho sem resultado registrado', detail: `O bebê tem ${plural(ageDays, 'dia', 'dias')} de vida e não há coleta ou resultado anotado.` });
    }
  }

  // --- Vacinas ---
  if (ageDays >= 0) {
    const overdue = vaccineChecklist(baby, b.vaccines, today).lines.filter((l) => l.status === 'OVERDUE');
    if (overdue.length > 0) {
      out.push({
        id: 'vaccines-overdue',
        level: 'ATTENTION',
        title: `${plural(overdue.length, 'vacina', 'vacinas')} sem registro após o prazo`,
        detail: `${overdue.map((l) => vaccineTitle(l.suggested)).join('; ')}. Pode ser só falta de anotação: confira a caderneta de vacinação.`,
      });
    }
  }

  // --- Perguntas da família ---
  const open = b.questions.filter((q) => !q.answer);
  if (open.length > 0) out.push({ id: 'questions', level: 'INFO', title: `${plural(open.length, 'pergunta da família', 'perguntas da família')} sem resposta`, detail: open.map((q) => `“${q.text}”`).slice(0, 5).join(' · ') });

  return sortAlerts(out);
}

export interface MotherBundle {
  mother: Mother;
  pregnancy: Pregnancy | null;
  growth: GrowthMeasurement[];
  vaccines: Vaccine[];
  glucose: GlucoseReading[];
  exams: Exam[];
  moods: MoodEntry[];
  questions: Question[];
}

export function motherAlerts(m: MotherBundle, today: LocalDate): Alert[] {
  const out: Alert[] = [];
  const since = minusDays(today, RECENT_DAYS);
  const { pregnancy } = m;

  // --- Pressão arterial (limiares da Caderneta Brasileira da Gestante) ---
  const lastPressure = m.growth.filter((g) => g.type === 'BLOOD_PRESSURE').sort((a, c) => (a.date < c.date ? 1 : -1))[0];
  if (lastPressure && lastPressure.date >= since) {
    const level = pressureLevel(lastPressure.value, lastPressure.value2);
    if (level !== 'NORMAL') {
      out.push({
        id: 'bp',
        level: 'HIGH',
        title: level === 'URGENT' ? 'Pressão muito alta (160 × 110 mmHg ou mais)' : 'Pressão alta (140 × 90 mmHg ou mais)',
        detail: `${Formats.measurement('BLOOD_PRESSURE', lastPressure.value, lastPressure.value2)} em ${Formats.date(lastPressure.date)}. A Caderneta Brasileira da Gestante trata 160 × 110 como urgência e 140 × 90 (em duas medidas) como pressão alta.`,
        date: lastPressure.date,
      });
    }
  }

  // --- Batimentos do bebê ---
  const lastFhr = m.growth.filter((g) => g.type === 'FETAL_HEART_RATE').sort((a, c) => (a.date < c.date ? 1 : -1))[0];
  if (lastFhr && lastFhr.date >= since && (lastFhr.value < FETAL_HEART_RATE_REFERENCE.min || lastFhr.value > FETAL_HEART_RATE_REFERENCE.max)) {
    out.push({
      id: 'fhr',
      level: 'ATTENTION',
      title: 'BCF fora de 120 a 160 bpm',
      detail: `${Formats.measurement('FETAL_HEART_RATE', lastFhr.value)} em ${Formats.date(lastFhr.date)}. Faixa considerada normal pelo Ministério da Saúde (Cadernos de Atenção Básica nº 32).`,
      date: lastFhr.date,
    });
  }

  // --- Glicemia contra as metas definidas para esta paciente ---
  const targets = m.mother.glucoseTargets ?? [];
  if (targets.length > 0) {
    const week = minusDays(today, 6);
    const recent = m.glucose.filter((g) => dateOf(g.dateTime) >= week);
    const above = recent.filter((g) => {
      const t = targets.find((x) => x.moment === g.moment);
      return t !== undefined && g.mgdl > t.maxMgdl;
    });
    if (above.length > 0) {
      const worst = above.reduce((a, c) => (c.mgdl > a.mgdl ? c : a));
      out.push({
        id: 'glucose',
        level: 'ATTENTION',
        title: `${above.length} de ${recent.length} glicemias da última semana acima da meta`,
        detail: `A maior: ${worst.mgdl} mg/dL (${glucoseMomentLabel[worst.moment].toLowerCase()}) em ${Formats.dateTime(worst.dateTime)}. A meta é a definida no cadastro da paciente.`,
        date: dateOf(worst.dateTime),
      });
    }
  }

  // --- Humor (só existe se a mãe autorizou a importação) ---
  const needsHelp = m.moods.filter((x) => x.needsHelp && x.date >= minusDays(today, 14)).sort((a, c) => (a.date < c.date ? 1 : -1))[0];
  if (needsHelp) {
    out.push({ id: 'mood-help', level: 'HIGH', title: 'Marcou que precisou de ajuda', detail: `Em ${Formats.date(needsHelp.date)}, no diário de humor do Crescer Bem (últimos 14 dias). Vale conversar com ela na próxima oportunidade.`, date: needsHelp.date });
  }

  // --- Gestação ---
  if (pregnancy?.status === 'ACTIVE') {
    const age = Gestation.ageDays(pregnancy.dueDate, today);
    out.push({ id: 'ga', level: 'INFO', title: `Idade gestacional: ${Gestation.describe(pregnancy.dueDate, today)}`, detail: `DPP ${Formats.date(pregnancy.dueDate)} (${pregnancy.method === 'LMP' ? 'pela DUM' : pregnancy.method === 'ULTRASOUND' ? 'pelo ultrassom' : 'informada'}).` });
    if (age >= 41 * 7) out.push({ id: 'late', level: 'ATTENTION', title: 'Gestação com 41 semanas ou mais', detail: `A DPP era ${Formats.date(pregnancy.dueDate)}. Confirme a conduta com a equipe obstétrica.` });
    if (pregnancy.risk === 'HIGH') out.push({ id: 'high-risk', level: 'INFO', title: 'Gestação de alto risco', detail: pregnancy.riskNote || 'Classificada pelo profissional.' });

    const dueVaccines = pregnancyVaccineChecklist(m.vaccines, pregnancy.dueDate, today).filter((l) => l.status === 'DUE' && l.vaccine.fromWeek !== null);
    if (dueVaccines.length > 0) {
      out.push({
        id: 'preg-vaccines',
        level: 'INFO',
        title: `${plural(dueVaccines.length, 'vacina', 'vacinas')} da gestação já na idade, sem registro`,
        detail: dueVaccines.map((l) => `${l.vaccine.name} (a partir da ${l.vaccine.fromWeek}ª semana)`).join('; ') + '. Confira a caderneta da gestante.',
      });
    }
  }

  // --- Exames pedidos sem resultado ---
  const waiting = m.exams.filter((e) => e.requestedDate && !e.doneDate && !e.result);
  if (waiting.length > 0) out.push({ id: 'exams', level: 'INFO', title: `${plural(waiting.length, 'exame pedido', 'exames pedidos')} sem resultado registrado`, detail: waiting.map((e) => e.name).slice(0, 8).join('; ') });

  // --- Perguntas da família ---
  const open = m.questions.filter((q) => !q.answer);
  if (open.length > 0) out.push({ id: 'questions', level: 'INFO', title: `${plural(open.length, 'pergunta', 'perguntas')} da paciente sem resposta`, detail: open.map((q) => `“${q.text}”`).slice(0, 5).join(' · ') });

  return sortAlerts(out);
}
