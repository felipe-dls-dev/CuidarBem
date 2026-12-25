// Sinais de atenção do bebê e da mãe. Tudo fictício; "hoje" é sempre 2026-12-25.

import { describe, expect, it } from 'vitest';
import { babyAlerts, motherAlerts, type BabyBundle, type MotherBundle } from './alerts';
import { plusDays } from './dates';
import { pregnancyVaccineChecklist, vaccineChecklist } from './vaccineRules';
import type { Baby, Diaper, GlucoseReading, GrowthMeasurement, HealthEvent, Mother, MoodEntry, Pregnancy, Temperature, Vaccine } from './types';

const TODAY = '2026-12-25';
const day = (offset: number) => plusDays(TODAY, offset);
const at = (offset: number, time = '10:00') => `${day(offset)}T${time}`;

const baby = (over: Partial<Baby> = {}): Baby => ({ id: 1, name: 'Bebê Teste', birthDate: day(-120), sex: 'FEMALE', createdAt: 0, ...over });
const owner = { ownerType: 'BABY', ownerId: 1, origin: 'FAMILY' } as const;
const bundle = (b: Baby, over: Partial<BabyBundle> = {}): BabyBundle => ({ baby: b, growth: [], vaccines: [], healthEvents: [], temperatures: [], diapers: [], questions: [], ...over });
const weight = (date: string, value: number): GrowthMeasurement => ({ ...owner, date, type: 'WEIGHT', value });
const ids = (alerts: { id: string }[]) => alerts.map((a) => a.id);
const find = (alerts: ReturnType<typeof babyAlerts>, id: string) => alerts.find((a) => a.id === id);

describe('bebê: nascimento', () => {
  it('prematuro aparece com a idade corrigida', () => {
    const preterm = baby({ birthDate: day(-148), gestationalWeeksAtBirth: 33, gestationalDaysAtBirth: 1 });
    const alert = find(babyAlerts(bundle(preterm), TODAY), 'preterm')!;
    expect(alert.level).toBe('INFO');
    expect(alert.title).toContain('33+1');
    expect(alert.detail).toContain('corrigida');
    expect(alert.detail).toContain('Prematuro moderado');
  });

  it('baixo peso ao nascer e Apgar baixo são informativos', () => {
    const alerts = babyAlerts(bundle(baby({ birthWeightG: 1400, apgar5: 6 })), TODAY);
    expect(find(alerts, 'low-birth-weight')!.title).toMatch(/Muito baixo peso/);
    expect(find(alerts, 'apgar')!.level).toBe('INFO');
  });

  it('pede a idade gestacional e o sexo quando faltam', () => {
    const alerts = babyAlerts(bundle(baby({ sex: null })), TODAY);
    expect(ids(alerts)).toContain('no-sex');
    expect(ids(alerts)).toContain('no-ga');
  });
});

