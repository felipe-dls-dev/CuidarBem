// Cópia de segurança, restauração, apagar tudo e informações sobre privacidade e limites do app.

import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../data/db';
import { clearEverything } from '../../data/repo';
import { createOwnBackup, MIN_PASSWORD_LENGTH, ownBackupFileName, restoreOwnBackup } from '../../backup/ownBackup';
import { today } from '../../domain/dates';
import { Formats } from '../../domain/formats';
import { ConfirmModal, Notice, TextField } from '../components';

const LAST_BACKUP_KEY = 'cuidar-bem.ultima-copia';

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DataScreen() {
  const counts = useLiveQuery(async () => ({ mothers: await db.mothers.count(), babies: await db.babies.count(), imports: await db.importLogs.count() }), []);
  const [lastBackup, setLastBackup] = useState<string | null>(() => localStorage.getItem(LAST_BACKUP_KEY));

  // Cópia
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Restauração
  const [restoreText, setRestoreText] = useState<string | null>(null);
  const [restoreName, setRestoreName] = useState('');
  const [restorePw, setRestorePw] = useState('');
  const [restoreMsg, setRestoreMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  // Apagar
  const [confirmClear, setConfirmClear] = useState(false);
  const [typed, setTyped] = useState('');

  const makeBackup = async () => {
    setBackupMsg(null);
    if (pw.length < MIN_PASSWORD_LENGTH) return setBackupMsg({ ok: false, text: `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.` });
    if (pw !== pw2) return setBackupMsg({ ok: false, text: 'As senhas não são iguais.' });
    setBusy(true);
    try {
      const content = await createOwnBackup(db, pw);
      download(ownBackupFileName(today()), content);
      const now = new Date().toISOString();
      localStorage.setItem(LAST_BACKUP_KEY, now);
      setLastBackup(now);
      setPw('');
      setPw2('');
      setRestoreMsg(null);
      setBackupMsg({ ok: true, text: 'Cópia gerada e baixada. Guarde o arquivo e a senha em lugares separados: sem a senha, não há como abrir a cópia.' });
    } catch (e) {
      setBackupMsg({ ok: false, text: e instanceof Error ? e.message : 'Não foi possível gerar a cópia.' });
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (restoreText === null) return;
    setRestoreMsg(null);
    try {
      const summary = await restoreOwnBackup(db, restoreText, restorePw);
      setConfirmRestore(false);
      setRestoreText(null);
      setRestorePw('');
      setBackupMsg(null);
      setRestoreMsg({ ok: true, text: `Cópia restaurada: ${summary.rows} registros em ${summary.tables} tabelas (cópia de ${Formats.instant(summary.exportedAt)}).` });
    } catch (e) {
      setConfirmRestore(false);
      setRestoreMsg({ ok: false, text: e instanceof Error ? e.message : 'Não foi possível restaurar a cópia.' });
    }
  };

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Dados e cópia de segurança</h1>
        <p className="muted">
          {counts ? `${counts.mothers} ${counts.mothers === 1 ? 'mãe' : 'mães'} e ${counts.babies} ${counts.babies === 1 ? 'bebê' : 'bebês'} neste navegador.` : 'Carregando…'}{' '}
          {lastBackup ? `Última cópia: ${Formats.instant(lastBackup)}.` : 'Nenhuma cópia feita ainda.'}
        </p>
      </div>

      <Notice>Os dados ficam apenas neste navegador, neste computador. Se o histórico do navegador for limpo ou o computador trocado, eles se perdem. Faça cópias com frequência e guarde em lugar seguro.</Notice>

      <div className="grid-2">
        <form className="card stack" onSubmit={(e) => { e.preventDefault(); void makeBackup(); }}>
          <h2>Fazer cópia de segurança</h2>
          <p className="small muted">A cópia é sempre criptografada (AES-256-GCM, chave derivada da senha com PBKDF2). Contém todos os dados, inclusive de saúde.</p>
          <TextField label="Senha da cópia" type="password" value={pw} onChange={setPw} hint={`Mínimo de ${MIN_PASSWORD_LENGTH} caracteres. Não há como recuperar se for esquecida.`} />
          <TextField label="Repita a senha" type="password" value={pw2} onChange={setPw2} />
          {backupMsg && <div className={backupMsg.ok ? 'notice' : 'error'} role={backupMsg.ok ? 'status' : 'alert'}>{backupMsg.text}</div>}
          <div><button type="submit" className="primary" disabled={busy}>{busy ? 'Gerando…' : 'Gerar e baixar cópia'}</button></div>
        </form>

        <form className="card stack" onSubmit={(e) => { e.preventDefault(); if (restoreText !== null && restorePw !== '') setConfirmRestore(true); }}>
          <h2>Restaurar uma cópia</h2>
          <p className="small muted"><strong>Substitui todos os dados atuais</strong> pelos da cópia. Use em um computador novo ou depois de apagar tudo.</p>
          <div className="field">
            <label htmlFor="restore-file">Arquivo da cópia (cuidar-bem-copia-…json)</label>
            <input
              id="restore-file"
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                setRestoreMsg(null);
                if (!f) return setRestoreText(null);
                setRestoreName(f.name);
                setRestoreText(await f.text());
              }}
            />
          </div>
          <TextField label="Senha da cópia" type="password" value={restorePw} onChange={setRestorePw} />
          {restoreMsg && <div className={restoreMsg.ok ? 'notice' : 'error'} role={restoreMsg.ok ? 'status' : 'alert'}>{restoreMsg.text}</div>}
          <div><button type="submit" disabled={restoreText === null || restorePw === ''}>Restaurar…</button></div>
        </form>
      </div>

      <section className="card stack">
        <h2>Apagar tudo</h2>
        <p className="small muted">Remove todos os pacientes e registros deste navegador. Use antes de entregar ou trocar o computador (depois de fazer uma cópia, se precisar dos dados).</p>
        <div><button type="button" className="danger" onClick={() => { setTyped(''); setConfirmClear(true); }}>Apagar todos os dados…</button></div>
      </section>

      <section className="card stack-sm">
        <h2>Sobre privacidade e limites</h2>
        <ul style={{ margin: 0, paddingLeft: '1.1rem' }} className="stack-sm">
          <li>Não há servidor, conta nem envio de dados: tudo é gravado no IndexedDB deste navegador. A página só funciona com a política de segurança que bloqueia conexões externas.</li>
          <li>Não há senha para abrir o app: quem usar este computador e este navegador vê os dados. Use usuário próprio do sistema, bloqueio de tela e, se possível, disco criptografado.</li>
          <li>O uso de dados de saúde de pacientes exige base legal e autorização (LGPD). O app registra a data da autorização de cada importação, mas não substitui o termo de consentimento do serviço.</li>
          <li>Os sinais de atenção são apoio à leitura: usam limiares publicados (OMS, Caderneta da Criança e da Gestante), não diagnosticam e não substituem o julgamento clínico.</li>
          <li>Curvas de crescimento: padrão da OMS de 0 a 24 meses, com interpolação linear entre meses. Para prematuros usa-se a idade corrigida; antes das 40 semanas corrigidas as medidas ficam fora da curva (Fenton e INTERGROWTH-21st ainda não estão no app).</li>
          <li>O calendário de vacinas é uma versão simplificada (0 a 15 meses). Confira sempre com o Calendário Nacional vigente e a caderneta.</li>
          <li>Fotos e dados íntimos da família (cartas, visitas, nomes, plano de parto, diário de momentos) nunca são importados.</li>
        </ul>
      </section>

      {confirmRestore && (
        <ConfirmModal title="Restaurar cópia" confirmLabel="Substituir tudo e restaurar" onClose={() => setConfirmRestore(false)} onConfirm={restore}>
          <p>Todos os dados atuais ({counts?.mothers ?? 0} mães, {counts?.babies ?? 0} bebês) serão <strong>substituídos</strong> pelo conteúdo de <strong>{restoreName}</strong>. Se a senha estiver errada ou o arquivo danificado, nada é alterado.</p>
        </ConfirmModal>
      )}
      {confirmClear && (
        <ConfirmModal
          title="Apagar todos os dados"
          confirmLabel="Apagar tudo"
          confirmDisabled={typed.trim().toUpperCase() !== 'APAGAR'}
          onClose={() => setConfirmClear(false)}
          onConfirm={async () => {
            await clearEverything(db);
            setConfirmClear(false);
          }}
        >
          <p>Isso apaga <strong>todas as mães, bebês e registros</strong> deste navegador e não pode ser desfeito.</p>
          <TextField label='Digite APAGAR para confirmar' value={typed} onChange={setTyped} autoFocus />
        </ConfirmModal>
      )}
    </div>
  );
}
