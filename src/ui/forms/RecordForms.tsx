// Registros que o profissional digita: medidas, vacinas, atendimentos, alergias e exames.
// Tudo que sai daqui é gravado com origem PROFESSIONAL (os registros da família ficam como vieram).

import { useState } from 'react';
import { db } from '../../data/db';
import { today } from '../../domain/dates';
import { allergyKindLabel, encounterKindLabel, examPeriodLabel, measurementLabel, measurementUnit } from '../../domain/labels';
import { BABY_RANGES, DIASTOLIC_RANGE, MOTHER_RANGES } from '../../domain/measureRanges';
import {
  ALLERGY_KINDS,
  ENCOUNTER_KINDS,
  EXAM_PERIODS,
  MEASUREMENT_TYPES,
  VACCINE_STATUSES,
  type Allergy,
  type AllergyKind,
  type Encounter,
  type EncounterKind,
  type Exam,
  type ExamPeriodKey,
  type GrowthMeasurement,
  type LocalDate,
  type MeasurementType,
  type OwnerType,
  type Vaccine,
  type VaccineStatus,
} from '../../domain/types';
import { Formats } from '../../domain/formats';
import { Notice, NumberField, SelectField, TextAreaField, TextField } from '../components';
import { FormModal, makeChecker, orNull } from './shared';

const str = (v: number | string | null | undefined): string => (v == null ? '' : String(v).replace('.', ','));

// ---------------------------------------------------------------------------
// Medidas
// ---------------------------------------------------------------------------

const MOTHER_TYPES: readonly MeasurementType[] = ['WEIGHT', 'BLOOD_PRESSURE', 'UTERINE_HEIGHT', 'FETAL_HEART_RATE'];

export function MeasureForm({ ownerType, ownerId, measurement, defaultType, birthDate, onClose }: { ownerType: OwnerType; ownerId: number; measurement?: GrowthMeasurement; defaultType?: MeasurementType; birthDate?: LocalDate; onClose: () => void }) {
  const types = ownerType === 'BABY' ? MEASUREMENT_TYPES : MOTHER_TYPES;
  const babyWeight = (t: MeasurementType) => ownerType === 'BABY' && t === 'WEIGHT';
  const [type, setType] = useState<MeasurementType>(measurement?.type ?? defaultType ?? types[0]);
  const [date, setDate] = useState(measurement?.date ?? today());
  const [value, setValue] = useState(measurement ? str(babyWeight(measurement.type) ? Math.round(measurement.value * 1000) : measurement.value) : '');
  const [value2, setValue2] = useState(str(measurement?.value2));
  const [place, setPlace] = useState(measurement?.place ?? '');
  const [notes, setNotes] = useState(measurement?.notes ?? '');

  const range = (ownerType === 'BABY' ? BABY_RANGES : MOTHER_RANGES)[type];
  const label = babyWeight(type) ? 'Peso (g)' : `${type === 'BLOOD_PRESSURE' ? 'Pressão máxima (sistólica)' : measurementLabel[type]} (${measurementUnit[type]})`;

  const submit = async (): Promise<string | null> => {
    const c = makeChecker();
    const day = c.date(date, 'Data', { required: true, notAfter: today() });
    if (day && birthDate && day < birthDate) c.errors.push('Data: a medida não pode ser anterior ao nascimento.');
    if (value.trim() === '') c.errors.push(`${label}: informe o valor.`);
    let result: number | null = null;
    let second: number | null = null;
    if (range && value.trim() !== '') {
      if (babyWeight(type)) {
        const grams = c.grams(value, 'Peso', range.min * 1000, range.max * 1000);
        result = grams === null ? null : grams / 1000;
      } else if (type === 'BLOOD_PRESSURE' || type === 'FETAL_HEART_RATE') {
        result = c.int(value, label, range.min, range.max, measurementUnit[type]);
      } else {
        result = c.num(value, label, range.min, range.max, measurementUnit[type]);
      }
    }
    if (type === 'BLOOD_PRESSURE') {
      if (value2.trim() === '') c.errors.push('Pressão mínima (diastólica): informe o valor.');
      else second = c.int(value2, 'Pressão mínima (diastólica)', DIASTOLIC_RANGE.min, DIASTOLIC_RANGE.max, 'mmHg');
      if (result !== null && second !== null && second >= result) c.errors.push('A pressão mínima deve ser menor que a máxima.');
    }
    const problem = c.problem();
    if (problem || result === null || day === null) return problem ?? 'Confira os dados.';
    const data = { ownerType, ownerId, origin: 'PROFESSIONAL' as const, date: day, type, value: result, value2: type === 'BLOOD_PRESSURE' ? second : null, place: orNull(place), notes: orNull(notes) };
    if (measurement?.id != null) await db.growth.update(measurement.id, data);
    else await db.growth.add(data);
    return null;
  };

  return (
    <FormModal title={measurement ? 'Editar medida' : 'Nova medida'} onClose={onClose} onSubmit={submit}>
      <div className="form-grid">
        <SelectField<MeasurementType> label="Medida" value={type} onChange={(v) => v && setType(v)} options={types.map((t) => ({ value: t, label: measurementLabel[t] }))} />
        <TextField label="Data" type="date" value={date} onChange={setDate} max={today()} required />
        <NumberField label={label} value={value} onChange={setValue} />
        {type === 'BLOOD_PRESSURE' && <NumberField label="Pressão mínima (diastólica) (mmHg)" value={value2} onChange={setValue2} />}
        <TextField label="Local" value={place} onChange={setPlace} />
        <TextAreaField label="Observações" value={notes} onChange={setNotes} wide />
      </div>
    </FormModal>
  );
}

