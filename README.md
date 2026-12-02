# EduConnect

Sistema de gestão para aulas particulares e reforço escolar, desenvolvido com
Node.js, TypeScript, React, Vite e SQLite.

O projeto centraliza alunos, agenda, planejamento, acompanhamento, pagamentos e
relatórios em um único ambiente.

## Índice

- [Funcionalidades](#funcionalidades)
- [Como rodar](#como-rodar)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Fluxo do sistema](#fluxo-do-sistema)
- [Rotas principais](#rotas-principais)
- [Banco de dados](#banco-de-dados)
- [Segurança](#segurança)
- [Diagrama Entidade Relacionamento](#diagrama-entidade-relacionamento)
- [Privacidade](#privacidade)

## Funcionalidades

- cadastro e gestão de alunos
- cadastro de professores e disciplinas
- agenda por dia, semana ou mês, com pesquisa, filtros e navegação entre datas
- cadastro de aulas com modalidade, disciplina e observações
- detalhes das aulas com planejamento vinculado, etiquetas, membros e checklist
- cancelamento e registro do resultado da aula pela agenda
- identificação dos status das aulas por cores
- exclusão de aulas com confirmação
- aulas recorrentes e reagendamento
- planejamento de aulas com metodologia, resultados, observações e status do conteúdo
- acompanhamento pedagógico com evolução, frequência, metas, notas e gráfico de desempenho
- registro de necessidades educacionais separado do acompanhamento de evolução
- materiais compartilhados com anexos
- gestão de pacotes, pagamentos e financeiros
- dashboard com resumo do dia e pendências
- relatórios individuais por aluno (frequência, avaliações, evolução e financeiro) com exportação em PDF
- histórico e auditoria de ações
- backup local do banco
- autenticação com perfis e sessões
- área do professor e área do aluno/responsável

## Como rodar

É necessário ter Node.js 24 ou superior instalado.

Instale as dependências:

```bash
npm ci
```

Inicie o backend:

```bash
npm run servidor
```

Em outro terminal, inicie o frontend:

```bash
npm run dev
```

Acesse:

```text
http://127.0.0.1:5173
```

O backend fica em:

```text
http://127.0.0.1:3001
```

No primeiro acesso, o sistema cria o administrador inicial.

Para verificar os tipos e compilar o frontend:

```bash
npm run build
```

Para executar os testes:

```bash
npm test
```

## Estrutura do projeto

```text
educonnect/
├── public/
│   ├── agenda/
│   │   ├── AgendaPeriodo.tsx
│   │   ├── auxiliares.ts
│   │   ├── campos.ts
│   │   └── datas.ts
│   ├── api.ts
│   ├── App.tsx
│   ├── Agendamento.tsx
│   ├── Alunos.tsx
│   ├── Acompanhamento.tsx
│   ├── AreaProfessor.tsx
│   ├── Avaliacoes.tsx
│   ├── Cadastro.tsx
│   ├── Comunicacao.tsx
│   ├── Configuracoes.tsx
│   ├── Dashboard.tsx
│   ├── Disciplinas.tsx
│   ├── FichaAluno.tsx
│   ├── Historico.tsx
│   ├── index.html
│   ├── main.tsx
│   ├── Materiais.tsx
│   ├── Notificacoes.tsx
│   ├── Pagamentos.tsx
│   ├── Planejamento.tsx
│   ├── Presenca.tsx
│   ├── Professores.tsx
│   ├── Relatorios.tsx
│   ├── Seguranca.tsx
│   └── styles.css
├── src/
│   ├── modulos/
│   │   ├── Acompanhamento.ts
│   │   ├── Agendamento.ts
│   │   ├── Alunos.ts
│   │   ├── AreaProfessor.ts
│   │   ├── Avaliacoes.ts
│   │   ├── Comunicacao.ts
│   │   ├── Configuracoes.ts
│   │   ├── Dashboard.ts
│   │   ├── Disciplinas.ts
│   │   ├── Historico.ts
│   │   ├── Materiais.ts
│   │   ├── Notificacoes.ts
│   │   ├── Pagamentos.ts
│   │   ├── Planejamento.ts
│   │   ├── Presenca.ts
│   │   ├── Professores.ts
│   │   ├── Relatorios.ts
│   │   └── Seguranca.ts
│   ├── *.test.ts
│   ├── banco.ts
│   ├── disciplina.ts
│   ├── integracao.ts
│   ├── nome.ts
│   ├── permissoes.ts
│   ├── serie.ts
│   ├── servidor.ts
│   └── telefone.ts
├── .gitignore
├── package-lock.json
├── package.json
├── README.md
├── tsconfig.json
└── vite.config.ts
```

> Observação: diretórios como `dados/`, `node_modules/` e `dist/` são ignorados pelo Git e não aparecem na estrutura acima.

## Fluxo do sistema

Ao abrir o sistema, o usuário acessa a tela de autenticação. Se ainda não
houver administrador, o primeiro acesso permite cadastrá-lo e gera um código de
recuperação.

O fluxo principal é:

1. cadastrar aluno e professor responsável
2. registrar agenda e horários
3. criar planejamento, materiais e acompanhamento
4. registrar presença, avaliações e pagamentos
5. consultar dashboard, relatórios e histórico

## Rotas principais

### Autenticação

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/auth/estado` | verifica se o sistema já foi inicializado |
| `POST` | `/api/auth/inicial` | cria o usuário administrador inicial |
| `POST` | `/api/auth/entrar` | autentica o usuário |
| `POST` | `/api/auth/recuperar` | recupera a senha |
| `GET` | `/api/auth/eu` | retorna o usuário autenticado |
| `POST` | `/api/auth/sair` | encerra a sessão |

### Gestão e módulos

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/registros/alunos` | lista alunos |
| `POST` | `/api/registros/alunos` | cadastra aluno |
| `PUT` | `/api/registros/alunos/:id` | edita aluno |
| `GET` | `/api/registros/aulas` | lista aulas |
| `POST` | `/api/registros/aulas` | cadastra aula |
| `PUT` | `/api/registros/aulas/:id` | edita aula |
| `DELETE` | `/api/registros/aulas/:id` | exclui aula |
| `POST` | `/api/aulas/:id/reagendar` | reagenda aula |
| `POST` | `/api/aulas/:id/repetir` | repete aula |
| `GET` | `/api/dashboard` | retorna dados do dashboard |
| `GET` | `/api/referencias` | retorna referências para formulários |

A exclusão de uma aula remove sua presença e atualiza o saldo do pacote.
Aulas com planejamento, materiais, acompanhamento ou outras aulas vinculadas
não podem ser excluídas enquanto esses vínculos existirem.

### Acompanhamento, materiais e relatórios

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/registros/planejamentos` | lista planos |
| `GET` | `/api/registros/acompanhamentos` | lista acompanhamentos |
| `GET` | `/api/registros/avaliacoes` | lista avaliações |
| `GET` | `/api/registros/presencas` | lista presenças |
| `POST` | `/api/materiais/:id/compartilhar` | compartilha material |
| `GET` | `/api/compartilhados/:id` | acessa material compartilhado |
| `GET` | `/api/relatorios` | gera relatório |
| `GET` | `/api/relatorios/pdf` | exporta relatório em PDF |

### Relatórios

A tela de Relatórios consulta um aluno por vez e mostra os dados gerais dele
antes dos registros. O PDF é gerado a partir da mesma consulta, com cabeçalho
em todas as páginas, tabelas e numeração de páginas.

| Tipo (`tipo`) | Conteúdo |
| --- | --- |
| `individual` | dados do aluno, frequência, conteúdos dominados, avaliações e acompanhamentos |
| `responsavel` | mesma visão do relatório individual, voltada ao responsável |
| `evolucao` | notas em ordem cronológica, tendência de aproveitamento e situação dos conteúdos |
| `frequencia` | presenças, faltas, justificativas e percentual de frequência |
| `avaliacoes` | notas, aproveitamento e dificuldades de cada avaliação |
| `aulas`, `canceladas`, `conteudos`, `horas` | aulas realizadas ou canceladas, conteúdos e horas trabalhadas |
| `financeiro`, `pendentes`, `faturamento` | lançamentos, recebido, em aberto, vencido e faturamento por mês |

Os tipos `individual`, `responsavel` e `evolucao` exigem `alunoId`; os demais
aceitam `alunoId` (um aluno) ou a lista completa do acesso. `inicio` e `fim`
(AAAA-MM-DD) filtram frequência, avaliações, aulas, acompanhamentos e
vencimentos; em `faturamento` o filtro usa a data de recebimento. Cada tipo é
liberado conforme as permissões do usuário e os relatórios leem os registros
na hora da consulta, refletindo as alterações feitas nos módulos.

### Financeiro e sistema

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/registros/pacotes` | lista pacotes |
| `GET` | `/api/registros/pagamentos` | lista pagamentos |
| `GET` | `/api/saldos` | retorna saldos dos pacotes |
| `GET` | `/api/configuracoes` | traz ajustes do sistema |
| `PUT` | `/api/configuracoes` | salva ajustes do sistema |
| `GET` | `/api/backups` | lista backups |
| `POST` | `/api/backups` | cria backup |
| `GET` | `/api/historico` | consulta histórico e auditoria |

## Banco de dados

O projeto usa SQLite como banco local. Alunos, aulas, pagamentos e outros
cadastros são armazenados em JSON na tabela `registros`.

Principais entidades:

- `usuarios` e `sessoes`
- `professores`, `alunos` e `aulas`
- `planejamentos`, `acompanhamentos`, `avaliacoes` e `presencas`
- `disciplinas`, `materiais`, `anexos` e `compartilhamentos`

Disciplinas e conteúdos formam um catálogo compartilhado: todos os usuários com
acesso ao módulo consultam os itens, e somente quem cadastrou ou o administrador
altera cada um. Os demais registros seguem o professor responsável.
- `pacotes`, `pagamentos`, `solicitacoes`, `historico` e `ajustes`

## Segurança

- Senhas são armazenadas com `scrypt`, salt aleatório e comparação em tempo
  constante. O sistema nunca devolve o hash pela API.
- O login cria tokens aleatórios de sessão; somente o SHA-256 do token fica no
  banco. O cookie é `HttpOnly` e `SameSite=Strict`; sessões expiram por
  inatividade conforme a configuração e têm duração máxima de 12 horas.
- A recuperação exige um código aleatório de uso único. O banco guarda somente
  o hash do código; a recuperação invalida sessões existentes e emite um novo
  código.
- As rotas verificam sessão, perfil e permissão no backend. Os anexos só são
  entregues após autorização, e o upload valida tamanho, codificação e tipo
  real do arquivo.
- Ações de cadastro, alteração, exclusão, autenticação e operações relevantes
  são registradas no histórico. A consulta exige permissão e os campos
  sensíveis são mascarados nos detalhes.
- Backups SQLite são disponibilizados somente a administradores. A pasta e os
  arquivos de backup recebem permissões restritas ao usuário que executa o
  backend (e ao SYSTEM no Windows).

Os backups locais não são criptografados. Proteja a conta do sistema
operacional, o banco principal e as cópias externas; não exponha a pasta
`dados/` a outros usuários ou serviços. Para restaurar, pare o backend, guarde
uma cópia do banco atual e substitua `dados/educonnect.sqlite` pelo arquivo de
backup. Depois inicie o backend e valide os dados restaurados.

## Diagrama Entidade Relacionamento

O diagrama representa as entidades e seus vínculos, não a estrutura física das tabelas.

### Visão textual

```text
USUARIOS
  ├── 1:N  SESSOES
  ├── 1:N  PROFESSORES
  ├── 1:N  ALUNOS
  ├── 1:N  AULAS
  ├── 1:N  PLANEJAMENTOS
  ├── 1:N  ACOMPANHAMENTOS
  ├── 1:N  AVALIACOES
  ├── 1:N  PRESENCAS
  ├── 1:N  MATERIALS
  ├── 1:N  PACOTES
  ├── 1:N  PAGAMENTOS
  ├── 1:N  COMUNICACOES
  ├── 1:N  SOLICITACOES
  └── 1:N  HISTORICO

PROFESSORES
  └── 1:N  AULAS

ALUNOS
  ├── 1:N  AULAS
  ├── 1:N  PLANEJAMENTOS
  ├── 1:N  ACOMPANHAMENTOS
  ├── 1:N  AVALIACOES
  ├── 1:N  PRESENCAS
  ├── 1:N  MATERIALS (via compartilhamentos)
  ├── 1:N  PACOTES
  ├── 1:N  PAGAMENTOS
  └── 1:N  COMUNICACOES

AULAS
  ├── 1:N  PLANEJAMENTOS
  ├── 1:N  PRESENCAS
  └── N:1  PACOTES

MATERIAIS
  ├── 1:N  ANEXOS
  └── 1:N  COMPARTILHAMENTOS

PACOTES
  └── 1:N  PAGAMENTOS
```

### Diagrama em Mermaid

```mermaid
 erDiagram
    USUARIOS ||--o{ SESSOES : possui
    USUARIOS ||--o{ PROFESSORES : cadastra
    USUARIOS ||--o{ ALUNOS : cadastra
    USUARIOS ||--o{ AULAS : registra
    USUARIOS ||--o{ PLANEJAMENTOS : registra
    USUARIOS ||--o{ ACOMPANHAMENTOS : registra
    USUARIOS ||--o{ AVALIACOES : registra
    USUARIOS ||--o{ PRESENCAS : registra
    USUARIOS ||--o{ MATERIALS : cadastra
    USUARIOS ||--o{ PACOTES : cadastra
    USUARIOS ||--o{ PAGAMENTOS : registra
    USUARIOS ||--o{ COMUNICACOES : envia
    USUARIOS ||--o{ SOLICITACOES : recebe
    USUARIOS ||--o{ HISTORICO : gera

    PROFESSORES ||--o{ AULAS : organiza

    ALUNOS ||--o{ AULAS : participa
    ALUNOS ||--o{ PLANEJAMENTOS : recebe
    ALUNOS ||--o{ ACOMPANHAMENTOS : acompanha
    ALUNOS ||--o{ AVALIACOES : tem
    ALUNOS ||--o{ PRESENCAS : possui
    ALUNOS ||--o{ PACOTES : contrata
    ALUNOS ||--o{ PAGAMENTOS : possui
    ALUNOS ||--o{ COMUNICACOES : recebe

    AULAS ||--o{ PLANEJAMENTOS : gera
    AULAS ||--o{ PRESENCAS : possui
    AULAS }o--|| PACOTES : vincula

    MATERIALS ||--o{ ANEXOS : tem
    MATERIALS ||--o{ COMPARTILHAMENTOS : recebe

    PACOTES ||--o{ PAGAMENTOS : movimenta
```

## Privacidade

O sistema foi pensado para uso local e institucional, com controle de acesso por
perfil e permissões.

Principais pontos:

- dados sensíveis ficam em SQLite local
- sessões e permissões controlam o acesso
- solicitações de privacidade ficam registradas
- backups locais ajudam na recuperação
- o projeto não depende de serviços externos para a lógica principal

Os arquivos ignorados pelo Git, como `dados/`, `node_modules/` e `dist/`, não
devem ser enviados ao repositório.

### O que ainda falta para ficar mais real

- WhatsApp, e-mail e SMS para lembretes automáticos
- integração real de pagamento
- criptografia dos dados sensíveis em repouso
- retenção e exclusão automática de dados antigos
- deploy em servidor real e banco externo(?)
