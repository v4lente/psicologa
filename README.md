# Site Psicologa Thais Coletto

## Avaliação da plataforma em 17/12/2026

Consulte o [plano de ação priorizado](docs/auditoria-2026-12-17/README.md) e o [diagnóstico com evidências e revisão técnica](docs/auditoria-2026-12-17/diagnostico.md). A análise cobre o site público, o painel administrativo, o portal do paciente e a área clínica até a revisão `dd28b2f`.

## Segurança das dependências

Consulte a [auditoria de pacotes de 19/12/2026](docs/seguranca-dependencias.md) para conferir as versões corrigidas, os testes, a configuração de autenticação do MySQL e o procedimento de publicação na Hostinger.

## Visão geral

Projeto full-stack com arquitetura modular, separado em `frontend` e `backend`, com:

- Home moderna e minimalista baseada na identidade visual do logo.
- Agendamento de pacientes por disponibilidade de calendario.
- Area administrativa com login para:
- Configurar dias/horarios disponiveis.
- Gerenciar agendamentos.
- Publicar conteudos em destaque na home.
- SEO tecnico (meta tags, OG, JSON-LD, `robots.txt`, `sitemap.xml`).

## Stack

- Backend: Node.js, Express, MySQL, JWT, Zod
- Frontend: React + Vite
- Banco: MySQL 8+

## Estrutura

```text
.
├── backend
│   ├── database
│   │   ├── schema.sql
│   │   └── seed.sql
│   └── src
│       ├── config
│       ├── modules
│       │   ├── auth
│       │   ├── availability
│       │   ├── appointments
│       │   └── content
│       ├── routes
│       ├── shared/db     # transações
│       └── web           # HTML, status HTTP e sitemap
└── frontend
    ├── public
    └── src
        ├── api
        ├── components
        ├── context
        ├── features      # plataforma, prontuário e laudos
        ├── pages
        ├── styles
        └── ui
```

## Como rodar

### Design system