// ---------------------------------------------------------------------------
// Vacinas
// ---------------------------------------------------------------------------

const VACCINE_STATUS_LABEL: Record<VaccineStatus, string> = { APPLIED: 'Aplicada', SCHEDULED: 'Agendada', NOT_APPLICABLE: 'Não se aplica' };

export function VaccineForm({ ownerType, ownerId, vaccine, preset, onClose }: { ownerType: OwnerType; ownerId: number; vaccine?: Vaccine; preset?: { name: string; dose: string; ageMonths?: number | null }; onClose: () => void }) {
  const [name, setName] = useState(vaccine?.name ?? preset?.name ?? '');
  const [dose, setDose] = useState(vaccine?.dose ?? preset?.dose ?? '');
  const [status, setStatus] = useState<VaccineStatus>(vaccine?.status ?? 'APPLIED');
  const [appliedDate, setAppliedDate] = useState(vaccine?.appliedDate ?? today());
  const [scheduledDate, setScheduledDate] = useState(vaccine?.scheduledDate ?? '');
  const [lot, setLot] = useState(vaccine?.lot ?? '');
  const [place, setPlace] = useState(vaccine?.place ?? '');
  const [reaction, setReaction] = useState(vaccine?.reaction ?? '');
  const [notes, setNotes] = useState(vaccine?.notes ?? '');
  const locked = preset !== undefined && vaccine === undefined;

  const submit = async (): Promise<string | null> => {
    const c = makeChecker();
    if (name.trim() === '') c.errors.push('Informe o nome da vacina.');
    const applied = status === 'APPLIED' ? c.date(appliedDate, 'Data de aplicação', { required: true, notAfter: today() }) : null;
    const scheduled = status === 'SCHEDULED' ? c.date(scheduledDate, 'Data prevista', { required: true }) : null;
    const problem = c.problem();
    if (problem) return problem;
    const data = {
      ownerType,
      ownerId,
      origin: 'PROFESSIONAL' as const,
      name: name.trim(),
      dose: orNull(dose),
      recommendedAgeMonths: vaccine?.recommendedAgeMonths ?? preset?.ageMonths ?? null,
      scheduledDate: scheduled,
      appliedDate: applied,
      status,
      lot: orNull(lot),
      place: orNull(place),
      reaction: orNull(reaction),
      notes: orNull(notes),
    };
    if (vaccine?.id != null) await db.vaccines.update(vaccine.id, data);
    else await db.vaccines.add(data);
    return null;
  };

  return (
    <FormModal title={vaccine ? 'Editar vacina' : 'Registrar vacina'} onClose={onClose} onSubmit={submit}>
      <div className="form-grid">
        <TextField label="Vacina" value={name} onChange={setName} required />
        <TextField label="Dose" value={dose} onChange={setDose} placeholder="Ex.: 1ª dose" />
        {locked && <div className="wide"><Notice>Vacina do calendário: o nome e a dose precisam ficar iguais para o quadro de vacinas reconhecer o registro.</Notice></div>}
        <SelectField<VaccineStatus> label="Situação" value={status} onChange={(v) => v && setStatus(v)} options={VACCINE_STATUSES.map((s) => ({ value: s, label: VACCINE_STATUS_LABEL[s] }))} />
        {status === 'APPLIED' && <TextField label="Data de aplicação" type="date" value={appliedDate} onChange={setAppliedDate} max={today()} required />}
        {status === 'SCHEDULED' && <TextField label="Data prevista" type="date" value={scheduledDate} onChange={setScheduledDate} required />}
        {status === 'APPLIED' && (
          <>
            <TextField label="Lote" value={lot} onChange={setLot} />
            <TextField label="Local" value={place} onChange={setPlace} />
            <TextField label="Reação" value={reaction} onChange={setReaction} />
          </>
        )}
        <TextAreaField label="Observações" value={notes} onChange={setNotes} wide />
      </div>
    </FormModal>
  );
}

