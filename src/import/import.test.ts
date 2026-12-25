// Importação do arquivo do Crescer Bem. Os arquivos de exemplo são gerados pelo exportador REAL do Crescer Bem
// (npm run exemplo -- --hoje=2026-12-25) e só têm dados inventados.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WrongPasswordError } from '../backup/crypto';
import { CuidarBemDB } from '../data/db';
import { CATEGORIES, defaultCategories, type CategoryKey } from './categories';
import { applyImport, normalizeName, previewImport } from './apply';
import { InvalidBackupError, needsPassword, readCrescerBemBackup, type ParsedBackup } from './crescerBem';

const PASSWORD = 'teste123';
const file = (name: string) => readFileSync(resolve(process.cwd(), 'exemplos', name), 'utf8');
const PLAIN = file('crescer-bem-exemplo-puerpera.json');
const ENCRYPTED = file('crescer-bem-exemplo-puerpera-com-senha.json');
const PREGNANT = file('crescer-bem-exemplo-gestante.json');

let counter = 0;
const newDb = () => new CuidarBemDB(`teste-importacao-${++counter}`);

/** Abre o texto, deixa o teste mexer nos dados e devolve o texto de novo. */
const mutate = (text: string, change: (data: Record<string, Record<string, unknown>[]>) => void): string => {
  const env = JSON.parse(text);
  change(env.data);
  return JSON.stringify(env);
};

const options = (over: { categories?: Set<CategoryKey>; now?: number } = {}) => ({ categories: over.categories ?? defaultCategories(), consentDate: '2026-12-25', fileName: 'exemplo.json', now: over.now ?? 1_800_000_000_000 });

const sum = (parsed: ParsedBackup, categories: Set<CategoryKey>) => CATEGORIES.filter((c) => categories.has(c.key)).reduce((n, c) => n + c.sources.reduce((m, s) => m + parsed.tables[s].length, 0), 0);

describe('ler o arquivo', () => {
  it('reconhece se precisa de senha', () => {
    expect(needsPassword(PLAIN)).toBe(false);
    expect(needsPassword(ENCRYPTED)).toBe(true);
  });

  it('lê o arquivo sem senha', async () => {
    const parsed = await readCrescerBemBackup(PLAIN, null);
    expect(parsed.version).toBe(25);
    expect(parsed.exportedAt).toBe('2026-12-25T12:00:00.000Z');
    expect(parsed.tables.babies).toHaveLength(1);
    expect(parsed.tables.growth).toHaveLength(17);
    expect(parsed.skippedRows).toBe(0);
    expect(parsed.warnings).toEqual([]);
  });

  it('lê o arquivo protegido e chega nos mesmos dados', async () => {
    const plain = await readCrescerBemBackup(PLAIN, null);
    const decrypted = await readCrescerBemBackup(ENCRYPTED, PASSWORD);
    expect(decrypted.tables).toEqual(plain.tables);
  });

  it('senha errada ou ausente', async () => {
    await expect(readCrescerBemBackup(ENCRYPTED, 'errada')).rejects.toBeInstanceOf(WrongPasswordError);
    await expect(readCrescerBemBackup(ENCRYPTED, null)).rejects.toThrow(/protegida por senha/);
    await expect(readCrescerBemBackup(ENCRYPTED, '')).rejects.toThrow(/protegida por senha/);
  });

  it('só devolve as tabelas que importam: cartas, visitas, nomes e momentos nem são lidos', async () => {
    const parsed = await readCrescerBemBackup(PLAIN, null);
    expect(Object.keys(parsed.tables)).not.toContain('letters');
    expect(Object.keys(parsed.tables)).not.toContain('visits');
    expect(Object.keys(parsed.tables)).not.toContain('babyNames');
    expect(Object.keys(parsed.tables)).not.toContain('moments');
    expect(Object.keys(parsed.tables)).not.toContain('photos');
  });

  it('recusa o que não é do Crescer Bem', async () => {
    await expect(readCrescerBemBackup('isto não é json', null)).rejects.toBeInstanceOf(InvalidBackupError);
    await expect(readCrescerBemBackup(JSON.stringify({ format: 'outro', version: 1 }), null)).rejects.toThrow(/não parece ser uma cópia/);
    await expect(readCrescerBemBackup(JSON.stringify({ format: 'crescer-bem-backup', version: 25, encrypted: false, data: {} }), null)).rejects.toThrow(/falta a lista de bebês/);
  });

  it('versão mais nova: lê e avisa', async () => {
    const env = JSON.parse(PLAIN);
    env.version = 99;
    const parsed = await readCrescerBemBackup(JSON.stringify(env), null);
    expect(parsed.warnings.join(' ')).toMatch(/versão mais nova/);
    expect(parsed.tables.babies).toHaveLength(1);
  });

  it('descarta linhas inválidas e soltas, e conta', async () => {
    const text = mutate(PLAIN, (data) => {
      data.growth[0].value = 'abc'; // inválida
      data.vaccines.push({ id: 999, babyId: 777, name: 'Solta', status: 'APPLIED' }); // aponta para um bebê que não existe
      data.feedings[1] = { ...data.feedings[0] }; // id repetido
      data.diapers[0].stoolColor = 'ROXA'; // valor desconhecido
    });
    const parsed = await readCrescerBemBackup(text, null);
    expect(parsed.skippedRows).toBe(4);
    expect(parsed.tables.growth).toHaveLength(16);
    expect(parsed.tables.vaccines).toHaveLength(9);
    expect(parsed.tables.feedings).toHaveLength(11);
    expect(parsed.tables.diapers).toHaveLength(7);
    expect(parsed.warnings.join(' ')).toMatch(/4 registro\(s\)/);
  });

  it('só passam os campos conhecidos', async () => {
    const text = mutate(PLAIN, (data) => {
      data.babies[0].campoInventado = '<script>alert(1)</script>';
    });
    const parsed = await readCrescerBemBackup(text, null);
    expect(parsed.tables.babies[0]).not.toHaveProperty('campoInventado');
  });

  it('cópia antiga, sem várias tabelas, ainda abre', async () => {
    const text = mutate(PLAIN, (data) => {
      for (const t of ['mother', 'pregnancies', 'sleeps', 'diapers', 'temperatures', 'allergies', 'questions', 'moods']) delete data[t];
    });
    const parsed = await readCrescerBemBackup(text, null);
    expect(parsed.tables.sleeps).toEqual([]);
    expect(parsed.tables.babies).toHaveLength(1);
  });
});