Inicie o frontend com `npm --prefix frontend run dev` e abra [o guia interativo](http://localhost:5173/design-system). A página funciona em desenvolvimento. Ela reúne paleta, tipografia, campos, botões, calendário, diálogos e estados de salvamento com dados fictícios.

Veja o painel com a agenda vazia em [desktop](docs/design-system/painel-desktop.png) e [celular](docs/design-system/painel-mobile.png).

| Recurso | Onde editar |
| --- | --- |
| Cores, fontes locais, escala de espaçamento, raios e sombras | [tokens.css](frontend/src/styles/tokens.css) |
| Tipografia, controles, foco, painéis e redução de movimento | [system.css](frontend/src/styles/system.css) |
| Marca, datas, tabelas, mensagens e controles | [ui](frontend/src/ui) |
| Cabeçalhos e navegação por perfil | [WorkspaceHeader](frontend/src/features/workspace/WorkspaceHeader.jsx), [ProfessionalLayout](frontend/src/features/workspace/ProfessionalLayout.jsx) e [mapa de navegação](frontend/src/features/workspace/navigation.js) |
| Layouts das telas | [Site público](frontend/src/styles/public.css), [painel e login](frontend/src/styles/admin.css), [prontuário](frontend/src/features/workspace/clinical-workspace.css) e [laudos](frontend/src/features/clinical-documents/professional.css) |

Use `.btn.btn-primary` na ação principal, `.btn.btn-ghost` em alternativas e `.btn.btn-text` em ações contextuais. Mantenha um rótulo visível em cada campo. Para tabelas, combine `DataTable` com `data-label` nas células, repetindo o título da coluna para a leitura em telas estreitas. Use `Loading`, `EmptyState` e `Notice` para distinguir espera, listas vazias e erros. Ao criar uma variante reutilizável, adicione um exemplo ao [guia](frontend/src/ui/DesignGuide.jsx).

## Opcao A: Deploy unico (producao)

Neste modo, o backend Express serve o frontend buildado:

- Frontend: arquivos estaticos em `backend/public` (copiados de `frontend/dist` no build)
- Backend/API: rotas em `/api`
- Mesmo dominio para site e API

Configuracao sugerida na Hostinger (app Express):

- Diretorio raiz: `backend`
- Install command: `npm ci`
- Build command: `npm run build`
- Start command: `npm start`
- Arquivo de entrada (campo da tela de deploy): `index.js`
- `npm run build` instala o frontend com o lockfile, compila os arquivos e copia o resultado para `backend/public`.

### Migração e promoção da versão

Execute os comandos de migração separadamente em `backend/`, com as credenciais de migração. Use `AUTO_MIGRATE=false` na aplicação implantada. A V2 provisiona a conta administradora inicial na partida se ela ainda não existir. Configure previamente o e-mail e uma senha forte nesse caso.

1. Identifique as versões, as funcionalidades habilitadas, o motor do banco e seu modo SQL. Pause as gravações e teste a restauração em uma cópia com as chaves correspondentes. Preserve o artefato da versão anterior.
2. Execute `npm run migrate` para preparar ou atualizar a agenda. Na V2, o índice único usa `date, reserved_start`. Nas bases da plataforma usa `owner_id, date, reserved_start`. A reserva cancelada permanece no histórico e libera a vaga. A mesma migração prepara a identificação de tentativas repetidas.
3. Para a primeira ativação da área clínica a partir de uma agenda com apenas as cinco tabelas iniciais e uma única conta administradora, execute `npm run activate:workspace` com `PLATFORM_V3=true`, `CLINICAL_WORKSPACE_ENABLED=true`, `ADMIN_EMAIL`, `CLINICAL_OWNER_CRP` verificado e a chave clínica. Preserve a chave já existente. Para atualizar uma base V3 ou V4, use os guias de [plataforma](docs/plataforma-v3.md) e [prontuário](docs/plataforma-v4.md).
4. Inicie a versão candidata em homologação e execute `npm run check:ready -- https://endereco-da-homologacao`. Libere a versão depois que a migração e o comando terminarem com sucesso. Confira `features` em `/api/auth/session` e os fluxos habilitados com contas fictícias.
5. Se a migração ou o bootstrap falhar, mantenha a versão candidata fora do tráfego. Inspecione o ponto de falha. Se for preciso recuar, inicie o artefato anterior com a base restaurada e as chaves correspondentes. Reconcilie gravações posteriores ao backup antes de reabrir o acesso.

Se a migração falhar após criar tabelas, consulte o log da implantação e confira o estado do banco antes de prosseguir. Para bancos que já passaram pela migração da plataforma, siga as etapas da [área de trabalho e prontuário](docs/plataforma-v4.md).

Se o log informar `Source: previous deployment source` seguido de erro ao localizar `frontend/package.json`, faça uma implantação a partir do repositório completo. Se o painel oferecer upload de ZIP, também é possível compilar o frontend com `npm --prefix backend run build:assets` na raiz do repositório e empacotar `backend/` com `backend/public/`, deixando de fora `.env` e `node_modules`. Mantenha `backend` como diretório raiz e `npm run build:frontend` como comando de construção.

Notas importantes para evitar erro 503:

- Nao use `src/app.js` como entrada (esse arquivo nao inicia o servidor HTTP).
- Se o painel usar apenas "arquivo de entrada", mantenha `index.js`.
- `app.cjs` existe apenas como compatibilidade para paineis legados que nao suportam ESM.

Variavel recomendada no frontend:

```env
VITE_API_URL=/api
```

O Express entrega o sitemap, os metadados dos artigos e os códigos HTTP das rotas. Se o frontend for servido em outro host, configure nele os mesmos caminhos, o cabeçalho `X-Robots-Tag` para áreas privadas e a resposta 404 para páginas ou arquivos ausentes. Encaminhe `/sitemap.xml` e `/conteudos/:slug` ao Express para obter a visibilidade e os metadados da publicação em tempo real.

Os agendamentos e a publicação editorial usam `America/Sao_Paulo`. `contents.published_at` representa UTC, com precisão de segundos. A API aceita instantes com `Z` ou deslocamento explícito e devolve UTC com `Z`. Verifique registros antigos usando o painel editorial, os instantes esperados e `@@time_zone` da origem antes de alterar dados ou promover a versão. O deploy atual apenas muda o contrato de leitura e escrita.

## Opcao B: Desenvolvimento local (2 processos)

## 1) Banco MySQL

Crie o schema e tabelas:

```sql
SOURCE backend/database/schema.sql;
SOURCE backend/database/seed.sql;
```

Em uma base pré-existente ou para criar a estrutura por linha de comando, execute `npm run migrate` em `backend/`. Se o usuário MySQL não tiver permissão para `CREATE DATABASE`, crie a base previamente. Em hospedagens, use o nome do schema configurado em `DB_NAME`. Em desenvolvimento, `AUTO_MIGRATE=true` habilita a mesma preparação durante a partida.

## 2) Backend

```bash
cd backend
cp .env.example .env
npm ci
npm run dev
```

Credenciais iniciais de admin (definidas no `.env`):

- Email: `admin@thaiscoletto.com.br`
- Senha: `admin123`

## 3) Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Aplicacao:

- Site publico: `http://localhost:5173`
- Login admin: `http://localhost:5173/admin/login`
- API: `http://localhost:4000/api`

## Endpoints principais

- `POST /api/auth/login`
- `GET /api/public/availabilities`
- `GET /api/public/slots?date=YYYY-MM-DD`
- `POST /api/public/appointments`
- `GET /api/public/contents`
- `GET /api/admin/availabilities`
- `POST /api/admin/availabilities`
- `PUT /api/admin/availabilities/:id`
- `DELETE /api/admin/availabilities/:id`
- `GET /api/admin/appointments`
- `PATCH /api/admin/appointments/:id/status`
- `GET /api/admin/contents`
- `POST /api/admin/contents`
- `PUT /api/admin/contents/:id`
- `DELETE /api/admin/contents/:id`
- `GET /api/admin/integrations/google/status`
- `GET /api/admin/integrations/google/auth-url`
- `GET /api/admin/integrations/google/callback`
- `DELETE /api/admin/integrations/google`

## Observacoes

- Ajuste contatos, redes sociais e dominio real nos arquivos de frontend (`index.html` e `Footer.jsx`).
- Troque imediatamente as credenciais e `JWT_SECRET` em ambiente de producao.

## Integracao Google e WhatsApp

### Google Calendar + Google Meet

Configure no `.env` do backend:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI` (ex.: `http://localhost:4000/api/admin/integrations/google/callback`)
- `GOOGLE_CALENDAR_ID` (use `primary` por padrao)
- `GOOGLE_TIMEZONE` (ex.: `America/Sao_Paulo`)
- `INTEGRATION_STATE_SECRET`

Fluxo:

1. Acesse `/admin`, aba `Integracoes`.
2. Clique em `Vincular conta Google`.
3. Autorize a conta da psicologa.
4. Novos agendamentos criam evento no Google Calendar e link do Google Meet automaticamente.

### WhatsApp Cloud API

Configure no `.env` do backend:

- `WHATSAPP_ENABLED=true`
- `WHATSAPP_API_VERSION` (ex.: `v23.0`)
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_DEFAULT_COUNTRY_CODE` (ex.: `55`)

Com isso, apos criar o agendamento o sistema envia mensagem com data/horario e link do Meet (quando disponivel).

## Uso da identidade visual

Assets criados em `frontend/public/brand`:

- `logo-full.svg`: versao principal para hero e materiais institucionais.
- `logo-horizontal.svg`: versao recomendada para header e compartilhamento horizontal.
- `logo-mark.svg`: simbolo para favicon e reforco de marca.
- `og-image.svg`: imagem social para Open Graph/Twitter.

Aplicacao atual:

- Header: `logo-horizontal.svg`
- Hero: `logo-full.svg`
- Footer/Favicon: `logo-mark.svg`
- SEO social: `og-image.svg` via `og:image` e `twitter:image`

## V3 | Modelos, pacientes e portal

Consulte o [guia de implantação, operação e recuperação da V3](docs/plataforma-v3.md). A ativação exige migração explícita e configuração de contas. O build mantém a V2 como padrão.

## V4 | Área de trabalho clínica

Com a V3 ativa, aplique `npm run migrate:workspace` em `backend/`, configure `CLINICAL_WORKSPACE_ENABLED=true` e reinicie a aplicação. Entre com uma conta de psicólogo e abra **Meu dia** em `/profissional/area`. A agenda usa as consultas e os pacientes já vinculados à conta. Evoluções, notas e anexos são gravados no banco com a chave clínica da V3.

Em **Modelos de evolução**, clique em **Novo modelo** para definir campos e instruções. Para criar modelos de laudo, habilite a biblioteca da V3 conforme o [guia de implantação](docs/plataforma-v3.md). Use **Meus modelos** para modelos privados ou **Modelos globais** para distribuir modelos à equipe.

Quando a área clínica estiver desativada, use a agenda administrativa em `/admin`. Consulte o [procedimento de atualização e testes da V4](docs/plataforma-v4.md#9-ativação-da-área-de-trabalho-clínica).

## V2 | Site e área profissional (homologação)

A página clínica mantém a agenda pública. O painel autenticado oferece **Laudos** quando o módulo estiver ativo. Os casos em `/profissional/laudos` exigem um perfil profissional. Os endereços anteriores da área profissional direcionam ao fluxo disponível para a conta.

### Homologar

1. Rode a V2 em um endereço separado, com **banco, chave de sessão e integração Google/WhatsApp próprios**. Use somente dados fictícios; mantenha os provedores de mensagens desativados durante a homologação.
2. Instale as dependências com `npm ci` no frontend e no backend. Prepare a base conforme os passos acima, configure o admin inicial com uma senha forte e execute em `backend/`: `npm run migrate:clinical`. Essa migração cria somente as quatro tabelas do módulo de laudos; não depende do automigrate e não é executada pelo build.
3. Depois de verificar o registro profissional, habilite a conta já cadastrada. Exemplo para uma conta e um CRP fictícios (substitua após verificação; não grave senhas no SQL):
   ```sql
   INSERT INTO clinical_profiles (owner_id, crp)
   SELECT id, '00/00000' FROM users
   WHERE email = 'profissional@example.test' AND role = 'admin';
   ```
4. Gere `CLINICAL_ENCRYPTION_KEY` com `openssl rand -base64 32`, guarde-a em um gerenciador de segredos e configure `CLINICAL_DOCUMENTS_ENABLED=true` apenas no ambiente em homologação. Por padrão as rotas clínicas estão desabilitadas. Se for fornecido um retrato aprovado, hospede-o no mesmo domínio e configure `VITE_THAIS_PORTRAIT_URL`; sem esse arquivo mostramos a marca da clínica.
5. Exercite com dados fictícios: criar caso, preencher as seis seções, salvar, finalizar, baixar PDF, importar o arquivo assinado e guardar comprovante. Verifique histórico, isolamento entre duas contas e comportamento no celular.

### O que o fluxo comprova

- A versão final é congelada e seu PDF fica armazenado separadamente da cópia assinada e do comprovante. A correção cria outra versão; não edita o PDF anterior. As operações clínicas relevantes ficam registradas com autor, versão e data.
- A profissional assina fora da plataforma (gov.br, se aceito pelo destinatário, ou certificado adequado), valida e **registra manualmente** a conferência. O servidor checa formato/tamanho, impede carregar o original sem alteração como assinado e conserva o hash. Isso **não** verifica automaticamente a assinatura, nem prova que dois PDFs têm o mesmo conteúdo; cabe à profissional conferir ambos. Os arquivos não são exibidos inline.
- Esta versão registra o comprovante; não envia laudos, não disponibiliza portal do destinatário e não registra recebimento só porque um arquivo foi baixado.
- Laudos, PDFs e comprovantes são cifrados com AES-256-GCM e vinculados ao caso/versão. Isso não certifica conformidade LGPD. Antes de dados reais: homologar guarda, permissões, recuperação da chave e restauração, sessão/MFA, resposta a incidentes, política de retenção e revisão do fluxo com a responsável técnica. A autenticação atual é herdada do painel e o módulo exige perfil profissional explicitamente provisionado.

### Verificar e trocar de versão

- `npm --prefix backend test` roda a suíte padrão. O [workflow de validação](.github/workflows/validation.yml) também executa as suítes clínica, plataforma, workspace e publicação em bases separadas. Em desenvolvimento, use `VITE_API_URL=/api`, instale a QA com `npm --prefix qa ci` e execute `npm --prefix qa test` com o Vite na porta 5173. O fluxo V2 segue disponível em `python qa/v2-smoke.py` com Playwright para Python e Chromium.
- Antes de trocar o domínio que atende pacientes: testar o backup e a restauração da V1, homologar a V2 e preparar configuração de produção separadamente. Fazer a virada em janela controlada, preservar a referência e o artefato da V1 e prever retorno do tráfego à V1 sem excluir o banco da V2. Após a virada, não aceitar gravações simultâneas nas duas agendas. Não apagar dados históricos nem rodar migração em produção automaticamente.
