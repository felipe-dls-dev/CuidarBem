# Regras clínicas usadas pelo app

> **Pendente de revisão por profissional de saúde.** Cada regra abaixo usa um limiar publicado; nenhuma foi criada pelo app.
> Antes de uso assistencial, um profissional deve conferir limiares, textos e níveis (Prioridade / Atenção / Informação).
> O código está em `src/domain/` e cada regra tem teste em `alerts.test.ts`, `growth.test.ts` e `neonatal.test.ts`.

## Bebê

| Sinal | Nível | Regra | Fonte |
| --- | --- | --- | --- |
| Prematuridade | Informação | IG < 37 semanas; classes: extremo < 28, muito 28–31+6, moderado 32–33+6, tardio 34–36+6 | OMS |
| Baixo peso ao nascer | Informação | < 2.500 g (muito baixo < 1.500; extremo < 1.000) | OMS |
| Apgar de 5º minuto < 7 | Informação | — | Apgar |
| Perímetro cefálico fora de −2 a +2 z | Prioridade | z na curva OMS, idade corrigida | Caderneta da Criança / OMS |
| Peso ou comprimento z < −3 | Prioridade | idem | Caderneta da Criança / OMS |
| Peso ou comprimento z de −3 a −2; peso z > +2 | Atenção | idem | Caderneta da Criança / OMS |
| Perda ≥ 10% do peso de nascimento | Prioridade | menor peso nos primeiros 14 dias | Referência clínica corrente (a confirmar pelo revisor) |
| Peso de nascimento não recuperado | Atenção | medida entre 10 e 28 dias abaixo do peso de nascimento | Referência clínica corrente (a confirmar pelo revisor) |
| Febre em < 3 meses | Prioridade | temperatura ≥ 38,0 °C nos últimos 30 dias | Caderneta da Criança |
| Sintoma da família com sinal de gravidade | Atenção / Prioridade | regras de `attentionSigns` (febre em bebê pequeno e dificuldade para respirar = Prioridade) | Caderneta da Criança |
| Fezes claras (esbranquiçadas) | Prioridade | registro nos últimos 30 dias | Caderneta da Criança |
| Triagem neonatal alterada | Prioridade | status “alterado” cadastrado | Triagem neonatal |
| Teste do pezinho sem resultado | Atenção | > 30 dias de vida e sem resultado | PNTN |
| Vacinas “sem registro após o prazo” | Atenção | 30 dias depois da data prevista no calendário simplificado | PNI |
| Perguntas da família sem resposta | Informação | — | — |

Curva de crescimento: tabelas LMS da OMS (0–24 meses), escore z = ((v/M)^L − 1)/(L·S), percentil pela normal padrão; valores
entre meses por **interpolação linear** dos parâmetros. Faixas de leitura como na Caderneta da Criança (peso e
comprimento: < −3 muito baixo; −3 a −2 baixo; −2 a +2 adequado; > +2 elevado só no peso. PC: fora de ±2 merece avaliação).

Idade corrigida (< 37 semanas): data de nascimento corrigida = nascimento + (280 − IG em dias). Medida antes disso fica
**fora da curva** (`BEFORE_TERM`).

## Mãe

| Sinal | Nível | Regra | Fonte |
| --- | --- | --- | --- |
| Pressão alta na gestação | Prioridade | última pressão dos últimos 30 dias ≥ 140×90 mmHg; ≥ 160×110 mmHg é descrita como urgência | Caderneta Brasileira da Gestante (2026) |
| BCF fora de 120–160 bpm | Atenção | última medida dos últimos 30 dias | Cadernos de Atenção Básica nº 32 |
| Glicemia acima da meta | Atenção | medidas da última semana acima da meta **cadastrada pelo profissional** para o momento; sem meta, sem alerta | Metas definidas pela equipe |
| Gestação com 41 semanas ou mais | Atenção | pela DPP | Prática obstétrica (a confirmar pelo revisor) |
| Humor: “precisou de ajuda” nos últimos 14 dias | Prioridade | só se a categoria foi importada | — |
| Vacinas da gestante já na idade, sem registro | Informação | só dTpa (a partir de 20 sem) e VSR (a partir de 28 sem) geram sinal; influenza, covid-19 e hepatite B (qualquer fase) aparecem apenas no quadro de vacinas | Caderneta Brasileira da Gestante (2026) |
| Exames pedidos sem resultado | Informação | — | — |
| Gestação de alto risco | Informação | classificação do profissional | — |
| Perguntas da paciente sem resposta | Informação | — | — |

## O que o app **não** faz

Não calcula risco, não sugere conduta, não classifica ganho de peso gestacional por IMC, não avalia altura uterina contra
curva, não substitui Fenton/INTERGROWTH-21st para prematuros, não interpreta exames. O profissional decide.