describe('pré-visualizar', () => {
  it('mostra quem vem no arquivo e o que cada categoria tem', async () => {
    const preview = await previewImport(await readCrescerBemBackup(PLAIN, null), newDb());
    expect(preview.mother).toMatchObject({ name: 'Mãe Teste', match: null });
    expect(preview.babies).toEqual([{ name: 'Bebê Teste', match: null, note: null }]);
    expect(preview.counts.growth).toBe(17);
    expect(preview.counts.mood).toBe(3);
    expect(preview.counts.vaccines).toBe(9);
    expect(preview.counts.symptoms).toBe(4); // 2 sintomas + 2 temperaturas
  });

  it('avisa quando já existe o paciente', async () => {
    const db = newDb();
    const parsed = await readCrescerBemBackup(PLAIN, null);
    await applyImport(parsed, options(), db);
    const again = await previewImport(parsed, db);
    expect(again.babies[0].match?.name).toBe('Bebê Teste');
    expect(again.mother?.match?.name).toBe('Mãe Teste');
  });
});

describe('importar', () => {
  it('cria a mãe, o bebê e os registros da família', async () => {
    const db = newDb();
    const parsed = await readCrescerBemBackup(PLAIN, null);
    const result = await applyImport(parsed, options(), db);

    expect(await db.mothers.count()).toBe(1);
    expect(await db.babies.count()).toBe(1);
    const mother = (await db.mothers.toCollection().first())!;
    const baby = (await db.babies.toCollection().first())!;
    expect(result.motherId).toBe(mother.id);
    expect(result.babyIds).toEqual([baby.id]);

    expect(mother).toMatchObject({ name: 'Mãe Teste', bloodType: 'O+', heightCm: 162, consentDate: '2026-12-25' });
    expect(mother.familyNotes).toBe('Prefere contato por mensagem.');
    expect(baby).toMatchObject({ name: 'Bebê Teste', birthDate: '2026-07-30', sex: 'FEMALE', gestationalWeeksAtBirth: 33, motherId: mother.id });
    expect(baby.familyNotes).toContain('UTI neonatal');
    expect(baby.familyNotes).toContain('Cartão de emergência: Prematuro');
    // O que é do profissional começa vazio: nada da família vai para lá.
    expect(baby.notes).toBeUndefined();
    expect(baby.gestationalDaysAtBirth).toBeUndefined();

    // A mãe e o bebê, mais tudo que as categorias ligadas trazem (a gestação já entra na categoria "Gestação").
    expect(result.created).toBe(2 + sum(parsed, defaultCategories()));
    expect(result.created).toBe(70);
    expect(result.updated).toBe(0);
    expect(result.unchanged).toBe(0);
    expect(result.skipped).toBe(0);
  });

  it('todo registro importado diz que veio da família e tem dono certo', async () => {
    const db = newDb();
    await applyImport(await readCrescerBemBackup(PLAIN, null), options(), db);
    const mother = (await db.mothers.toCollection().first())!;
    const baby = (await db.babies.toCollection().first())!;

    for (const table of db.recordTables) {
      for (const row of await table.toArray()) {
        expect(row.origin, `origem em ${table.name}`).toBe('FAMILY');
        expect(row.uid, `uid em ${table.name}`).toBeTruthy();
        expect(row.ownerId).toBe(row.ownerType === 'MOTHER' ? mother.id : baby.id);
      }
    }
    // A pressão do pré-natal é da mãe; o peso do bebê é do bebê.
    const pressure = await db.growth.where({ ownerType: 'MOTHER' }).toArray();
    expect(pressure).toHaveLength(3);
    expect(pressure.every((g) => g.type === 'BLOOD_PRESSURE')).toBe(true);
    expect(await db.growth.where({ ownerType: 'BABY' }).count()).toBe(14);
  });

  it('liga a gestação ao bebê que nasceu dela', async () => {
    const db = newDb();
    await applyImport(await readCrescerBemBackup(PLAIN, null), options(), db);
    const baby = (await db.babies.toCollection().first())!;
    const pregnancy = (await db.pregnancies.toCollection().first())!;
    expect(pregnancy).toMatchObject({ status: 'BORN', babiesCount: 1, method: 'LMP', preWeightKg: 62 });
    expect(pregnancy.babyIds).toEqual([baby.id]);
    expect(pregnancy.motherId).toBe((await db.mothers.toCollection().first())!.id);
  });

  it('o humor da mãe fica de fora por padrão e entra se o profissional ligar', async () => {
    const parsed = await readCrescerBemBackup(PLAIN, null);
    expect(defaultCategories().has('mood')).toBe(false);

    const off = newDb();
    await applyImport(parsed, options(), off);
    expect(await off.moods.count()).toBe(0);

    const on = newDb();
    await applyImport(parsed, options({ categories: new Set([...defaultCategories(), 'mood'] as CategoryKey[]) }), on);
    const moods = await on.moods.toArray();
    expect(moods).toHaveLength(3);
    expect(moods.every((m) => m.ownerType === 'MOTHER' && m.origin === 'FAMILY')).toBe(true);
    expect(moods.filter((m) => m.needsHelp)).toHaveLength(1);
  });

  it('desligar uma categoria deixa os registros dela de fora', async () => {
    const db = newDb();
    const categories = defaultCategories();
    categories.delete('growth');
    categories.delete('sleepDiapers');
    await applyImport(await readCrescerBemBackup(PLAIN, null), options({ categories }), db);
    expect(await db.growth.count()).toBe(0);
    expect(await db.sleeps.count()).toBe(0);
    expect(await db.diapers.count()).toBe(0);
    expect(await db.vaccines.count()).toBe(9);
  });

  it('o arquivo protegido importa igual ao aberto', async () => {
    const a = newDb();
    const b = newDb();
    const ra = await applyImport(await readCrescerBemBackup(PLAIN, null), options(), a);
    const rb = await applyImport(await readCrescerBemBackup(ENCRYPTED, PASSWORD), options(), b);
    expect(rb.created).toBe(ra.created);
    expect(await b.growth.count()).toBe(await a.growth.count());
  });

  it('registra a importação, com a autorização', async () => {
    const db = newDb();
    const result = await applyImport(await readCrescerBemBackup(PLAIN, null), options(), db);
    const log = (await db.importLogs.toCollection().first())!;
    expect(log).toMatchObject({ fileName: 'exemplo.json', exportedAt: '2026-12-25T12:00:00.000Z', consentDate: '2026-12-25', created: result.created, motherId: result.motherId });
    expect(log.categories).toContain('growth');
    expect(log.categories).not.toContain('mood');
  });
});

