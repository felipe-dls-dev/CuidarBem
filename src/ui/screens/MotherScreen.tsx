// Prontuário da mãe (gestante ou puérpera).

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../data/db';
import { deleteMother, loadMotherFile, type MotherFile } from '../../data/repo';
import { motherAlerts } from '../../domain/alerts';
import { daysBetween, today } from '../../domain/dates';
import { Formats } from '../../domain/formats';
import { Gestation, datingMethodLabel } from '../../domain/gestation';
import { examPeriodLabel, glucoseMomentLabel, measurementLabel, moodLabel, energyLabel } from '../../domain/labels';
import { FETAL_HEART_RATE_REFERENCE, MEASURE_CAPTION, measureNote, prenatalSeries } from '../../domain/prenatal';
import { PREGNANCY_VACCINES_SOURCE, pregnancyVaccineChecklist, vaccineTitle } from '../../domain/vaccineRules';
import type { Exam, GrowthMeasurement, PrenatalMeasurementType, Vaccine } from '../../domain/types';
import { AlertList, Badge, ConfirmModal, Empty, KV, Notice, OriginBadge, Stat, Tabs } from '../components';
import { LineChart } from '../charts';
import { ExamForm, MeasureForm, VaccineForm, measureText } from '../forms/RecordForms';
import { BabyForm, MotherForm, PregnancyForm } from '../forms/PersonForms';
import { href, navigate } from '../router';
import { AllergiesCard, EncountersPanel, Multiline, ProActions } from './common';
import { MotherReport } from './Reports';

export function MotherScreen({ id, tab, report }: { id: number; tab: string | null; report: boolean }) {
  const file = useLiveQuery(() => loadMotherFile(id), [id]);
  const importLogs = useLiveQuery(() => db.importLogs.filter((log) => log.motherId === id).toArray(), [id]);
  const [dialog, setDialog] = useState<'edit' | 'delete' | 'baby' | 'pregnancy' | null>(null);

  if (file === undefined) return <p className="muted">Carregando…</p>;
  if (file === null) return <Empty>Mãe não encontrada. <a href={href.home}>Voltar aos pacientes</a></Empty>;
  if (report) return <MotherReport file={file} />;

  const day = today();
  const tabs = [
    { key: 'resumo', label: 'Resumo' },
    { key: 'prenatal', label: 'Pré-natal' },
    { key: 'glicemia', label: 'Glicemia e exames' },
    { key: 'vacinas', label: 'Vacinas' },
    { key: 'atendimentos', label: 'Atendimentos' },
    ...(file.moods.length > 0 ? [{ key: 'humor', label: 'Humor' }] : []),
  ];
  const current = tabs.some((t) => t.key === tab) ? tab! : 'resumo';
  const p = file.pregnancy;

  return (
    <div className="stack">
      <div className="page-head">
        <div className="crumbs"><a href={href.home}>Pacientes</a></div>
        <div className="row-between">
          <div>
            <h1>{file.mother.name}</h1>
            <p className="muted">
              {p?.status === 'ACTIVE' ? `Gestante · ${Gestation.describe(p.dueDate, day)} · DPP ${Formats.date(p.dueDate)}` : p ? 'Gestação encerrada' : 'Sem gestação cadastrada'}
              {file.mother.birthDate && ` · ${ageYears(file.mother.birthDate, day)} anos`}
            </p>
          </div>
          <div className="row no-print">
            <button type="button" onClick={() => setDialog('edit')}>Editar cadastro</button>
            <a className="btn" href={href.motherReport(id)}>Relatório para imprimir</a>
            <button type="button" className="danger" onClick={() => setDialog('delete')}>Excluir</button>
          </div>
        </div>
      </div>

      <Tabs tabs={tabs} current={current} hrefFor={(k) => href.mother(id, k === 'resumo' ? undefined : k)} />

      {current === 'resumo' && <Summary file={file} day={day} importCount={importLogs?.length ?? 0} lastImport={importLogs ? ([...importLogs].sort((a, b) => (a.at < b.at ? 1 : -1))[0]?.at ?? null) : null} onNewBaby={() => setDialog('baby')} onPregnancy={() => setDialog('pregnancy')} />}
      {current === 'prenatal' && <PrenatalTab file={file} />}
      {current === 'glicemia' && <GlucoseTab file={file} />}
      {current === 'vacinas' && <VaccinesTab file={file} day={day} />}
      {current === 'atendimentos' && <EncountersPanel ownerType="MOTHER" ownerId={id} encounters={file.encounters} defaultKind={p?.status === 'ACTIVE' ? 'PRENATAL' : 'POSTPARTUM'} />}
      {current === 'humor' && <MoodTab file={file} />}

      {dialog === 'edit' && <MotherForm mother={file.mother} onClose={() => setDialog(null)} />}
      {dialog === 'baby' && <BabyForm motherId={id} onClose={() => setDialog(null)} onSaved={(babyId) => navigate(href.baby(babyId))} />}
      {dialog === 'pregnancy' && <PregnancyForm motherId={id} pregnancy={p ?? undefined} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && <DeleteMother file={file} onClose={() => setDialog(null)} />}
    </div>
  );
}