describe('bebê: crescimento', () => {
  it('perímetro cefálico abaixo de -2 z é prioridade', () => {
    const term = baby({ birthDate: '2026-09-25', gestationalWeeksAtBirth: 40 });
    const hc: GrowthMeasurement = { ...owner, date: TODAY, type: 'HEAD_CIRCUMFERENCE', value: 36.5 };
    const alert = find(babyAlerts(bundle(term, { growth: [hc] }), TODAY), 'growth-HEAD_CIRCUMFERENCE')!;
    expect(alert.level).toBe('HIGH');
    expect(alert.detail).toMatch(/escore z −2,/);
  });

  it('peso adequado não gera alerta; peso muito baixo gera', () => {
    const term = baby({ birthDate: '2026-09-25', gestationalWeeksAtBirth: 40 });
    expect(ids(babyAlerts(bundle(term, { growth: [weight(TODAY, 6.0)] }), TODAY))).not.toContain('growth-WEIGHT');
    const low = find(babyAlerts(bundle(term, { growth: [weight(TODAY, 3.9)] }), TODAY), 'growth-WEIGHT')!;
    expect(low.level).toBe('HIGH');
    expect(low.title).toMatch(/muito baixo/i);
  });

  it('usa a medida mais recente que está na curva', () => {
    const term = baby({ birthDate: '2026-09-25', gestationalWeeksAtBirth: 40 });
    const alerts = babyAlerts(bundle(term, { growth: [weight(day(-30), 3.9), weight(TODAY, 6.0)] }), TODAY);
    expect(ids(alerts)).not.toContain('growth-WEIGHT');
  });

  it('prematuro: o mesmo peso é lido pela idade corrigida', () => {
    // Quase 4 meses de vida, uns 2 corrigidos: 4,9 kg é adequado para a idade corrigida (sem corrigir, seria baixo).
    const preterm = baby({ birthDate: '2026-09-01', gestationalWeeksAtBirth: 32, gestationalDaysAtBirth: 0 });
    const alerts = babyAlerts(bundle(preterm, { growth: [weight(TODAY, 4.9)] }), TODAY);
    expect(ids(alerts)).not.toContain('growth-WEIGHT');
  });

  it('depois dos 24 meses, avisa que a curva acabou', () => {
    const old = baby({ birthDate: '2024-01-01' });
    expect(ids(babyAlerts(bundle(old), TODAY))).toContain('beyond-who');
  });
});

describe('bebê: peso de nascimento', () => {
  const newborn = (over: Partial<Baby> = {}) => baby({ birthDate: day(-20), birthWeightG: 3000, gestationalWeeksAtBirth: 39, ...over });

  it('perda de 10% ou mais na primeira quinzena', () => {
    const alert = find(babyAlerts(bundle(newborn(), { growth: [weight(day(-16), 2.65)] }), TODAY), 'weight-loss')!;
    expect(alert.level).toBe('HIGH');
    expect(alert.detail).toContain('11,7%');
  });

  it('perda dentro do esperado não alerta', () => {
    expect(ids(babyAlerts(bundle(newborn(), { growth: [weight(day(-16), 2.75)] }), TODAY))).not.toContain('weight-loss');
  });

  it('peso de nascimento não recuperado entre 10 e 28 dias', () => {
    const alert = find(babyAlerts(bundle(newborn(), { growth: [weight(day(-5), 2.9)] }), TODAY), 'weight-not-recovered')!;
    expect(alert.level).toBe('ATTENTION');
    expect(alert.detail).toContain('15 dias de vida');
  });

  it('recuperou: nenhum alerta', () => {
    expect(ids(babyAlerts(bundle(newborn(), { growth: [weight(day(-5), 3.05)] }), TODAY))).not.toContain('weight-not-recovered');
  });
});

describe('bebê: sintomas recentes', () => {
  const temp = (offset: number, celsius: number): Temperature => ({ ...owner, dateTime: at(offset), celsius });

  it('febre em menor de 3 meses é prioridade', () => {
    const young = baby({ birthDate: day(-40) });
    const alert = find(babyAlerts(bundle(young, { temperatures: [temp(-2, 38.2)] }), TODAY), 'fever-young')!;
    expect(alert.level).toBe('HIGH');
    expect(alert.detail).toContain('38,2');
  });

  it('a mesma temperatura em bebê maior não dispara este alerta', () => {
    const older = baby({ birthDate: day(-120) });
    expect(ids(babyAlerts(bundle(older, { temperatures: [temp(-2, 38.2)] }), TODAY))).not.toContain('fever-young');
  });

  it('febre de mais de 30 dias atrás não conta', () => {
    const young = baby({ birthDate: day(-60) });
    expect(ids(babyAlerts(bundle(young, { temperatures: [temp(-40, 38.5)] }), TODAY))).not.toContain('fever-young');
  });

  it('sintoma registrado pela família com sinais de atenção vira alerta', () => {
    const event: HealthEvent = { ...owner, uid: 'e1', dateTime: at(-1), symptoms: ['BREATHING_DIFFICULTY'], intensity: 'STRONG', soughtCare: false };
    const alert = babyAlerts(bundle(baby(), { healthEvents: [event] }), TODAY).find((a) => a.id === 'event-e1')!;
    expect(alert.level).toBe('HIGH');
    expect(alert.detail).toMatch(/respirar/);
  });

  it('sintoma leve não vira alerta', () => {
    const event: HealthEvent = { ...owner, uid: 'e2', dateTime: at(-1), symptoms: ['RUNNY_NOSE'], intensity: 'MILD', soughtCare: false };
    expect(babyAlerts(bundle(baby(), { healthEvents: [event] }), TODAY).some((a) => a.id.startsWith('event-'))).toBe(false);
  });

  it('fezes claras recentes são prioridade', () => {
    const diaper = (offset: number): Diaper => ({ ...owner, dateTime: at(offset), pee: true, poop: true, stoolColor: 'PALE' });
    expect(find(babyAlerts(bundle(baby(), { diapers: [diaper(-2)] }), TODAY), 'stool-pale')!.level).toBe('HIGH');
    expect(ids(babyAlerts(bundle(baby(), { diapers: [diaper(-45)] }), TODAY))).not.toContain('stool-pale');
  });
});