describe('importar de novo', () => {
  it('o mesmo arquivo não duplica nada', async () => {
    const db = newDb();
    const parsed = await readCrescerBemBackup(PLAIN, null);
    const first = await applyImport(parsed, options(), db);
    const counts = async () => ({ growth: await db.growth.count(), vaccines: await db.vaccines.count(), babies: await db.babies.count(), mothers: await db.mothers.count(), pregnancies: await db.pregnancies.count(), feedings: await db.feedings.count() });
    const before = await counts();

    const second = await applyImport(parsed, options(), db);
    expect(second.created).toBe(0);
    expect(second.updated).toBe(0);
    expect(second.unchanged).toBe(first.created);
    expect(await counts()).toEqual(before);
    expect(await db.importLogs.count()).toBe(2);
  });

  it('cópias antigas, sem uid, também não duplicam', async () => {
    const legacy = mutate(PLAIN, (data) => {
      for (const rows of Object.values(data)) for (const row of rows) {
        delete row.uid;
        delete row.updatedAt;
      }
    });
    const db = newDb();
    const parsed = await readCrescerBemBackup(legacy, null);
    const first = await applyImport(parsed, options(), db);
    const second = await applyImport(parsed, options(), db);
    expect(first.created).toBeGreaterThan(50);
    expect(second.created).toBe(0);
    expect(second.unchanged).toBe(first.created);
    expect(await db.babies.count()).toBe(1);
  });

  it('um arquivo mais novo atualiza o que mudou e acrescenta o que é novo', async () => {
    const db = newDb();
    await applyImport(await readCrescerBemBackup(PLAIN, null), options(), db);
    const weights = await db.growth.where({ ownerType: 'BABY' }).filter((g) => g.type === 'WEIGHT').toArray();
    const target = weights.find((w) => w.date === '2026-12-25')!;
    expect(target.value).toBe(5.48);

    const newer = mutate(PLAIN, (data) => {
      const row = data.growth.find((g) => g.date === '2026-12-25' && g.type === 'WEIGHT')!;
      row.value = 5.51; // a família corrigiu o peso
      data.growth.push({ id: 900, babyId: 1, date: '2026-12-26', type: 'WEIGHT', value: 5.55, uid: 'novo-peso' });
    });
    const result = await applyImport(await readCrescerBemBackup(newer, null), options(), db);
    expect(result.updated).toBe(1);
    expect(result.created).toBe(1);

    const after = await db.growth.where({ ownerType: 'BABY' }).filter((g) => g.type === 'WEIGHT').toArray();
    expect(after).toHaveLength(weights.length + 1);
    expect(after.find((w) => w.id === target.id)!.value).toBe(5.51);
  });

  it('o que a família apagou continua no prontuário', async () => {
    const db = newDb();
    await applyImport(await readCrescerBemBackup(PLAIN, null), options(), db);
    const before = await db.feedings.count();
    const smaller = mutate(PLAIN, (data) => {
      data.feedings.splice(0, 5);
    });
    const result = await applyImport(await readCrescerBemBackup(smaller, null), options(), db);
    expect(result.created).toBe(0);
    expect(await db.feedings.count()).toBe(before);
  });

  it('não mexe no que o profissional registrou', async () => {
    const db = newDb();
    await applyImport(await readCrescerBemBackup(PLAIN, null), options(), db);
    const baby = (await db.babies.toCollection().first())!;
    const mine = await db.growth.add({ ownerType: 'BABY', ownerId: baby.id!, origin: 'PROFESSIONAL', date: '2026-12-20', type: 'WEIGHT', value: 5.4, notes: 'Pesado na consulta' });
    await db.encounters.add({ ownerType: 'BABY', ownerId: baby.id!, date: '2026-12-20', kind: 'CHILDCARE', assessment: 'Bom ganho de peso' });

    await applyImport(await readCrescerBemBackup(PLAIN, null), options(), db);
    expect((await db.growth.get(mine))!.notes).toBe('Pesado na consulta');
    expect(await db.encounters.count()).toBe(1);
    expect((await db.growth.get(mine))!.origin).toBe('PROFESSIONAL');
  });
});

