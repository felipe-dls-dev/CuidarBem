// Crescimento sobre as curvas da OMS: z-score, percentil, idade corrigida e linhas da tabela. Tudo fictício.

import { describe, expect, it } from 'vitest';
import { curveAge, curveRows, growthRows, lmsAt, normalCdf, percentileText, positionOf, readZ, valueAtZ, zCurves, zScore, zText } from './growth';
import type { Baby, GrowthMeasurement } from './types';

const baby = (over: Partial<Baby> = {}): Baby => ({ name: 'Bebê Teste', birthDate: '2026-01-01', sex: 'FEMALE', createdAt: 0, ...over });
const weight = (date: string, value: number, origin: GrowthMeasurement['origin'] = 'FAMILY'): GrowthMeasurement => ({ ownerType: 'BABY', ownerId: 1, origin, date, type: 'WEIGHT', value });

describe('método LMS da OMS', () => {
  it('a mediana tem z zero e percentil 50', () => {
    const rows = curveRows('WEIGHT', 'MALE');
    const lms = lmsAt(rows, 12);
    expect(lms.M).toBeCloseTo(9.6479, 4); // tabela da OMS: menino, 12 meses
    expect(zScore(lms, lms.M)).toBeCloseTo(0, 10);
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
  });

  it('bate com os valores publicados da OMS (menina, nascimento, -2 DP ≈ 2,4 kg)', () => {
    const lms = lmsAt(curveRows('WEIGHT', 'FEMALE'), 0);
    expect(valueAtZ(lms, -2)).toBeCloseTo(2.394, 2);
    expect(valueAtZ(lms, 0)).toBeCloseTo(3.2322, 4);
  });

  it('z e valor são inversos', () => {
    const lms = lmsAt(curveRows('HEIGHT', 'MALE'), 7.5);
    for (const z of [-3, -2, -0.5, 0, 1.2, 2, 3]) expect(zScore(lms, valueAtZ(lms, z))).toBeCloseTo(z, 8);
  });

  it('percentis conhecidos da normal', () => {
    expect(normalCdf(1.6449) * 100).toBeCloseTo(95, 1);
    expect(normalCdf(-1.8808) * 100).toBeCloseTo(3, 1);
  });

  it('interpola entre os meses', () => {
    const rows = curveRows('WEIGHT', 'MALE');
    const half = lmsAt(rows, 1.5);
    expect(half.M).toBeCloseTo((rows[1][2] + rows[2][2]) / 2, 6);
    // Fora da tabela, usa a ponta.
    expect(lmsAt(rows, 99).M).toBeCloseTo(rows[24][2], 6);
  });

  it('desenha as cinco linhas z do mês 0 ao 24, em ordem crescente', () => {
    const curves = zCurves('WEIGHT', 'FEMALE');
    expect(curves).toHaveLength(25);
    for (const c of curves) expect(c.values).toEqual([...c.values].sort((a, b) => a - b));
  });
});

describe('idade na curva', () => {
  it('bebê a termo usa a idade cronológica', () => {
    const age = curveAge(baby({ gestationalWeeksAtBirth: 39 }), '2026-04-01');
    expect(age.corrected).toBe(false);
    expect(age.months).toBeCloseTo(90 / 30.4375, 6);
  });

  it('prematuro usa a idade corrigida, contando os dias da idade gestacional', () => {
    // 33+1 = 232 dias; faltaram 48 dias. 100 dias de vida => 52 dias corrigidos.
    const age = curveAge(baby({ gestationalWeeksAtBirth: 33, gestationalDaysAtBirth: 1 }), '2026-04-11');
    expect(age.corrected).toBe(true);
    expect(age.chronologicalDays).toBe(100);
    expect(age.months).toBeCloseTo(52 / 30.4375, 6);
  });

  it('sem idade gestacional, não corrige', () => {
    expect(curveAge(baby(), '2026-04-01').corrected).toBe(false);
  });
});

describe('posição de uma medida', () => {
  it('fica nula fora da tabela e para valores inválidos', () => {
    expect(positionOf('WEIGHT', 'FEMALE', -0.1, 3)).toBeNull();
    expect(positionOf('WEIGHT', 'FEMALE', 25, 3)).toBeNull();
    expect(positionOf('WEIGHT', 'FEMALE', 3, 0)).toBeNull();
  });

  it('a mediana do mês 6 está no percentil 50', () => {
    const median = curveRows('WEIGHT', 'FEMALE')[6][2];
    expect(positionOf('WEIGHT', 'FEMALE', 6, median)!.percentile).toBeCloseTo(50, 3);
  });
});

