// Cópia de segurança do próprio Cuidar Bem.
//
// Os dados dos pacientes só existem neste navegador: limpar os dados do site, trocar de computador ou formatar a máquina
// apaga tudo. Este arquivo é a única forma de guardar o prontuário fora do navegador. Como são dados de saúde de
// terceiros, ele SEMPRE vai criptografado por senha (PBKDF2-SHA256 + AES-GCM, gerado aqui, nada passa por servidor).
// Não confundir com o arquivo do Crescer Bem, que é o que a família entrega (ver import/).

import type { CuidarBemDB } from '../data/db';
import { decryptText, encryptText, type EncryptedPayload } from './crypto';

export const OWN_BACKUP_FORMAT = 'cuidar-bem-backup';
export const OWN_BACKUP_VERSION = 1;
export const MIN_PASSWORD_LENGTH = 8;

export class InvalidOwnBackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidOwnBackupError';
  }
}

interface Envelope extends EncryptedPayload {
  format: typeof OWN_BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  encrypted: true;
}

export const ownBackupFileName = (day: string): string => `cuidar-bem-copia-${day}.json`;

/** Gera o texto do arquivo. A senha é obrigatória. */
export async function createOwnBackup(d: CuidarBemDB, password: string, exportedAt: string = new Date().toISOString(), iterations?: number): Promise<string> {
  if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
  const data: Record<string, unknown[]> = {};
  for (const table of d.allTables) data[table.name] = await table.toArray();
  const payload = await encryptText(JSON.stringify(data), password, iterations);
  const envelope: Envelope = { format: OWN_BACKUP_FORMAT, version: OWN_BACKUP_VERSION, exportedAt, encrypted: true, ...payload };
  return JSON.stringify(envelope);
}

export interface RestoreSummary {
  tables: number;
  rows: number;
  exportedAt: string;
}

function parseEnvelope(text: string): Envelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new InvalidOwnBackupError('Este arquivo não parece ser uma cópia do Cuidar Bem.');
  }
  const env = parsed as Partial<Envelope> | null;
  if (!env || typeof env !== 'object' || env.format !== OWN_BACKUP_FORMAT || env.encrypted !== true) {
    throw new InvalidOwnBackupError('Este arquivo não parece ser uma cópia do Cuidar Bem.');
  }
  if (typeof env.version !== 'number' || env.version > OWN_BACKUP_VERSION) {
    throw new InvalidOwnBackupError('Esta cópia foi feita por uma versão mais nova do Cuidar Bem. Atualize o app e tente de novo.');
  }
  return env as Envelope;
}

/**
 * Substitui TODOS os dados deste navegador pelos da cópia. Tudo numa única transação: se algo falhar no meio, os dados
 * atuais continuam intactos. Antes de gravar, confere que o conteúdo tem a forma esperada.
 */
export async function restoreOwnBackup(d: CuidarBemDB, text: string, password: string): Promise<RestoreSummary> {
  const env = parseEnvelope(text);
  const plain = await decryptText(env, password);
  let data: unknown;
  try {
    data = JSON.parse(plain);
  } catch {
    throw new InvalidOwnBackupError('A cópia está danificada.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new InvalidOwnBackupError('A cópia está vazia ou danificada.');
  const raw = data as Record<string, unknown>;

  const known = new Set(d.allTables.map((t) => t.name));
  for (const [name, rows] of Object.entries(raw)) {
    if (!known.has(name)) throw new InvalidOwnBackupError(`A cópia tem uma tabela desconhecida ("${name}"). Ela veio de uma versão diferente do Cuidar Bem.`);
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r !== 'object' || Array.isArray(r))) throw new InvalidOwnBackupError(`A tabela "${name}" da cópia está danificada.`);
  }

  let total = 0;
  await d.transaction('rw', d.allTables, async () => {
    for (const table of d.allTables) {
      await table.clear();
      const rows = (raw[table.name] as unknown[] | undefined) ?? [];
      if (rows.length > 0) await table.bulkAdd(rows);
      total += rows.length;
    }
  });
  return { tables: Object.keys(raw).length, rows: total, exportedAt: env.exportedAt };
}