describe('paciente que já existe', () => {
  it('reconhece o bebê cadastrado à mão (nome sem acento e maiúsculas) e só completa o que falta', async () => {
    const db = newDb();
    const manualMother = await db.mothers.add({ name: 'Mãe Teste', createdAt: 1, phone: '(11) 90000-0000' });
    const manual = await db.babies.add({ name: 'BEBE  teste', birthDate: '2026-07-30', sex: 'MALE', gestationalWeeksAtBirth: 34, gestationalDaysAtBirth: 2, motherId: manualMother, notes: 'Minha observação', createdAt: 1 });

    const result = await applyImport(await readCrescerBemBackup(PLAIN, null), options(), db);
    expect(await db.babies.count()).toBe(1);
    expect(await db.mothers.count()).toBe(1);
    expect(result.babyIds).toEqual([manual]);
    expect(result.motherId).toBe(manualMother);

    const baby = (await db.babies.get(manual))!;
    // O profissional já tinha preenchido: a família não sobrescreve.
    expect(baby.sex).toBe('MALE');
    expect(baby.gestationalWeeksAtBirth).toBe(34);
    expect(baby.gestationalDaysAtBirth).toBe(2);
    expect(baby.notes).toBe('Minha observação');
    expect(baby.name).toBe('BEBE  teste');
    // O que estava vazio é completado, e o que a família escreveu fica no campo dela.
    expect(baby.birthTime).toBe('14:05');
    expect(baby.sourceUid).toBeTruthy();
    expect(baby.familyNotes).toContain('UTI neonatal');

    const mother = (await db.mothers.get(manualMother))!;
    expect(mother.phone).toBe('(11) 90000-0000');
    expect(mother.bloodType).toBe('O+');
    expect(mother.consentDate).toBe('2026-12-25');
    expect((await db.growth.where({ ownerType: 'BABY' }).toArray()).every((g) => g.ownerId === manual)).toBe(true);
  });

  it('gêmeos com a mesma data de nascimento não se misturam', async () => {
    const db = newDb();
    const a = await db.babies.add({ name: 'Gêmea A', birthDate: '2026-07-30', createdAt: 1 });
    await db.babies.add({ name: 'Gêmea B', birthDate: '2026-07-30', createdAt: 1 });
    await applyImport(await readCrescerBemBackup(PLAIN, null), options(), db);
    expect(await db.babies.count()).toBe(3); // "Bebê Teste" é outro paciente
    expect((await db.babies.get(a))!.familyNotes).toBeUndefined();
  });

  it('a datação corrigida pelo profissional não volta atrás', async () => {
    const db = newDb();
    const parsed = await readCrescerBemBackup(PREGNANT, null);
    await applyImport(parsed, options(), db);
    const pregnancy = (await db.pregnancies.toCollection().first())!;
    await db.pregnancies.update(pregnancy.id!, { dueDate: '2027-03-01', risk: 'HIGH', riskNote: 'Pré-eclâmpsia anterior' });

    const result = await applyImport(parsed, options(), db);
    expect(result.created).toBe(0);
    const after = (await db.pregnancies.get(pregnancy.id!))!;
    expect(after.dueDate).toBe('2027-03-01');
    expect(after.risk).toBe('HIGH');
  });

  it('a gestação que a família encerrou passa a constar como encerrada', async () => {
    const db = newDb();
    await applyImport(await readCrescerBemBackup(PREGNANT, null), options(), db);
    const newer = mutate(PREGNANT, (data) => {
      data.pregnancies[0].status = 'BORN';
    });
    const result = await applyImport(await readCrescerBemBackup(newer, null), options(), db);
    expect(result.updated).toBe(1);
    expect((await db.pregnancies.toCollection().first())!.status).toBe('BORN');
  });
});