describe('bebê: triagem, vacinas e perguntas', () => {
  it('teste alterado é prioridade; pezinho sem registro depois de 30 dias é atenção', () => {
    const altered = baby({ screenings: { HEARING: { status: 'ALTERED', note: 'Refazer em 30 dias' } } });
    const alert = find(babyAlerts(bundle(altered), TODAY), 'screening-HEARING')!;
    expect(alert.level).toBe('HIGH');
    expect(alert.detail).toBe('Refazer em 30 dias');
    expect(find(babyAlerts(bundle(baby()), TODAY), 'screening-heel')!.level).toBe('ATTENTION');
    const done = baby({ screenings: { HEARING: { status: 'NORMAL' }, HEEL_PRICK: { status: 'NORMAL' } } });
    expect(ids(babyAlerts(bundle(done), TODAY))).not.toContain('screening-heel');
  });

  it('vacinas sem registro depois do prazo: avisa sem afirmar que faltou', () => {
    const alert = find(babyAlerts(bundle(baby({ birthDate: day(-120) })), TODAY), 'vaccines-overdue')!;
    expect(alert.level).toBe('ATTENTION');
    expect(alert.title).toMatch(/sem registro/);
    expect(alert.detail).toMatch(/falta de anotação/);
  });

  it('perguntas da família sem resposta', () => {
    const q = { ...owner, text: 'Posso dar água?', createdAt: at(-1) };
    const alert = find(babyAlerts(bundle(baby(), { questions: [q, { ...q, text: 'Já respondida', answer: 'Sim' }] }), TODAY), 'questions')!;
    expect(alert.title).toMatch(/^1 pergunta/);
    expect(alert.detail).toContain('Posso dar água?');
  });

  it('ordena: prioridade, atenção, informação', () => {
    const young = baby({ birthDate: day(-40), birthWeightG: 1400 });
    const alerts = babyAlerts(bundle(young, { temperatures: [{ ...owner, dateTime: at(-1), celsius: 38.4 }] }), TODAY);
    const levels = alerts.map((a) => a.level);
    expect(levels).toEqual([...levels].sort((a, b) => ['HIGH', 'ATTENTION', 'INFO'].indexOf(a) - ['HIGH', 'ATTENTION', 'INFO'].indexOf(b)));
    expect(levels[0]).toBe('HIGH');
  });
});

// --- Mãe ---

const mother = (over: Partial<Mother> = {}): Mother => ({ id: 1, name: 'Mãe Teste', createdAt: 0, ...over });
const mOwner = { ownerType: 'MOTHER', ownerId: 1, origin: 'FAMILY' } as const;
const pregnancy = (over: Partial<Pregnancy> = {}): Pregnancy => ({ id: 1, motherId: 1, status: 'ACTIVE', babiesCount: 1, method: 'LMP', dueDate: day(70), ...over });
const mBundle = (over: Partial<MotherBundle> = {}): MotherBundle => ({ mother: mother(), pregnancy: null, growth: [], vaccines: [], glucose: [], exams: [], moods: [], questions: [], ...over });
const pressure = (offset: number, sys: number, dia: number): GrowthMeasurement => ({ ...mOwner, date: day(offset), type: 'BLOOD_PRESSURE', value: sys, value2: dia });

