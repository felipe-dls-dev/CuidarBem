// Relatórios para imprimir (ou salvar em PDF pelo navegador). O humor da mãe nunca entra no relatório.

import { useMemo, type ReactNode } from 'react';
import type { BabyFile, MotherFile } from '../../data/repo';
import { babyAlerts, motherAlerts, alertLevelLabel, type Alert } from '../../domain/alerts';
import { today } from '../../domain/dates';
import { Formats } from '../../domain/formats';
import { Gestation, datingMethodLabel } from '../../domain/gestation';
import { growthRows, percentileText, zText } from '../../domain/growth';
import { deliveryTypeLabel, encounterKindLabel, examPeriodLabel, gaMethodLabel, glucoseMomentLabel, measurementLabel, screeningLabel, screeningStatusLabel, sexLabel } from '../../domain/labels';
import { ageSummary, classifyGa, classifyBirthWeight, birthWeightClassLabel, describeGa, gaClassLabel, ageText } from '../../domain/neonatal';
import { FETAL_HEART_RATE_REFERENCE, prenatalSeries } from '../../domain/prenatal';
import { MEASUREMENT_TYPES, SCREENING_KEYS } from '../../domain/types';
import { pregnancyVaccineChecklist, vaccineChecklist, vaccineTitle } from '../../domain/vaccineRules';
import { GrowthChart, LineChart } from '../charts';
import { KV } from '../components';
import { measureText } from '../forms/RecordForms';
import { href } from '../router';
import { Multiline } from './common';

const DISCLAIMER =
  'Documento de apoio gerado pelo Cuidar Bem a partir dos dados registrados. Os sinais de atenção usam limiares publicados (OMS, Caderneta da Criança e da Gestante, PNI), não diagnosticam e não substituem a avaliação clínica. Registros marcados “família” foram informados pela família no Crescer Bem.';

function ReportShell({ title, back, children }: { title: string; back: string; children: ReactNode }) {
  return (
    <div className="stack">
      <div className="row no-print">
        <a className="btn" href={back}>← Voltar ao prontuário</a>
        <button type="button" className="primary" onClick={() => window.print()}>Imprimir ou salvar em PDF</button>
      </div>
      <article className="report" aria-label={title}>
        {children}
        <p className="foot">{DISCLAIMER} Gerado em {Formats.date(today())}.</p>
      </article>
    </div>
  );
}

