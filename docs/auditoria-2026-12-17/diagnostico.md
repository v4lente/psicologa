# Diagnóstico da plataforma Thais Coletto

**17 de dezembro de 2026 · revisão `dd28b2f` · [Plano de ação e prioridades](README.md)**

A prioridade mais alta é garantir que a profissional saiba o que foi efetivamente salvo. A auditoria reproduziu uma perda de edição na V4. Também encontrou divergências entre o que o site anuncia e o que a API aceita como horário disponível ou conteúdo publicado. Os resultados são locais. A versão em produção, a configuração do banco real e o uso de cada módulo permanecem desconhecidos.

## O que a revisão técnica mudou

A avaliação de arquitetura foi confrontada com uma segunda leitura do código por um agente de desenvolvimento web antes da consolidação deste documento. A coluna central registra a objeção do revisor. Os testes adicionais foram feitos na auditoria local.

| Proposta inicial | Objeção do especialista web | Decisão final |
|---|---|---|
| Começar pela reserva e pela publicação | A mensagem de sucesso de uma evolução podia sobreviver a uma nova edição | O teste A → B confirmou a perda. Proteger o rascunho clínico antes de alterar a navegação. |
| Liberar o horário cancelado alterando o índice da V2 | A migração V3 reconhece o índice pela presença de uma única coluna e poderia deixar de incluir o profissional | Investigar a versão em uso, testar a transição completa e alterar apenas os esquemas afetados. |
| Corrigir o formato da data e o filtro de publicação | O formulário também promete rascunho e devolve um número onde a API exige booleano | Corrigir criação, edição e visibilidade juntas. O erro 422 foi reproduzido. |
| Criar respostas menores para a tela clínica | A rota de linha do tempo já existe, mas filtra após carregar os dados | Restringir a leitura na origem e preservar pendências de dias anteriores. |
| Concentrar as regras de acesso e os menus | Visibilidade de link e autorização de operação têm funções diferentes | Centralizar destinos, títulos e menus no cliente. Manter a validação independente no servidor. |
| Otimizar os arquivos gerados pelo Vite | Um arquivo separado ainda pode ser requisitado ao abrir a primeira tela | A rede confirmou o download do editor em Meu dia. Medir por rota e adiar a carga até o uso. |

## 1. Onde se perde uma edição

**C01 · Crítica na V4 · Reproduzida.** Em um atendimento fictício em andamento, abri Evolução, escrevi A e salvei. Troquei A por B. A mensagem permaneceu verde, com “Rascunho salvo”. Cliquei em Agenda e usei Voltar. Ao reabrir Evolução, o campo mostrava A. A versão persistida foi mantida. A última alteração local foi descartada sem aviso.

| Antes de sair, com B no campo | Depois de voltar, com A no campo |
|---|---|
| ![Orientações com versão B e mensagem Rascunho salvo](evidencias/antes.png) | ![Orientações exibe apenas a versão A após o retorno](evidencias/depois.png) |

