# Site Psicologa Thais Coletto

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
│       └── shared
└── frontend
    ├── public
    └── src
        ├── api
        ├── components
        ├── context
        ├── pages
        └── styles
```

## Como rodar

### Design system da V2

Inicie o frontend com `npm --prefix frontend run dev` e abra [o guia interativo](http://localhost:5173/design-system). A página funciona apenas em desenvolvimento. Ela mostra a paleta e a tipografia e permite testar campos, botões e mensagens com dados locais.

Veja o painel com a agenda vazia em [desktop](docs/design-system/painel-desktop.png) e [celular](docs/design-system/painel-mobile.png).

| Recurso | Onde editar |
| --- | --- |
| Cores, fontes locais, escala de espaçamento, raios e sombras | [tokens.css](frontend/src/styles/tokens.css) |
| Tipografia, controles, foco, painéis e redução de movimento | [system.css](frontend/src/styles/system.css) |
| Marca, cabeçalho, datas, tabelas, ações e mensagens | [DesignSystem.jsx](frontend/src/ui/DesignSystem.jsx) |
| Layouts das telas | [Site público](frontend/src/styles/public.css), [painel e login](frontend/src/styles/workspace.css) e [laudos](frontend/src/features/clinical-documents/professional.css) |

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
- O `npm run build` roda migracao, build do frontend e copia o resultado para `backend/public`.

### Primeira ativação da área clínica na Hostinger

Use `npm run build:frontend` com `CLINICAL_WORKSPACE_ACTIVATE_ON_BUILD=true` na primeira implantação da área clínica. Esse fluxo compila o frontend e aplica as migrações de laudos, plataforma e prontuário em uma agenda com as cinco tabelas iniciais e uma única conta administradora.

1. Exporte um backup SQL pelo phpMyAdmin e reserve uma janela sem gravações. Alterações de estrutura no MySQL podem ficar parcialmente aplicadas se houver falha.
2. Mantenha o comando de construção `npm run build:frontend`, a raiz `backend` e a entrada `index.js`. Confira se a implantação usa uma revisão que já tem suporte à variável de ativação. Configure `ADMIN_EMAIL` com o e-mail da conta administradora existente e `CLINICAL_OWNER_CRP` com o CRP verificado no formato região/número.
3. Configure `CLINICAL_ENCRYPTION_KEY` com 32 bytes em Base64. Gere a chave uma vez com `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` se a clínica ainda não tiver uma. Guarde a chave com segurança também fora da Hostinger, pois a restauração dos dados criptografados depende dela.
4. Na mesma implantação, configure `CLINICAL_WORKSPACE_ACTIVATE_ON_BUILD=true`, `PLATFORM_V3=true` e `CLINICAL_WORKSPACE_ENABLED=true`. Use também `CLINICAL_DOCUMENTS_ENABLED=true` para laudos e `TEMPLATES_ENABLED=true` para a biblioteca de modelos de laudo. Aplique as variáveis e faça uma nova implantação. Se o painel reiniciar a versão anterior ao salvar as variáveis, o site pode ficar indisponível até a conclusão da implantação.
5. Confira `/api/health` com `bootstrap.ready=true` e `/api/auth/session` com `features.workspace=true`. Entre em `/profissional/area` e conclua a configuração do autenticador no primeiro acesso. Remova as variáveis temporárias `CLINICAL_WORKSPACE_ACTIVATE_ON_BUILD` e `CLINICAL_OWNER_CRP`.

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

Observacao: o `npm run build` do backend executa build do frontend automaticamente.
No startup, com `AUTO_MIGRATE=true`, o backend tenta criar o banco/tabelas automaticamente.

## Opcao B: Desenvolvimento local (2 processos)

## 1) Banco MySQL

Crie o schema e tabelas:

```sql
SOURCE backend/database/schema.sql;
SOURCE backend/database/seed.sql;
```

Se voce ja tinha banco criado antes desta versao, rode tambem:

```sql
SOURCE backend/database/migrations/20260215_google_whatsapp_integration.sql;
```

Alternativa automatica:

- Defina `AUTO_MIGRATE=true` no backend.
- O servidor cria tabelas/colunas faltantes ao iniciar.
- Se o usuario MySQL nao tiver permissao para `CREATE DATABASE`, o banco precisa existir previamente.
- Em hospedagens Hostinger, use o nome real do schema em `DB_NAME` (ex.: `u123456789_psicologa`).

## 2) Backend

```bash
cd backend
cp .env.example .env
npm install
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

- `npm --prefix backend test` e `npm --prefix frontend run build`. Com frontend local na 5173, `python qa/v2-smoke.py` usa Chromium via Playwright e intercepta a API para validar o fluxo sem gravar dados.
- Antes de trocar o domínio que atende pacientes: testar o backup e a restauração da V1, homologar a V2 e preparar configuração de produção separadamente. Fazer a virada em janela controlada, preservar a referência e o artefato da V1 e prever retorno do tráfego à V1 sem excluir o banco da V2. Após a virada, não aceitar gravações simultâneas nas duas agendas. Não apagar dados históricos nem rodar migração em produção automaticamente.
