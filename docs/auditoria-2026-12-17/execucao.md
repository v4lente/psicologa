# Execução do plano de auditoria

As mudanças foram implementadas no repositório. As migrações e os testes de leitura e gravação usaram bases locais com dados fictícios. O ambiente publicado ainda precisa de inventário e homologação.

| Ambiente | Agenda | Laudos | Portal | Modelos |
|---|---|---|---|---|
| V2 descartável | Pública, com cancelamento e reutilização da vaga | Ativos na suíte clínica, desativados na suíte pública | Inativo | Inativos |
| V3 descartável | Individual por profissional e agenda pública vinculada | Ativos | Ativo | Ativos |
| V4 descartável | Agenda individual, Meu dia, atendimento e prontuário | Ativos | Ativo | Modelos de evolução e de laudo |
| Hospedagem | Versão, esquema, motor e modo SQL a confirmar | A confirmar | A confirmar | A confirmar |

O banco usado localmente foi MariaDB 12.2.2 com `STRICT_TRANS_TABLES`. A integração contínua prevê MariaDB 12.2 e MySQL 8.4. As quatro suítes de integração rodam em bases separadas. [Workflow de validação](../../.github/workflows/validation.yml)

## Entregas

| Frente | O que passou a funcionar |
|---|---|
| C01 · Evolução | Avisos de alteração e salvamento, decisão ao sair, aviso do navegador ao recarregar e retenção da edição local em conflito, lentidão e perda da sessão. A versão gravada pode ser consultada no diálogo de reconciliação. O prontuário usa revisão otimista e mantém a finalização imutável. |
| E01 e E02 · Publicação e leitura | Rascunho sem data, publicação imediata, agendamento no horário de Brasília e retirada. O banco grava UTC. O resumo público omite o corpo. Cada conteúdo publicado tem detalhe com slug estável, autoria da clínica, data e metadados. A edição conserva a URL. |
| A01–A04 · Agenda | A V2 libera a vaga cancelada e mantém o histórico. A migração confere as colunas, sua ordem e a unicidade do índice, inclusive na V3. A agenda pública informa os dias com vagas e busca a próxima disponibilidade em até 62 dias. Erros de validação mantêm o contato e o horário. O mesmo envio pode recuperar a confirmação quando a resposta se perde. |
| O01 e S01 · Operação e HTTP | A compilação usa lockfiles e roda sem o banco. Migrações são comandos explícitos. A promoção verifica `bootstrap.ready`. As rotas privadas usam `X-Robots-Tag`. O sitemap inclui a página inicial e os artigos atualmente publicados. Caminhos inválidos, arquivos ausentes e artigos retirados retornam 404. |
| B01 · Dados clínicos | Meu dia recebe identidade mínima, consultas do dia, sessão ativa e pendências antigas. Agenda consulta o intervalo exibido. A ficha consulta o vínculo selecionado e a linha do tempo aplica o período no servidor. A busca de pacientes pagina a resposta. A busca por nome ainda precisa ler os cadastros cifrados vinculados ao profissional para preservar a busca por trechos e a ordem alfabética. |
| N01–N02 e D01–D02 · Interface | O menu móvel deixa Meu dia, Agenda e Pacientes visíveis e reúne as demais entradas em Mais. O atendimento ativo tem acesso direto. Títulos, seção ativa e retorno à origem seguem o contexto da navegação. O guia inclui exemplos de estados de salvamento, diálogos, calendário e falhas. |
| B02–B03 · Estrutura e carregamento | Botão, diálogo e seletor compartilhados ficam em `ui/`. Cabeçalhos de sessão ficam no layout. A camada de banco compartilha a transação. Login, painel e laudos são carregados nas respectivas rotas. O editor rico carrega ao abrir o recurso que o utiliza. |

Na reserva, a tentativa é identificada em memória por um identificador aleatório. Quando a conexão falha, **Conferir minha reserva** reenvia o mesmo identificador para recuperar o resultado. Os testes simularam falhas do calendário e da notificação e confirmaram uma chamada a cada integração para a mesma tentativa. Se a execução parar depois da gravação e antes de notificar, a reserva já está registrada. O reenvio confirma esse registro. A entrega de notificações segue o resultado do processamento original.

## Validação local

- Seis testes padrão passaram. Os quatro testes de integração aparecem como pulados nessa execução e foram executados separadamente, sem casos pulados.
- Foram exercitados cancelamento seguido de nova reserva, disputa pela mesma vaga, regras sobrepostas, repetição de tentativa, dois profissionais no mesmo horário e reexecução de V2 → V3 → V4.
- O Chromium exercitou a evolução em atendimento, em consulta concluída e em evolução avulsa. Cobriu teclado, Voltar, fechamento do diálogo, recarregamento, sessão expirada, atualização lenta e conflito entre duas abas.
- Seis telas passaram no axe em 390 px. As mesmas telas passaram nas verificações de largura em 320 e 390 px. O smoke da V2 cobriu agendamento, navegação e o fluxo de PDFs do laudo.
- No guia de desenvolvimento, foi verificada a abertura do diálogo por teclado, o retorno do foco após Escape e o layout com zoom de 200%. A verificação com leitor de tela permanece pendente.
- Meu dia devolveu 1.307 bytes antes e depois de acrescentar 120 consultas antigas com evoluções finalizadas. A medição local da requisição foi de 14 ms e 12 ms, respectivamente. As pendências antigas ficaram visíveis nas duas leituras.
- O build funcionou com a porta do banco indisponível. O candidato passou na verificação de prontidão e uma migração com conexão inválida retornou erro. A restauração de um registro cifrado foi validada com a chave correspondente. O artefato `dd28b2f` também foi iniciado com uma base V2 restaurada e respondeu ao site e à consulta de vagas.
- A entrada do build passou de 261,12 kB para aproximadamente 253 kB de JavaScript e de 38,35 kB para aproximadamente 20 kB de CSS. O ZIP com `backend/public/` pré-compilado também foi verificado separadamente.
- Em uma medição local com cache vazio, latência simulada de 100 ms e download limitado a 1 MB/s, a Agenda passou de 925 kB para 464 kB de arquivos transferidos, de 7 para 10 requisições de arquivos e de 2,03 s para 1,71 s até a ação **Retomar atendimento** ficar disponível. O primeiro editor, antes carregado junto com a Agenda, ficou disponível 1,01 s após a ação, ante 0,19 s na revisão anterior. Ao retomar o atendimento, o carregamento do editor começa em paralelo com a leitura da consulta e das anotações. Os tempos representam uma execução local com a API simulada.
- A instalação reproduzível do frontend reportou 13 alertas no conjunto de dependências já travado, incluindo um crítico. Os lockfiles da aplicação foram preservados.

## Homologação e publicação

Antes de promover, confirme os recursos em uso na hospedagem e o índice efetivo. Use o [roteiro de migração e promoção](../implantacao.md#migração-e-promoção-da-versão) com uma cópia restaurada. Compare amostras antigas de `published_at` com o horário originalmente pretendido. O código não executa uma conversão em massa das datas já gravadas.

O domínio configurado na aplicação não resolveu por DNS no ambiente de validação. Redirecionamentos do domínio preferencial, inspeção de URL, imagem social e respostas na hospedagem ficaram pendentes. A matriz HTTP foi reproduzida localmente. A revisão dos textos sobre serviços, modalidades e próximo passo depende da profissional. O acervo público usa o campo já existente de conteúdo completo.
