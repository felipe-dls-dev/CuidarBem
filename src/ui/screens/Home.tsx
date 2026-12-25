// Lista de pacientes: famílias (mãe e bebês) com os sinais de atenção de cada uma.

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { loadDashboard, type FamilyRow } from '../../data/repo';
import { today } from '../../domain/dates';
import { Gestation } from '../../domain/gestation';
import { Formats } from '../../domain/formats';
import { ageSummary, isPreterm, shortGa } from '../../domain/neonatal';
import { normalizeName } from '../../import/apply';
import { AlertCounts, Badge, CheckField, Empty, PatientLink, TextField } from '../components';
import { BabyForm, MotherForm } from '../forms/PersonForms';
import { href, navigate } from '../router';

const count = (alerts: { level: string }[], level: string) => alerts.filter((a) => a.level === level).length;

function weight(row: FamilyRow): [number, number] {
  const all = [...row.alerts, ...row.babies.flatMap((b) => b.alerts)];
  return [count(all, 'HIGH'), count(all, 'ATTENTION')];
}

function motherStatus(row: FamilyRow, day: string): string {
  const p = row.pregnancy;
  if (!p) return 'Sem gestação cadastrada';
  if (p.status === 'ACTIVE') return `Gestante · ${Gestation.describe(p.dueDate, day)} · DPP ${Formats.date(p.dueDate)}`;
  return p.status === 'BORN' ? 'Gestação encerrada (parto)' : 'Gestação encerrada';
}

export function Home() {
  const day = today();
  const rows = useLiveQuery(() => loadDashboard(day), [day]);
  const [query, setQuery] = useState('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [dialog, setDialog] = useState<'mother' | 'baby' | null>(null);

  const shown = useMemo(() => {
    if (!rows) return [];
    const q = normalizeName(query);
    return rows
      .filter((r) => {
        if (onlyAlerts) {
          const [high, attention] = weight(r);
          if (high + attention === 0) return false;
        }
        if (!q) return true;
        return [r.mother?.name ?? '', ...r.babies.map((b) => b.baby.name), r.mother?.recordNumber ?? ''].some((n) => normalizeName(n).includes(q));
      })
      .sort((a, b) => {
        const [ah, aa] = weight(a);
        const [bh, ba] = weight(b);
        return bh - ah || ba - aa || (a.mother?.name ?? a.babies[0]?.baby.name ?? '').localeCompare(b.mother?.name ?? b.babies[0]?.baby.name ?? '', 'pt-BR');
      });
  }, [rows, query, onlyAlerts]);

  const motherCount = rows?.filter((r) => r.mother).length ?? 0;
  const babyCount = rows?.reduce((n, r) => n + r.babies.length, 0) ?? 0;
  const priorityFamilies = rows?.filter((r) => weight(r)[0] > 0).length ?? 0;

  return (
    <div className="stack">
      <div className="page-head row-between">
        <div>
          <h1>Pacientes</h1>
          <p className="muted">Mães e bebês cadastrados neste computador, com o que merece atenção primeiro.</p>
        </div>
        <div className="row">
          <button type="button" className="primary" onClick={() => setDialog('mother')}>Nova mãe</button>
          <button type="button" onClick={() => setDialog('baby')}>Novo bebê</button>
          <a className="btn" href={href.import}>Importar do Crescer Bem</a>
        </div>
      </div>

      {rows === undefined ? (
        <p className="muted">Carregando…</p>
      ) : rows.length === 0 ? (
        <div className="card">
          <Empty>
            <h2>Nenhum paciente cadastrado</h2>
            <p>Cadastre uma mãe ou um bebê, ou importe o arquivo de cópia de segurança que a mãe gerou no Crescer Bem.</p>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button type="button" className="primary" onClick={() => setDialog('mother')}>Cadastrar mãe</button>
              <a className="btn" href={href.import}>Importar do Crescer Bem</a>
            </div>
          </Empty>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <TextField label="Buscar" type="search" value={query} onChange={setQuery} placeholder="Nome da mãe, do bebê ou prontuário" />
            <CheckField label="Só com prioridade ou atenção" checked={onlyAlerts} onChange={setOnlyAlerts} />
            <span className="muted small" style={{ marginLeft: 'auto' }}>
              {motherCount} {motherCount === 1 ? 'mãe' : 'mães'} · {babyCount} {babyCount === 1 ? 'bebê' : 'bebês'}
              {priorityFamilies > 0 && <> · <strong>{priorityFamilies} {priorityFamilies === 1 ? 'família' : 'famílias'} com prioridade</strong></>}
            </span>
          </div>
          {shown.length === 0 && <Empty>Ninguém corresponde à busca.</Empty>}
          <div className="grid-2">
            {shown.map((row) => (
              <section key={row.mother?.id ?? `b${row.babies[0]?.baby.id}`} className="card family-card" aria-label={row.mother?.name ?? row.babies[0]?.baby.name}>
                {row.mother && (
                  <div className="person">
                    <div className="row-between">
                      <PatientLink kind="mother" id={row.mother.id!}><span className="name">{row.mother.name}</span></PatientLink>
                      <span className="row"><AlertCounts alerts={row.alerts} /></span>
                    </div>
                    <div className="small muted">{motherStatus(row, day)}</div>
                  </div>
                )}
                {row.babies.map(({ baby, alerts }) => {
                  const age = ageSummary(baby, day);
                  const ga = shortGa(baby);
                  return (
                    <div key={baby.id} className={`person${row.mother ? ' baby' : ''}`}>
                      <div className="row-between">
                        <PatientLink kind="baby" id={baby.id!}><span className="name">{baby.name}</span></PatientLink>
                        <span className="row"><AlertCounts alerts={alerts} /></span>
                      </div>
                      <div className="row small muted">
                        <span>{age.chronological}{age.corrected ? ` (corrigida: ${age.corrected})` : ''}</span>
                        {ga && <Badge kind={isPreterm(baby) ? 'attention' : 'neutral'}>IG {ga} sem</Badge>}
                      </div>
                    </div>
                  );
                })}
                {!row.mother && <p className="small muted">Sem mãe cadastrada.</p>}
              </section>
            ))}
          </div>
        </>
      )}

      {dialog === 'mother' && <MotherForm onClose={() => setDialog(null)} onSaved={(id) => navigate(href.mother(id))} />}
      {dialog === 'baby' && <BabyForm onClose={() => setDialog(null)} onSaved={(id) => navigate(href.baby(id))} />}
    </div>
  );
}
