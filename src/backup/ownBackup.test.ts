// Cópia de segurança do próprio Cuidar Bem: ida e volta, senha errada, arquivo adulterado. Tudo fictício.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyImport } from '../import/apply';
import { defaultCategories } from '../import/categories';
import { readCrescerBemBackup } from '../import/crescerBem';
import { CuidarBemDB } from '../data/db';
import { clearEverything, deleteBaby, deleteMother, loadBabyFile, loadMotherFile } from '../data/repo';
import { WrongPasswordError } from './crypto';
import { createOwnBackup, InvalidOwnBackupError, ownBackupFileName, restoreOwnBackup } from './ownBackup';

const FAST = 1000; // iterações baixas só nos testes
const PASSWORD = 'senha-de-teste';
let counter = 0;
const newDb = () => new CuidarBemDB(`teste-copia-${++counter}`);

async function filled(): Promise<CuidarBemDB> {
  const db = newDb();
  const text = readFileSync(resolve(process.cwd(), 'exemplos', 'crescer-bem-exemplo-puerpera.json'), 'utf8');
  await applyImport(await readCrescerBemBackup(text, null), { categories: defaultCategories(), consentDate: '2026-12-25' }, db);
  const baby = (await db.babies.toCollection().first())!;
  await db.encounters.add({ ownerType: 'BABY', ownerId: baby.id!, date: '2026-12-20', kind: 'CHILDCARE', assessment: 'Bom ganho de peso' });
  await db.growth.add({ ownerType: 'BABY', ownerId: baby.id!, origin: 'PROFESSIONAL', date: '2026-12-20', type: 'WEIGHT', value: 5.4 });
  return db;
}

const snapshot = async (db: CuidarBemDB) => Object.fromEntries(await Promise.all(db.allTables.map(async (t) => [t.name, await t.toArray()])));

