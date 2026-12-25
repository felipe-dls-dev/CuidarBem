# Importação do Crescer Bem

O Crescer Bem (versão web) gera uma **cópia de segurança** em JSON: `{ format: "crescer-bem-backup", version: 25, ... }`,
opcionalmente criptografada (PBKDF2-SHA256 com 600 mil iterações + AES-GCM). O Cuidar Bem lê esse arquivo; o código está em
`src/import/`.

## O que é lido

Só tabelas com uso clínico, agrupadas em categorias que o profissional liga e desliga na revisão:

| Categoria | Tabelas do arquivo | Padrão |
| --- | --- | --- |
| Crescimento e medidas | `growth` (peso, altura, PC; pressão, altura uterina, BCF) | ligada |
| Vacinas | `vaccines` (bebê e gestante) | ligada |
| Consultas | `appointments` | ligada |
| Sintomas e temperatura | `healthEvents`, `temperatures` | ligada |
| Alimentação | `feedings` | ligada |
| Sono e fraldas | `sleeps`, `diapers` | ligada |
| Medicamentos | `medications` | ligada |
| Alergias | `allergies` | ligada |
| Desenvolvimento e dentes | `milestones`, `teeth` | ligada |
| Perguntas para a consulta | `questions` | ligada |
| Gestação | `pregnancies` | ligada |
| Glicemia da gestante | `glucose` | ligada |
| Exames do pré-natal | `exams` | ligada |
| **Humor e bem-estar da mãe** | `moods` | **desligada**, destacada |

Os cadastros de `babies` e `mother` entram sempre (são a identificação).

## O que **nunca** é lido

Cartas ao bebê, visitas, nomes sugeridos, plano de parto, lista da maternidade, rotinas, contatos, extração de leite,
momentos e fotos. São dados íntimos da família sem uso clínico; a coleta é a mínima necessária. O humor da mãe é um diário
pessoal que o próprio Crescer Bem deixa fora do PDF e dos links de compartilhamento, por isso só entra se o profissional ligar
a opção (e a paciente tiver autorizado). Ele também **não aparece no relatório impresso**.

## Regras da importação

- **Autorização obrigatória**: a revisão exige a data e a confirmação de que a paciente autorizou. A data fica gravada na mãe
  e no histórico de importações (`importLogs`) junto com as categorias importadas.
- **Idempotente**: cada linha do Crescer Bem tem um `uid`. Importar o mesmo arquivo de novo, ou um mais novo, reconhece o que
  já existe (`created`/`updated`/`unchanged`). Linhas antigas sem `uid` recebem um identificador estável calculado do
  conteúdo (`legacy:`).
- **Casamento de pacientes**: por `sourceUid`; sem ele, por nome normalizado (sem acento/caixa) + data de nascimento.
  A tela de revisão diz se vai *completar o cadastro de X* ou criar um novo.
- **Nunca sobrescreve o que o profissional preencheu**: campos vazios são completados; campos preenchidos ficam. A gestação
  existente só completa campos vazios, atualiza a situação (em andamento → nasceu/encerrada) e junta os bebês; uma DPP
  corrigida pelo profissional não é trocada. O texto escrito pela família (`familyNotes`) sempre é atualizado, em campo
  separado das observações do profissional.
- **O que a família apagou permanece**: o Cuidar Bem não remove registros que sumiram de um arquivo mais novo (é prontuário).
- **Tudo em uma transação**: se algo falhar, nada é gravado pela metade.
- **Linhas inválidas** (tipo errado, aponta para bebê que não está no arquivo) são descartadas e contadas; o total aparece
  na revisão e no resultado. Arquivo de **versão mais nova** só gera aviso.
- **Origem**: tudo que vem do arquivo é gravado com `origin = FAMILY` (somente leitura). O que o profissional digita é
  `PROFESSIONAL`.

## O que o Crescer Bem não traz (o profissional completa)

Nome completo, telefone e prontuário da mãe (lá é só um apelido); dos bebês, apenas as **semanas** de gestação ao nascer
(quando a família informou). Dias, método de datação, peso/comprimento/PC ao nascer, Apgar, tipo de parto e triagens são
cadastrados no Cuidar Bem.

## Testes

`src/import/import.test.ts` (31 testes) roda contra arquivos gerados pelo **exportador real** do Crescer Bem
(`scripts/gerar-exemplo.ts`), cobrindo: leitura com e sem senha, senha errada, categorias, humor desligado, exclusão dos
dados íntimos, reimportação idempotente, não sobrescrever campos do profissional, casamento de pacientes e linhas inválidas.
