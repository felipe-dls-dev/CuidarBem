// Prontuário do bebê.

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../data/db';
import { deleteBaby, loadBabyFile, type BabyFile } from '../../data/repo';
import { babyAlerts } from '../../domain/alerts';
import { dateOf, minusDays, minutesBetween, today } from '../../domain/dates';
import { Formats, plural } from '../../domain/formats';
import { curveAge, growthRows, percentileText, readZ, zText, type GrowthRow } from '../../domain/growth';
import {
  acceptanceLabel,
  breastSideLabel,
  deliveryTypeLabel,
  feedingTypeLabel,
  gaMethodLabel,
  intensityLabel,
  measurementLabel,
  medicationStatusLabel,
  screeningLabel,
  screeningStatusLabel,
  sexLabel,
  stoolColorLabel,
  stoolConsistencyLabel,
  symptomLabel,
  appointmentStatusLabel,
} from '../../domain/labels';
import { MILESTONES_PRETERM_NOTE, ALL_MILESTONES } from '../../content/milestones';
import {
  ageSummary,
  apgarNote,
  birthWeightClassLabel,
  classifyBirthWeight,
  classifyGa,
  correctedBirthDate,
  describeGa,
  gaClassLabel,
  isPreterm,
  ageText,
} from '../../domain/neonatal';
import { VACCINE_NOTE, vaccineChecklist, vaccineLineStatusLabel, vaccineTitle, type VaccineLineStatus } from '../../domain/vaccineRules';
import { MEASUREMENT_TYPES, SCREENING_KEYS, type BodyMeasurementType, type GrowthMeasurement, type LocalDateTime, type Vaccine } from '../../domain/types';
import { AlertList, Badge, ConfirmModal, Empty, KV, Notice, OriginBadge, Stat, Tabs } from '../components';
import { GrowthChart } from '../charts';
import { BabyForm } from '../forms/PersonForms';
import { MeasureForm, VaccineForm } from '../forms/RecordForms';
import { href, navigate } from '../router';
import { AllergiesCard, EncountersPanel, Multiline, ProActions } from './common';
import { BabyReport } from './Reports';

const TABS = [
  { key: 'resumo', label: 'Resumo' },
  { key: 'crescimento', label: 'Crescimento' },
  { key: 'vacinas', label: 'Vacinas' },
  { key: 'familia', label: 'Registros da família' },
  { key: 'desenvolvimento', label: 'Desenvolvimento' },
  { key: 'atendimentos', label: 'Atendimentos' },
];

