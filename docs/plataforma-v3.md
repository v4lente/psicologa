# Modelos de laudos e portal do paciente

## Ativação em homologação

Use uma instância isolada com e-mails e cadastros fictícios. Os comandos desta página partem de `backend/`. Instale as dependências com `npm ci` e `npm --prefix ../frontend ci`. Use o mesmo domínio HTTPS para o site e a API, com `VITE_API_URL=/api`. A compilação do frontend não executa a migração V3.

1. Faça e teste a restauração de um backup. Use uma cópia da V2 sem tráfego de usuários e preserve a chave clínica original. Não troque a chave de uma base com documentos. Configure o limite de pacote do banco para pelo menos 16 MiB.
2. Confira as tabelas de base e os passos da V2 no [README](../README.md). Para uma base nova, rode a aplicação V2 primeiro para criar a conta administradora. Rode `npm run migrate:clinical`, confira o CRP e cadastre o perfil profissional. O `ADMIN_EMAIL` precisa identificar a conta administradora dessa agenda. Revise todos os registros de `clinical_profiles` antes da migração.
3. Pare as gravações e use um usuário autorizado a criar e alterar tabelas. Na primeira implantação, execute `npm run migrate:platform`. Para atualizar uma V3 já instalada, execute `npm run migrate:patient-care` com a chave clínica original. O comando transfere datas, situação e arquivamento de cada cadastro legado para seu acompanhamento, preservando o paciente, os laudos, as consultas e a conta do portal. Se houver cadastros legados com nenhum ou múltiplos vínculos, o comando indica os IDs para conferência. Resolva esses vínculos antes de reexecutar. A rotina aceita reexecução. Faça a atualização da aplicação e do banco na mesma janela.
4. Defina as variáveis abaixo, compile e inicie a aplicação. Para a Hostinger use a raiz `backend`, entrada `index.js` e comando `npm run build:frontend`. Para o primeiro acesso administrativo use uma senha forte de pelo menos 12 caracteres e configure o autenticador. Se necessário, solicite a redefinição pelo e-mail já verificado.
5. Confira a inicialização em `/api/health`, campo `bootstrap.ready`. O processo recusa acesso à API quando a presença das tabelas V3 diverge da configuração. Prove o fluxo abaixo com pelo menos dois profissionais e dois pacientes antes de avaliar a produção.

| Variável | Valor e uso |
| --- | --- |
| `PLATFORM_V3` | `true` após a migração. Ativa sessões, equipe, pacientes e agenda individual. |
| `CLINICAL_DOCUMENTS_ENABLED` | `true` habilita os laudos. |
| `TEMPLATES_ENABLED` | `true` habilita a biblioteca e o uso de modelos novos. Os laudos já vinculados conservam a cópia. |
| `PATIENT_PORTAL_ENABLED` | `true` habilita convites de pacientes, liberação de laudos e portal. |
| `CLINICAL_ENCRYPTION_KEY` | 32 bytes em Base64, obrigatória na V3. Protege também os cadastros clínicos, o segundo fator e os modelos. Guarde a chave fora da base. |
| `NODE_ENV`, `FRONTEND_ORIGIN` | Em produção, use `production` e as origens HTTPS exatas separadas por vírgula, sem barra final. A primeira recebe os links de ativação. |
| `TRUSTED_PROXIES` | Endereços ou redes dos proxies reversos verificados, separados por vírgula. Use `loopback` para um proxy que se conecta localmente. Deixe vazio quando o Express recebe conexões diretas. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Servidor e remetente verificados para convites e recuperação. Porta 465 com TLS direto ou 587 com STARTTLS. |
| `PORTAL_NOTIFY` | Opcional, padrão `false`. Com `true`, envia um aviso genérico por e-mail ao liberar uma versão para conta ativa. Não anexa documentos. Falha de envio não desfaz a liberação. |
| `AUTO_MIGRATE` | Recomenda-se `false` após preparar a base. Mantenha as credenciais de migração separadas das usadas pela aplicação. |

## Operação

Na recuperação de senha, a resposta HTTP 202 é a mesma para todas as contas. Consulte os logs de execução para diagnosticar o envio. `smtp_config_missing` informa os nomes das variáveis ausentes. `smtp_port_invalid` indica a porta inválida, `account_link_requires_https` indica que o primeiro endereço em `FRONTEND_ORIGIN` precisa usar HTTPS em produção, e `smtp_send_failed` mostra o código do erro do SMTP.

