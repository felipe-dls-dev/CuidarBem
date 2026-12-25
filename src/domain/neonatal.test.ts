// Dados do nascimento: classificação da idade gestacional, peso ao nascer e idade corrigida. Tudo fictício.

import { describe, expect, it } from 'vitest';
import { ageSummary, ageText, apgarNote, classifyBirthWeight, classifyGa, correctedBirthDate, describeGa, gaAtBirthFromDue, gaDays, isPreterm, shortGa } from './neonatal';

describe('idade gestacional', () => {
  it('conta semanas e dias', () => {
    expect(gaDays({ gestationalWeeksAtBirth: 33, gestationalDaysAtBirth: 1 })).toBe(232);
    expect(gaDays({ gestationalWeeksAtBirth: 39 })).toBe(273);
    expect(gaDays({})).toBeNull();
  });

  it('descreve do jeito que a equipe escreve', () => {
    expect(describeGa({ gestationalWeeksAtBirth: 34, gestationalDaysAtBirth: 2 })).toBe('34 semanas e 2 dias');
    expect(describeGa({ gestationalWeeksAtBirth: 39 })).toBe('39 semanas');
    expect(shortGa({ gestationalWeeksAtBirth: 34, gestationalDaysAtBirth: 2 })).toBe('34+2');
    expect(shortGa({ gestationalWeeksAtBirth: 40, gestationalDaysAtBirth: 0 })).toBe('40');
    expect(describeGa({})).toBeNull();
  });

  it.each([
    [26, 'EXTREME_PRETERM'],
    [28, 'VERY_PRETERM'],
    [31, 'VERY_PRETERM'],
    [32, 'MODERATE_PRETERM'],
    [33, 'MODERATE_PRETERM'],
    [34, 'LATE_PRETERM'],
    [36, 'LATE_PRETERM'],
    [37, 'EARLY_TERM'],
    [38, 'EARLY_TERM'],
    [39, 'TERM'],
    [40, 'TERM'],
    [41, 'LATE_TERM'],
    [42, 'POST_TERM'],
  ] as const)('classifica %i semanas como %s', (weeks, expected) => {
    expect(classifyGa({ gestationalWeeksAtBirth: weeks })).toBe(expected);
  });

  it('prematuro é menos de 37 semanas completas', () => {
    expect(isPreterm({ gestationalWeeksAtBirth: 36, gestationalDaysAtBirth: 6 })).toBe(true);
    expect(isPreterm({ gestationalWeeksAtBirth: 37, gestationalDaysAtBirth: 0 })).toBe(false);
    expect(isPreterm({})).toBe(false);
  });

  it('calcula a idade gestacional ao nascer a partir da DPP', () => {
    // DPP 2026-09-16, nasceu 2026-07-30: 48 dias antes da DPP = 232 dias = 33+1.
    expect(gaAtBirthFromDue('2026-09-16', '2026-07-30')).toEqual({ weeks: 33, days: 1 });
    expect(gaAtBirthFromDue('2026-09-16', '2026-09-16')).toEqual({ weeks: 40, days: 0 });
    // Uma DPP de outra gestação (anos de diferença) não serve.
    expect(gaAtBirthFromDue('2024-01-01', '2026-07-30')).toBeNull();
  });
});

describe('peso ao nascer', () => {
  it('classifica pelos limites da OMS', () => {
    expect(classifyBirthWeight(999)).toBe('EXTREME_LOW');
    expect(classifyBirthWeight(1000)).toBe('VERY_LOW');
    expect(classifyBirthWeight(1499)).toBe('VERY_LOW');
    expect(classifyBirthWeight(1500)).toBe('LOW');
    expect(classifyBirthWeight(2499)).toBe('LOW');
    expect(classifyBirthWeight(2500)).toBeNull();
    expect(classifyBirthWeight(null)).toBeNull();
  });

  it('descreve o Apgar', () => {
    expect(apgarNote(9)).toMatch(/esperado/);
    expect(apgarNote(5)).toMatch(/Abaixo de 7/);
    expect(apgarNote(2)).toMatch(/Abaixo de 4/);
    expect(apgarNote(undefined)).toBeNull();
  });
});

describe('idade', () => {
  it('escreve a idade em texto', () => {
    expect(ageText('2026-12-01', '2026-12-13')).toBe('12 dias');
    expect(ageText('2026-12-01', '2026-12-02')).toBe('1 dia');
    expect(ageText('2026-09-01', '2026-12-13')).toBe('3 meses e 12 dias');
    expect(ageText('2026-09-01', '2026-12-01')).toBe('3 meses');
    expect(ageText('2025-10-01', '2026-12-13')).toBe('1 ano e 2 meses');
  });

  it('a idade corrigida desconta o que faltou para 40 semanas', () => {
    // Nasceu com 33+1 (232 dias): faltavam 48 dias para as 40 semanas.
    const baby = { birthDate: '2026-07-30', gestationalWeeksAtBirth: 33, gestationalDaysAtBirth: 1 };
    expect(correctedBirthDate(baby)).toBe('2026-09-16');
    const age = ageSummary(baby, '2026-12-25');
    expect(age.chronological).toBe('4 meses e 25 dias');
    expect(age.corrected).toBe('3 meses e 9 dias');
  });

  it('antes do termo, diz quantos dias faltam', () => {
    const baby = { birthDate: '2026-12-01', gestationalWeeksAtBirth: 33, gestationalDaysAtBirth: 0 };
    expect(ageSummary(baby, '2026-12-11').corrected).toBe('faltam 39 dias para completar 40 semanas');
  });

  it('bebê a termo não tem idade corrigida', () => {
    const baby = { birthDate: '2026-09-01', gestationalWeeksAtBirth: 39, gestationalDaysAtBirth: 3 };
    expect(correctedBirthDate(baby)).toBeNull();
    expect(ageSummary(baby, '2026-12-01').corrected).toBeNull();
  });

  it('sem idade gestacional informada, não corrige', () => {
    expect(correctedBirthDate({ birthDate: '2026-09-01' })).toBeNull();
  });
});