describe('gestante', () => {
  it('importa a gestação, o pré-natal, a glicemia e os exames', async () => {
    const db = newDb();
    const result = await applyImport(await readCrescerBemBackup(PREGNANT, null), options(), db);
    expect(result.babyIds).toEqual([]);
    const mother = (await db.mothers.toCollection().first())!;
    expect(mother).toMatchObject({ name: 'Gestante Teste', bloodType: 'O-' });
    expect(mother.glucoseTargets).toHaveLength(3);
    const pregnancy = (await db.pregnancies.toCollection().first())!;
    expect(pregnancy).toMatchObject({ status: 'ACTIVE', method: 'LMP', preWeightKg: 70 });
    expect(await db.growth.count()).toBe(5 + 5 + 3 + 3);
    expect(await db.glucose.count()).toBe(8);
    expect(await db.exams.count()).toBe(3);
    expect(await db.vaccines.count()).toBe(3);
    expect(await db.questions.count()).toBe(1);
    expect(await db.babies.count()).toBe(0);
  });

  it('sem a categoria de glicemia, as metas da mãe também ficam de fora', async () => {
    const db = newDb();
    const categories = defaultCategories();
    categories.delete('glucose');
    await applyImport(await readCrescerBemBackup(PREGNANT, null), options({ categories }), db);
    expect((await db.mothers.toCollection().first())!.glucoseTargets).toBeUndefined();
    expect(await db.glucose.count()).toBe(0);
  });
});

describe('nomes', () => {
  it('normaliza acento, caixa e espaços', () => {
    expect(normalizeName('  Mãe   TESTE ')).toBe('mae teste');
    expect(normalizeName('João')).toBe(normalizeName('joao'));
  });
});
