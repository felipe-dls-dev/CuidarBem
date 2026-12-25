// Cadastro de mãe, bebê e gestação.

import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../data/db';
import { currentPregnancy } from '../../data/repo';
import { today } from '../../domain/dates';
import { Formats } from '../../domain/formats';
import { Gestation, datingMethodLabel, type DatingMethod } from '../../domain/gestation';
import { deliveryTypeLabel, gaMethodLabel, screeningLabel, screeningStatusLabel, sexLabel } from '../../domain/labels';
import { gaAtBirthFromDue } from '../../domain/neonatal';
import {
  DELIVERY_TYPES,
  GA_METHODS,
  PREGNANCY_STATUSES,
  SCREENING_KEYS,
  SCREENING_STATUSES,
  SEXES,
  type Baby,
  type DeliveryType,
  type GaMethod,
  type GlucoseTarget,
  type Mother,
  type Pregnancy,
  type PregnancyStatus,
  type Screening,
  type ScreeningKey,
  type ScreeningStatus,
  type Sex,
} from '../../domain/types';
import { CheckField, Notice, NumberField, SelectField, TextAreaField, TextField } from '../components';
import { FormModal, makeChecker, orNull } from './shared';

const str = (v: number | string | null | undefined): string => (v == null ? '' : String(v).replace('.', ','));

// ---------------------------------------------------------------------------
// Mãe
// ---------------------------------------------------------------------------

const TARGET_FIELDS = [
  { moment: 'FASTING', label: 'Jejum' },
  { moment: 'AFTER_1H', label: '1 h após a refeição' },
  { moment: 'AFTER_2H', label: '2 h após a refeição' },
] as const;