const ageYears = (birth: string, day: string) => Math.floor(daysBetween(birth, day) / 365.25);

function DeleteMother({ file, onClose }: { file: MotherFile; onClose: () => void }) {
  const [withBabies, setWithBabies] = useState(false);
  return (
    <ConfirmModal
      title="Excluir mãe"
      confirmLabel="Excluir definitivamente"
      onClose={onClose}
      onConfirm={async () => {
        await deleteMother(file.mother.id!, withBabies);
        navigate(href.home);
      }}
    >
      <p>Excluir <strong>{file.mother.name}</strong>, as gestações e todos os registros dela? Isso não pode ser desfeito. Faça uma cópia de segurança antes, se precisar.</p>
      {file.babies.length > 0 && (
        <div className="check" style={{ marginTop: '0.6rem' }}>
          <input id="del-babies" type="checkbox" checked={withBabies} onChange={(e) => setWithBabies(e.target.checked)} />
          <label htmlFor="del-babies">Excluir também {file.babies.length === 1 ? 'o bebê' : `os ${file.babies.length} bebês`} ({file.babies.map((b) => b.name).join(', ')})</label>
        </div>
      )}
      {file.babies.length > 0 && !withBabies && <p className="small muted">Sem marcar, os bebês continuam cadastrados, sem mãe.</p>}
    </ConfirmModal>
  );
}

// ---------------------------------------------------------------------------
// Resumo
// ---------------------------------------------------------------------------

