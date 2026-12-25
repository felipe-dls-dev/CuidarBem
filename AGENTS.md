# Instruções para agentes (Cuidar Bem)

App web (PWA) do **profissional de saúde**, irmão do Crescer Bem (repositório `felipe-dls-dev/CrescerBem_v2`, normalmente clonado em `../CrescerBem-v2`). Veja o
[README](README.md). O teste público roda em GitHub Pages (`.github/workflows/pages.yml`): **só dados fictícios** lá.

## Regras que não mudam

- **Dados de saúde são sensíveis.** Nenhum dado real em testes, exemplos, logs, capturas de tela ou commits: só
  “Mãe Teste” / “Bebê Teste” e dados sintéticos. Nada sai do navegador (sem analytics, sem fontes ou scripts externos; o
  build mantém `connect-src 'self'`).
- **Sinais de atenção nunca diagnosticam** nem sugerem conduta. “Sem registro” nunca vira “faltou”. Toda regra clínica nova
  precisa de limiar publicado, fonte no código e teste, e entra em [docs/regras-clinicas.md](docs/regras-clinicas.md).
- **Registros da família (`origin = FAMILY`) são somente leitura.** Só `PROFESSIONAL` é editável. A importação nunca
  sobrescreve o que o profissional preencheu e é idempotente.
- **Coleta mínima**: a importação não lê cartas, visitas, nomes, plano de parto, fotos nem momentos; o humor da mãe vem
  desligado e fica fora do relatório.
- Segredos fora do repositório. Cópia de segurança sempre criptografada.

## Convenções

- Português do Brasil em toda a interface e nos comentários; datas `dd/MM/aaaa`, vírgula decimal (`Formats` em
  `src/domain/formats.ts`). Datas são texto ISO sem fuso (`src/domain/dates.ts`): não use `new Date()` para calcular datas
  clínicas.
- `src/domain` é lógica pura, sem React nem banco, e tem testes. A interface só mostra o que o domínio calcula.
- As regras copiadas do Crescer Bem (`whoStandards`, `gestation`, `prenatal`, `attentionSigns`, `vaccineRules`,
  `content/milestones`) devem ficar iguais às de lá; se mudar uma, avalie a outra.
- Formulários: use `FormModal` e `makeChecker` (`src/ui/forms/shared.tsx`); valide faixas plausíveis
  (`src/domain/measureRanges.ts`) e mostre o erro no rodapé.
- Banco: Dexie, esquema na versão 1. Mudar tabela ou índice exige nova `version()` com migração e teste de cópia de segurança.

## Antes de entregar

```bash
npm run typecheck && npm test && npm run build
```

Para ver no navegador depois de mudar a interface: `npm run build && npm run preview` (porta 4174). O service worker guarda
o pacote antigo: em teste manual, desregistre o service worker e limpe os caches ou abra com `?v=N` na URL.

Arquivos de exemplo: `npx vite-node scripts/gerar-exemplo.ts -- --hoje=2026-12-25` (os testes dependem dessa data).

## Não feito de propósito

Fenton/INTERGROWTH-21st, calendário vacinal completo, fotos, vários usuários, senha de abertura do app e sincronização.
Estão listados em [docs/privacidade-e-limites.md](docs/privacidade-e-limites.md).