// ---------------------------------------------------------------------------
// Atendimento (SOAP)
// ---------------------------------------------------------------------------

export function EncounterForm({ ownerType, ownerId, encounter, defaultKind, onClose }: { ownerType: OwnerType; ownerId: number; encounter?: Encounter; defaultKind?: EncounterKind; onClose: () => void }) {
  const [date, setDate] = useState(encounter?.date ?? today());
  const [kind, setKind] = useState<EncounterKind>(encounter?.kind ?? defaultKind ?? (ownerType === 'MOTHER' ? 'PRENATAL' : 'CHILDCARE'));
  const [professional, setProfessional] = useState(encounter?.professional ?? '');
  const [subjective, setSubjective] = useState(encounter?.subjective ?? '');
  const [objective, setObjective] = useState(encounter?.objective ?? '');
  const [assessment, setAssessment] = useState(encounter?.assessment ?? '');
  const [plan, setPlan] = useState(encounter?.plan ?? '');
  const [returnDate, setReturnDate] = useState(encounter?.returnDate ?? '');

  const submit = async (): Promise<string | null> => {
    const c = makeChecker();
    const day = c.date(date, 'Data do atendimento', { required: true, notAfter: today() });
    const back = c.date(returnDate, 'Retorno');
    if (day && back && back < day) c.errors.push('Retorno: a data não pode ser anterior ao atendimento.');
    if ([subjective, objective, assessment, plan].every((t) => t.trim() === '')) c.errors.push('Escreva ao menos um dos campos (queixa, exame, avaliação ou conduta).');
    const problem = c.problem();
    if (problem || day === null) return problem ?? 'Confira os dados.';
    const data = { ownerType, ownerId, date: day, kind, professional: orNull(professional), subjective: orNull(subjective), objective: orNull(objective), assessment: orNull(assessment), plan: orNull(plan), returnDate: back };
    if (encounter?.id != null) await db.encounters.update(encounter.id, data);
    else await db.encounters.add(data);
    return null;
  };

  return (
    <FormModal title={encounter ? 'Editar atendimento' : 'Novo atendimento'} onClose={onClose} onSubmit={submit} wide>
      <div className="form-grid">
        <TextField label="Data" type="date" value={date} onChange={setDate} max={today()} required />
        <SelectField<EncounterKind> label="Tipo" value={kind} onChange={(v) => v && setKind(v)} options={ENCOUNTER_KINDS.map((k) => ({ value: k, label: encounterKindLabel[k] }))} />
        <TextField label="Profissional" value={professional} onChange={setProfessional} />
        <TextField label="Retorno em" type="date" value={returnDate} onChange={setReturnDate} />
        <TextAreaField label="Queixa e história (S)" value={subjective} onChange={setSubjective} wide />
        <TextAreaField label="Exame e medidas (O)" value={objective} onChange={setObjective} wide />
        <TextAreaField label="Avaliação (A)" value={assessment} onChange={setAssessment} wide />
        <TextAreaField label="Conduta e orientações (P)" value={plan} onChange={setPlan} wide />
      </div>
    </FormModal>
  );
}

// ---------------------------------------------------------------------------
// Alergia
// ---------------------------------------------------------------------------