[Progress.jsx, linhas 39–115](../../frontend/src/features/workspace/Progress.jsx#L39) guarda a mensagem separada do registro. [ClinicalSession.jsx, linhas 14–69 e 120–229](../../frontend/src/features/workspace/ClinicalSession.jsx#L120) protege as anotações privadas e trata o encerramento formal. A evolução fica no estado local, e os links de saída não aguardam esse salvamento. O servidor já compara revisões em [workspace.js](../../backend/src/modules/platform/workspace.js). A solução pode aproveitar esse controle. A evolução avulsa usa o mesmo editor e deve entrar na regressão.

## 2. Da visita à reserva

**A01 · Alta se a V2 estiver em uso · Reproduzida.** Em base nova, criei uma disponibilidade, reservei 05/06/2031 às 10h, cancelei e consultei novamente. Comparei os serviços nas duas estruturas de banco.

| Estrutura | Resultado da consulta | Segunda reserva |
|---|---|---|
| V2, índice por data e início | `isAvailable: true` | `ER_DUP_ENTRY`, convertido em HTTP 409 pelo middleware |
| V3 migrada com V4 habilitada | `isAvailable: true` | Nova reserva registrada |

A [consulta de disponibilidade](../../backend/src/modules/availability/availability.service.js#L76) desconsidera cancelamentos. O [índice base](../../backend/database/schema.sql#L44) e a [inicialização automática](../../backend/src/bootstrap/autoMigrate.js#L161) mantêm o horário ocupado. A [migração V3](../../backend/src/scripts/migrate-platform.js#L63) gera `reserved_start` nulo quando há cancelamento. Ao decidir se troca o índice, verifica apenas se ele contém essa coluna. Uma correção isolada na V2 pode impedir duas agendas distintas de reservarem o mesmo horário após a migração.

**A02 · Alta · Reproduzida.** O formulário aceita 121 caracteres no nome. O [esquema de entrada](../../backend/src/modules/appointments/appointments.schema.js#L4) aceita até 120. Após o 422, a tela informa que não conseguiu verificar o resultado, remove a seleção e obriga a escolher outro horário, sem identificar o campo. O [cliente HTTP](../../frontend/src/api/client.js) descarta os detalhes enviados pelo [tratamento de erros](../../backend/src/shared/middlewares/errorHandler.js). O comportamento contraria a finalidade de [identificação de erros da WCAG](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html).

Em um conflito real entre duas reservas locais, a segunda recebeu 409, e o formulário manteve o contato ao escolher outra vaga. Esse fluxo deve permanecer. Em uma reserva válida sem integrações, a confirmação mostrou apenas “Agendamento registrado.”. O resumo com a data e o horário desapareceu. Depois de Revisar, o foco caiu no corpo da página e Tab alcançou Enviar. Há margem para anunciar melhor cada etapa, sem evidência de bloqueio por teclado.

**A03 · Média · Leitura de código.** O [calendário público](../../frontend/src/components/BookingCalendar.jsx#L26) começa no dia local do navegador. A API usa o relógio do servidor na V2 e São Paulo quando há profissional vinculado. A revisão omite ano e fuso. Todos os dias futuros do mês ficam habilitados, e cada data exige outra consulta para verificar vagas. O paciente pode ter de explorar vários dias, sobretudo quando a agenda é esparsa. As regras semanais sozinhas não confirmam a existência de uma vaga.

**A04 · Risco operacional · Leitura de código.** Em [appointments.service.js](../../backend/src/modules/appointments/appointments.service.js#L10), a reserva é gravada antes das chamadas a Google e WhatsApp. Há tratamento para falhas dos provedores, mas uma falha na atualização posterior ou a perda da resposta pode deixar o usuário sem saber se a reserva existe. Não houve chamada a provedores reais. A necessidade de uma fila depende da frequência e da duração dessas falhas.

## 3. Publicação e descoberta

**E01 · Alta · Três resultados independentes.** A [tela administrativa](../../frontend/src/components/AdminContentManager.jsx#L49), o [esquema](../../backend/src/modules/content/content.schema.js) e o [serviço](../../backend/src/modules/content/content.service.js#L13) divergem sobre a representação de um artigo.

| Operação | Evidência e limite da conclusão |
|---|---|
| Salvar rascunho sem data | A API recebe `null` e substitui por agora em ISO. No MariaDB 12.2.2 local, a criação retornou 500. O serviço registrou `ER_TRUNCATED_WRONG_VALUE` para a data ISO. Em banco que aceite a conversão, o texto pode sair como publicado. O esquema já permite `NULL`. |
| Publicar no futuro | Com data válida para o banco em 2031, a consulta pública devolveu o texto em 2026 e a página exibiu o resumo. O filtro atual exige apenas data não nula. |
| Editar sem tocar em Destaque | O botão Salvar gerou 422. A resposta detalhou que `isFeatured` veio numérico e deveria ser booleano. A interface mostrou apenas “Dados invalidos”. |

**E02 · Média · Reproduzida.** “Explorar conteúdos” leva a uma seção com título e resumo. No teste com um texto, havia zero links no cartão. A [listagem pública](../../backend/src/modules/content/content.service.js#L13) envia até 12 textos completos, e [FeaturedContent](../../frontend/src/components/FeaturedContent.jsx#L19) ignora o corpo e o identificador textual. Não há URL para ler ou compartilhar o artigo. A edição recria o identificador a partir do título, o que quebraria links futuros. O ganho editorial depende de a clínica querer manter textos completos.

**S01 · Alta para a entrega web · HTTP local.** A página já tem idioma, título, descrição, URL canônica, informações de compartilhamento e JSON-LD. O React gera um H1 na página inicial. O HTML inicial contém a raiz vazia e os mesmos metadados em todas as rotas.

| Requisição direta ao Express | Resposta observada |
|---|---|
| `/` | 200 HTML, sem cabeçalho de exclusão |
| `/admin/login`, `/paciente`, `/profissional/area` | 200 HTML com `X-Robots-Tag: noindex, nofollow`, apesar da meta global `index, follow` |
| `/nao-existe` | 200 HTML. O roteador levou à página inicial. |
| `/assets/ausente.js` | 200 HTML em lugar do arquivo solicitado |
| `/api/nao-existe` | 404 JSON, comportamento esperado |

O [sitemap](../../frontend/public/sitemap.xml) lista a página inicial e o login administrativo. A [entrega pelo Express](../../backend/src/app.js#L65) já exclui o login da indexação. O problema é a inconsistência entre os sinais e a resposta genérica para caminhos inexistentes. Não há evidência de indexação de dados privados. O Google orienta incluir [URLs desejadas no sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap?hl=pt-br), deixar o robô ler o [noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing?hl=pt-br) e evitar [falsos sucessos em aplicações JavaScript](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics?hl=pt-br).

**S02 · Oportunidade editorial.** A [apresentação](../../frontend/src/components/Hero.jsx) comunica acolhimento, profissão e registro. [Sobre](../../frontend/src/pages/HomePage.jsx) repete parte do texto. Falta orientar a escolha entre os dois serviços, explicar como funciona o primeiro contato e esclarecer modalidades e confirmação. Validar essas informações com a profissional. Conferir também o domínio, o contato, a imagem social e a correspondência do [JSON-LD](../../frontend/index.html) com a oferta real antes de expandir páginas.

## 4. Navegação, design system e acessibilidade

| [Site público](evidencias/home390.png) | [Meu dia](evidencias/dia390.png) | [Portal simulado](evidencias/portal390.png) |
|---|---|---|
| ![Site com acesso direto a agendamento e conteúdos](evidencias/home390.png) | ![Meu dia com menu em quatro linhas para profissional que também administra](evidencias/dia390.png) | ![Portal com menu e seções de consultas e laudos](evidencias/portal390.png) |

**N01 · Média · Navegação.** No [desktop](evidencias/dia1366.png), a barra lateral deixa agenda e pendências visíveis juntas. No celular, o menu expandido da conta profissional com administração empurra as ações para baixo. O H1 de Meu dia começou a 309 px do topo em 390 px de largura e a 412 px em 320 px. O tamanho do menu é mensurável. O impacto na velocidade de uso precisa de validação com profissionais. Manter visíveis Meu dia, Agenda, Pacientes e o acesso a um atendimento em curso ao testar uma versão compacta.

**N02 · Média · Navegação.** Indo de Configurações para Minha conta, o título da aba continuou “Configurações”. No acesso direto, permaneceu o título do site público. No portal simulado, Consultas, Laudos e Perfil também mantiveram o título público. Uma URL inválida em `/paciente/pagina-invalida` exibiu “Meus laudos” pelo tratamento genérico de [Platform.jsx](../../frontend/src/features/platform/Platform.jsx#L144). Na V4, o menu pode marcar Prontuários enquanto o título vem do prefixo Pacientes. A seleção está distribuída entre [App](../../frontend/src/App.jsx), [ProfessionalLayout](../../frontend/src/features/workspace/ProfessionalLayout.jsx), [ClinicalWorkspace](../../frontend/src/features/workspace/ClinicalWorkspace.jsx#L87), [WorkspaceHeader](../../frontend/src/ui/DesignSystem.jsx#L39) e [login](../../frontend/src/pages/AdminLoginPage.jsx). A agenda já preserva data e visualização na URL. O retorno da ficha deve preservar também a origem da navegação.

**D01 · Média · Design system.** Preservar a identidade ameixa e rosa, a combinação Manrope e Playfair Display, as fontes locais e os [tokens](../../frontend/src/styles/tokens.css). O [sistema base](../../frontend/src/styles/system.css) já dispõe de foco visível e redução de movimento. O [guia de desenvolvimento](../../frontend/src/ui/DesignGuide.jsx) cobre controles básicos. Faltam exemplos dos diálogos, calendário, seletor de visualização, estados clínicos e salvamento usados na V4. O botão compartilhado está em [platform/shared.jsx](../../frontend/src/features/platform/shared.jsx), junto de HTTP, arquivos e consultas. Já [DesignSystem.jsx](../../frontend/src/ui/DesignSystem.jsx) conhece autenticação e rotas. Isso dificulta alterar um controle sem trazer regras de outra tela. Existem ainda dois arquivos chamados `workspace.css`, um no [painel base](../../frontend/src/styles/workspace.css) e outro na [área V4](../../frontend/src/features/workspace/workspace.css).

**D02 · Média · Verificações de acessibilidade.** A varredura com axe-core 4.14.1, em 390 px, não sinalizou violações na página inicial testada. Encontrou `label-content-name-mismatch` na marca do login, do portal e das três telas profissionais avaliadas. Na V4, o texto visível inclui “Área profissional” e o nome acessível usa “Meu dia”. Na marca base, conferir a pontuação e a composição do nome com leitor de tela. Em Pacientes sem resultados, encontrou `heading-order` na passagem de H1 ao H3 fixo de [EmptyState](../../frontend/src/ui/DesignSystem.jsx#L142). O portal usa o ícone padrão de calendário até para laudos. Tratar os alertas com revisão humana de [rótulos acessíveis](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html) e [ordem de foco](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html).

## 5. Arquitetura, diretórios e operação

**B01 · Alta · Dados clínicos por tela.** A resposta geral de `GET /api/professional/workspace` trouxe chaves de CPF, endereço, escolaridade e contato de um cadastro fictício. [workspace-data.js](../../backend/src/modules/platform/workspace-data.js#L36) decifra os cadastros vinculados, consulta as visitas sem intervalo e determina títulos de laudos a partir do corpo. [workspace.js](../../backend/src/modules/platform/workspace.js#L32) restringe a linha do tempo por período depois da leitura ampla. [remote.js](../../frontend/src/features/workspace/remote.js) reaproveita o resultado em transições com a mesma URL de dados e recarrega após várias gravações. A carga tende a crescer com o histórico.

O código já restringe vínculos, condiciona o corpo das evoluções ao paciente e as notas ao atendimento. As suítes de isolamento passaram. O achado indica excesso de dados para a tarefa de uma conta autorizada. Não foi observado acesso entre contas indevidas. Limitar as consultas e a resposta sem perder pendências antigas, atendimento ativo, auditoria e escopo por profissional.

**B02 · Média · Dependências.** A divisão entre front e back permite implantação única. As áreas de negócio, porém, atravessam diretórios organizados por geração.

| Onde | O que dificulta a manutenção |
|---|---|
| [Frontend](../../frontend/src) | `components/` mistura site e administração. A [ficha V4](../../frontend/src/features/workspace/Patients.jsx#L7) importa o formulário da [V3](../../frontend/src/features/platform/Patients.jsx), e [AppointmentDialogs](../../frontend/src/features/workspace/AppointmentDialogs.jsx#L12) declara outro formulário curto. Os dois têm funções distintas. Duplicar validações e mapeamentos aumenta o risco de divergência. |
| [Backend](../../backend/src/modules) | Agendamento, disponibilidade e conteúdo separam rotas, controladores e serviços. Em `platform/`, contas, pacientes e prontuários agrupam HTTP, SQL e regras. [common.js](../../backend/src/modules/platform/common.js) fornece acesso ao banco e importa a transação do repositório de laudos. A [agenda](../../backend/src/modules/appointments/appointments.service.js) usa essa infraestrutura e também é chamada pelo prontuário. |
| [Documentação](../plataforma-v4.md#1-jornada-de-atendimento) | O diagnóstico histórico ainda descreve recursos implementados como inexistentes. A árvore inicial do README omite as áreas profissionais mais novas. Isso confunde decisões sobre o que manter e migrar. |

**B03 · Média · Carregamento.** O build gerou entrada JS de 261,12 kB e CSS de 38,35 kB, estimados em 85,96 e 9,01 kB com gzip pelo Vite. [App.jsx](../../frontend/src/App.jsx#L4) importa painel, login e laudos de forma estática. [global.css](../../frontend/src/styles/global.css) inclui estilos profissionais. Em abertura direta de Meu dia, a rede registrou a entrada, ClinicalWorkspace, Patients e **Editor**. Só o editor representa 471,78 kB no relatório do build, 150,34 kB estimados com gzip. [Library](../../frontend/src/features/workspace/Library.jsx), [Progress](../../frontend/src/features/workspace/Progress.jsx) e [ClinicalSession](../../frontend/src/features/workspace/ClinicalSession.jsx) o importam diretamente. Esses tamanhos não medem transferência real, latência ou velocidade percebida.

**O01 · Alta · Implantação e testes.** O [build do backend](../../backend/package.json) pode executar migrações. [migrate-optional.js](../../backend/src/scripts/migrate-optional.js) registra falha e continua. [AUTO_MIGRATE](../../backend/src/config/env.js#L96) assume verdadeiro, e o [servidor](../../backend/src/server.js) tenta novamente ao iniciar. Há verificações úteis de esquema e ativação clínica explícita. O endpoint de saúde retorna HTTP 200 mesmo durante inicialização. É preciso verificar também `bootstrap.ready`. A configuração da V2 usa token no navegador e a plataforma usa sessão por cookie. Verificar a matriz de versões antes de descontinuar uma via.

O repositório traz [testes de backend](../../backend/test) e [um fluxo V2 com API simulada](../../qa/v2-smoke.py). O pacote do frontend não declara comando de teste. Não há fluxo de integração contínua versionado nesta revisão. A execução padrão pula justamente os três testes que usam banco.

## Como a auditoria foi verificada

- Build de produção do frontend com Vite 5.4.21, `VITE_API_URL=/api` e saída temporária. Aplicação Express carregada em cópia isolada, com sessões de teste e sem executar o deploy ou a inicialização da hospedagem.
- Node 24.13.0. A execução padrão de `npm --prefix backend test` aprovou seis testes e pulou três. As três suítes puladas passaram separadamente em schemas descartáveis no MariaDB 12.2.2, com dados fictícios e integrações externas desativadas. Seguir o [guia V3](../plataforma-v3.md) e o [guia V4](../plataforma-v4.md#testes-de-integração) para configurar os testes. Usar uma base isolada por suíte.
- Chromium via Playwright. Abertura da página inicial, login, Meu dia, Agenda, Pacientes e portal em larguras de 320, 390, 768 e 1366 px. Um H1 e nenhuma rolagem horizontal da página nos estados medidos. O portal no navegador usou respostas simuladas. A agenda, as evoluções e a gestão de conteúdo usaram API local e banco descartável.
- Não foram avaliados produção, Search Console, tráfego, métricas de campo, provedores externos, leitores de tela, Safari, Firefox nem uso por pacientes ou profissionais reais. O roteiro Python existente não foi executado. Os fluxos desta auditoria usaram scripts temporários. Não há certificação de acessibilidade ou conformidade legal.