function AlertsText({ alerts }: { alerts: Alert[] }) {
  if (alerts.length === 0) return <p>Nenhum sinal de atenção com os dados registrados.</p>;
  return (
    <ul>
      {alerts.map((a) => (
        <li key={a.id}>
          <strong>{alertLevelLabel[a.level]}:</strong> {a.title}. {a.detail}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------

export function BabyReport({ file }: { file: BabyFile }) {
  const { baby } = file;
  const day = today();
  const alerts = useMemo(() => babyAlerts(file, day), [file, day]);
  const age = ageSummary(baby, day);
  const gaClass = classifyGa(baby);
  const weightClass = classifyBirthWeight(baby.birthWeightG);
  const checklist = useMemo(() => vaccineChecklist(baby, file.vaccines, day), [baby, file.vaccines, day]);
  const pending = checklist.lines.filter((l) => l.status === 'DUE' || l.status === 'OVERDUE');
  const applied = checklist.lines.filter((l) => l.status === 'APPLIED').length;
  const encounters = [...file.encounters].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);

  return (
    <ReportShell title={`Relatório de ${baby.name}`} back={href.baby(baby.id!)}>
      <h1>{baby.name}</h1>
      <p>
        {age.chronological}
        {age.corrected && ` (idade corrigida: ${age.corrected})`}
        {baby.sex && ` · ${sexLabel[baby.sex]}`}
        {file.mother && ` · mãe: ${file.mother.name}`}
      </p>

      <h2>Nascimento</h2>
      <KV
        items={[
          ['Data e hora', `${Formats.date(baby.birthDate)}${baby.birthTime ? ` às ${baby.birthTime}` : ''}`],
          ['Idade gestacional', describeGa(baby) && `${describeGa(baby)}${gaClass ? ` · ${gaClassLabel[gaClass]}` : ''}`],
          ['Como foi obtida', baby.gaMethod && gaMethodLabel[baby.gaMethod]],
          ['Peso', baby.birthWeightG != null && `${Formats.grams(baby.birthWeightG)}${weightClass ? ` · ${birthWeightClassLabel[weightClass]}` : ''}`],
          ['Comprimento', baby.birthLengthCm != null && Formats.measurement('HEIGHT', baby.birthLengthCm)],
          ['Perímetro cefálico', baby.birthHeadCm != null && Formats.measurement('HEAD_CIRCUMFERENCE', baby.birthHeadCm)],
          ['Apgar (1º / 5º minuto)', baby.apgar1 != null || baby.apgar5 != null ? `${baby.apgar1 ?? '?'} / ${baby.apgar5 ?? '?'}` : null],
          ['Tipo de parto', baby.deliveryType && deliveryTypeLabel[baby.deliveryType]],
          ['Triagens', SCREENING_KEYS.filter((k) => baby.screenings?.[k]).map((k) => `${screeningLabel[k]}: ${screeningStatusLabel[baby.screenings![k]!.status].toLowerCase()}`).join('; ') || null],
          ['Intercorrências', baby.neonatalNotes && <Multiline text={baby.neonatalNotes} />],
        ]}
      />

      <h2>Sinais de atenção</h2>
      <AlertsText alerts={alerts} />

      <h2>Crescimento</h2>
      {baby.sex ? (
        MEASUREMENT_TYPES.map((type) => {
          const rows = growthRows(baby, type, file.growth);
          if (rows.length === 0) return null;
          return (
            <section key={type}>
              <h3 style={{ margin: '0.8rem 0 0.3rem' }}>{measurementLabel[type]}</h3>
              <GrowthChart type={type} sex={baby.sex!} rows={rows} />
              <table>
                <thead><tr><th>Data</th><th>Idade</th><th className="num">Valor</th><th className="num">Escore z</th><th className="num">Percentil</th></tr></thead>
                <tbody>
                  {[...rows].reverse().slice(0, 8).map((r) => (
                    <tr key={`${r.date}-${r.atBirth}-${r.value}`}>
                      <td>{Formats.date(r.date)}</td>
                      <td>{ageText(baby.birthDate, r.date)}</td>
                      <td className="num">{Formats.measurement(type, r.value)}</td>
                      <td className="num">{r.z !== null ? zText(r.z) : '—'}</td>
                      <td className="num">{r.percentile !== null ? percentileText(r.percentile) : r.status === 'BEFORE_TERM' ? 'antes do termo' : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          );
        })
      ) : (
        <p>Sexo não informado: sem curvas de crescimento.</p>
      )}

      <h2>Vacinas</h2>
      <p>{applied} de {checklist.lines.length} vacinas do calendário simplificado (0 a 15 meses) com aplicação registrada.</p>
      {pending.length > 0 && (
        <ul>
          {pending.map((l) => (
            <li key={`${l.suggested.name}|${l.suggested.dose}`}>{vaccineTitle(l.suggested)}: prevista para {Formats.date(l.dueDate)}, sem registro.</li>
          ))}
        </ul>
      )}

      {encounters.length > 0 && (
        <>
          <h2>Últimos atendimentos</h2>
          {encounters.map((e) => (
            <section key={e.id}>
              <p><strong>{Formats.date(e.date)}</strong> · {encounterKindLabel[e.kind]}{e.professional ? ` · ${e.professional}` : ''}</p>
              {e.assessment && <p>Avaliação: <Multiline text={e.assessment} /></p>}
              {e.plan && <p>Conduta: <Multiline text={e.plan} /></p>}
            </section>
          ))}
        </>
      )}
    </ReportShell>
  );
}

// ---------------------------------------------------------------------------

export function MotherReport({ file }: { file: MotherFile }) {
  const { mother, pregnancy: p } = file;
  const day = today();
  const alerts = useMemo(() => motherAlerts(file, day), [file, day]);
  const encounters = [...file.encounters].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);
  const bp = prenatalSeries(file.growth, 'BLOOD_PRESSURE', p?.dueDate);
  const fhr = prenatalSeries(file.growth, 'FETAL_HEART_RATE', p?.dueDate);
  const recent = [...file.growth].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10);
  const targets = new Map((mother.glucoseTargets ?? []).map((t) => [t.moment, t.maxMgdl]));
  const glucoseAbove = file.glucose.filter((g) => targets.has(g.moment) && g.mgdl > targets.get(g.moment)!).length;
  const vaccines = p ? pregnancyVaccineChecklist(file.vaccines, p.dueDate, day) : [];

  return (
    <ReportShell title={`Relatório de ${mother.name}`} back={href.mother(mother.id!)}>
      <h1>{mother.name}</h1>
      <p>
        {p?.status === 'ACTIVE' ? `Gestante · ${Gestation.describe(p.dueDate, day)} · DPP ${Formats.date(p.dueDate)}` : p ? 'Gestação encerrada' : 'Sem gestação cadastrada'}
        {mother.birthDate && ` · nascida em ${Formats.date(mother.birthDate)}`}
      </p>

      <h2>Cadastro</h2>
      <KV
        items={[
          ['Prontuário / cartão SUS', mother.recordNumber],
          ['Tipo sanguíneo', mother.bloodType],
          ['Histórico obstétrico', mother.gravida != null || mother.para != null ? `G${mother.gravida ?? '?'} P${mother.para ?? '?'}${mother.cesareans ? ` (${mother.cesareans} cesárea${mother.cesareans > 1 ? 's' : ''})` : ''}${mother.abortions ? ` A${mother.abortions}` : ''}` : null],
          ['Condições de saúde', mother.comorbidities && <Multiline text={mother.comorbidities} />],
          ['Medicamentos em uso', mother.medicationsInUse && <Multiline text={mother.medicationsInUse} />],
          ['Datação da gestação', p && datingMethodLabel[p.method]],
          ['Risco', p?.risk && (p.risk === 'HIGH' ? 'Alto risco' : 'Risco habitual')],
          ['Motivo do risco', p?.riskNote],
        ]}
      />

      <h2>Sinais de atenção</h2>
      <AlertsText alerts={alerts} />

      {p && (bp.length > 0 || fhr.length > 0) && (
        <>
          <h2>Pré-natal</h2>
          {bp.length > 0 && (
            <LineChart
              description={`Pressão arterial por semana de gestação: ${bp.length} medidas.`}
              series={[
                { name: 'Máxima', points: bp.map((x) => ({ x: x.x, y: x.y })) },
                { name: 'Mínima', style: 'second', points: bp.filter((x) => x.y2 != null).map((x) => ({ x: x.x, y: x.y2! })) },
              ]}
              xMax={42}
              xLabel="Semanas de gestação"
              yLabel="Pressão arterial (mmHg)"
              marks={[{ y: 140, label: '140' }, { y: 90, label: '90' }]}
              yWhole
            />
          )}
          {fhr.length > 0 && (
            <LineChart
              description={`Batimentos do bebê por semana de gestação: ${fhr.length} medidas.`}
              series={[{ name: 'BCF', points: fhr.map((x) => ({ x: x.x, y: x.y })) }]}
              xMax={42}
              xLabel="Semanas de gestação"
              yLabel="BCF (bpm)"
              band={{ min: FETAL_HEART_RATE_REFERENCE.min, max: FETAL_HEART_RATE_REFERENCE.max }}
              yWhole
            />
          )}
        </>
      )}

      {recent.length > 0 && (
        <>
          <h2>Últimas medidas</h2>
          <table>
            <thead><tr><th>Data</th><th>Medida</th><th className="num">Valor</th></tr></thead>
            <tbody>
              {recent.map((m) => (
                <tr key={m.id}><td>{Formats.date(m.date)}</td><td>{measurementLabel[m.type]}</td><td className="num">{measureText(m)}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {file.glucose.length > 0 && (
        <>
          <h2>Glicemia</h2>
          <p>
            {file.glucose.length} medidas registradas
            {targets.size > 0 ? `; ${glucoseAbove} acima das metas cadastradas (${[...targets].map(([m, v]) => `${glucoseMomentLabel[m]} ≤ ${v}`).join(', ')} mg/dL).` : '; sem metas cadastradas.'}
          </p>
        </>
      )}

      {file.exams.length > 0 && (
        <>
          <h2>Exames</h2>
          <table>
            <thead><tr><th>Exame</th><th>Período</th><th>Realizado</th><th>Resultado</th></tr></thead>
            <tbody>
              {file.exams.map((e) => (
                <tr key={e.id}><td>{e.name}</td><td>{examPeriodLabel[e.period]}</td><td>{e.doneDate ? Formats.date(e.doneDate) : '—'}</td><td>{e.result ?? 'sem resultado'}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {vaccines.length > 0 && (
        <>
          <h2>Vacinas da gestação</h2>
          <ul>
            {vaccines.map((l) => (
              <li key={l.vaccine.name}>{l.vaccine.name}: {l.status === 'APPLIED' ? `aplicada${l.record?.appliedDate ? ` em ${Formats.date(l.record.appliedDate)}` : ''}` : l.status === 'NOT_APPLICABLE' ? 'não se aplica' : l.status === 'PLANNED' ? 'ainda não é a hora' : 'indicada, sem registro'}</li>
            ))}
          </ul>
        </>
      )}

      {encounters.length > 0 && (
        <>
          <h2>Últimos atendimentos</h2>
          {encounters.map((e) => (
            <section key={e.id}>
              <p><strong>{Formats.date(e.date)}</strong> · {encounterKindLabel[e.kind]}{e.professional ? ` · ${e.professional}` : ''}</p>
              {e.assessment && <p>Avaliação: <Multiline text={e.assessment} /></p>}
              {e.plan && <p>Conduta: <Multiline text={e.plan} /></p>}
            </section>
          ))}
        </>
      )}
      <p className="small">O diário de humor da mãe, quando importado, não é incluído no relatório.</p>
    </ReportShell>
  );
}