export function MotherForm({ mother, onClose, onSaved }: { mother?: Mother; onClose: () => void; onSaved?: (id: number) => void }) {
  const [name, setName] = useState(mother?.name ?? '');
  const [birthDate, setBirthDate] = useState(mother?.birthDate ?? '');
  const [phone, setPhone] = useState(mother?.phone ?? '');
  const [recordNumber, setRecordNumber] = useState(mother?.recordNumber ?? '');
  const [bloodType, setBloodType] = useState(mother?.bloodType ?? '');
  const [height, setHeight] = useState(str(mother?.heightCm));
  const [gravida, setGravida] = useState(str(mother?.gravida));
  const [para, setPara] = useState(str(mother?.para));
  const [cesareans, setCesareans] = useState(str(mother?.cesareans));
  const [abortions, setAbortions] = useState(str(mother?.abortions));
  const [comorbidities, setComorbidities] = useState(mother?.comorbidities ?? '');
  const [medicationsInUse, setMedicationsInUse] = useState(mother?.medicationsInUse ?? '');
  const [notes, setNotes] = useState(mother?.notes ?? '');
  const [targets, setTargets] = useState<Record<string, string>>(() => Object.fromEntries(TARGET_FIELDS.map((t) => [t.moment, str(mother?.glucoseTargets?.find((g) => g.moment === t.moment)?.maxMgdl)])));
  const [consentDate, setConsentDate] = useState(mother?.consentDate ?? '');
  const [consentNote, setConsentNote] = useState(mother?.consentNote ?? '');

  const submit = async (): Promise<string | null> => {
    const c = makeChecker();
    if (name.trim() === '') c.errors.push('Informe o nome da mãe.');
    const data = {
      name: name.trim(),
      birthDate: c.date(birthDate, 'Data de nascimento', { notAfter: today() }),
      phone: orNull(phone),
      recordNumber: orNull(recordNumber),
      bloodType: orNull(bloodType),
      heightCm: c.num(height, 'Altura', 100, 220, 'cm'),
      gravida: c.int(gravida, 'Gestações (G)', 0, 30),
      para: c.int(para, 'Partos (P)', 0, 30),
      cesareans: c.int(cesareans, 'Cesáreas', 0, 30),
      abortions: c.int(abortions, 'Abortos', 0, 30),
      comorbidities: orNull(comorbidities),
      medicationsInUse: orNull(medicationsInUse),
      notes: orNull(notes),
      consentDate: c.date(consentDate, 'Data da autorização', { notAfter: today() }),
      consentNote: orNull(consentNote),
    };
    const fromForm: GlucoseTarget[] = [];
    for (const t of TARGET_FIELDS) {
      const v = c.int(targets[t.moment], `Meta de glicemia (${t.label})`, 60, 250, 'mg/dL');
      if (v !== null) fromForm.push({ moment: t.moment, maxMgdl: v });
    }
    const problem = c.problem();
    if (problem) return problem;
    // Metas de outros momentos (vindas da importação) continuam como estavam.
    const kept = (mother?.glucoseTargets ?? []).filter((g) => !TARGET_FIELDS.some((t) => t.moment === g.moment));
    const glucoseTargets = [...fromForm, ...kept];

    if (mother?.id != null) {
      await db.mothers.update(mother.id, { ...data, glucoseTargets });
      onSaved?.(mother.id);
    } else {
      const id = await db.mothers.add({ ...data, glucoseTargets, createdAt: Date.now() });
      onSaved?.(id);
    }
    return null;
  };

  return (
    <FormModal title={mother ? 'Editar mãe' : 'Nova mãe'} onClose={onClose} onSubmit={submit} wide>
      <div className="stack">
        <fieldset>
          <legend>Identificação</legend>
          <div className="form-grid">
            <TextField label="Nome" value={name} onChange={setName} required autoFocus />
            <TextField label="Data de nascimento" type="date" value={birthDate} onChange={setBirthDate} max={today()} />
            <TextField label="Telefone" type="tel" value={phone} onChange={setPhone} />
            <TextField label="Prontuário ou cartão SUS" value={recordNumber} onChange={setRecordNumber} />
            <TextField label="Tipo sanguíneo" value={bloodType} onChange={setBloodType} placeholder="Ex.: O+" />
            <NumberField label="Altura" unit="cm" value={height} onChange={setHeight} />
          </div>
        </fieldset>
        <fieldset>
          <legend>Histórico obstétrico</legend>
          <div className="form-grid">
            <NumberField label="Gestações (G)" value={gravida} onChange={setGravida} hint="Contando a atual, se houver." />
            <NumberField label="Partos (P)" value={para} onChange={setPara} />
            <NumberField label="Cesáreas" value={cesareans} onChange={setCesareans} />
            <NumberField label="Abortos" value={abortions} onChange={setAbortions} />
          </div>
        </fieldset>
        <fieldset>
          <legend>Saúde</legend>
          <div className="form-grid">
            <TextAreaField label="Condições de saúde" value={comorbidities} onChange={setComorbidities} wide hint="Por exemplo: hipertensão, diabetes, tireoide." />
            <TextAreaField label="Medicamentos em uso" value={medicationsInUse} onChange={setMedicationsInUse} wide />
            <TextAreaField label="Observações do profissional" value={notes} onChange={setNotes} wide />
          </div>
        </fieldset>
        <fieldset>
          <legend>Metas de glicemia (mg/dL, valor máximo)</legend>
          <div className="form-grid">
            {TARGET_FIELDS.map((t) => (
              <NumberField key={t.moment} label={t.label} unit="mg/dL" value={targets[t.moment]} onChange={(v) => setTargets((prev) => ({ ...prev, [t.moment]: v }))} />
            ))}
          </div>
          <p className="small muted" style={{ marginTop: '0.5rem' }}>Os alertas de glicemia usam estas metas. Sem meta cadastrada, não há alerta de glicemia.</p>
        </fieldset>
        <fieldset>
          <legend>Autorização para usar os dados</legend>
          <div className="form-grid">
            <TextField label="Data da autorização" type="date" value={consentDate} onChange={setConsentDate} max={today()} />
            <TextAreaField label="O que foi combinado" value={consentNote} onChange={setConsentNote} wide hint="Por exemplo: autorizou importar o arquivo do Crescer Bem, sem o humor." />
          </div>
        </fieldset>
        {mother?.familyNotes && <Notice>Observações que a família escreveu no Crescer Bem ficam na tela da mãe e não são editadas aqui.</Notice>}
      </div>
    </FormModal>
  );
}

// ---------------------------------------------------------------------------
// Bebê
// ---------------------------------------------------------------------------

type ScreeningDraft = { status: ScreeningStatus | ''; date: string };

