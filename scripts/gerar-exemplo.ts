// Gera arquivos de exemplo no formato REAL do Crescer Bem, usando o próprio exportador do app (../CrescerBem-v2).
//
//   npm run exemplo                      # datas relativas a hoje
//   npm run exemplo -- --hoje=2026-12-25 # datas relativas a um dia fixo (é o que os testes usam)
//
// Todos os dados são inventados ("Mãe Teste", "Bebê Teste"): nenhum dado real. Saída: exemplos/*.json.
// Este script depende da pasta ../CrescerBem-v2 e NÃO faz parte do app: fica fora do typecheck (tsconfig).

import 'fake-indexeddb/auto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBackup } from '../../CrescerBem-v2/web/src/backup/backup';
import { CrescerBemDB } from '../../CrescerBem-v2/web/src/data/db';
import { plusDays, plusMonths, today as realToday } from '../../CrescerBem-v2/web/src/domain/dates';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../exemplos');
const arg = process.argv.find((a) => a.startsWith('--hoje='));
const T: string = arg ? arg.slice('--hoje='.length) : realToday();
const PASSWORD = 'teste123';
const MOTHER = -1;

const day = (offset: number) => plusDays(T, offset);
const at = (offset: number, time: string) => `${day(offset)}T${time}`;

async function puerperaComPrematuro(): Promise<CrescerBemDB> {
  const db = new CrescerBemDB('exemplo-puerpera');
  const birth = day(-148);
  const gaDays = 33 * 7 + 1; // 33 semanas e 1 dia
  const lmp = plusDays(birth, -gaDays);
  const due = plusDays(lmp, 280);

  await db.mother.add({ name: 'Mãe Teste', bloodType: 'O+', heightCm: 162, tracksGlucose: true, glucoseTargets: [{ moment: 'FASTING', maxMgdl: 95 }], notes: 'Prefere contato por mensagem.' });
  const babyId = await db.babies.add({
    name: 'Bebê Teste',
    birthDate: birth,
    birthTime: '14:05',
    sex: 'FEMALE',
    bloodType: 'O+',
    notes: 'Ficou 12 dias na UTI neonatal.',
    colorIndex: 0,
    gestationalWeeksAtBirth: 33,
    emergencyNote: 'Prematuro. Intolerância à proteína do leite de vaca.',
  });
  await db.pregnancies.add({ status: 'BORN', babiesCount: 1, method: 'LMP', lmp, dueDate: due, preWeightKg: 62, babyIds: [babyId], endedAt: birth });

  // Peso (kg), comprimento e perímetro cefálico (cm), por dia de vida.
  const weights: [number, number][] = [[0, 2.05], [10, 1.93], [20, 2.21], [45, 2.98], [75, 3.75], [105, 4.5], [135, 5.25], [148, 5.48]];
  const lengths: [number, number][] = [[20, 45.0], [75, 50.5], [148, 59.5]];
  const heads: [number, number][] = [[20, 31.0], [75, 34.5], [148, 36.8]];
  for (const [n, value] of weights) await db.growth.add({ babyId, date: plusDays(birth, n), type: 'WEIGHT', value, place: n === 0 ? 'Maternidade' : null });
  for (const [n, value] of lengths) await db.growth.add({ babyId, date: plusDays(birth, n), type: 'HEIGHT', value });
  for (const [n, value] of heads) await db.growth.add({ babyId, date: plusDays(birth, n), type: 'HEAD_CIRCUMFERENCE', value });

  // Pré-natal da mãe (dono -1): pressão subindo até o parto.
  for (const [weeksBefore, sys, dia] of [[10, 118, 76], [6, 138, 88], [3, 150, 96]] as const) {
    await db.growth.add({ babyId: MOTHER, date: plusDays(birth, -weeksBefore * 7), type: 'BLOOD_PRESSURE', value: sys, value2: dia });
  }

  // Vacinas: a família anotou o calendário e marcou o que foi aplicado.
  const suggestions: [string, string, number, boolean][] = [
    ['BCG', 'Dose única', 0, true],
    ['Hepatite B', 'Dose ao nascer', 0, true],
    ['Penta (DTP/Hib/Hepatite B)', '1ª dose', 2, true],
    ['VIP (poliomielite inativada)', '1ª dose', 2, true],
    ['Pneumocócica 10-valente', '1ª dose', 2, true],
    ['Rotavírus', '1ª dose', 2, true],
    ['Meningocócica C', '1ª dose', 3, false],
    ['Penta (DTP/Hib/Hepatite B)', '2ª dose', 4, false],
    ['VIP (poliomielite inativada)', '2ª dose', 4, false],
  ];
  for (const [name, dose, months, applied] of suggestions) {
    const scheduled = plusMonths(birth, months);
    await db.vaccines.add({ babyId, name, dose, recommendedAgeMonths: months, scheduledDate: scheduled, appliedDate: applied ? (name === 'BCG' ? plusDays(birth, 12) : scheduled) : null, status: applied ? 'APPLIED' : 'SCHEDULED', lot: applied ? 'LOTE-EX1' : null, place: applied ? 'UBS Exemplo' : null });
  }

  // Quadro recente: febre e fezes claras (para exercitar os alertas).
  await db.healthEvents.add({ babyId, dateTime: at(-4, '20:30'), symptoms: ['FEVER', 'IRRITABILITY'], intensity: 'MODERATE', temperatureCelsius: 38.5, duration: 'desde a tarde', actionsTaken: 'Compressa morna', soughtCare: false });
  await db.healthEvents.add({ babyId, dateTime: at(-3, '09:00'), symptoms: ['COUGH', 'RUNNY_NOSE'], intensity: 'MILD', soughtCare: false });
  await db.temperatures.add({ babyId, dateTime: at(-4, '20:30'), celsius: 38.5 });
  await db.temperatures.add({ babyId, dateTime: at(-3, '09:00'), celsius: 37.2 });
  for (let i = 0; i < 8; i++) {
    const pale = i === 2;
    await db.diapers.add({ babyId, dateTime: at(-i, '10:10'), pee: true, poop: true, stoolColor: pale ? 'PALE' : 'YELLOW', stoolConsistency: 'PASTY' });
  }
  for (let i = 0; i < 12; i++) {
    const breast = i % 2 === 0;
    await db.feedings.add({ babyId, dateTime: at(-Math.floor(i / 4), `${String(6 + (i % 4) * 4).padStart(2, '0')}:00`), type: breast ? 'BREAST_MILK' : 'FORMULA', breastSide: breast ? 'BOTH' : null, durationMinutes: breast ? 15 : null, amountMl: breast ? null : 90, firstTime: false });
  }
  for (let i = 0; i < 6; i++) await db.sleeps.add({ babyId, start: at(-i - 1, '20:30'), end: at(-i, '05:15') });
  for (let i = 2; i >= 0; i--) await db.medications.add({ babyId, name: 'Vitamina D', dosage: '2 gotas', scheduledAt: at(-i, '08:00'), status: 'GIVEN', givenAt: at(-i, '08:05') });
  await db.allergies.add({ babyId, kind: 'FOOD', name: 'Proteína do leite de vaca', reaction: 'Sangue nas fezes' });
  await db.milestones.add({ babyId, key: 'n-rosto', achievedDate: plusDays(birth, 30) });
  await db.milestones.add({ babyId, key: '1-sorri', achievedDate: plusDays(birth, 80) });
  await db.questions.add({ babyId, text: 'Posso começar a introdução alimentar aos 4 meses corrigidos?', createdAt: at(-2, '21:00') });
  await db.questions.add({ babyId, text: 'Quando tomar a vacina do rotavírus?', createdAt: at(-60, '10:00'), answer: 'Aos 2 meses de idade cronológica.', answeredAt: at(-58, '10:00') });
  await db.appointments.add({ babyId, title: 'Consulta de puericultura', dateTime: at(-30, '09:30'), status: 'DONE', professional: 'Dra. Exemplo', place: 'UBS Exemplo' });
  await db.appointments.add({ babyId, title: 'Consulta de puericultura', dateTime: at(7, '09:30'), status: 'SCHEDULED', professional: 'Dra. Exemplo', place: 'UBS Exemplo' });
  await db.teeth.add({ babyId, code: 71, date: day(-3) });

  // Humor da mãe: diário pessoal (a importação deixa desligado por padrão).
  await db.moods.add({ babyId: MOTHER, date: day(-3), mood: 2, energy: 1, needsHelp: true, notes: 'Dia difícil' });
  await db.moods.add({ babyId: MOTHER, date: day(-2), mood: 3, needsHelp: false });
  await db.moods.add({ babyId: MOTHER, date: day(-1), mood: 4, needsHelp: false });

  // Conteúdo íntimo que o Cuidar Bem NÃO deve ler.
  await db.letters.add({ babyId, writtenAt: day(-20), openOn: day(5000), title: 'Para quando você crescer', text: 'Texto íntimo de exemplo.' });
  await db.visits.add({ babyId, date: day(-100), who: 'Tia Exemplo', gift: 'Casaquinho', thanked: true });
  await db.babyNames.add({ babyId: MOTHER, name: 'Nome sugerido', favorite: true });
  await db.moments.add({ babyId, dateTime: at(-10, '12:00'), title: 'Primeiro passeio', description: 'Momento do diário da família.' });
  return db;
}