describe('cópia de segurança do Cuidar Bem', () => {
  it('ida e volta: tudo volta igual, com ids, origem e marcas', async () => {
    const source = await filled();
    const text = await createOwnBackup(source, PASSWORD, '2026-12-25T12:00:00.000Z', FAST);
    const target = newDb();
    await target.babies.add({ name: 'Vai ser substituído', birthDate: '2026-01-01', createdAt: 1 });

    const summary = await restoreOwnBackup(target, text, PASSWORD);
    expect(summary.exportedAt).toBe('2026-12-25T12:00:00.000Z');
    expect(summary.rows).toBeGreaterThan(70);
    expect(await snapshot(target)).toEqual(await snapshot(source));
    expect(await target.babies.count()).toBe(1);
  });

  it('o arquivo é sempre criptografado: nenhum dado legível', async () => {
    const text = await createOwnBackup(await filled(), PASSWORD, undefined, FAST);
    expect(JSON.parse(text)).toMatchObject({ format: 'cuidar-bem-backup', encrypted: true });
    expect(text).not.toContain('Bebê Teste');
    expect(text).not.toContain('Mãe Teste');
  });

  it('exige senha com pelo menos 8 caracteres', async () => {
    await expect(createOwnBackup(newDb(), '1234567', undefined, FAST)).rejects.toThrow(/pelo menos 8/);
  });

  it('senha errada não restaura nada', async () => {
    const text = await createOwnBackup(await filled(), PASSWORD, undefined, FAST);
    const target = newDb();
    await target.mothers.add({ name: 'Fica', createdAt: 1 });
    await expect(restoreOwnBackup(target, text, 'senha-errada')).rejects.toBeInstanceOf(WrongPasswordError);
    expect(await target.mothers.count()).toBe(1);
  });

  it('arquivo adulterado é recusado', async () => {
    const env = JSON.parse(await createOwnBackup(await filled(), PASSWORD, undefined, FAST));
    env.data = env.data.slice(0, -8) + 'AAAAAAAA';
    await expect(restoreOwnBackup(newDb(), JSON.stringify(env), PASSWORD)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('recusa o que não é uma cópia do Cuidar Bem (inclusive o arquivo do Crescer Bem)', async () => {
    const crescer = readFileSync(resolve(process.cwd(), 'exemplos', 'crescer-bem-exemplo-puerpera-com-senha.json'), 'utf8');
    await expect(restoreOwnBackup(newDb(), crescer, 'teste123')).rejects.toBeInstanceOf(InvalidOwnBackupError);
    await expect(restoreOwnBackup(newDb(), 'não é json', PASSWORD)).rejects.toThrow(/não parece ser uma cópia/);
  });

  it('recusa uma cópia de versão mais nova', async () => {
    const env = JSON.parse(await createOwnBackup(newDb(), PASSWORD, undefined, FAST));
    env.version = 99;
    await expect(restoreOwnBackup(newDb(), JSON.stringify(env), PASSWORD)).rejects.toThrow(/versão mais nova/);
  });

  it('nome sugerido para o arquivo', () => {
    expect(ownBackupFileName('2026-12-25')).toBe('cuidar-bem-copia-2026-12-25.json');
  });
});

describe('exclusão', () => {
  it('apagar o bebê leva os registros dele, e só os dele', async () => {
    const db = await filled();
    const baby = (await db.babies.toCollection().first())!;
    const mother = (await db.mothers.toCollection().first())!;
    const motherRows = await db.growth.where({ ownerType: 'MOTHER' }).count();

    await deleteBaby(baby.id!, db);
    expect(await db.babies.count()).toBe(0);
    expect(await db.growth.where({ ownerType: 'BABY' }).count()).toBe(0);
    expect(await db.vaccines.count()).toBe(0);
    expect(await db.encounters.count()).toBe(0);
    expect(await db.growth.where({ ownerType: 'MOTHER' }).count()).toBe(motherRows);
    expect(await db.mothers.get(mother.id!)).toBeTruthy();
    expect((await db.pregnancies.toCollection().first())!.babyIds).toEqual([]);
  });

  it('apagar a mãe: os bebês ficam sem mãe, ou vão junto', async () => {
    const keep = await filled();
    const mother = (await keep.mothers.toCollection().first())!;
    await deleteMother(mother.id!, false, keep);
    expect(await keep.mothers.count()).toBe(0);
    expect(await keep.pregnancies.count()).toBe(0);
    expect(await keep.growth.where({ ownerType: 'MOTHER' }).count()).toBe(0);
    expect((await keep.babies.toCollection().first())!.motherId).toBeNull();
    expect(await keep.growth.where({ ownerType: 'BABY' }).count()).toBeGreaterThan(0);

    const all = await filled();
    await deleteMother((await all.mothers.toCollection().first())!.id!, true, all);
    expect(await all.babies.count()).toBe(0);
    expect(await all.growth.count()).toBe(0);
  });

  it('apagar tudo', async () => {
    const db = await filled();
    await clearEverything(db);
    for (const table of db.allTables) expect(await table.count(), table.name).toBe(0);
  });
});

describe('carregar o prontuário', () => {
  it('reúne tudo do bebê e da mãe', async () => {
    const db = await filled();
    const baby = (await db.babies.toCollection().first())!;
    const file = (await loadBabyFile(baby.id!, db))!;
    expect(file.mother?.name).toBe('Mãe Teste');
    expect(file.growth.length).toBe(15); // 14 da família + 1 do profissional
    expect(file.encounters).toHaveLength(1);
    expect(file.vaccines).toHaveLength(9);
    expect(await loadBabyFile(9999, db)).toBeNull();

    const mother = (await loadMotherFile(file.mother!.id!, db))!;
    expect(mother.babies.map((b) => b.name)).toEqual(['Bebê Teste']);
    expect(mother.pregnancy?.status).toBe('BORN');
    expect(mother.growth).toHaveLength(3);
  });
});
