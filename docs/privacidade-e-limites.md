# Privacidade, segurança e limites

O Cuidar Bem trata **dados de saúde de pacientes**, que são dados pessoais sensíveis (LGPD, art. 5º, II e art. 11).
Este documento descreve o que o app faz e o que **continua sendo responsabilidade de quem o usa**. Não é parecer jurídico.

## Onde ficam os dados

- Apenas no **IndexedDB do navegador** do computador do profissional. Não há servidor, conta, login, analytics nem envio.
- O build de produção inclui uma política CSP (`connect-src 'self'`, sem origens externas): a página não consegue abrir
  conexões para outros endereços. Fontes, ícones e scripts são todos locais.
- O app funciona offline (PWA) depois da primeira visita.
- **Endereço compartilhado:** o navegador isola IndexedDB e localStorage por *endereço* (esquema + domínio), não por
  subpasta. Na versão de teste em `felipe-dls-dev.github.io/CuidarBem/`, outras páginas do mesmo domínio (como o Crescer
  Bem) enxergam o mesmo armazenamento. A CSP não impede isso. Por isso o teste público é **só com dados fictícios**; para uso
  com pacientes, hospede o app em um endereço exclusivo (domínio próprio ou subdomínio só dele).

## O que protege e o que não protege

| Situação | Situação do app |
| --- | --- |
| Cópia de segurança do Cuidar Bem | **Sempre criptografada**: AES-256-GCM, chave por PBKDF2-SHA256 (600 mil iterações), senha de pelo menos 8 caracteres. Sem a senha não há como abrir. |
| Dados dentro do navegador | **Não criptografados em repouso.** Quem usa o computador e o navegador vê os dados. |
| Abrir o app | **Não há senha nem bloqueio**. Use usuário próprio do sistema, bloqueio de tela e, se possível, disco criptografado (BitLocker). |
| Apagar | *Dados e cópia de segurança → Apagar tudo* limpa o banco. Faça isso antes de entregar ou trocar o computador. |
| Limpar o histórico do navegador | Pode **apagar os dados**. Faça cópias de segurança com frequência e guarde-as (e a senha) em lugares separados. |
| Importar arquivo do Crescer Bem | Lido localmente. Arquivos com senha são decifrados só na memória. |

## Coleta mínima

A importação lê só categorias com uso clínico e mostra, antes de gravar, quantos registros há em cada uma. Dados íntimos
(cartas, visitas, nomes, plano de parto, fotos, momentos) nunca são lidos; o humor da mãe vem desligado (ver
[importacao.md](importacao.md)).

## Autorização e LGPD

- Cada importação exige a data em que a paciente autorizou o uso dos dados; ela fica registrada.
- O app **não substitui** o termo de consentimento do serviço, a base legal (por exemplo, tutela da saúde, art. 11, II, f) nem
  as políticas da instituição. Quem define e responde por isso é o controlador (o serviço ou o profissional).
- Direitos do titular: o profissional pode corrigir qualquer registro dele e excluir uma mãe ou um bebê (com tudo que é
  deles) pelas telas. Registros vindos da família são somente leitura para não adulterar o que ela informou; para removê-los,
  exclua o paciente.

## Sinais de atenção e responsabilidade clínica

- Os sinais são **apoio à leitura**: destacam o que merece olhar com base em limiares publicados. Não há diagnóstico, nota de
  risco nem conduta.
- “Sem registro” nunca é dito como “faltou”: uma vacina ou um teste podem ter sido feitos e não anotados.
- Textos e limiares **aguardam revisão por um profissional de saúde**. Ver [regras-clinicas.md](regras-clinicas.md).

## Limitações

- **Curvas**: padrão de crescimento da OMS de 0 a 24 meses, com interpolação linear entre meses (as tabelas oficiais são
  mensais). **Fenton e INTERGROWTH-21st não estão implementados**: antes das 40 semanas corrigidas a medida fica fora da
  curva, com aviso. Acima de 24 meses não há curva.
- **Prematuros**: a idade corrigida vale para < 37 semanas e usa semanas + dias (280 − IG em dias). Vacinas seguem a idade
  cronológica.
- **Vacinas**: calendário simplificado de 0 a 15 meses (o mesmo do Crescer Bem), sem reforços de 4 anos nem campanhas.
  Vacinas da gestante conforme a Caderneta Brasileira da Gestante (2026).
- **Marcos do desenvolvimento**: catálogo da Caderneta da Criança (7ª ed.) até 1 ano e meio; “esperado” considera a idade
  corrigida nos prematuros.
- **Um usuário por navegador**; sem sincronização entre computadores (a cópia de segurança é o meio de levar dados).
- **Sem fotos** e sem anexos de exames.
- Se o formato do arquivo do Crescer Bem mudar, a importação avisa (versão nova) e ignora o que não conhece.