describe('tabela de crescimento', () => {
  it('calcula z, percentil, variação e ganho diário', () => {
    const rows = growthRows(baby({ gestationalWeeksAtBirth: 39 }), 'WEIGHT', [weight('2026-02-01', 4.2), weight('2026-03-03', 5.2)]);
    expect(rows).toHaveLength(2);
    expect(rows[0].status).toBe('OK');
    expect(rows[0].gramsPerDay).toBeNull();
    expect(rows[1].daysSincePrevious).toBe(30);
    expect(rows[1].gramsPerDay).toBeCloseTo(1000 / 30, 6);
    expect(rows[1].deltaZ).toBeCloseTo(rows[1].z! - rows[0].z!, 10);
    expect(rows[1].percentile).toBeGreaterThan(0);
    expect(rows[1].percentile).toBeLessThan(100);
  });

  it('inclui o peso do nascimento do cadastro, no dia 0', () => {
    const rows = growthRows(baby({ birthWeightG: 3200, gestationalWeeksAtBirth: 39 }), 'WEIGHT', [weight('2026-02-01', 4.2)]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ atBirth: true, date: '2026-01-01', value: 3.2, origin: 'PROFESSIONAL', status: 'OK' });
    expect(rows[0].percentile).toBeGreaterThan(10);
  });

  it('uma medida do dia do nascimento vale mais que o cadastro (não repete o ponto)', () => {
    const rows = growthRows(baby({ birthWeightG: 3200 }), 'WEIGHT', [weight('2026-01-01', 3.25)]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ atBirth: false, value: 3.25 });
  });

  it('prematuro: medida antes do termo corrigido não vai para a curva da OMS', () => {
    const preterm = baby({ gestationalWeeksAtBirth: 33, gestationalDaysAtBirth: 1, birthWeightG: 2050 });
    const rows = growthRows(preterm, 'WEIGHT', [weight('2026-01-21', 2.2), weight('2026-03-17', 3.7)]);
    expect(rows[0]).toMatchObject({ atBirth: true, status: 'BEFORE_TERM', z: null, corrected: true });
    expect(rows[1]).toMatchObject({ status: 'BEFORE_TERM', z: null }); // dia 20: ainda 28 dias antes do termo
    expect(rows[2]).toMatchObject({ status: 'OK', corrected: true }); // dia 75: 27 dias corrigidos
    expect(rows[2].z).not.toBeNull();
  });

  it('a mesma medida cai mais baixa na curva se não corrigir a idade', () => {
    const date = '2026-03-17';
    const corrected = growthRows(baby({ gestationalWeeksAtBirth: 33, gestationalDaysAtBirth: 1 }), 'WEIGHT', [weight(date, 3.7)])[0];
    const naive = growthRows(baby(), 'WEIGHT', [weight(date, 3.7)])[0];
    expect(corrected.z!).toBeGreaterThan(naive.z!);
  });

  it('sem o sexo, não calcula posição', () => {
    const rows = growthRows(baby({ sex: null }), 'WEIGHT', [weight('2026-02-01', 4.2)]);
    expect(rows[0]).toMatchObject({ status: 'NO_SEX', z: null, percentile: null });
  });

  it('depois dos 24 meses, não calcula posição', () => {
    const rows = growthRows(baby(), 'WEIGHT', [weight('2028-06-01', 13)]);
    expect(rows[0].status).toBe('AFTER_RANGE');
  });

  it('ignora medidas de outro tipo e valores zerados', () => {
    const other: GrowthMeasurement = { ...weight('2026-02-01', 55), type: 'HEIGHT' };
    expect(growthRows(baby(), 'WEIGHT', [other, weight('2026-02-02', 0)])).toHaveLength(0);
  });
});

describe('leitura do escore z', () => {
  it('peso: faixas da Caderneta da Criança', () => {
    expect(readZ('WEIGHT', -3.2).level).toBe('ALERT');
    expect(readZ('WEIGHT', -2.5).level).toBe('ATTENTION');
    expect(readZ('WEIGHT', -2).level).toBe('ADEQUATE');
    expect(readZ('WEIGHT', 0).level).toBe('ADEQUATE');
    expect(readZ('WEIGHT', 2).level).toBe('ADEQUATE');
    expect(readZ('WEIGHT', 2.1).level).toBe('ATTENTION');
  });

  it('comprimento: só tem faixa para baixo', () => {
    expect(readZ('HEIGHT', -3.1).level).toBe('ALERT');
    expect(readZ('HEIGHT', -2.1).level).toBe('ATTENTION');
    expect(readZ('HEIGHT', 2.9).level).toBe('ADEQUATE');
  });

  it('perímetro cefálico: fora de -2 a +2 merece avaliação', () => {
    expect(readZ('HEAD_CIRCUMFERENCE', -2.1).level).toBe('ALERT');
    expect(readZ('HEAD_CIRCUMFERENCE', 2.1).level).toBe('ALERT');
    expect(readZ('HEAD_CIRCUMFERENCE', 1.9).level).toBe('ADEQUATE');
  });

  it('formata percentil e z em texto', () => {
    expect(percentileText(50.2)).toBe('p50');
    expect(percentileText(3.04)).toBe('p3');
    expect(percentileText(0.04)).toBe('< p0,1');
    expect(percentileText(99.95)).toBe('> p99,9');
    expect(zText(-2.347)).toBe('−2,35');
    expect(zText(0)).toBe('0,00');
    expect(zText(1.5)).toBe('+1,50');
    expect(zText(-5)).toBe('< −4');
  });
});