- **Equipe** — um administrador confere o CRP e o e-mail antes de convidar o profissional. Pode reenviar um convite pendente ou suspender uma conta profissional. O perfil administrativo sozinho não dá acesso a fichas. A conta da agenda pública acumula as duas funções.
- **Modelos globais** — crie o modelo e use apenas exemplos fictícios. Abra Campos personalizados, adicione cada variável e insira-a no texto pelo menu Inserir campo. As seis seções mantêm sua ordem. O cabeçalho e o rodapé se repetem. Revise a prévia A4 e salve a versão. Publicar permite escolher a equipe toda ou profissionais específicos. Editar cria outra versão. Arquivar encerra a distribuição. Cópias privadas e laudos anteriores permanecem independentes.
- **Meus modelos** — o psicólogo pode criar uma cópia, editar seus próprios modelos e enviar o seu logotipo. Use imagens PNG, JPEG ou WebP de até 1,4 MB cada. Há limite de dez imagens e 3 MB no modelo normalizado. As tabelas aceitam até seis colunas, sem mesclagem. Confira os acentos, as margens e a paginação no PDF. As fontes do PDF são Helvetica, Times e Courier.
- **Pacientes** — cadastre nome e nascimento. Confira os dados de contato. A agenda pública continua vinculada à profissional indicada na migração. Na visão geral, confira e vincule manualmente cada consulta ou caso antigo. O responsável principal pode confirmar a autorização do paciente e usar **Vincular outro psicólogo** na ficha. O paciente mantém o mesmo cadastro e sua própria conta do portal. Cada profissional mantém sua própria situação, datas, consultas, histórico e laudos. O nome e o e-mail nunca criam vínculos automáticos. No Histórico, a consulta vinculada aparece na data e no horário do agendamento. A data do vínculo aparece como informação complementar. Confira com cuidado, pois a interface não permite trocar o paciente de um documento. Use a aba Consultas para agendar com a disponibilidade do profissional conectado. O Google usa a conta individual e a agenda principal. O WhatsApp, se habilitado, continua usando o remetente da plataforma.
- **Laudos** — inicie o rascunho na ficha e selecione o modelo e, quando pertinente, a consulta. Os dados do cadastro ficam registrados ao iniciar. A idade é calculada na data de emissão em São Paulo. Confira os dados antes de finalizar. A prévia registra RASCUNHO — SEM ASSINATURA em cada página. Preencha os campos obrigatórios, as seis seções e o local. Assine externamente, confira e anexe o PDF assinado. Em Versões, confira o destinatário e clique em Liberar para o paciente. A liberação é individual por versão. Uma revisão não revoga versões antigas. Revogar impede novas consultas ao arquivo no portal, sem recolher cópias baixadas. O comprovante e a conferência da assinatura são manuais e independentes do download.
- **Portal** — após conferir pessoalmente a identidade e o e-mail individual de um adulto, envie o convite pela ficha. Links de uso único vencem em 30 minutos. A ativação cadastra senha e autenticador TOTP. Aguarde um novo código após ativar. A sessão expira em oito horas. Em `/paciente/login`, o paciente consulta seus horários, links do Meet e PDFs liberados. O portal não permite alterar a agenda. O responsável principal administra o acesso. Cada psicólogo pode arquivar e restaurar seu próprio acompanhamento. O arquivamento bloqueia novas alterações, assinaturas e liberações de laudos daquele acompanhamento. É possível baixar versões existentes e revogar liberações anteriores. Arquivar o último acompanhamento suspende a conta do portal e encerra as sessões. Depois de restaurar um acompanhamento, o responsável principal pode reativar o acesso.
- **Conta** — trocar senha encerra as sessões. A recuperação por e-mail exige o autenticador já cadastrado. Perda do autenticador exige atendimento manual com conferência de identidade. Cada e-mail é único na plataforma. Não há delegação para responsáveis ou troca autônoma de e-mail após ativação.

## Backup e recuperação

Mantenha `BACKUP_ENCRYPTION_KEY` com 32 bytes aleatórios em Base64 diferente da chave clínica, somente no ambiente de backup. Guarde as duas chaves separadas dos arquivos. Configure `DB_DUMP_BIN` com o caminho do `mariadb-dump` ou utilitário compatível. Escolha arquivos novos em armazenamento restrito fora do projeto e da pasta pública.

```sh
npm run backup:platform -- create /cofre/clinica-01.bin
npm run backup:platform -- verify /cofre/clinica-01.bin
npm run backup:platform -- extract /cofre/clinica-01.bin /volume-protegido/recuperacao.sql
```

O backup abrange o banco, incluindo credenciais de integrações e dados da agenda. Verifique o código de saída e descarte arquivos incompletos. A extração verifica a autenticação antes de gravar SQL em claro. Importe em **outro banco vazio**, usando o cliente do mesmo fornecedor. Mantenha integrações externas desligadas. Invalide sessões e convites na cópia restaurada antes de liberá-la. Confira contagens, cadastros, histórico, hashes e abertura de PDFs com a chave clínica original. Remova o SQL temporário conforme os procedimentos do ambiente. Teste periodicamente a restauração e defina retenção, controle de acesso, incidentes e responsabilidades com a equipe responsável antes de usar dados reais.

Para recuar, desligue o portal ou a criação de modelos pelas respectivas variáveis. Para voltar à V2, restaure o serviço anterior com sua própria base e chaves. Não aponte a versão antiga para a base V3. Preserve as gravações posteriores e reconcilie as agendas antes de retomar o atendimento.

## Testes locais

- `npm test` roda a suíte padrão.
- Para integração V3, use MariaDB local descartável, `DB_HOST=127.0.0.1`, `DB_NAME=v3_test_clinic`, `NODE_ENV=test`, `AUTO_MIGRATE=true`, `RUN_PLATFORM_INTEGRATION=1`, as quatro flags funcionais ativas e segredos exclusivos de teste. Desligue SMTP, avisos, Google e WhatsApp. Rode `node --test test/platform.integration.test.js`. O teste cria dados fictícios e captura o convite sem enviar e-mail.
- Para a suíte clínica anterior use outra base com prefixo `v2_test_`, `PLATFORM_V3=false`, `RUN_CLINICAL_INTEGRATION=1` e a flag de teste V3 desligada. Rode `npm test`.
- Na Hostinger, use uma instância HTTPS e contas fictícias para a homologação. Registre o resultado da entrega por SMTP de convite e redefinição, da ativação com autenticador, da sessão e do download em celular, da criação de evento e Meet na agenda individual de dois profissionais e, quando habilitados, do aviso genérico do portal e da confirmação via WhatsApp. Valide o limite do proxy para PDFs e revogue uma versão após baixá-la para verificar a interrupção de novos downloads.