function Summary({ file, day, importCount, lastImport, onNewBaby, onPregnancy }: { file: MotherFile; day: string; importCount: number; lastImport: string | null; onNewBaby: () => void; onPregnancy: () => void }) {
  const { mother, pregnancy: p } = file;
  const alerts = useMemo(() => motherAlerts(file, day), [file, day]);
  const age = p ? Gestation.ageDays(p.dueDate, day) : null;

  return (
    <div className="stack">
      <section className="card">
        <h2>Sinais de atenção</h2>
        <AlertList alerts={alerts} empty="Nenhum sinal de atenção com os dados registrados." />
        <p className="small muted" style={{ marginTop: '0.6rem' }}>Os sinais destacam o que merece uma olhada com base nos limiares publicados (Caderneta da Gestante, Ministério da Saúde). Não diagnosticam nem substituem a avaliação clínica.</p>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="row-between">
            <h3>Gestação</h3>
            <button type="button" className="no-print" onClick={onPregnancy}>{p ? 'Editar' : 'Cadastrar gestação'}</button>
          </div>
          {p ? (
            <>
              <KV
                items={[
                  ['Situação', p.status === 'ACTIVE' ? 'Em andamento' : p.status === 'BORN' ? 'Terminou em nascimento' : 'Terminou sem nascimento'],
                  ['Hoje', p.status === 'ACTIVE' && age !== null ? `${Gestation.describe(p.dueDate, day)} · ${Gestation.trimester(age)}º trimestre` : null],
                  ['Data provável do parto', Formats.date(p.dueDate)],
                  ['Datação', datingMethodLabel[p.method]],
                  ['Última menstruação', p.lmp && Formats.date(p.lmp)],
                  ['Ultrassom', p.ultrasoundDate && `${Formats.date(p.ultrasoundDate)} · ${p.ultrasoundWeeks ?? '?'} sem ${p.ultrasoundDays ?? 0} d`],
                  ['Número de bebês', p.babiesCount > 1 ? p.babiesCount : null],
                  ['Peso antes da gestação', p.preWeightKg != null && `${Formats.decimal(p.preWeightKg, 1)} kg`],
                  ['Risco', p.risk && (p.risk === 'HIGH' ? <Badge kind="attention">Alto risco</Badge> : <Badge kind="ok">Risco habitual</Badge>)],
                  ['Motivo do risco', p.riskNote],
                  ['Observações', p.notes && <Multiline text={p.notes} />],
                ]}
              />
              {file.pregnancies.length > 1 && <p className="small muted" style={{ marginTop: '0.6rem' }}>{file.pregnancies.length} gestações cadastradas; esta é a mais recente em andamento (ou a última).</p>}
            </>
          ) : (
            <p className="muted">Nenhuma gestação cadastrada. Cadastre para ver idade gestacional, gráficos do pré-natal e vacinas da gestante.</p>
          )}
        </section>

        <section className="card">
          <h3>Identificação</h3>
          <KV
            items={[
              ['Telefone', mother.phone],
              ['Prontuário / cartão SUS', mother.recordNumber],
              ['Tipo sanguíneo', mother.bloodType],
              ['Altura', mother.heightCm != null && `${Formats.decimal(mother.heightCm, 0)} cm`],
              ['Histórico obstétrico', mother.gravida != null || mother.para != null ? `G${mother.gravida ?? '?'} P${mother.para ?? '?'}${mother.cesareans ? ` (${mother.cesareans} cesárea${mother.cesareans > 1 ? 's' : ''})` : ''}${mother.abortions ? ` A${mother.abortions}` : ''}` : null],
              ['Condições de saúde', mother.comorbidities && <Multiline text={mother.comorbidities} />],
              ['Medicamentos em uso', mother.medicationsInUse && <Multiline text={mother.medicationsInUse} />],
              ['Observações', mother.notes && <Multiline text={mother.notes} />],
            ]}
          />
        </section>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="row-between">
            <h3>Bebês</h3>
            <button type="button" className="no-print" onClick={onNewBaby}>Novo bebê</button>
          </div>
          {file.babies.length === 0 ? (
            <p className="muted">Nenhum bebê cadastrado.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
              {file.babies.map((b) => (
                <li key={b.id}><a href={href.baby(b.id!)}>{b.name}</a> <span className="muted">· nasceu em {Formats.date(b.birthDate)}</span></li>
              ))}
            </ul>
          )}
        </section>
        <AllergiesCard ownerType="MOTHER" ownerId={mother.id!} allergies={file.allergies} />
      </div>

      <div className="grid-2">
        <section className="card">
          <h3>Autorização e importações</h3>
          <KV
            items={[
              ['Autorizou o uso dos dados em', mother.consentDate ? Formats.date(mother.consentDate) : <Badge kind="attention">Não registrada</Badge>],
              ['O que foi combinado', mother.consentNote],
              ['Importações do Crescer Bem', importCount > 0 ? `${importCount} (última em ${lastImport ? Formats.instant(lastImport) : ''})` : 'Nenhuma'],
            ]}
          />
          <p className="small"><a href={href.import}>Importar um arquivo do Crescer Bem</a></p>
        </section>
        <section className="card">
          <h3>Escrito pela família (Crescer Bem)</h3>
          {mother.familyNotes ? <Multiline text={mother.familyNotes} /> : <p className="muted">Nada importado.</p>}
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pré-natal
// ---------------------------------------------------------------------------

const CHART_TYPES: PrenatalMeasurementType[] = ['BLOOD_PRESSURE', 'FETAL_HEART_RATE', 'UTERINE_HEIGHT'];

function PrenatalTab({ file }: { file: MotherFile }) {
  const p = file.pregnancy;
  const [dialog, setDialog] = useState<{ kind: 'new' } | { kind: 'edit'; item: GrowthMeasurement } | { kind: 'delete'; item: GrowthMeasurement } | null>(null);
  const due = p?.dueDate ?? null;
  const sorted = [...file.growth].sort((a, b) => (a.date < b.date ? 1 : -1));
  const xMax = 42;

  const weightPoints = useMemo(
    () =>
      file.growth
        .filter((m) => m.type === 'WEIGHT')
        .map((m) => ({ x: due ? Gestation.ageDays(due, m.date) / 7 : 0, y: m.value }))
        .filter((pt) => due && pt.x >= 0 && pt.x <= 45)
        .sort((a, b) => a.x - b.x),
    [file.growth, due],
  );

  return (
    <div className="stack">
      <div className="row-between">
        <p className="muted">{p ? `Gráficos por semana de gestação (DPP ${Formats.date(p.dueDate)}).` : 'Cadastre a gestação para ver os gráficos por semana de gestação.'}</p>
        <button type="button" className="primary no-print" onClick={() => setDialog({ kind: 'new' })}>Nova medida</button>
      </div>

      {p && (
        <div className="grid-wide">
          {CHART_TYPES.map((type) => {
            const points = prenatalSeries(file.growth, type, due);
            if (points.length === 0) return null;
            const last = points[points.length - 1];
            const lastMeasure = file.growth.filter((m) => m.type === type).sort((a, b) => (a.date < b.date ? -1 : 1)).pop()!;
            const note = measureNote(type, lastMeasure);
            return (
              <section key={type} className="card stack-sm">
                <h3>{measurementLabel[type]}</h3>
                <LineChart
                  description={`${measurementLabel[type]} por semana de gestação: ${points.length} medidas; a última, em ${Formats.date(last.date)}, é ${Formats.measurement(type, last.y, last.y2)}.`}
                  series={[
                    { name: type === 'BLOOD_PRESSURE' ? 'Máxima' : measurementLabel[type], points: points.map((pt) => ({ x: pt.x, y: pt.y })) },
                    ...(type === 'BLOOD_PRESSURE' ? [{ name: 'Mínima', style: 'second' as const, points: points.filter((pt) => pt.y2 != null).map((pt) => ({ x: pt.x, y: pt.y2! })) }] : []),
                  ]}
                  xMax={xMax}
                  xLabel="Semanas de gestação"
                  yLabel={`${measurementLabel[type]} (${type === 'BLOOD_PRESSURE' ? 'mmHg' : type === 'FETAL_HEART_RATE' ? 'bpm' : 'cm'})`}
                  marks={type === 'BLOOD_PRESSURE' ? [{ y: 140, label: '140' }, { y: 90, label: '90' }] : undefined}
                  band={type === 'FETAL_HEART_RATE' ? { min: FETAL_HEART_RATE_REFERENCE.min, max: FETAL_HEART_RATE_REFERENCE.max } : undefined}
                  yWhole={type !== 'UTERINE_HEIGHT'}
                />
                <p className="small muted">{MEASURE_CAPTION[type]}</p>
                {note && <p className="small"><strong>Última medida:</strong> {note}</p>}
              </section>
            );
          })}
          {weightPoints.length > 0 && (
            <section className="card stack-sm">
              <h3>Peso</h3>
              <LineChart
                description={`Peso da gestante por semana de gestação: ${weightPoints.length} medidas.`}
                series={[{ name: 'Peso', points: weightPoints }]}
                xMax={xMax}
                xLabel="Semanas de gestação"
                yLabel="Peso (kg)"
                yDecimals={0}
              />
              <p className="small muted">O app mostra só os valores registrados. A avaliação do ganho de peso (pelo IMC pré-gestacional) é feita pela equipe.</p>
            </section>
          )}
        </div>
      )}

      <section className="card">
        <h3>Medidas registradas ({sorted.length})</h3>
        {sorted.length === 0 ? (
          <Empty>Nenhuma medida registrada.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Data</th><th>Semana</th><th>Medida</th><th className="num">Valor</th><th>Origem</th><th className="no-print" /></tr>
              </thead>
              <tbody>
                {sorted.map((m) => {
                  const ageDays = p ? Gestation.ageDays(p.dueDate, m.date) : null;
                  return (
                    <tr key={m.id}>
                      <td className="nowrap">{Formats.date(m.date)}</td>
                      <td>{ageDays !== null && ageDays >= 0 && ageDays <= 301 ? `${Math.floor(ageDays / 7)}+${ageDays % 7}` : '—'}</td>
                      <td>{measurementLabel[m.type]}</td>
                      <td className="num">{measureText(m)}</td>
                      <td><OriginBadge origin={m.origin} /></td>
                      <td className="no-print">{m.origin === 'PROFESSIONAL' && <ProActions onEdit={() => setDialog({ kind: 'edit', item: m })} onDelete={() => setDialog({ kind: 'delete', item: m })} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {dialog?.kind === 'new' && <MeasureForm ownerType="MOTHER" ownerId={file.mother.id!} defaultType="BLOOD_PRESSURE" onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <MeasureForm ownerType="MOTHER" ownerId={file.mother.id!} measurement={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmModal title="Excluir medida" confirmLabel="Excluir" onClose={() => setDialog(null)} onConfirm={async () => { await db.growth.delete(dialog.item.id!); setDialog(null); }}>
          <p>Excluir a medida de {Formats.date(dialog.item.date)} ({measureText(dialog.item)})?</p>
        </ConfirmModal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Glicemia e exames
// ---------------------------------------------------------------------------

function GlucoseTab({ file }: { file: MotherFile }) {
  const { mother } = file;
  const [dialog, setDialog] = useState<{ kind: 'new' } | { kind: 'edit'; item: Exam } | { kind: 'delete'; item: Exam } | null>(null);
  const targets = new Map((mother.glucoseTargets ?? []).map((t) => [t.moment, t.maxMgdl]));
  const readings = [...file.glucose].sort((a, b) => (a.dateTime < b.dateTime ? 1 : -1));
  const above = readings.filter((g) => targets.has(g.moment) && g.mgdl > targets.get(g.moment)!).length;
  const exams = [...file.exams].sort((a, b) => ((a.doneDate ?? a.requestedDate ?? '') < (b.doneDate ?? b.requestedDate ?? '') ? 1 : -1));

  return (
    <div className="stack">
      <section className="card">
        <h3>Glicemia ({readings.length})</h3>
        {targets.size > 0 ? (
          <p className="small muted">Metas (máximo): {[...targets].map(([m, v]) => `${glucoseMomentLabel[m]} ${v} mg/dL`).join(' · ')}. {above > 0 ? `${above} de ${readings.length} medidas acima da meta.` : ''}</p>
        ) : (
          <Notice>Nenhuma meta de glicemia cadastrada. Cadastre em “Editar cadastro” para destacar valores acima da meta.</Notice>
        )}
        {readings.length === 0 ? (
          <Empty>Nenhuma glicemia registrada.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Quando</th><th>Momento</th><th className="num">Valor</th><th>Meta</th><th>Origem</th></tr></thead>
              <tbody>
                {readings.slice(0, 80).map((g) => {
                  const max = targets.get(g.moment);
                  return (
                    <tr key={g.id}>
                      <td className="nowrap">{Formats.dateTime(g.dateTime)}</td>
                      <td>{glucoseMomentLabel[g.moment]}</td>
                      <td className="num">{g.mgdl} mg/dL</td>
                      <td>{max === undefined ? '—' : g.mgdl > max ? <Badge kind="attention">Acima de {max}</Badge> : <Badge kind="ok">Dentro de {max}</Badge>}</td>
                      <td><OriginBadge origin={g.origin} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {readings.length > 80 && <p className="small muted">Mostrando as 80 mais recentes.</p>}
      </section>

      <section className="card">
        <div className="row-between">
          <h3>Exames ({exams.length})</h3>
          <button type="button" className="no-print" onClick={() => setDialog({ kind: 'new' })}>Novo exame</button>
        </div>
        {exams.length === 0 ? (
          <Empty>Nenhum exame registrado.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Exame</th><th>Período</th><th>Pedido</th><th>Realizado</th><th>Resultado</th><th>Origem</th><th className="no-print" /></tr></thead>
              <tbody>
                {exams.map((e) => (
                  <tr key={e.id}>
                    <td>{e.name}</td>
                    <td>{examPeriodLabel[e.period]}</td>
                    <td className="nowrap">{e.requestedDate ? Formats.date(e.requestedDate) : '—'}</td>
                    <td className="nowrap">{e.doneDate ? Formats.date(e.doneDate) : '—'}</td>
                    <td>{e.result ? <Multiline text={e.result} /> : <span className="muted">sem resultado</span>}</td>
                    <td><OriginBadge origin={e.origin} /></td>
                    <td className="no-print">{e.origin === 'PROFESSIONAL' && <ProActions onEdit={() => setDialog({ kind: 'edit', item: e })} onDelete={() => setDialog({ kind: 'delete', item: e })} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {dialog?.kind === 'new' && <ExamForm ownerId={mother.id!} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <ExamForm ownerId={mother.id!} exam={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmModal title="Excluir exame" confirmLabel="Excluir" onClose={() => setDialog(null)} onConfirm={async () => { await db.exams.delete(dialog.item.id!); setDialog(null); }}>
          <p>Excluir o exame “{dialog.item.name}”?</p>
        </ConfirmModal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Vacinas da gestante
// ---------------------------------------------------------------------------

const PV_LABEL = { APPLIED: 'Aplicada', NOT_APPLICABLE: 'Não se aplica', PLANNED: 'Ainda não é a hora', DUE: 'Indicada (sem registro)' } as const;
const PV_KIND = { APPLIED: 'ok', NOT_APPLICABLE: 'neutral', PLANNED: 'info', DUE: 'attention' } as const;

function VaccinesTab({ file, day }: { file: MotherFile; day: string }) {
  const p = file.pregnancy;
  const [dialog, setDialog] = useState<{ kind: 'new'; preset?: { name: string; dose: string } } | { kind: 'edit'; item: Vaccine } | { kind: 'delete'; item: Vaccine } | null>(null);
  const lines = useMemo(() => (p ? pregnancyVaccineChecklist(file.vaccines, p.dueDate, day) : []), [file.vaccines, p, day]);
  const known = new Set(lines.flatMap((l) => (l.record ? [l.record.id] : [])));
  const others = file.vaccines.filter((v) => !known.has(v.id));
  const actions = (v: Vaccine | null) => (v && v.origin === 'PROFESSIONAL' ? <ProActions onEdit={() => setDialog({ kind: 'edit', item: v })} onDelete={() => setDialog({ kind: 'delete', item: v })} /> : null);

  return (
    <div className="stack">
      <div className="row-between">
        <Notice>Fonte: {PREGNANCY_VACCINES_SOURCE}. Confira com a caderneta de vacinação da paciente.</Notice>
        <button type="button" className="primary no-print" onClick={() => setDialog({ kind: 'new' })}>Registrar outra vacina</button>
      </div>
      {!p && <Notice>Cadastre a gestação para ver quando cada vacina é indicada.</Notice>}
      {p && (
        <section className="card">
          <h3>Vacinas indicadas na gestação</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Vacina</th><th>Indicada a partir de</th><th>Situação</th><th>Registro</th><th className="no-print" /></tr></thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.vaccine.name}>
                    <td>{l.vaccine.name}<div className="small muted">{l.vaccine.note}</div></td>
                    <td className="nowrap">{l.fromDate ? `${l.vaccine.fromWeek}ª semana (${Formats.date(l.fromDate)})` : 'Qualquer fase'}</td>
                    <td><Badge kind={PV_KIND[l.status]}>{PV_LABEL[l.status]}</Badge></td>
                    <td>{l.record ? <span className="row">{l.record.appliedDate ? Formats.date(l.record.appliedDate) : '—'} <OriginBadge origin={l.record.origin} /></span> : '—'}</td>
                    <td className="no-print">
                      <span className="row" style={{ gap: '0.25rem' }}>
                        {l.status !== 'APPLIED' && l.status !== 'NOT_APPLICABLE' && <button type="button" className="link" onClick={() => setDialog({ kind: 'new', preset: { name: l.vaccine.name, dose: l.vaccine.dose } })}>Registrar</button>}
                        {actions(l.record)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {others.length > 0 && (
        <section className="card">
          <h3>Outras vacinas registradas</h3>
          <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
            {others.map((v) => (
              <li key={v.id}>{vaccineTitle(v)} — {v.appliedDate ? Formats.date(v.appliedDate) : 'sem data'} <OriginBadge origin={v.origin} /> {actions(v)}</li>
            ))}
          </ul>
        </section>
      )}
      {dialog?.kind === 'new' && <VaccineForm ownerType="MOTHER" ownerId={file.mother.id!} preset={dialog.preset} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <VaccineForm ownerType="MOTHER" ownerId={file.mother.id!} vaccine={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmModal title="Excluir registro de vacina" confirmLabel="Excluir" onClose={() => setDialog(null)} onConfirm={async () => { await db.vaccines.delete(dialog.item.id!); setDialog(null); }}>
          <p>Excluir o registro de {vaccineTitle(dialog.item)}?</p>
        </ConfirmModal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Humor (só aparece se a mãe autorizou a importação)
// ---------------------------------------------------------------------------

function MoodTab({ file }: { file: MotherFile }) {
  const sorted = [...file.moods].sort((a, b) => (a.date < b.date ? 1 : -1));
  const help = sorted.filter((m) => m.needsHelp).length;
  return (
    <div className="stack">
      <Notice>Diário pessoal da mãe, importado porque ela autorizou. É apoio à conversa, não uma avaliação: o app não pontua nem diagnostica.</Notice>
      <div className="grid-3">
        <Stat label="Dias registrados" value={sorted.length} />
        <Stat label="Dias em que precisou de ajuda" value={help} />
      </div>
      <section className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Data</th><th>Humor</th><th>Energia</th><th>Ajuda</th><th>Anotação</th></tr></thead>
            <tbody>
              {sorted.slice(0, 120).map((m) => (
                <tr key={m.id}>
                  <td className="nowrap">{Formats.date(m.date)}</td>
                  <td>{moodLabel[m.mood] ?? m.mood}</td>
                  <td>{m.energy ? energyLabel[m.energy] : '—'}</td>
                  <td>{m.needsHelp ? <Badge kind="high">Precisou de ajuda</Badge> : '—'}</td>
                  <td>{m.notes ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