export function BabyScreen({ id, tab, report }: { id: number; tab: string | null; report: boolean }) {
  const file = useLiveQuery(() => loadBabyFile(id), [id]);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (file === undefined) return <p className="muted">Carregando…</p>;
  if (file === null) return <Empty>Bebê não encontrado. <a href={href.home}>Voltar aos pacientes</a></Empty>;

  if (report) return <BabyReport file={file} />;

  const day = today();
  const current = TABS.some((t) => t.key === tab) ? tab! : 'resumo';
  const age = ageSummary(file.baby, day);

  return (
    <div className="stack">
      <div className="page-head">
        <div className="crumbs">
          <a href={href.home}>Pacientes</a>
          {file.mother && <> › <a href={href.mother(file.mother.id!)}>{file.mother.name}</a></>}
        </div>
        <div className="row-between">
          <div>
            <h1>{file.baby.name}</h1>
            <p className="muted">
              {age.chronological}
              {age.corrected && ` · idade corrigida: ${age.corrected}`}
              {file.baby.sex && ` · ${sexLabel[file.baby.sex]}`}
            </p>
          </div>
          <div className="row no-print">
            <button type="button" onClick={() => setEditing(true)}>Editar cadastro</button>
            <a className="btn" href={href.babyReport(id)}>Relatório para imprimir</a>
            <button type="button" className="danger" onClick={() => setDeleting(true)}>Excluir</button>
          </div>
        </div>
      </div>

      <Tabs tabs={TABS} current={current} hrefFor={(k) => href.baby(id, k === 'resumo' ? undefined : k)} />

      {current === 'resumo' && <Summary file={file} day={day} />}
      {current === 'crescimento' && <GrowthTab file={file} />}
      {current === 'vacinas' && <VaccinesTab file={file} day={day} />}
      {current === 'familia' && <FamilyTab file={file} day={day} />}
      {current === 'desenvolvimento' && <DevelopmentTab file={file} day={day} />}
      {current === 'atendimentos' && <EncountersPanel ownerType="BABY" ownerId={id} encounters={file.encounters} defaultKind={age.chronological.includes('dia') && !age.chronological.includes('mês') ? 'NEONATAL' : 'CHILDCARE'} />}

      {editing && <BabyForm baby={file.baby} onClose={() => setEditing(false)} />}
      {deleting && (
        <ConfirmModal
          title="Excluir bebê"
          confirmLabel="Excluir definitivamente"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteBaby(id);
            navigate(href.home);
          }}
        >
          <p>Excluir <strong>{file.baby.name}</strong> e todos os registros dele (medidas, vacinas, atendimentos e o que veio do Crescer Bem)? Isso não pode ser desfeito. Faça uma cópia de segurança antes, se precisar.</p>
        </ConfirmModal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Resumo
// ---------------------------------------------------------------------------

function Summary({ file, day }: { file: BabyFile; day: string }) {
  const { baby } = file;
  const alerts = useMemo(() => babyAlerts(file, day), [file, day]);
  const gaClass = classifyGa(baby);
  const weightClass = classifyBirthWeight(baby.birthWeightG);
  const termDate = correctedBirthDate(baby);

  const latest = (type: BodyMeasurementType) => [...growthRows(baby, type, file.growth)].reverse().find((r) => r.status === 'OK' || r.status === 'BEFORE_TERM' || r.status === 'AFTER_RANGE');

  return (
    <div className="stack">
      <section className="card">
        <h2>Sinais de atenção</h2>
        <AlertList alerts={alerts} empty="Nenhum sinal de atenção com os dados registrados." />
        <p className="small muted" style={{ marginTop: '0.6rem' }}>Os sinais destacam o que merece uma olhada com base nos limiares publicados (OMS, Caderneta da Criança, PNI). Não diagnosticam nem substituem a avaliação clínica.</p>
      </section>

      <div className="grid-3">
        {(['WEIGHT', 'HEIGHT', 'HEAD_CIRCUMFERENCE'] as const).map((type) => {
          const row = latest(type);
          return (
            <Stat
              key={type}
              label={`${measurementLabel[type]}${row ? ` em ${Formats.date(row.date)}` : ''}`}
              value={row ? Formats.measurement(type, row.value) : '—'}
              note={row ? (row.z !== null ? `z ${zText(row.z)} · ${percentileText(row.percentile!)}` : rowStatusText(row)) : 'Sem medida registrada'}
            />
          );
        })}
      </div>

      <div className="grid-2">
        <section className="card">
          <h3>Nascimento</h3>
          <KV
            items={[
              ['Data e hora', `${Formats.date(baby.birthDate)}${baby.birthTime ? ` às ${baby.birthTime}` : ''}`],
              ['Idade gestacional', describeGa(baby) && <>{describeGa(baby)}{gaClass && <> · {gaClassLabel[gaClass]}</>}</>],
              ['Como foi obtida', baby.gaMethod && gaMethodLabel[baby.gaMethod]],
              ['Peso', baby.birthWeightG != null && <>{Formats.grams(baby.birthWeightG)}{weightClass && <> · {birthWeightClassLabel[weightClass]}</>}</>],
              ['Comprimento', baby.birthLengthCm != null && Formats.measurement('HEIGHT', baby.birthLengthCm)],
              ['Perímetro cefálico', baby.birthHeadCm != null && Formats.measurement('HEAD_CIRCUMFERENCE', baby.birthHeadCm)],
              ['Apgar 1º minuto', baby.apgar1 != null && `${baby.apgar1} · ${apgarNote(baby.apgar1)}`],
              ['Apgar 5º minuto', baby.apgar5 != null && `${baby.apgar5} · ${apgarNote(baby.apgar5)}`],
              ['Tipo de parto', baby.deliveryType && deliveryTypeLabel[baby.deliveryType]],
              ['Gemelar', baby.multipleBirth ? 'Sim' : null],
              ['Tipo sanguíneo', baby.bloodType],
              ['Intercorrências', baby.neonatalNotes && <Multiline text={baby.neonatalNotes} />],
            ]}
          />
          {isPreterm(baby) && termDate && (
            <p className="small muted" style={{ marginTop: '0.6rem' }}>
              Prematuro: as 40 semanas corrigidas {termDate <= day ? 'foram completadas' : 'serão completadas'} em {Formats.date(termDate)}. A curva de crescimento usa a idade corrigida.
            </p>
          )}
        </section>

        <section className="card">
          <h3>Triagens neonatais</h3>
          <div className="stack-sm">
            {SCREENING_KEYS.map((key) => {
              const s = baby.screenings?.[key];
              return (
                <div key={key} className="row-between">
                  <span>{screeningLabel[key]}</span>
                  {s ? (
                    <span className="row">
                      {s.date && <span className="small muted">{Formats.date(s.date)}</span>}
                      <Badge kind={s.status === 'NORMAL' ? 'ok' : s.status === 'ALTERED' ? 'high' : 'attention'}>{screeningStatusLabel[s.status]}</Badge>
                    </span>
                  ) : (
                    <Badge>Não informado</Badge>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="grid-2">
        <AllergiesCard ownerType="BABY" ownerId={baby.id!} allergies={file.allergies} />
        <section className="card">
          <h3>Observações</h3>
          <KV items={[['Do profissional', baby.notes && <Multiline text={baby.notes} />], ['Escritas pela família (Crescer Bem)', baby.familyNotes && <Multiline text={baby.familyNotes} />]]} />
        </section>
      </div>
    </div>
  );
}

const rowStatusText = (r: GrowthRow): string => (r.status === 'BEFORE_TERM' ? 'Antes do termo corrigido: fora da curva' : r.status === 'NO_SEX' ? 'Informe o sexo para a curva' : r.status === 'AFTER_RANGE' ? 'Acima de 24 meses: fora da curva' : '');

// ---------------------------------------------------------------------------
// Crescimento
// ---------------------------------------------------------------------------

function GrowthTab({ file }: { file: BabyFile }) {
  const { baby } = file;
  const [type, setType] = useState<BodyMeasurementType>('WEIGHT');
  const [dialog, setDialog] = useState<{ kind: 'new' } | { kind: 'edit'; item: GrowthMeasurement } | { kind: 'delete'; item: GrowthMeasurement } | null>(null);
  const rows = useMemo(() => growthRows(baby, type, file.growth), [baby, type, file.growth]);
  const last = [...rows].reverse().find((r) => r.z !== null);
  const findRecord = (r: GrowthRow) => file.growth.find((m) => m.type === type && m.date === r.date && m.origin === 'PROFESSIONAL' && Math.abs(m.value - r.value) < 1e-9);

  return (
    <div className="stack">
      <div className="row-between">
        <div className="segmented" role="group" aria-label="Medida">
          {MEASUREMENT_TYPES.map((t) => (
            <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)}>{measurementLabel[t]}</button>
          ))}
        </div>
        <button type="button" className="primary no-print" onClick={() => setDialog({ kind: 'new' })}>Nova medida</button>
      </div>

      {!baby.sex && <Notice>Informe o sexo do bebê em “Editar cadastro” para ver a curva e os escores z.</Notice>}
      {baby.sex && (
        <section className="card">
          {rows.length > 0 && !rows.some((r) => r.status === 'OK') && (
            <div style={{ marginBottom: '0.6rem' }}>
              <Notice>Nenhuma medida está dentro da curva da OMS ainda: {isPreterm(baby) ? 'o bebê nasceu antes do termo e a curva começa nas 40 semanas corrigidas. As medidas aparecem na tabela abaixo, com o ganho em g/dia.' : 'veja a situação de cada medida na tabela abaixo.'}</Notice>
            </div>
          )}
          <GrowthChart type={type} sex={baby.sex} rows={rows} />
          {last && <p style={{ marginTop: '0.6rem' }}><strong>{Formats.date(last.date)}:</strong> {readZ(type, last.z!).text} (z {zText(last.z!)}, {percentileText(last.percentile!)}).</p>}
          <p className="small muted">Padrão de crescimento da OMS (0 a 24 meses), com interpolação linear entre os meses. {isPreterm(baby) ? 'Prematuro: a idade foi corrigida; medidas antes das 40 semanas corrigidas não entram na curva (as curvas de Fenton e INTERGROWTH-21st ainda não estão no app).' : ''}</p>
        </section>
      )}

      <section className="card">
        <h3>Medidas ({rows.length})</h3>
        {rows.length === 0 ? (
          <Empty>Nenhuma medida de {measurementLabel[type].toLowerCase()}.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Idade</th>
                  <th className="num">Valor</th>
                  <th className="num">Escore z</th>
                  <th className="num">Percentil</th>
                  <th className="num">Δ z</th>
                  {type === 'WEIGHT' && <th className="num">g/dia</th>}
                  <th>Origem</th>
                  <th className="no-print" />
                </tr>
              </thead>
              <tbody>
                {[...rows].reverse().map((r) => {
                  const record = r.atBirth ? undefined : findRecord(r);
                  const reading = r.z !== null ? readZ(type, r.z) : null;
                  return (
                    <tr key={`${r.date}-${r.atBirth}-${r.value}`}>
                      <td className="nowrap">{Formats.date(r.date)}{r.atBirth && <div className="small muted">cadastro do nascimento</div>}</td>
                      <td>
                        {ageText(baby.birthDate, r.date)}
                        {r.corrected && r.status !== 'BEFORE_TERM' && <div className="small muted">corrigida: {Formats.decimal(r.curveMonths, 1)} m</div>}
                      </td>
                      <td className="num">{Formats.measurement(type, r.value)}</td>
                      {r.z !== null ? (
                        <>
                          <td className="num">
                            {zText(r.z)} {reading && reading.level !== 'ADEQUATE' && <Badge kind={reading.level === 'ALERT' ? 'high' : 'attention'} title={reading.text}>{reading.level === 'ALERT' ? 'Prioridade' : 'Atenção'}</Badge>}
                          </td>
                          <td className="num">{percentileText(r.percentile!)}</td>
                        </>
                      ) : (
                        <td colSpan={2} className="small muted">{rowStatusText(r)}</td>
                      )}
                      <td className="num">{r.deltaZ !== null ? Formats.signed(r.deltaZ, 2) : '—'}</td>
                      {type === 'WEIGHT' && <td className="num">{r.gramsPerDay !== null ? Formats.decimal(r.gramsPerDay, 0).replace('-', '−') : '—'}</td>}
                      <td><OriginBadge origin={r.origin} /></td>
                      <td className="no-print">{record && <ProActions onEdit={() => setDialog({ kind: 'edit', item: record })} onDelete={() => setDialog({ kind: 'delete', item: record })} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {dialog?.kind === 'new' && <MeasureForm ownerType="BABY" ownerId={baby.id!} defaultType={type} birthDate={baby.birthDate} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <MeasureForm ownerType="BABY" ownerId={baby.id!} measurement={dialog.item} birthDate={baby.birthDate} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmModal title="Excluir medida" confirmLabel="Excluir" onClose={() => setDialog(null)} onConfirm={async () => { await db.growth.delete(dialog.item.id!); setDialog(null); }}>
          <p>Excluir a medida de {Formats.date(dialog.item.date)} ({Formats.measurement(dialog.item.type, dialog.item.value)})?</p>
        </ConfirmModal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Vacinas
// ---------------------------------------------------------------------------

const LINE_KIND: Record<VaccineLineStatus, 'ok' | 'neutral' | 'info' | 'attention' | 'high'> = { APPLIED: 'ok', NOT_APPLICABLE: 'neutral', PLANNED: 'info', DUE: 'attention', OVERDUE: 'high' };

function VaccinesTab({ file, day }: { file: BabyFile; day: string }) {
  const { baby } = file;
  const checklist = useMemo(() => vaccineChecklist(baby, file.vaccines, day), [baby, file.vaccines, day]);
  const [dialog, setDialog] = useState<
    { kind: 'new'; preset?: { name: string; dose: string; ageMonths: number } } | { kind: 'edit'; item: Vaccine } | { kind: 'delete'; item: Vaccine } | null
  >(null);
  const actions = (v: Vaccine | null) => (v && v.origin === 'PROFESSIONAL' ? <ProActions onEdit={() => setDialog({ kind: 'edit', item: v })} onDelete={() => setDialog({ kind: 'delete', item: v })} /> : null);

  return (
    <div className="stack">
      <div className="row-between">
        <Notice>{VACCINE_NOTE}</Notice>
        <button type="button" className="primary no-print" onClick={() => setDialog({ kind: 'new' })}>Registrar outra vacina</button>
      </div>
      <section className="card">
        <h3>Calendário (0 a 15 meses)</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Vacina</th>
                <th>Prevista para</th>
                <th>Situação</th>
                <th>Registro</th>
                <th className="no-print" />
              </tr>
            </thead>
            <tbody>
              {checklist.lines.map((line) => (
                <tr key={`${line.suggested.name}|${line.suggested.dose}`} className={line.status === 'PLANNED' ? 'dim' : undefined}>
                  <td>
                    {line.suggested.name} <span className="muted">· {line.suggested.dose}</span>
                  </td>
                  <td className="nowrap">{Formats.date(line.dueDate)}</td>
                  <td><Badge kind={LINE_KIND[line.status]}>{vaccineLineStatusLabel[line.status]}</Badge></td>
                  <td>
                    {line.record ? (
                      <span className="row">
                        {line.record.appliedDate ? Formats.date(line.record.appliedDate) : line.record.scheduledDate ? `prevista ${Formats.date(line.record.scheduledDate)}` : '—'}
                        {line.record.lot && <span className="small muted">lote {line.record.lot}</span>}
                        <OriginBadge origin={line.record.origin} />
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="no-print">
                    <span className="row" style={{ gap: '0.25rem' }}>
                      {line.status !== 'APPLIED' && line.status !== 'NOT_APPLICABLE' && (
                        <button type="button" className="link" onClick={() => setDialog({ kind: 'new', preset: { name: line.suggested.name, dose: line.suggested.dose, ageMonths: line.suggested.ageMonths } })}>Registrar</button>
                      )}
                      {actions(line.record)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {checklist.others.length > 0 && (
        <section className="card">
          <h3>Outras vacinas registradas</h3>
          <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
            {checklist.others.map((v) => (
              <li key={v.id}>
                {vaccineTitle(v)} — {v.appliedDate ? Formats.date(v.appliedDate) : v.scheduledDate ? `prevista ${Formats.date(v.scheduledDate)}` : 'sem data'} <OriginBadge origin={v.origin} /> {actions(v)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {dialog?.kind === 'new' && <VaccineForm ownerType="BABY" ownerId={baby.id!} preset={dialog.preset} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <VaccineForm ownerType="BABY" ownerId={baby.id!} vaccine={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmModal title="Excluir registro de vacina" confirmLabel="Excluir" onClose={() => setDialog(null)} onConfirm={async () => { await db.vaccines.delete(dialog.item.id!); setDialog(null); }}>
          <p>Excluir o registro de {vaccineTitle(dialog.item)}?</p>
        </ConfirmModal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Registros da família
// ---------------------------------------------------------------------------

type TimelineKind = 'symptoms' | 'feeding' | 'sleep' | 'diapers' | 'temperature' | 'medications' | 'appointments' | 'questions';
const TIMELINE_LABEL: Record<TimelineKind, string> = {
  symptoms: 'Sintomas',
  feeding: 'Alimentação',
  sleep: 'Sono',
  diapers: 'Fraldas',
  temperature: 'Temperatura',
  medications: 'Medicamentos',
  appointments: 'Consultas',
  questions: 'Perguntas',
};

interface TimelineItem {
  at: LocalDateTime;
  kind: TimelineKind;
  text: string;
}

function timeline(file: BabyFile): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const e of file.healthEvents) {
    const names = [...e.symptoms.filter((s) => s !== 'OTHER').map((s) => symptomLabel[s]), ...(e.otherSymptom ? [e.otherSymptom] : [])].join(', ') || 'Sintoma';
    const parts = [`${names} (${intensityLabel[e.intensity].toLowerCase()})`];
    if (e.temperatureCelsius != null) parts.push(`${Formats.decimal(e.temperatureCelsius, 1)} °C`);
    if (e.duration) parts.push(`duração: ${e.duration}`);
    if (e.actionsTaken) parts.push(`feito: ${e.actionsTaken}`);
    if (e.soughtCare) parts.push('procurou atendimento');
    if (e.notes) parts.push(e.notes);
    items.push({ at: e.dateTime, kind: 'symptoms', text: parts.join(' · ') });
  }
  for (const f of file.feedings) {
    const parts = [feedingTypeLabel[f.type]];
    if (f.breastSide) parts.push(breastSideLabel[f.breastSide]);
    const minutes = f.durationMinutes ?? ((f.leftMinutes ?? 0) + (f.rightMinutes ?? 0) || null);
    if (minutes) parts.push(`${minutes} min`);
    if (f.amountMl) parts.push(`${f.amountMl} mL`);
    if (f.food) parts.push(f.food);
    if (f.acceptance) parts.push(acceptanceLabel[f.acceptance].toLowerCase());
    if (f.firstTime) parts.push('primeira vez');
    if (f.reaction) parts.push(`reação: ${f.reaction}`);
    items.push({ at: f.dateTime, kind: 'feeding', text: parts.join(' · ') });
  }
  for (const s of file.sleeps) {
    const minutes = minutesBetween(s.start, s.end);
    items.push({ at: s.start, kind: 'sleep', text: `Dormiu até ${Formats.dateTime(s.end)} (${Math.floor(minutes / 60)} h ${minutes % 60} min)` });
  }
  for (const d of file.diapers) {
    const parts = [d.pee && d.poop ? 'Xixi e cocô' : d.poop ? 'Cocô' : 'Xixi'];
    if (d.stoolColor) parts.push(stoolColorLabel[d.stoolColor].toLowerCase());
    if (d.stoolConsistency) parts.push(stoolConsistencyLabel[d.stoolConsistency].toLowerCase());
    if (d.notes) parts.push(d.notes);
    items.push({ at: d.dateTime, kind: 'diapers', text: parts.join(' · ') });
  }
  for (const t of file.temperatures) items.push({ at: t.dateTime, kind: 'temperature', text: `${Formats.decimal(t.celsius, 1)} °C${t.notes ? ` · ${t.notes}` : ''}` });
  for (const m of file.medications) items.push({ at: m.givenAt ?? m.scheduledAt, kind: 'medications', text: `${m.name}${m.dosage ? ` ${m.dosage}` : ''} · ${medicationStatusLabel[m.status].toLowerCase()}` });
  for (const a of file.appointments) items.push({ at: a.dateTime, kind: 'appointments', text: `${a.title} · ${appointmentStatusLabel[a.status].toLowerCase()}${a.professional ? ` · ${a.professional}` : ''}` });
  for (const q of file.questions) items.push({ at: q.createdAt, kind: 'questions', text: `“${q.text}”${q.answer ? ` — resposta: ${q.answer}` : ' — sem resposta'}` });
  return items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

function weekSummary(file: BabyFile, day: string) {
  const since = minusDays(day, 6);
  const inWeek = (at: string) => dateOf(at) >= since && dateOf(at) <= day;
  const sleepMinutes = file.sleeps.filter((s) => inWeek(s.start)).reduce((n, s) => n + Math.max(0, minutesBetween(s.start, s.end)), 0);
  const temps = [...file.temperatures.filter((t) => inWeek(t.dateTime)).map((t) => t.celsius), ...file.healthEvents.filter((e) => inWeek(e.dateTime) && e.temperatureCelsius != null).map((e) => e.temperatureCelsius!)];
  return {
    feedings: file.feedings.filter((f) => inWeek(f.dateTime)).length,
    sleepHoursPerDay: sleepMinutes / 60 / 7,
    pee: file.diapers.filter((d) => inWeek(d.dateTime) && d.pee).length,
    poop: file.diapers.filter((d) => inWeek(d.dateTime) && d.poop).length,
    symptoms: file.healthEvents.filter((e) => inWeek(e.dateTime)).length,
    maxTemp: temps.length ? Math.max(...temps) : null,
  };
}

function FamilyTab({ file, day }: { file: BabyFile; day: string }) {
  const [filter, setFilter] = useState<TimelineKind | 'all'>('all');
  const [limit, setLimit] = useState(60);
  const all = useMemo(() => timeline(file), [file]);
  const week = useMemo(() => weekSummary(file, day), [file, day]);
  const shown = all.filter((i) => filter === 'all' || i.kind === filter);
  const counts = (k: TimelineKind) => all.filter((i) => i.kind === k).length;

  if (all.length === 0) return <Empty>Nenhum registro da família. Importe o arquivo do Crescer Bem para ver alimentação, sono, fraldas e sintomas.</Empty>;

  return (
    <div className="stack">
      <section className="card">
        <h2>Últimos 7 dias</h2>
        <div className="grid-3" style={{ marginTop: '0.6rem' }}>
          <Stat label="Mamadas e refeições registradas" value={week.feedings} />
          <Stat label="Sono médio por dia" value={week.sleepHoursPerDay > 0 ? `${Formats.decimal(week.sleepHoursPerDay, 1)} h` : '—'} note="Só conta o que a família anotou" />
          <Stat label="Fraldas com xixi / cocô" value={`${week.pee} / ${week.poop}`} />
          <Stat label="Episódios de sintoma" value={week.symptoms} />
          <Stat label="Maior temperatura" value={week.maxTemp !== null ? `${Formats.decimal(week.maxTemp, 1)} °C` : '—'} />
        </div>
        <p className="small muted" style={{ marginTop: '0.6rem' }}>Os números refletem só o que a família anotou: poucos registros podem significar pouca anotação, não pouca atividade.</p>
      </section>

      <section className="card">
        <div className="row-between">
          <h2>Linha do tempo</h2>
          <div className="row" role="group" aria-label="Filtrar por tipo">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')} className={filter === 'all' ? 'primary' : ''}>Tudo ({all.length})</button>
            {(Object.keys(TIMELINE_LABEL) as TimelineKind[]).filter((k) => counts(k) > 0).map((k) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={filter === k ? 'primary' : ''}>{TIMELINE_LABEL[k]} ({counts(k)})</button>
            ))}
          </div>
        </div>
        <div className="table-wrap" style={{ marginTop: '0.6rem' }}>
          <table>
            <thead><tr><th>Quando</th><th>Tipo</th><th>Registro</th></tr></thead>
            <tbody>
              {shown.slice(0, limit).map((i, idx) => (
                <tr key={`${i.at}-${i.kind}-${idx}`}>
                  <td className="nowrap">{Formats.dateTime(i.at)}</td>
                  <td>{TIMELINE_LABEL[i.kind]}</td>
                  <td>{i.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {shown.length > limit && <button type="button" style={{ marginTop: '0.6rem' }} onClick={() => setLimit(limit + 100)}>Mostrar mais ({plural(shown.length - limit, 'registro', 'registros')})</button>}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Desenvolvimento
// ---------------------------------------------------------------------------

function DevelopmentTab({ file, day }: { file: BabyFile; day: string }) {
  const { baby } = file;
  const byKey = new Map(file.milestones.map((m) => [m.key, m]));
  const months = curveAge(baby, day).months;
  const achieved = file.milestones
    .map((m) => ({ record: m, def: ALL_MILESTONES.find((d) => d.key === m.key) }))
    .sort((a, b) => (a.record.achievedDate < b.record.achievedDate ? 1 : -1));
  const expected = ALL_MILESTONES.filter((d) => d.band.to <= months && !byKey.has(d.key));

  return (
    <div className="stack">
      {isPreterm(baby) && <Notice>{MILESTONES_PRETERM_NOTE}</Notice>}
      <div className="grid-2">
        <section className="card">
          <h3>Marcos alcançados ({achieved.length})</h3>
          {achieved.length === 0 ? (
            <p className="muted">Nenhum marco registrado pela família.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
              {achieved.map(({ record, def }) => (
                <li key={record.id}>{def?.text ?? record.key} — {Formats.date(record.achievedDate)}</li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h3>Esperados para faixas já concluídas e sem registro ({expected.length})</h3>
          {expected.length === 0 ? (
            <p className="muted">Nada pendente nas faixas de idade já concluídas.</p>
          ) : (
            <>
              <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
                {expected.map((d) => (
                  <li key={d.key}>{d.text} <span className="small muted">({d.band.title})</span></li>
                ))}
              </ul>
              <p className="small muted" style={{ marginTop: '0.6rem' }}>Falta de registro pode ser só falta de anotação. Confirme na consulta, pela observação da criança (idade corrigida nos prematuros).</p>
            </>
          )}
        </section>
      </div>
      <section className="card">
        <h3>Dentes</h3>
        {file.teeth.length === 0 ? <p className="muted">Nenhum dente registrado.</p> : <p>{plural(file.teeth.length, 'dente registrado', 'dentes registrados')}. Primeiro registro em {Formats.date([...file.teeth].sort((a, b) => (a.date < b.date ? -1 : 1))[0].date)}.</p>}
      </section>
    </div>
  );
}
