// Peças de interface usadas por todas as telas.

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { alertLevelLabel, type Alert, type AlertLevel } from '../domain/alerts';
import { originLabel, type Origin } from '../domain/types';
import { href } from './router';

// --- Janela de diálogo ---

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onClose(); }} style={wide ? { maxWidth: 'min(980px, 96vw)' } : undefined}>
      <div className="dialog-head">
        <h2 id={titleId}>{title}</h2>
        <button type="button" onClick={onClose} aria-label="Fechar">✕</button>
      </div>
      <div className="dialog-body">{children}</div>
      {footer && <div className="dialog-foot">{footer}</div>}
    </dialog>
  );
}

/** Confirmação de algo que não dá para desfazer. */
export function ConfirmModal({ title, children, confirmLabel, onConfirm, onClose, confirmDisabled }: { title: string; children: ReactNode; confirmLabel: string; onConfirm: () => void | Promise<void>; onClose: () => void; confirmDisabled?: boolean }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose}>Cancelar</button>
          <button type="button" className="danger" disabled={confirmDisabled} onClick={() => void onConfirm()}>{confirmLabel}</button>
        </>
      }
    >
      {children}
    </Modal>
  );
}

// --- Campos de formulário ---

interface FieldProps {
  label: string;
  hint?: string;
  wide?: boolean;
  required?: boolean;
}

function Field({ label, hint, wide, required, id, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={`field${wide ? ' wide' : ''}`}>
      <label htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

export function TextField({ label, value, onChange, type = 'text', ...rest }: FieldProps & { value: string; onChange: (v: string) => void; type?: 'text' | 'date' | 'time' | 'tel' | 'password' | 'search'; placeholder?: string; autoFocus?: boolean; max?: string }) {
  const id = useId();
  return (
    <Field {...rest} label={label} id={id}>
      <input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={rest.placeholder} autoFocus={rest.autoFocus} max={rest.max} required={rest.required} />
    </Field>
  );
}

/** Número digitado como texto (aceita vírgula). O formulário converte ao salvar. */
export function NumberField({ label, value, onChange, unit, ...rest }: FieldProps & { value: string; onChange: (v: string) => void; unit?: string }) {
  const id = useId();
  return (
    <Field {...rest} label={unit ? `${label} (${unit})` : label} id={id}>
      <input id={id} type="text" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function SelectField<T extends string>({ label, value, onChange, options, empty, ...rest }: FieldProps & { value: T | ''; onChange: (v: T | '') => void; options: readonly { value: T; label: string }[]; empty?: string }) {
  const id = useId();
  return (
    <Field {...rest} label={label} id={id}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T | '')}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function TextAreaField({ label, value, onChange, ...rest }: FieldProps & { value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <Field {...rest} label={label} id={id}>
      <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function CheckField({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="check">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <div>
        <label htmlFor={id}>{label}</label>
        {hint && <div className="hint small muted">{hint}</div>}
      </div>
    </div>
  );
}

// --- Etiquetas, avisos, abas ---

export function Badge({ kind = 'neutral', children, title }: { kind?: 'high' | 'attention' | 'info' | 'ok' | 'neutral' | 'family' | 'pro'; children: ReactNode; title?: string }) {
  return (
    <span className={`badge ${kind}`} title={title}>
      {children}
    </span>
  );
}

export function OriginBadge({ origin }: { origin: Origin }) {
  return (
    <Badge kind={origin === 'FAMILY' ? 'family' : 'pro'} title={originLabel[origin]}>
      {origin === 'FAMILY' ? 'Família' : 'Profissional'}
    </Badge>
  );
}

const LEVEL_CLASS: Record<AlertLevel, 'high' | 'attention' | 'info'> = { HIGH: 'high', ATTENTION: 'attention', INFO: 'info' };

export function AlertList({ alerts, empty }: { alerts: Alert[]; empty?: string }) {
  if (alerts.length === 0) return empty ? <p className="muted">{empty}</p> : null;
  return (
    <div className="alerts" role="list">
      {alerts.map((a) => (
        <div key={a.id} className={`alert ${LEVEL_CLASS[a.level]}`} role="listitem">
          <div className="t">
            <Badge kind={LEVEL_CLASS[a.level]}>{alertLevelLabel[a.level]}</Badge>
            <span>{a.title}</span>
          </div>
          {a.detail && <div className="d">{a.detail}</div>}
        </div>
      ))}
    </div>
  );
}

/** Quantos alertas de cada nível, em etiquetas curtas (0 não aparece). */
export function AlertCounts({ alerts }: { alerts: Alert[] }) {
  const high = alerts.filter((a) => a.level === 'HIGH').length;
  const attention = alerts.filter((a) => a.level === 'ATTENTION').length;
  if (high === 0 && attention === 0) return <Badge kind="ok">Sem alertas</Badge>;
  return (
    <>
      {high > 0 && <Badge kind="high">{high} {high === 1 ? 'prioridade' : 'prioridades'}</Badge>}
      {attention > 0 && <Badge kind="attention">{attention} {attention === 1 ? 'atenção' : 'atenções'}</Badge>}
    </>
  );
}

export function Tabs({ tabs, current, hrefFor }: { tabs: { key: string; label: string }[]; current: string; hrefFor: (key: string) => string }) {
  return (
    <nav className="tabs" aria-label="Seções">
      {tabs.map((t) => (
        <a key={t.key} href={hrefFor(t.key)} aria-current={t.key === current ? 'page' : undefined}>
          {t.label}
        </a>
      ))}
    </nav>
  );
}

export function KV({ items }: { items: [string, ReactNode][] }) {
  const shown = items.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false);
  if (shown.length === 0) return <p className="muted">Nada informado.</p>;
  return (
    <dl className="kv">
      {shown.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="stat">
      <div className="v">{value}</div>
      <div className="l">{label}</div>
      {note && <div className="small" style={{ marginTop: 4 }}>{note}</div>}
    </div>
  );
}

export const Notice = ({ children }: { children: ReactNode }) => <div className="notice">{children}</div>;

export function PatientLink({ kind, id, children }: { kind: 'mother' | 'baby'; id: number; children: ReactNode }) {
  return <a href={kind === 'mother' ? href.mother(id) : href.baby(id)}>{children}</a>;
}
