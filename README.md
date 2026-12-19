# Psicóloga Thais Coletto

Plataforma web para atendimento psicológico, com site institucional,
agendamento online, gestão de pacientes, prontuário digital e portal do paciente.

[![Validação da plataforma](https://github.com/v4lente/psicologa/actions/workflows/validation.yml/badge.svg)](https://github.com/v4lente/psicologa/actions/workflows/validation.yml)

[Visite o site](https://psicologathaiscoletto.com).

## Funcionalidades

- Site institucional com conteúdo editorial e agendamento online.
- Painel profissional com agenda, pacientes e histórico de atendimentos.
- Prontuário digital com anotações, evoluções, planos de tratamento e anexos.
- Modelos de laudos, geração de PDFs, versionamento e liberação de documentos.
- Portal do paciente e autenticação com segundo fator.
- Integrações com Google Agenda, Google Meet e WhatsApp Business.

## Tecnologias

| Camada | Stack |
| --- | --- |
| Frontend | React 18, Vite 6, React Router, Tiptap |
| Backend | Node.js, Express 4, Zod 4, PDFKit |
| Banco de dados | MySQL 8.4 ou MariaDB 12.2 |
| Testes | Node.js Test Runner, Playwright, axe-core |
| Infraestrutura | Hostinger, GitHub Actions |

## Estrutura do projeto

```text
.
├── backend/    # API REST, regras de negócio e migrações
├── frontend/   # Site público, painel profissional e portal
├── qa/         # Testes de navegador e acessibilidade
└── docs/       # Guias técnicos e operacionais
```

## Desenvolvimento local

### Pré-requisitos

- Node.js 22 e npm.
- MySQL 8.4 ou MariaDB 12.2 em execução.

### Instalação e configuração

Para configurar um ambiente novo, execute na raiz do repositório.

```bash
npm --prefix backend ci
npm --prefix frontend ci
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Configure as credenciais de banco (`DB_HOST`, `DB_PORT`, `DB_USER`,
`DB_PASSWORD`, `DB_NAME`), um segredo `JWT_SECRET` forte e as variáveis
`ADMIN_EMAIL` e `ADMIN_PASSWORD` em `backend/.env`.
Mantenha `VITE_API_URL=/api` no frontend.

Prepare o banco com as credenciais de migração.

```bash
npm --prefix backend run migrate
```

Se o usuário do banco não puder criar schemas, crie previamente o banco indicado
em `DB_NAME`. A aplicação provisiona a conta administradora inicial ao iniciar.

A configuração de exemplo habilita a agenda e a administração básicas. Para
ativar a área clínica e o portal, siga o
[guia de implantação](docs/implantacao.md#preparação-da-base-e-módulos-clínicos).

### Execução

Inicie o backend e o frontend em terminais separados.

```bash
npm --prefix backend run dev
```

```bash
npm --prefix frontend run dev
```

| Serviço | Endereço |
| --- | --- |
| Site | [http://localhost:5173](http://localhost:5173) |
| Administração | [http://localhost:5173/admin/login](http://localhost:5173/admin/login) |
| API | `http://localhost:4000/api` |
| Saúde da API | [http://localhost:4000/api/health](http://localhost:4000/api/health) |

## Testes

```bash
npm --prefix backend test
npm --prefix backend run build
```

Com o Vite em execução na porta 5173, rode os testes de navegador.

```bash
npm --prefix qa ci
npm --prefix qa exec -- playwright install chromium
npm --prefix qa test
```

No Linux, execute `npm --prefix qa exec -- playwright install --with-deps chromium`
para instalar também as dependências de sistema. O [workflow de CI](.github/workflows/validation.yml)
executa o build, as auditorias de dependências e os testes de integração com
MySQL e MariaDB.

## Implantação

O Express serve a API em `/api` e os arquivos compilados do frontend no mesmo
domínio. Configure a aplicação Node.js na Hostinger conforme o
[guia de implantação e migrações](docs/implantacao.md).

## Documentação

| Guia | Conteúdo |
| --- | --- |
| [Implantação](docs/implantacao.md) | Configuração, migrações, homologação e rollback |
| [Integrações](docs/integracoes.md) | Google Agenda, Meet e WhatsApp Cloud API |
| [Plataforma e portal](docs/plataforma-v3.md) | Equipe, pacientes, modelos, laudos, portal e backup |
| [Área clínica](docs/plataforma-v4.md) | Prontuário, agenda e ativação do workspace |
| [Design system](docs/design-system/README.md) | Identidade visual e componentes de interface |
| [Segurança](docs/seguranca-dependencias.md) | Auditoria e atualização de dependências |
| [Auditoria da plataforma](docs/auditoria-2026-12-17/README.md) | Diagnóstico e plano de ação |