export function BabyForm({ baby, motherId: presetMother, onClose, onSaved }: { baby?: Baby; motherId?: number | null; onClose: () => void; onSaved?: (id: number) => void }) {
  const mothers = useLiveQuery(() => db.mothers.orderBy('name').toArray(), []);
  const [motherId, setMotherId] = useState<string>(String(baby?.motherId ?? presetMother ?? ''));
  const pregnancies = useLiveQuery(() => (motherId ? db.pregnancies.where('motherId').equals(Number(motherId)).toArray() : Promise.resolve([] as Pregnancy[])), [motherId]);
  const pregnancy = pregnancies ? currentPregnancy(pregnancies) : null;

  const [name, setName] = useState(baby?.name ?? '');
  const [birthDate, setBirthDate] = useState(baby?.birthDate ?? '');
  const [birthTime, setBirthTime] = useState(baby?.birthTime ?? '');
  const [sex, setSex] = useState<Sex | ''>(baby?.sex ?? '');
  const [bloodType, setBloodType] = useState(baby?.bloodType ?? '');
  const [gaWeeks, setGaWeeks] = useState(str(baby?.gestationalWeeksAtBirth));
  const [gaDays, setGaDays] = useState(str(baby?.gestationalDaysAtBirth));
  const [gaMethod, setGaMethod] = useState<GaMethod | ''>(baby?.gaMethod ?? '');
  const [weightG, setWeightG] = useState(str(baby?.birthWeightG));
  const [lengthCm, setLengthCm] = useState(str(baby?.birthLengthCm));
  const [headCm, setHeadCm] = useState(str(baby?.birthHeadCm));
  const [apgar1, setApgar1] = useState(str(baby?.apgar1));
  const [apgar5, setApgar5] = useState(str(baby?.apgar5));
  const [delivery, setDelivery] = useState<DeliveryType | ''>(baby?.deliveryType ?? '');
  const [multiple, setMultiple] = useState(baby?.multipleBirth ?? false);
  const [screenings, setScreenings] = useState<Record<ScreeningKey, ScreeningDraft>>(
    () => Object.fromEntries(SCREENING_KEYS.map((k) => [k, { status: baby?.screenings?.[k]?.status ?? '', date: baby?.screenings?.[k]?.date ?? '' }])) as Record<ScreeningKey, ScreeningDraft>,
  );
  const [neonatalNotes, setNeonatalNotes] = useState(baby?.neonatalNotes ?? '');
  const [notes, setNotes] = useState(baby?.notes ?? '');
  const [closePregnancy, setClosePregnancy] = useState(true);
  const [fillMessage, setFillMessage] = useState<string | null>(null);

  const fillFromDue = () => {
    if (!pregnancy) return;
    const ga = birthDate ? gaAtBirthFromDue(pregnancy.dueDate, birthDate) : null;
    if (!ga) {
      setFillMessage(birthDate ? 'Com a DPP cadastrada, a idade gestacional ao nascer ficaria fora de 22 a 43 semanas. Confira a DPP e a data de nascimento.' : 'Informe a data de nascimento primeiro.');
      return;
    }
    setGaWeeks(String(ga.weeks));
    setGaDays(String(ga.days));
    setFillMessage(`Calculado: ${ga.weeks} semanas e ${ga.days} dias, a partir da DPP ${Formats.date(pregnancy.dueDate)}. Confira com a data da última menstruação ou o ultrassom e com o exame do recém-nascido.`);
  };

  const isNew = baby?.id == null;
  const offerClose = isNew && pregnancy?.status === 'ACTIVE';

  const submit = async (): Promise<string | null> => {
    const c = makeChecker();
    if (name.trim() === '') c.errors.push('Informe o nome do bebê.');
    const birth = c.date(birthDate, 'Data de nascimento', { required: true, notAfter: today() });
    const weeks = c.int(gaWeeks, 'Semanas de gestação ao nascer', 20, 44);
    const days = c.int(gaDays, 'Dias de gestação ao nascer', 0, 6);
    if (weeks === null && days !== null) c.errors.push('Informe também as semanas de gestação ao nascer.');
    if (weeks !== null && gaMethod === '') c.errors.push('Informe como a idade gestacional foi obtida (DUM, ultrassom ou exame do recém-nascido).');
    const screeningData: Partial<Record<ScreeningKey, Screening>> = {};
    for (const key of SCREENING_KEYS) {
      const draft = screenings[key];
      if (draft.status === '') continue;
      screeningData[key] = {
        status: draft.status,
        date: c.date(draft.date, `${screeningLabel[key]}: data`, { notAfter: today() }),
        note: baby?.screenings?.[key]?.note ?? null,
      };
    }
    const data = {
      motherId: motherId ? Number(motherId) : null,
      name: name.trim(),
      birthDate: birth ?? '',
      birthTime: orNull(birthTime),
      sex: sex === '' ? null : sex,
      bloodType: orNull(bloodType),
      gestationalWeeksAtBirth: weeks,
      gestationalDaysAtBirth: weeks === null ? null : (days ?? 0),
      gaMethod: weeks === null || gaMethod === '' ? null : gaMethod,
      birthWeightG: c.grams(weightG, 'Peso ao nascer', 300, 8000),
      birthLengthCm: c.num(lengthCm, 'Comprimento ao nascer', 25, 65, 'cm'),
      birthHeadCm: c.num(headCm, 'Perímetro cefálico ao nascer', 18, 45, 'cm'),
      apgar1: c.int(apgar1, 'Apgar no 1º minuto', 0, 10),
      apgar5: c.int(apgar5, 'Apgar no 5º minuto', 0, 10),
      deliveryType: delivery === '' ? null : delivery,
      multipleBirth: multiple,
      screenings: screeningData,
      neonatalNotes: orNull(neonatalNotes),
      notes: orNull(notes),
    };
    const problem = c.problem();
    if (problem) return problem;

    if (baby?.id != null) {
      await db.babies.update(baby.id, data);
      onSaved?.(baby.id);
      return null;
    }
    const id = await db.transaction('rw', db.babies, db.pregnancies, async () => {
      const newId = await db.babies.add({ ...data, createdAt: Date.now() });
      if (offerClose && closePregnancy && pregnancy?.id != null) {
        await db.pregnancies.update(pregnancy.id, { status: 'BORN', endedAt: data.birthDate, babyIds: [...(pregnancy.babyIds ?? []), newId] });
      } else if (pregnancy?.id != null && pregnancy.status === 'BORN' && !(pregnancy.babyIds ?? []).includes(newId)) {
        await db.pregnancies.update(pregnancy.id, { babyIds: [...(pregnancy.babyIds ?? []), newId] });
      }
      return newId;
    });
    onSaved?.(id);
    return null;
  };

  return (
    <FormModal title={baby ? 'Editar bebê' : 'Novo bebê'} onClose={onClose} onSubmit={submit} wide>
      <div className="stack">
        <fieldset>
          <legend>Identificação</legend>
          <div className="form-grid">
            <TextField label="Nome" value={name} onChange={setName} required autoFocus />
            <SelectField<string> label="Mãe" value={motherId} onChange={setMotherId} empty="Sem mãe cadastrada" options={(mothers ?? []).map((m) => ({ value: String(m.id), label: m.name }))} />
            <TextField label="Data de nascimento" type="date" value={birthDate} onChange={setBirthDate} required max={today()} />
            <TextField label="Hora do nascimento" type="time" value={birthTime} onChange={setBirthTime} />
            <SelectField<Sex> label="Sexo" value={sex} onChange={setSex} empty="Não informado" options={SEXES.map((s) => ({ value: s, label: sexLabel[s] }))} hint="Necessário para as curvas de crescimento." />
            <TextField label="Tipo sanguíneo" value={bloodType} onChange={setBloodType} />
          </div>
        </fieldset>

        <fieldset>
          <legend>Nascimento</legend>
          <div className="form-grid">
            <NumberField label="Semanas de gestação ao nascer" value={gaWeeks} onChange={setGaWeeks} hint="Semanas completas (20 a 44)." />
            <NumberField label="Dias além das semanas" value={gaDays} onChange={setGaDays} hint="0 a 6. Ex.: 33 semanas e 1 dia." />
            <SelectField<GaMethod> label="Como a idade gestacional foi obtida" value={gaMethod} onChange={setGaMethod} empty="Selecione" options={GA_METHODS.map((m) => ({ value: m, label: gaMethodLabel[m] }))} />
            <div className="field">
              <span className="label">&nbsp;</span>
              <button type="button" onClick={fillFromDue} disabled={!pregnancy}>Calcular pela DPP da mãe</button>
              {!pregnancy && <span className="hint">Cadastre a gestação da mãe para usar.</span>}
            </div>
            {fillMessage && <div className="wide"><Notice>{fillMessage}</Notice></div>}
            <NumberField label="Peso ao nascer" unit="g" value={weightG} onChange={setWeightG} />
            <NumberField label="Comprimento ao nascer" unit="cm" value={lengthCm} onChange={setLengthCm} />
            <NumberField label="Perímetro cefálico ao nascer" unit="cm" value={headCm} onChange={setHeadCm} />
            <NumberField label="Apgar no 1º minuto" value={apgar1} onChange={setApgar1} />
            <NumberField label="Apgar no 5º minuto" value={apgar5} onChange={setApgar5} />
            <SelectField<DeliveryType> label="Tipo de parto" value={delivery} onChange={setDelivery} empty="Não informado" options={DELIVERY_TYPES.map((d) => ({ value: d, label: deliveryTypeLabel[d] }))} />
            <div className="field wide">
              <CheckField label="Gemelar (gêmeos ou mais)" checked={multiple} onChange={setMultiple} />
            </div>
          </div>
          <p className="small muted" style={{ marginTop: '0.5rem' }}>
            Abaixo de 37 semanas, a curva usa a idade corrigida. Medidas antes das 40 semanas corrigidas não entram na curva da OMS (que começa no termo).
          </p>
        </fieldset>

        <fieldset>
          <legend>Triagens neonatais</legend>
          <div className="stack-sm">
            {SCREENING_KEYS.map((key) => (
              <div key={key} className="form-grid" style={{ gridTemplateColumns: 'minmax(180px, 1.2fr) minmax(140px, 1fr) minmax(140px, 1fr)' }}>
                <div className="field"><span className="label">{screeningLabel[key]}</span></div>
                <SelectField<ScreeningStatus> label="Situação" value={screenings[key].status} onChange={(v) => setScreenings((p) => ({ ...p, [key]: { ...p[key], status: v } }))} empty="Não informado" options={SCREENING_STATUSES.map((s) => ({ value: s, label: screeningStatusLabel[s] }))} />
                <TextField label="Data" type="date" value={screenings[key].date} onChange={(v) => setScreenings((p) => ({ ...p, [key]: { ...p[key], date: v } }))} max={today()} />
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Observações</legend>
          <div className="form-grid">
            <TextAreaField label="Intercorrências neonatais" value={neonatalNotes} onChange={setNeonatalNotes} wide hint="Internação em UTI, icterícia, oxigênio, etc." />
            <TextAreaField label="Observações do profissional" value={notes} onChange={setNotes} wide />
          </div>
        </fieldset>

        {offerClose && (
          <CheckField label="Marcar a gestação atual da mãe como encerrada (nasceu)" checked={closePregnancy} onChange={setClosePregnancy} hint={`Gestação com DPP em ${Formats.date(pregnancy!.dueDate)}. O bebê será ligado a ela.`} />
        )}
      </div>
    </FormModal>
  );
}

// ---------------------------------------------------------------------------
// Gestação
// ---------------------------------------------------------------------------

const STATUS_LABEL: Record<PregnancyStatus, string> = { ACTIVE: 'Em andamento', BORN: 'Terminou em nascimento', ENDED: 'Terminou sem nascimento' };

export function PregnancyForm({ motherId, pregnancy, onClose }: { motherId: number; pregnancy?: Pregnancy; onClose: () => void }) {
  const [status, setStatus] = useState<PregnancyStatus>(pregnancy?.status ?? 'ACTIVE');
  const [babiesCount, setBabiesCount] = useState(String(pregnancy?.babiesCount ?? 1));
  const [method, setMethod] = useState<DatingMethod>(pregnancy?.method ?? 'LMP');
  const [lmp, setLmp] = useState(pregnancy?.lmp ?? '');
  const [usDate, setUsDate] = useState(pregnancy?.ultrasoundDate ?? '');
  const [usWeeks, setUsWeeks] = useState(str(pregnancy?.ultrasoundWeeks));
  const [usDays, setUsDays] = useState(str(pregnancy?.ultrasoundDays));
  const [dueDate, setDueDate] = useState(pregnancy?.dueDate ?? '');
  const [preWeight, setPreWeight] = useState(str(pregnancy?.preWeightKg));
  const [risk, setRisk] = useState<'HABITUAL' | 'HIGH' | ''>(pregnancy?.risk ?? '');
  const [riskNote, setRiskNote] = useState(pregnancy?.riskNote ?? '');
  const [notes, setNotes] = useState(pregnancy?.notes ?? '');

  const input = { method, lmp, ultrasoundDate: usDate, ultrasoundWeeks: usWeeks, ultrasoundDays: usDays, dueDate };
  const resolved = Gestation.resolveDue(input);

  const submit = async (): Promise<string | null> => {
    const c = makeChecker();
    // Gestação já encerrada pode ter datas antigas: a conferência de "mais de 43 semanas até hoje" só vale para a em andamento.
    const dating = status === 'ACTIVE' ? Gestation.datingError(input, today()) : resolved === null ? 'Informe os dados da datação para calcular a data provável do parto.' : null;
    if (dating) c.errors.push(dating);
    const count = c.int(babiesCount, 'Número de bebês', 1, 4);
    const preWeightKg = c.num(preWeight, 'Peso antes da gestação', 30, 250, 'kg');
    const problem = c.problem();
    if (problem) return problem;

    const data = {
      motherId,
      status,
      babiesCount: count ?? 1,
      method,
      lmp: method === 'LMP' ? lmp : (pregnancy?.lmp ?? null),
      ultrasoundDate: method === 'ULTRASOUND' ? usDate : (pregnancy?.ultrasoundDate ?? null),
      ultrasoundWeeks: method === 'ULTRASOUND' ? Number(usWeeks) : (pregnancy?.ultrasoundWeeks ?? null),
      ultrasoundDays: method === 'ULTRASOUND' ? Number(usDays || 0) : (pregnancy?.ultrasoundDays ?? null),
      dueDate: resolved!,
      preWeightKg,
      risk: risk === '' ? null : risk,
      riskNote: orNull(riskNote),
      notes: orNull(notes),
    };
    if (pregnancy?.id != null) await db.pregnancies.update(pregnancy.id, data);
    else await db.pregnancies.add({ ...data, babyIds: [] });
    return null;
  };

  return (
    <FormModal title={pregnancy ? 'Editar gestação' : 'Nova gestação'} onClose={onClose} onSubmit={submit} wide>
      <div className="stack">
        <fieldset>
          <legend>Situação</legend>
          <div className="form-grid">
            <SelectField<PregnancyStatus> label="Situação da gestação" value={status} onChange={(v) => v && setStatus(v)} options={PREGNANCY_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
            <NumberField label="Número de bebês" value={babiesCount} onChange={setBabiesCount} />
            <NumberField label="Peso antes da gestação" unit="kg" value={preWeight} onChange={setPreWeight} />
          </div>
        </fieldset>
        <fieldset>
          <legend>Datação</legend>
          <div className="form-grid">
            <SelectField<DatingMethod> label="Calcular a data provável do parto (DPP) por" value={method} onChange={(v) => v && setMethod(v)} options={(Object.keys(datingMethodLabel) as DatingMethod[]).map((m) => ({ value: m, label: datingMethodLabel[m] }))} wide />
            {method === 'LMP' && <TextField label="Data da última menstruação (DUM)" type="date" value={lmp} onChange={setLmp} max={today()} />}
            {method === 'ULTRASOUND' && (
              <>
                <TextField label="Data do ultrassom" type="date" value={usDate} onChange={setUsDate} max={today()} />
                <NumberField label="Semanas no ultrassom" value={usWeeks} onChange={setUsWeeks} />
                <NumberField label="Dias no ultrassom" value={usDays} onChange={setUsDays} />
              </>
            )}
            {method === 'DUE_DATE' && <TextField label="Data provável do parto" type="date" value={dueDate} onChange={setDueDate} />}
          </div>
          <p style={{ marginTop: '0.6rem' }}>
            {resolved ? (
              <>DPP: <strong>{Formats.date(resolved)}</strong> · hoje: {Gestation.describe(resolved, today())}</>
            ) : (
              <span className="muted">Preencha os dados para ver a DPP.</span>
            )}
          </p>
        </fieldset>
        <fieldset>
          <legend>Risco e observações</legend>
          <div className="form-grid">
            <SelectField<'HABITUAL' | 'HIGH'> label="Classificação de risco" value={risk} onChange={setRisk} empty="Não classificada" options={[{ value: 'HABITUAL', label: 'Risco habitual' }, { value: 'HIGH', label: 'Alto risco' }]} />
            <TextField label="Motivo do risco" value={riskNote} onChange={setRiskNote} />
            <TextAreaField label="Observações" value={notes} onChange={setNotes} wide />
          </div>
        </fieldset>
      </div>
    </FormModal>
  );
}