describe('mãe: pré-natal', () => {
  it('pressão: urgência, alta e normal', () => {
    expect(find(motherAlerts(mBundle({ growth: [pressure(-1, 162, 112)] }), TODAY), 'bp')!.title).toMatch(/muito alta/);
    const high = find(motherAlerts(mBundle({ growth: [pressure(-1, 142, 92)] }), TODAY), 'bp')!;
    expect(high.level).toBe('HIGH');
    expect(high.title).toMatch(/^Pressão alta/);
    expect(ids(motherAlerts(mBundle({ growth: [pressure(-1, 118, 76)] }), TODAY))).not.toContain('bp');
  });

  it('só olha a última pressão e só se for recente', () => {
    expect(ids(motherAlerts(mBundle({ growth: [pressure(-40, 150, 95)] }), TODAY))).not.toContain('bp');
    expect(ids(motherAlerts(mBundle({ growth: [pressure(-10, 150, 95), pressure(-1, 116, 74)] }), TODAY))).not.toContain('bp');
  });

  it('batimentos do bebê fora de 120 a 160', () => {
    const fhr = (value: number): GrowthMeasurement => ({ ...mOwner, date: day(-2), type: 'FETAL_HEART_RATE', value });
    expect(ids(motherAlerts(mBundle({ growth: [fhr(110)] }), TODAY))).toContain('fhr');
    expect(ids(motherAlerts(mBundle({ growth: [fhr(165)] }), TODAY))).toContain('fhr');
    expect(ids(motherAlerts(mBundle({ growth: [fhr(140)] }), TODAY))).not.toContain('fhr');
  });

  it('glicemia acima da meta cadastrada', () => {
    const reading = (offset: number, mgdl: number): GlucoseReading => ({ ...mOwner, dateTime: at(offset, '07:00'), mgdl, moment: 'FASTING' });
    const m = mother({ glucoseTargets: [{ moment: 'FASTING', maxMgdl: 95 }] });
    const alert = find(motherAlerts(mBundle({ mother: m, glucose: [reading(-1, 99), reading(-2, 90), reading(-3, 102)] }), TODAY), 'glucose')!;
    expect(alert.title).toBe('2 de 3 glicemias da última semana acima da meta');
    expect(alert.detail).toContain('102');
    // Sem meta cadastrada, o app não inventa uma.
    expect(ids(motherAlerts(mBundle({ glucose: [reading(-1, 140)] }), TODAY))).not.toContain('glucose');
  });

  it('idade gestacional, 41 semanas e alto risco', () => {
    const alerts = motherAlerts(mBundle({ pregnancy: pregnancy({ dueDate: day(-7), risk: 'HIGH' }) }), TODAY);
    expect(find(alerts, 'ga')!.title).toMatch(/41 semanas/);
    expect(find(alerts, 'late')!.level).toBe('ATTENTION');
    expect(ids(alerts)).toContain('high-risk');
  });

  it('gestação já encerrada não gera alertas de gestação', () => {
    const alerts = motherAlerts(mBundle({ pregnancy: pregnancy({ status: 'BORN', dueDate: day(-7) }) }), TODAY);
    expect(ids(alerts)).not.toContain('ga');
  });

  it('vacinas da gestação já na idade e sem registro', () => {
    const alerts = motherAlerts(mBundle({ pregnancy: pregnancy() }), TODAY); // 30 semanas hoje
    const alert = find(alerts, 'preg-vaccines')!;
    expect(alert.title).toMatch(/^2 vacinas/);
    expect(alert.detail).toContain('dTpa (difteria, tétano e coqueluche) (a partir da 20ª semana)');
    expect(alert.detail).toContain('VSR'); // a partir da 28ª semana: aos 30 também já está na idade
  });

  it('exames pedidos sem resultado', () => {
    const exam = { ...mOwner, name: 'TOTG 75 g', period: 'T2', requestedDate: day(-14) } as const;
    expect(find(motherAlerts(mBundle({ exams: [exam, { ...exam, name: 'Feito', doneDate: day(-3) }] }), TODAY), 'exams')!.title).toMatch(/^1 exame pedido/);
  });

  it('humor: marcou que precisou de ajuda nos últimos 14 dias', () => {
    const mood = (offset: number, needsHelp: boolean): MoodEntry => ({ ...mOwner, date: day(offset), mood: 2, needsHelp });
    expect(find(motherAlerts(mBundle({ moods: [mood(-3, true)] }), TODAY), 'mood-help')!.level).toBe('HIGH');
    expect(ids(motherAlerts(mBundle({ moods: [mood(-20, true)] }), TODAY))).not.toContain('mood-help');
    expect(ids(motherAlerts(mBundle({ moods: [mood(-3, false)] }), TODAY))).not.toContain('mood-help');
  });
});

