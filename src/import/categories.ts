// O que pode ser importado do Crescer Bem, em categorias que o profissional liga e desliga.
//
// Princípio: coletar o mínimo necessário. Só entra o que tem uso clínico. O arquivo da família traz também coisas íntimas
// (cartas ao bebê, visitas, nomes, plano de parto, lista da maternidade, fotos, diário de momentos): nada disso é lido.
// O humor da mãe é um diário pessoal que o próprio Crescer Bem mantém fora do PDF e dos links; por isso vem DESLIGADO e
// só deve ser ligado se a paciente autorizou.

import type { SourceTable } from './crescerBem';

export const CATEGORY_KEYS = ['growth', 'vaccines', 'appointments', 'symptoms', 'feeding', 'sleepDiapers', 'medications', 'allergies', 'development', 'questions', 'pregnancy', 'glucose', 'exams', 'mood'] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export interface Category {
  key: CategoryKey;
  label: string;
  hint: string;
  defaultOn: boolean;
  /** Dado íntimo: aparece destacado e desligado. */
  sensitive?: boolean;
  sources: SourceTable[];
}

export const CATEGORIES: readonly Category[] = [
  { key: 'growth', label: 'Crescimento e medidas', hint: 'Peso, altura e perímetro cefálico do bebê; pressão, altura uterina e batimentos no pré-natal.', defaultOn: true, sources: ['growth'] },
  { key: 'vaccines', label: 'Vacinas', hint: 'Do bebê e da gestante, com lote e local quando a família anotou.', defaultOn: true, sources: ['vaccines'] },
  { key: 'appointments', label: 'Consultas', hint: 'Consultas agendadas e realizadas que a família anotou.', defaultOn: true, sources: ['appointments'] },
  { key: 'symptoms', label: 'Sintomas e temperatura', hint: 'Febre, tosse, vômito e outros sintomas, com intensidade e o que a família fez.', defaultOn: true, sources: ['healthEvents', 'temperatures'] },
  { key: 'feeding', label: 'Alimentação', hint: 'Mamadas, fórmula e introdução alimentar.', defaultOn: true, sources: ['feedings'] },
  { key: 'sleepDiapers', label: 'Sono e fraldas', hint: 'Períodos de sono e trocas de fralda (inclui cor das fezes).', defaultOn: true, sources: ['sleeps', 'diapers'] },
  { key: 'medications', label: 'Medicamentos', hint: 'Doses agendadas e dadas.', defaultOn: true, sources: ['medications'] },
  { key: 'allergies', label: 'Alergias', hint: 'Alergias e intolerâncias anotadas.', defaultOn: true, sources: ['allergies'] },
  { key: 'development', label: 'Desenvolvimento e dentes', hint: 'Marcos do desenvolvimento e dentes de leite.', defaultOn: true, sources: ['milestones', 'teeth'] },
  { key: 'questions', label: 'Perguntas para a consulta', hint: 'O que a família quer perguntar ao profissional.', defaultOn: true, sources: ['questions'] },
  { key: 'pregnancy', label: 'Gestação', hint: 'Datação (DUM, ultrassom, DPP), número de bebês e peso antes de engravidar.', defaultOn: true, sources: ['pregnancies'] },
  { key: 'glucose', label: 'Glicemia da gestante', hint: 'Medidas feitas em casa e as metas que a mãe cadastrou.', defaultOn: true, sources: ['glucose'] },
  { key: 'exams', label: 'Exames do pré-natal', hint: 'Exames pedidos, datas e resultados como a mãe digitou.', defaultOn: true, sources: ['exams'] },
  {
    key: 'mood',
    label: 'Humor e bem-estar da mãe',
    hint: 'Diário pessoal da mãe. No Crescer Bem ele fica fora do PDF e dos links de compartilhamento. Só importe se ela autorizou.',
    defaultOn: false,
    sensitive: true,
    sources: ['moods'],
  },
];

export const defaultCategories = (): Set<CategoryKey> => new Set(CATEGORIES.filter((c) => c.defaultOn).map((c) => c.key));

/** Categoria a que cada tabela do arquivo pertence. */
export const CATEGORY_OF_SOURCE: Partial<Record<SourceTable, CategoryKey>> = Object.fromEntries(CATEGORIES.flatMap((c) => c.sources.map((s) => [s, c.key] as const)));