export function AllergyForm({ ownerType, ownerId, allergy, onClose }: { ownerType: OwnerType; ownerId: number; allergy?: Allergy; onClose: () => void }) {
  const [kind, setKind] = useState<AllergyKind>(allergy?.kind ?? 'MEDICATION');
  const [name, setName] = useState(allergy?.name ?? '');
  const [reaction, setReaction] = useState(allergy?.reaction ?? '');

  const submit = async (): Promise<string | null> => {
    if (name.trim() === '') return 'Informe a que a pessoa tem alergia.';
    const data = { ownerType, ownerId, origin: 'PROFESSIONAL' as const, kind, name: name.trim(), reaction: orNull(reaction) };
    if (allergy?.id != null) await db.allergies.update(allergy.id, data);
    else await db.allergies.add(data);
    return null;
  };

  return (
    <FormModal title={allergy ? 'Editar alergia' : 'Nova alergia'} onClose={onClose} onSubmit={submit}>
      <div className="form-grid">
        <SelectField<AllergyKind> label="Tipo" value={kind} onChange={(v) => v && setKind(v)} options={ALLERGY_KINDS.map((k) => ({ value: k, label: allergyKindLabel[k] }))} />
        <TextField label="Alergia a" value={name} onChange={setName} required autoFocus />
        <TextAreaField label="Reação" value={reaction} onChange={setReaction} wide />
      </div>
    </FormModal>
  );
}

// ---------------------------------------------------------------------------
// Exame (mãe)
// ---------------------------------------------------------------------------

export function ExamForm({ ownerId, exam, onClose }: { ownerId: number; exam?: Exam; onClose: () => void }) {
  const [name, setName] = useState(exam?.name ?? '');
  const [period, setPeriod] = useState<ExamPeriodKey>(exam?.period ?? 'T1');
  const [requestedDate, setRequestedDate] = useState(exam?.requestedDate ?? '');
  const [doneDate, setDoneDate] = useState(exam?.doneDate ?? '');
  const [result, setResult] = useState(exam?.result ?? '');
  const [notes, setNotes] = useState(exam?.notes ?? '');

  const submit = async (): Promise<string | null> => {
    const c = makeChecker();
    if (name.trim() === '') c.errors.push('Informe o nome do exame.');
    const requested = c.date(requestedDate, 'Data do pedido', { notAfter: today() });
    const done = c.date(doneDate, 'Data de realização', { notAfter: today() });
    if (requested && done && done < requested) c.errors.push('A data de realização não pode ser anterior ao pedido.');
    const problem = c.problem();
    if (problem) return problem;
    const data = { ownerType: 'MOTHER' as const, ownerId, origin: 'PROFESSIONAL' as const, key: exam?.key ?? null, name: name.trim(), period, requestedDate: requested, doneDate: done, result: orNull(result), notes: orNull(notes) };
    if (exam?.id != null) await db.exams.update(exam.id, data);
    else await db.exams.add(data);
    return null;
  };

  return (
    <FormModal title={exam ? 'Editar exame' : 'Novo exame'} onClose={onClose} onSubmit={submit}>
      <div className="form-grid">
        <TextField label="Exame" value={name} onChange={setName} required autoFocus />
        <SelectField<ExamPeriodKey> label="Período" value={period} onChange={(v) => v && setPeriod(v)} options={EXAM_PERIODS.map((p) => ({ value: p, label: examPeriodLabel[p] }))} />
        <TextField label="Data do pedido" type="date" value={requestedDate} onChange={setRequestedDate} max={today()} />
        <TextField label="Data de realização" type="date" value={doneDate} onChange={setDoneDate} max={today()} />
        <TextAreaField label="Resultado" value={result} onChange={setResult} wide />
        <TextAreaField label="Observações" value={notes} onChange={setNotes} wide />
      </div>
    </FormModal>
  );
}

// Para as telas mostrarem o valor de uma medida do mesmo jeito em toda parte.
// (Só usado para a mãe: o peso da gestante é mostrado com 1 casa decimal; o do bebê, com 3.)
export const measureText = (m: Pick<GrowthMeasurement, 'type' | 'value' | 'value2'>): string => (m.type === 'WEIGHT' ? `${Formats.decimal(m.value, 1)} kg` : Formats.measurement(m.type, m.value, m.value2));