async function gestante(): Promise<CrescerBemDB> {
  const db = new CrescerBemDB('exemplo-gestante');
  const lmp = day(-210); // 30 semanas hoje
  const due = plusDays(lmp, 280);
  await db.mother.add({ name: 'Gestante Teste', bloodType: 'O-', heightCm: 168, tracksGlucose: true, glucoseTargets: [{ moment: 'FASTING', maxMgdl: 95 }, { moment: 'AFTER_1H', maxMgdl: 140 }, { moment: 'AFTER_2H', maxMgdl: 120 }] });
  await db.pregnancies.add({ status: 'ACTIVE', babiesCount: 1, method: 'LMP', lmp, dueDate: due, preWeightKg: 70, babyName: 'Bebê Teste' });

  const dateAtWeek = (week: number) => plusDays(lmp, week * 7);
  for (const [week, kg] of [[8, 70.5], [14, 71.8], [20, 73.9], [26, 76.8], [30, 79.0]] as const) await db.growth.add({ babyId: MOTHER, date: dateAtWeek(week), type: 'WEIGHT', value: kg });
  for (const [week, sys, dia] of [[12, 112, 70], [20, 118, 76], [26, 128, 82], [29, 142, 92], [30, 146, 94]] as const) await db.growth.add({ babyId: MOTHER, date: dateAtWeek(week), type: 'BLOOD_PRESSURE', value: sys, value2: dia });
  for (const [week, cm] of [[20, 20], [26, 26], [30, 30.5]] as const) await db.growth.add({ babyId: MOTHER, date: dateAtWeek(week), type: 'UTERINE_HEIGHT', value: cm });
  for (const [week, bpm] of [[20, 150], [26, 146], [30, 141]] as const) await db.growth.add({ babyId: MOTHER, date: dateAtWeek(week), type: 'FETAL_HEART_RATE', value: bpm });

  const glucose: [number, number, 'FASTING' | 'AFTER_1H' | 'AFTER_2H'][] = [[-6, 90, 'FASTING'], [-5, 98, 'FASTING'], [-4, 102, 'FASTING'], [-3, 91, 'FASTING'], [-2, 99, 'FASTING'], [-5, 150, 'AFTER_1H'], [-3, 132, 'AFTER_1H'], [-1, 118, 'AFTER_2H']];
  for (const [offset, mgdl, moment] of glucose) await db.glucose.add({ babyId: MOTHER, dateTime: at(offset, moment === 'FASTING' ? '07:00' : '13:30'), mgdl, moment });

  await db.exams.add({ babyId: MOTHER, key: 'hemograma', name: 'Hemograma completo', period: 'T1', requestedDate: dateAtWeek(9), doneDate: dateAtWeek(10), result: 'Hb 12,1 g/dL' });
  await db.exams.add({ babyId: MOTHER, name: 'Glicemia de jejum', period: 'T1', requestedDate: dateAtWeek(9), doneDate: dateAtWeek(10), result: '84 mg/dL' });
  await db.exams.add({ babyId: MOTHER, name: 'Teste oral de tolerância à glicose (TOTG 75 g)', period: 'T2', requestedDate: day(-14) });

  await db.vaccines.add({ babyId: MOTHER, name: 'dTpa (difteria, tétano e coqueluche)', dose: 'A cada gestação', scheduledDate: dateAtWeek(20), status: 'SCHEDULED' });
  await db.vaccines.add({ babyId: MOTHER, name: 'Influenza (gripe)', dose: 'Uma dose por temporada', status: 'APPLIED', appliedDate: dateAtWeek(18), place: 'UBS Exemplo' });
  await db.vaccines.add({ babyId: MOTHER, name: 'VSR (vírus sincicial respiratório)', dose: 'Dose única a cada gestação', scheduledDate: dateAtWeek(28), status: 'SCHEDULED' });
  await db.appointments.add({ babyId: MOTHER, title: 'Consulta de pré-natal', dateTime: at(-1, '10:00'), status: 'DONE', professional: 'Dr. Exemplo' });
  await db.questions.add({ babyId: MOTHER, text: 'Posso viajar de avião na semana 34?', createdAt: at(-2, '20:00') });
  return db;
}

mkdirSync(outDir, { recursive: true });
const exportedAt = `${T}T12:00:00.000Z`;

const a = await puerperaComPrematuro();
writeFileSync(resolve(outDir, 'crescer-bem-exemplo-puerpera.json'), await createBackup(a, null, exportedAt), 'utf-8');
writeFileSync(resolve(outDir, 'crescer-bem-exemplo-puerpera-com-senha.json'), await createBackup(a, PASSWORD, exportedAt), 'utf-8');

const b = await gestante();
writeFileSync(resolve(outDir, 'crescer-bem-exemplo-gestante.json'), await createBackup(b, null, exportedAt), 'utf-8');

console.log(`Exemplos gerados em ${outDir} (datas relativas a ${T}; senha do arquivo protegido: ${PASSWORD}).`);
