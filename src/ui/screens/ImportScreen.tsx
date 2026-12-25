// Assistente de importação do arquivo de cópia de segurança do Crescer Bem.

import { useState } from 'react';
import { db } from '../../data/db';
import { today } from '../../domain/dates';
import { Formats, plural } from '../../domain/formats';
import { applyImport, previewImport, type ImportPreview, type ImportResult } from '../../import/apply';
import { CATEGORIES, defaultCategories, type CategoryKey } from '../../import/categories';
import { needsPassword, readCrescerBemBackup, type ParsedBackup } from '../../import/crescerBem';
import { Badge, CheckField, Notice, TextField } from '../components';
import { href } from '../router';

type Step = 'file' | 'password' | 'review' | 'done';
const STEP_LABELS: { key: Step; label: string }[] = [
  { key: 'file', label: 'Arquivo' },
  { key: 'password', label: 'Senha' },
  { key: 'review', label: 'Revisar' },
  { key: 'done', label: 'Resultado' },
];
const MAX_BYTES = 40 * 1024 * 1024;

export function ImportScreen() {
  const [step, setStep] = useState<Step>('file');
  const [fileName, setFileName] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [parsed, setParsed] = useState<ParsedBackup | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [categories, setCategories] = useState<Set<CategoryKey>>(defaultCategories());
  const [consentDate, setConsentDate] = useState(today());
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setStep('file');
    setFileName(null);
    setText(null);
    setPassword('');
    setParsed(null);
    setPreview(null);
    setCategories(defaultCategories());
    setConsentDate(today());
    setConsent(false);
    setResult(null);
    setError(null);
    setBusy(false);
  };

  const open = async (content: string, pw: string | null) => {
    setBusy(true);
    setError(null);
    try {
      const backup = await readCrescerBemBackup(content, pw);
      setParsed(backup);
      setPreview(await previewImport(backup, db));
      setStep('review');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir o arquivo.');
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > MAX_BYTES) {
      setError('O arquivo é grande demais para ser uma cópia do Crescer Bem.');
      return;
    }
    try {
      const content = await file.text();
      setFileName(file.name);
      setText(content);
      setPassword('');
      if (needsPassword(content)) setStep('password');
      else await open(content, null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.');
    }
  };

  const toggle = (key: CategoryKey, on: boolean) =>
    setCategories((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const confirm = async () => {
    if (!parsed) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await applyImport(parsed, { categories, consentDate, fileName }, db));
      setStep('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível importar.');
    } finally {
      setBusy(false);
    }
  };

  const consentOk = consent && /^\d{4}-\d{2}-\d{2}$/.test(consentDate) && consentDate <= today();
  const moodCount = preview?.counts.mood ?? 0;

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Importar do Crescer Bem</h1>
        <p className="muted">Use o arquivo de cópia de segurança (.json) que a mãe gerou no Crescer Bem para web, em “Cópia de segurança”.</p>
      </div>

      <ol className="steps" aria-label="Etapas">
        {STEP_LABELS.map((s) => (
          <li key={s.key} className={s.key === step ? 'on' : undefined} aria-current={s.key === step ? 'step' : undefined}>{s.label}</li>
        ))}
      </ol>

      {error && <div className="error" role="alert">{error}</div>}

      {step === 'file' && (
        <section className="card stack">
          <div className="field">
            <label htmlFor="backup-file">Arquivo da família</label>
            <input id="backup-file" type="file" accept=".json,application/json" onChange={(e) => void onFile(e.target.files?.[0])} />
            <span className="hint">O arquivo é lido neste computador. Nada é enviado pela internet.</span>
          </div>
          <Notice>
            Só entram dados com uso clínico (medidas, vacinas, sintomas, alimentação, sono e fraldas, medicamentos, alergias, marcos, perguntas, gestação, glicemia e exames). Cartas ao bebê, visitas, nomes sugeridos, plano de parto, lista da maternidade, fotos e diário de momentos <strong>nunca são lidos</strong>. O humor da mãe só entra se você ligar a opção na revisão.
          </Notice>
          <Notice>Importar o mesmo arquivo de novo (ou um mais novo) não duplica nada: o que já existe é reconhecido e só o que falta é acrescentado. O que você preencheu no cadastro não é sobrescrito.</Notice>
        </section>
      )}

      {step === 'password' && text && (
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            void open(text, password);
          }}
        >
          <p>O arquivo <strong>{fileName}</strong> está protegido por senha. Peça a senha à paciente (é a que ela criou ao gerar a cópia).</p>
          <TextField label="Senha do arquivo" type="password" value={password} onChange={setPassword} autoFocus />
          <div className="row">
            <button type="button" onClick={reset}>Escolher outro arquivo</button>
            <button type="submit" className="primary" disabled={busy || password === ''}>{busy ? 'Abrindo…' : 'Abrir'}</button>
          </div>
        </form>
      )}

      {step === 'review' && preview && (
        <div className="stack">
          <section className="card stack-sm">
            <h2>O que o arquivo traz</h2>
            <p className="small muted">Arquivo {fileName} · gerado em {Formats.instant(preview.exportedAt)} · formato {preview.version}</p>
            {preview.warnings.map((w) => <Notice key={w}>{w}</Notice>)}
            {preview.skippedRows > 0 && <Notice>{plural(preview.skippedRows, 'linha foi descartada', 'linhas foram descartadas')} por estar inválida ou incompleta.</Notice>}
            <div className="grid-2">
              {preview.mother && (
                <div>
                  <h3>Mãe</h3>
                  <p>{preview.mother.name}</p>
                  <p>{preview.mother.match ? <Badge kind="info">Completa o cadastro de {preview.mother.match.name}</Badge> : <Badge kind="ok">Novo cadastro</Badge>}</p>
                  {preview.mother.note && <p className="small muted">{preview.mother.note}</p>}
                </div>
              )}
              <div>
                <h3>{preview.babies.length === 1 ? 'Bebê' : 'Bebês'}</h3>
                {preview.babies.length === 0 && <p className="muted">Nenhum bebê no arquivo.</p>}
                {preview.babies.map((b) => (
                  <p key={b.name}>{b.name} {b.match ? <Badge kind="info">Completa o cadastro de {b.match.name}</Badge> : <Badge kind="ok">Novo cadastro</Badge>}</p>
                ))}
              </div>
            </div>
          </section>

          <section className="card">
            <h2>O que importar</h2>
            <p className="small muted">Desmarque o que não for necessário para o atendimento: quanto menos dados, melhor.</p>
            {CATEGORIES.map((c) => {
              const n = preview.counts[c.key];
              return (
                <div key={c.key} className={`cat${c.sensitive ? ' sensitive' : ''}`}>
                  <input id={`cat-${c.key}`} type="checkbox" checked={categories.has(c.key)} disabled={n === 0} onChange={(e) => toggle(c.key, e.target.checked)} />
                  <div>
                    <label htmlFor={`cat-${c.key}`} style={{ fontWeight: 600 }}>{c.label}</label>
                    <div className="small muted">{c.hint}</div>
                  </div>
                  <Badge kind={n === 0 ? 'neutral' : c.sensitive ? 'attention' : 'info'}>{n === 0 ? 'vazio' : plural(n, 'registro', 'registros')}</Badge>
                </div>
              );
            })}
            {moodCountNote(moodCount, categories.has('mood'))}
          </section>

          <section className="card stack">
            <h2>Autorização da paciente</h2>
            <p>A importação usa dados de saúde da paciente. Registre o dia em que ela autorizou; fica gravado no cadastro e no histórico de importações.</p>
            <div className="form-grid">
              <TextField label="Data da autorização" type="date" value={consentDate} onChange={setConsentDate} max={today()} required />
            </div>
            <CheckField label="Confirmo que a paciente autorizou o uso destes dados no atendimento." checked={consent} onChange={setConsent} />
            <div className="row">
              <button type="button" onClick={reset}>Cancelar</button>
              <button type="button" className="primary" disabled={!consentOk || busy || categories.size === 0} onClick={() => void confirm()}>{busy ? 'Importando…' : 'Importar'}</button>
            </div>
            {categories.size === 0 && <p className="small muted">Marque ao menos uma categoria.</p>}
          </section>
        </div>
      )}

      {step === 'done' && result && (
        <section className="card stack">
          <h2>Importação concluída</h2>
          <div className="grid-3">
            <div className="stat"><div className="v">{result.created}</div><div className="l">registros novos</div></div>
            <div className="stat"><div className="v">{result.updated}</div><div className="l">atualizados</div></div>
            <div className="stat"><div className="v">{result.unchanged}</div><div className="l">já existiam (sem mudança)</div></div>
          </div>
          {result.skipped > 0 && <p className="muted">{plural(result.skipped, 'linha descartada', 'linhas descartadas')} por estar inválida.</p>}
          <div className="row">
            {result.motherId !== null && <a className="btn primary" href={href.mother(result.motherId)}>Abrir a mãe</a>}
            {result.babyIds.map((id) => <a key={id} className="btn" href={href.baby(id)}>Abrir bebê</a>)}
            <button type="button" onClick={reset}>Importar outro arquivo</button>
          </div>
          <p className="small muted">Complete o cadastro da mãe (nome completo, telefone, prontuário) e do bebê (dias de gestação e como a idade gestacional foi obtida, peso e comprimento ao nascer, Apgar, tipo de parto, triagens): o Crescer Bem não traz esses dados, só as semanas de gestação ao nascer, quando a família informou.</p>
        </section>
      )}
    </div>
  );
}

function moodCountNote(count: number, on: boolean) {
  if (count === 0) return null;
  return (
    <p className="small" style={{ marginTop: '0.5rem' }}>
      {on ? 'O humor da mãe será importado. Confirme que ela autorizou especificamente esta parte.' : 'O humor da mãe não será importado (é o padrão). Se ela autorizou, ligue a opção acima.'}
    </p>
  );
}
