// Blocos que as telas da mãe e do bebê têm em comum: atendimentos, alergias e botões de editar/excluir.

import { useState, type ReactNode } from 'react';
import { db } from '../../data/db';
import { Formats } from '../../domain/formats';
import { allergyKindLabel, encounterKindLabel } from '../../domain/labels';
import type { Allergy, Encounter, EncounterKind, OwnerType } from '../../domain/types';
import { ConfirmModal, Empty, OriginBadge } from '../components';
import { AllergyForm, EncounterForm } from '../forms/RecordForms';

/** Botões de editar e excluir de um registro do profissional. */
export function ProActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <span className="row no-print" style={{ gap: '0.25rem' }}>
      <button type="button" className="link" onClick={onEdit}>Editar</button>
      <button type="button" className="link" onClick={onDelete}>Excluir</button>
    </span>
  );
}

export function Multiline({ text }: { text: string }) {
  return <span style={{ whiteSpace: 'pre-wrap' }}>{text}</span>;
}

// --- Atendimentos ---

export function EncountersPanel({ ownerType, ownerId, encounters, defaultKind }: { ownerType: OwnerType; ownerId: number; encounters: Encounter[]; defaultKind?: EncounterKind }) {
  const [dialog, setDialog] = useState<{ kind: 'new' } | { kind: 'edit'; item: Encounter } | { kind: 'delete'; item: Encounter } | null>(null);
  const sorted = [...encounters].sort((a, b) => (a.date < b.date ? 1 : -1));
  const part = (label: string, text: string | null | undefined): ReactNode =>
    text ? (
      <div>
        <strong>{label}</strong> <Multiline text={text} />
      </div>
    ) : null;

  return (
    <div className="stack">
      <div className="row-between">
        <h2>Atendimentos</h2>
        <button type="button" className="primary no-print" onClick={() => setDialog({ kind: 'new' })}>Novo atendimento</button>
      </div>
      {sorted.length === 0 && <Empty>Nenhum atendimento registrado.</Empty>}
      {sorted.map((e) => (
        <article key={e.id} className="card stack-sm">
          <div className="row-between">
            <div className="row">
              <strong>{Formats.date(e.date)}</strong>
              <span className="muted">{encounterKindLabel[e.kind]}</span>
              {e.professional && <span className="muted">· {e.professional}</span>}
            </div>
            <ProActions onEdit={() => setDialog({ kind: 'edit', item: e })} onDelete={() => setDialog({ kind: 'delete', item: e })} />
          </div>
          {part('Queixa e história:', e.subjective)}
          {part('Exame e medidas:', e.objective)}
          {part('Avaliação:', e.assessment)}
          {part('Conduta e orientações:', e.plan)}
          {e.returnDate && <div className="small muted">Retorno em {Formats.date(e.returnDate)}</div>}
        </article>
      ))}
      {dialog?.kind === 'new' && <EncounterForm ownerType={ownerType} ownerId={ownerId} defaultKind={defaultKind} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <EncounterForm ownerType={ownerType} ownerId={ownerId} encounter={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmModal
          title="Excluir atendimento"
          confirmLabel="Excluir"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await db.encounters.delete(dialog.item.id!);
            setDialog(null);
          }}
        >
          <p>Excluir o atendimento de {Formats.date(dialog.item.date)}? Isso não pode ser desfeito.</p>
        </ConfirmModal>
      )}
    </div>
  );
}

// --- Alergias ---

export function AllergiesCard({ ownerType, ownerId, allergies }: { ownerType: OwnerType; ownerId: number; allergies: Allergy[] }) {
  const [dialog, setDialog] = useState<{ kind: 'new' } | { kind: 'edit'; item: Allergy } | { kind: 'delete'; item: Allergy } | null>(null);
  return (
    <section className="card">
      <div className="row-between">
        <h3>Alergias</h3>
        <button type="button" className="no-print" onClick={() => setDialog({ kind: 'new' })}>Adicionar</button>
      </div>
      {allergies.length === 0 ? (
        <p className="muted">Nenhuma alergia registrada.</p>
      ) : (
        <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.1rem' }}>
          {allergies.map((a) => (
            <li key={a.id}>
              <strong>{a.name}</strong> <span className="muted">({allergyKindLabel[a.kind]})</span>
              {a.reaction && <> — {a.reaction}</>} <OriginBadge origin={a.origin} />
              {a.origin === 'PROFESSIONAL' && <> <ProActions onEdit={() => setDialog({ kind: 'edit', item: a })} onDelete={() => setDialog({ kind: 'delete', item: a })} /></>}
            </li>
          ))}
        </ul>
      )}
      {dialog?.kind === 'new' && <AllergyForm ownerType={ownerType} ownerId={ownerId} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <AllergyForm ownerType={ownerType} ownerId={ownerId} allergy={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmModal
          title="Excluir alergia"
          confirmLabel="Excluir"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await db.allergies.delete(dialog.item.id!);
            setDialog(null);
          }}
        >
          <p>Excluir a alergia “{dialog.item.name}”?</p>
        </ConfirmModal>
      )}
    </section>
  );
}
