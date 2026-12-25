# Cuidar Bem

Prontuário de acompanhamento materno-infantil **para o profissional de saúde**. É a versão profissional do
[Crescer Bem](https://github.com/felipe-dls-dev/CrescerBem_v2): enquanto o Crescer Bem é o diário da família, o Cuidar Bem é onde o profissional cadastra
mães e bebês, **importa o arquivo de cópia de segurança que a mãe gera no Crescer Bem** e analisa a evolução com curvas de
crescimento, idade corrigida de prematuros e sinais de atenção.

> Documento de apoio. Os sinais de atenção usam limiares publicados (OMS, Caderneta da Criança, Caderneta da Gestante, PNI),
> **não diagnosticam** e não substituem o julgamento clínico. Os textos e regras clínicas ainda **aguardam revisão por um
> profissional de saúde** antes de uso assistencial (ver [docs/regras-clinicas.md](docs/regras-clinicas.md)).

## Testar online

**https://felipe-dls-dev.github.io/CuidarBem/** — abre direto no navegador, sem instalar nada. Para experimentar, use os
arquivos fictícios da pasta [exemplos/](exemplos) na tela *Importar do Crescer Bem*.

> **Durante o teste, use só dados fictícios.** Os dados não saem do seu navegador (não há servidor), mas esta é uma versão
> de teste hospedada num endereço compartilhado com outros projetos (`felipe-dls-dev.github.io`) e os textos clínicos ainda
> não foram revisados por um profissional de saúde. Não cadastre nem importe informações de pacientes reais.

## O que faz

- **Cadastro** de mães (identificação, histórico G/P/C/A, comorbidades, medicamentos, metas de glicemia, autorização de uso
  dos dados), gestações (datação por DUM, ultrassom ou DPP; risco habitual/alto) e bebês.
- **Dados do nascimento**: idade gestacional em **semanas e dias** e como foi obtida (DUM, ultrassom, exame do recém-nascido),
  peso, comprimento e perímetro cefálico ao nascer, Apgar, tipo de parto, gemelaridade, triagens neonatais (pezinho,
  orelhinha, olhinho, coraçãozinho, linguinha) e intercorrências.
- **Curva de crescimento OMS (0 a 24 meses)** para peso, comprimento/altura e perímetro cefálico: escore z, percentil,
  variação de z entre medidas e ganho em g/dia. Para **prematuros (< 37 semanas) a idade é corrigida**; medidas antes das 40
  semanas corrigidas ficam fora da curva e isso é dito na tela.
- **Pré-natal**: gráficos por semana de gestação de pressão arterial (linhas em 140/90), batimentos do bebê (faixa 120–160),
  altura uterina e peso; glicemia contra as metas da paciente; exames; vacinas da gestante.
- **Vacinas do bebê** conferidas com o calendário simplificado 0–15 meses.
- **Atendimentos** no formato SOAP (queixa, exame, avaliação, conduta) com data de retorno.
- **Sinais de atenção** por mãe e por bebê, ordenados por prioridade, e painel de pacientes que mostra primeiro quem precisa.
- **Importação do Crescer Bem** (arquivo `.json`, com ou sem senha): escolha por categoria, autorização obrigatória,
  idempotente (importar de novo não duplica), nunca sobrescreve o que o profissional preencheu.
- **Relatório para imprimir** (ou salvar em PDF) da mãe e do bebê.
- **Cópia de segurança criptografada** (AES-256-GCM, chave PBKDF2-SHA256 com 600 mil iterações) e restauração.

Cada registro mostra **quem o informou**: *Família* (veio do Crescer Bem, somente leitura) ou *Profissional* (digitado aqui,
editável). Assim o prontuário nunca mistura o que a família disse com o que o profissional mediu.

## Como rodar

Requer Node 20 ou mais novo (desenvolvido e testado no Node 24).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # confere os tipos e gera dist/
npm run preview    # serve dist/ em http://localhost:4174 (PWA, funciona sem internet depois da 1ª visita)
npm test           # 124 testes (domínio, importação, cópia de segurança)
npm run typecheck
```

Para usar no dia a dia, publique o conteúdo de `dist/` em qualquer hospedagem estática com HTTPS (ou abra o `preview` na
máquina do consultório). Os dados **não** vão para o servidor: ficam no IndexedDB do navegador de quem usa.

**Publicação do teste:** a cada push na branch `main`, o workflow [.github/workflows/pages.yml](.github/workflows/pages.yml)
roda os testes, gera o build e publica no GitHub Pages. O build usa caminhos relativos e rota por hash (`#/...`), então
funciona em qualquer subpasta sem configuração. Para uso real com pacientes, prefira um endereço só do Cuidar Bem (domínio
próprio), porque o armazenamento do navegador é compartilhado por todas as páginas do mesmo endereço.

## Importar do Crescer Bem

1. Na versão **web** do Crescer Bem, a mãe abre *Cópia de segurança* e gera o arquivo (pode proteger com senha).
2. No Cuidar Bem: *Importar do Crescer Bem* → escolha o arquivo → (senha) → revise o que importar → registre a data da
   autorização da paciente → *Importar*.
3. Complete o cadastro: o Crescer Bem traz só um apelido da mãe e as **semanas** de gestação ao nascer; dias, método, peso
   e comprimento ao nascer, Apgar, tipo de parto e triagens são digitados aqui.

Detalhes em [docs/importacao.md](docs/importacao.md). O app Android do Crescer Bem não exporta dados; só a versão web.

### Arquivos de exemplo (dados fictícios)

[exemplos/](exemplos) traz três arquivos no formato real do Crescer Bem, gerados com o exportador dele e **só com dados
sintéticos** (“Mãe Teste”, “Bebê Teste”):

| Arquivo | Conteúdo |
| --- | --- |
| `crescer-bem-exemplo-puerpera.json` | Mãe + bebê prematuro de 33+1 semanas, 17 medidas, febre, fezes claras, vacina atrasada |
| `crescer-bem-exemplo-puerpera-com-senha.json` | O mesmo, protegido com a senha `teste123` |
| `crescer-bem-exemplo-gestante.json` | Gestante de 30 semanas com pressão 146×94, glicemias acima da meta, exame sem resultado |

Para gerar de novo (usa o exportador do Crescer Bem; clone o repositório
[CrescerBem_v2](https://github.com/felipe-dls-dev/CrescerBem_v2) ao lado desta pasta, como `../CrescerBem-v2`; os testes
dependem da data fixa):

```bash
npx vite-node scripts/gerar-exemplo.ts -- --hoje=2026-12-25
```

## Estrutura

```
src/domain/    regras clínicas puras: tipos, curvas OMS, idade corrigida, vacinas, alertas (com testes)
src/import/    leitura do arquivo do Crescer Bem, categorias e aplicação no banco (com testes)
src/backup/    cópia criptografada própria e criptografia (com testes)
src/data/      banco local (Dexie/IndexedDB) e consultas
src/ui/        telas React, formulários, gráficos SVG sem biblioteca, estilos
scripts/       gerador dos arquivos de exemplo
docs/          escopo, importação, privacidade e regras clínicas
```

Pilha: React 18, TypeScript estrito, Vite, Dexie, vite-plugin-pwa, Vitest. Sem bibliotecas de gráfico e sem recursos
externos (o build aplica uma política CSP com `connect-src 'self'`).

As regras de domínio (`whoStandards`, `gestation`, `prenatal`, `attentionSigns`, calendário de vacinas, marcos) foram
**copiadas** do Crescer Bem, não importadas, para os dois apps evoluírem separados. Se mudar a regra num, avalie o outro.

## Limitações conhecidas

Resumo; a lista completa está em [docs/privacidade-e-limites.md](docs/privacidade-e-limites.md).

- **Sem Fenton nem INTERGROWTH-21st**: para prematuros extremos, o acompanhamento até as 40 semanas corrigidas precisa de
  outra ferramenta. O app diz isso quando a medida fica fora da curva.
- Curva OMS com **interpolação linear** entre meses; de 0 a 24 meses.
- **Calendário vacinal simplificado** (0–15 meses); confira sempre com o PNI vigente e a caderneta.
- **Sem senha para abrir o app**: protege-se pelo usuário do sistema e pelo bloqueio de tela. Os dados no navegador não são
  criptografados em repouso (só a cópia de segurança é).
- Sem fotos, sem múltiplos usuários, sem sincronização entre computadores.
- **Endereço compartilhado no GitHub Pages**: o IndexedDB e o localStorage pertencem ao endereço inteiro
  (`felipe-dls-dev.github.io`), não à subpasta. Outras páginas desse endereço, como o Crescer Bem, poderiam ler os dados do
  Cuidar Bem no mesmo navegador. Por isso a versão publicada é só para teste com dados fictícios.