describe('vacinas', () => {
  const rec = (name: string, dose: string, status: Vaccine['status'], appliedDate?: string): Vaccine => ({ ...owner, name, dose, status, appliedDate: appliedDate ?? null });

  it('confere o calendário com o que foi registrado', () => {
    const born = baby({ birthDate: '2026-08-25' });
    const { lines, others } = vaccineChecklist(born, [rec('BCG', 'Dose única', 'APPLIED', '2026-08-30'), rec('Penta (DTP/Hib/Hepatite B)', '1ª dose', 'SCHEDULED'), rec('Raiva', 'Pré-exposição', 'APPLIED', '2026-10-01')], TODAY);
    const bcg = lines.find((l) => l.suggested.name === 'BCG')!;
    expect(bcg.status).toBe('APPLIED');
    expect(bcg.record?.appliedDate).toBe('2026-08-30');
    expect(lines.find((l) => l.suggested.name === 'Hepatite B')!.status).toBe('OVERDUE'); // nascimento, sem registro
    expect(lines.find((l) => l.suggested.name.startsWith('Penta') && l.suggested.dose === '1ª dose')!.status).toBe('OVERDUE'); // 2 meses = 25/10
    expect(lines.find((l) => l.suggested.name.startsWith('Penta') && l.suggested.dose === '2ª dose')!.status).toBe('DUE'); // 4 meses = 25/12 (hoje)
    expect(lines.find((l) => l.suggested.name === 'Febre amarela')!.status).toBe('PLANNED');
    expect(others.map((v) => v.name)).toEqual(['Raiva']);
  });

  it('um registro "aplicado" vale mais que um "previsto" da mesma vacina', () => {
    const { lines } = vaccineChecklist(baby({ birthDate: '2026-08-25' }), [rec('BCG', 'Dose única', 'SCHEDULED'), rec('BCG', 'Dose única', 'APPLIED', '2026-08-26')], TODAY);
    expect(lines[0].status).toBe('APPLIED');
  });

  it('gestante: a dTpa é indicada a partir da 20ª semana', () => {
    const lines = pregnancyVaccineChecklist([], day(70), TODAY);
    const dtpa = lines.find((l) => l.vaccine.name.startsWith('dTpa'))!;
    expect(dtpa.status).toBe('DUE');
    expect(dtpa.fromDate).toBe(plusDays(day(70), -280 + 140));
    const early = pregnancyVaccineChecklist([], day(70 + 21 * 7), TODAY).find((l) => l.vaccine.name.startsWith('dTpa'))!;
    expect(early.status).toBe('PLANNED');
    const flu = lines.find((l) => l.vaccine.name.startsWith('Influenza'))!;
    expect(flu.fromDate).toBeNull();
  });
});
