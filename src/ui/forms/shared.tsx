// Peças comuns dos formulários: janela com botão de salvar e erro sempre visível, e leitura de números digitados.

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Formats } from '../../domain/formats';
import { Modal } from '../components';

/**
 * Janela de formulário. `onSubmit` devolve o texto do problema (e a janela fica aberta) ou null quando gravou.
 * O erro aparece no rodapé, que não rola junto com o formulário.
 */
export function FormModal({ title, onClose, onSubmit, submitLabel = 'Salvar', wide, children }: { title: string; onClose: () => void; onSubmit: () => Promise<string | null>; submitLabel?: string; wide?: boolean; children: ReactNode }) {
  const formId = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const problem = await onSubmit();
      if (problem) {
        setError(problem);
        setBusy(false);
      } else {
        onClose();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      wide={wide}
      footer={
        <>
          {error && (
            <div className="error" role="alert" style={{ flex: '1 1 100%' }}>
              {error}
            </div>
          )}
          <button type="button" onClick={onClose}>Cancelar</button>
          <button type="submit" form={formId} className="primary" disabled={busy}>{submitLabel}</button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate>
        {children}
      </form>
    </Modal>
  );
}

/** Lê números digitados (com vírgula), conferindo faixa. Junta os problemas para mostrar todos de uma vez. */
export function makeChecker() {
  const errors: string[] = [];
  const text = (value: string): string | null => (value.trim() === '' ? null : value.trim());
  const range = (value: number, label: string, min: number, max: number, unit: string): boolean => {
    if (value < min || value > max) {
      errors.push(`${label}: use um valor entre ${Formats.decimal(min, min % 1 === 0 ? 0 : 1)} e ${Formats.decimal(max, max % 1 === 0 ? 0 : 1)}${unit ? ` ${unit}` : ''}.`);
      return false;
    }
    return true;
  };
  return {
    errors,
    text,
    /** Número decimal opcional. */
    num(value: string, label: string, min: number, max: number, unit = ''): number | null {
      if (value.trim() === '') return null;
      const n = Formats.parseDecimal(value);
      if (n === null) {
        errors.push(`${label}: número inválido.`);
        return null;
      }
      return range(n, label, min, max, unit) ? n : null;
    },
    /** Inteiro opcional. */
    int(value: string, label: string, min: number, max: number, unit = ''): number | null {
      if (value.trim() === '') return null;
      const n = Formats.parseInt(value);
      if (n === null) {
        errors.push(`${label}: use um número inteiro.`);
        return null;
      }
      return range(n, label, min, max, unit) ? n : null;
    },
    /** Gramas: aceita "3450" e "3.450". */
    grams(value: string, label: string, min: number, max: number): number | null {
      const cleaned = /^\d{1,3}(\.\d{3})+$/.test(value.trim()) ? value.trim().replace(/\./g, '') : value;
      return this.int(cleaned, label, min, max, 'g');
    },
    date(value: string, label: string, opts: { required?: boolean; notAfter?: string } = {}): string | null {
      if (value.trim() === '') {
        if (opts.required) errors.push(`${label}: informe a data.`);
        return null;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
        errors.push(`${label}: data inválida.`);
        return null;
      }
      if (opts.notAfter && value > opts.notAfter) {
        errors.push(`${label}: a data não pode estar no futuro.`);
        return null;
      }
      return value;
    },
    problem(): string | null {
      return errors.length === 0 ? null : errors.join(' ');
    },
  };
}

/** Vazio vira null; texto é aparado. */
export const orNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());
