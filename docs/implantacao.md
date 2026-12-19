# Implantação e operação

## Hospedagem

O backend Express serve o frontend compilado e a API sob o mesmo domínio.
Na Hostinger, configure a aplicação Node.js com os seguintes parâmetros.

| Configuração | Valor |
| --- | --- |
| Versão do Node.js | 22 |
| Diretório raiz | `backend` |
| Instalação | `npm ci` |
| Compilação | `npm run build` |
| Inicialização | `npm start` |
| Arquivo de entrada | `index.js` |

O build instala as dependências do frontend pelo lockfile, compila Vite e copia
`frontend/dist` para `backend/public`. Na hospedagem, defina as variáveis do
backend no painel **Environment Variables** e reinicie o processo após alterar
valores utilizados em execução.

Use `NODE_ENV=production`, `FRONTEND_ORIGIN` com o endereço HTTPS do site,
`VITE_API_URL=/api`, segredos exclusivos e `AUTO_MIGRATE=false`. Consulte o
[modelo de ambiente](../backend/.env.example) e as instruções de
[conexão segura ao MySQL](seguranca-dependencias.md#compatibilidade-com-a-conexão-ao-banco).

Configure as credenciais de banco da aplicação. Execute as migrações
separadamente, com um usuário autorizado a criar e alterar tabelas.

### Diagnóstico da publicação

- Se o build informar que `frontend/package.json` está ausente, publique o
  repositório completo. Outra opção é executar
  `npm --prefix backend run build:assets` na raiz e empacotar `backend/` com
  `backend/public/` e o lockfile. Exclua arquivos `.env` e `node_modules` do ZIP.
  Nesse modo, use `npm run build:frontend` como comando de build.
- Em caso de erro 503, confirme a entrada `index.js` e consulte os logs de
  inicialização. O arquivo `app.cjs` atende hospedagens legadas sem suporte a ESM.
- Se o frontend for hospedado separadamente, preserve os caminhos e as respostas
  404 e o cabeçalho `X-Robots-Tag` das áreas privadas. Encaminhe `/sitemap.xml`
  e `/conteudos/:slug` ao Express para obter os metadados e a visibilidade da
  publicação em tempo real.

## Preparação da base e módulos clínicos

Os comandos desta seção partem de `backend/`. Antes da primeira ativação, use
uma instância isolada com cadastros fictícios, credenciais específicas de teste
e integrações de mensagens desativadas.

### Agenda e laudos (V2)

1. Configure o banco e execute `npm run migrate`. Para uma base nova, inicie a
   aplicação com `PLATFORM_V3=false` para provisionar a conta administradora.
   Os arquivos [schema.sql](../backend/database/schema.sql) e
   [seed.sql](../backend/database/seed.sql) também estão disponíveis para uma
   instalação local com o schema `psicologa_thais` e dados de demonstração.
2. Para preparar o módulo de laudos, execute `npm run migrate:clinical`. Confira
   o CRP da conta profissional e cadastre seu perfil. Use o e-mail e o CRP
   verificados no lugar dos valores fictícios do exemplo.

   ```sql
   INSERT INTO clinical_profiles (owner_id, crp)
   SELECT id, '00/00000' FROM users
   WHERE email = 'profissional@example.test' AND role = 'admin';
   ```

3. Em uma instalação nova, gere a `CLINICAL_ENCRYPTION_KEY` com
   `openssl rand -base64 32` e guarde-a em armazenamento seguro. Em uma base com
   documentos clínicos, use a chave original. Configure
   `CLINICAL_DOCUMENTS_ENABLED=true` e reinicie a aplicação.
4. Acesse `/profissional/laudos` com a conta habilitada. Valide o fluxo de
   rascunho, preenchimento das seis seções, finalização, PDF, anexo assinado e
   comprovante. A profissional assina e confere os documentos externamente. O
   sistema registra a conferência e conserva as versões finalizadas e os hashes.

### Equipe, portal e prontuário (V3 e V4)

Para a primeira ativação a partir de uma agenda que possua apenas as cinco
tabelas iniciais e uma conta administradora, use `npm run activate:workspace`
com `PLATFORM_V3=true`, `CLINICAL_WORKSPACE_ENABLED=true`, `ADMIN_EMAIL`,
`CLINICAL_OWNER_CRP` verificado e a chave clínica. O comando prepara os módulos
clínicos, o perfil e as tabelas da plataforma e do prontuário.

Para preparar outros cenários ou atualizar bases existentes, siga os guias de
[plataforma V3](plataforma-v3.md) e de
[ativação da área clínica V4](plataforma-v4.md#9-ativação-da-área-de-trabalho-clínica).
Esses guias detalham também os testes, os perfis e a recuperação de dados.

## Migração e promoção da versão

1. Identifique as funcionalidades habilitadas, o motor do banco e seu modo SQL.
   Suspenda novas gravações durante a atualização. Preserve a versão anterior,
   as chaves e um backup cuja restauração tenha sido testada.
2. Execute `npm run migrate` com as credenciais de migração. O índice de reserva
   usa `date, reserved_start` na V2 e `owner_id, date, reserved_start` na
   plataforma. Consultas canceladas permanecem no histórico e liberam a vaga.
3. Aplique as migrações necessárias conforme o estado do banco e os guias de
   ativação correspondentes. Confira o estado do schema após qualquer falha.
4. Inicie a versão candidata em homologação e execute
   `npm run check:ready -- https://endereco-da-homologacao`. Confira também
   `features` em `/api/auth/session` e exercite os recursos habilitados com
   contas fictícias.
5. Promova a versão após a aprovação das migrações e dos testes. Mantenha a
   instância candidata fora do tráfego se a inicialização falhar. Para recuar,
   restaure a versão anterior e uma base compatível com as chaves correspondentes.
   Reconcilie as gravações posteriores ao backup antes de retomar o atendimento.

Os agendamentos e a publicação editorial usam `America/Sao_Paulo`.
`contents.published_at` representa um instante UTC com precisão de segundos. A
API aceita instantes com `Z` ou deslocamento explícito e devolve UTC com `Z`.
Confira registros antigos e o `@@time_zone` da origem antes de promover uma
versão que altere o contrato de leitura e escrita dessas datas.

Consulte o [guia de backup e recuperação](plataforma-v3.md#backup-e-recuperação)
e os [testes de segurança das dependências](seguranca-dependencias.md) durante
a homologação. Para o smoke test da V2, instale `playwright==1.58.0` no Python,
instale Chromium com `python -m playwright install chromium` e execute
`python qa/v2-smoke.py` na raiz com o Vite na porta 5173.
