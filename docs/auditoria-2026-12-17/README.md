# Plano de ação da plataforma Thais Coletto

**17 de dezembro de 2026 · revisão `dd28b2f` · [Diagnóstico, confronto técnico e evidências](diagnostico.md)**

A primeira entrega deve **proteger a evolução clínica contra perda silenciosa de edições**. A segunda frente é alinhar publicação e agendamento ao que a interface promete. A revisão de arquitetura e desenvolvimento web convergiu em manter React, Vite, Express e o banco relacional, com implantação conjunta e módulos por responsabilidade. A maioria das falhas está nos contratos entre telas, API e banco.

O [registro de execução](execucao.md) documenta o que foi implementado, os testes realizados e o que ainda depende de homologação ou validação editorial.

## Ordem de execução

| Ordem | Responsável sugerido | Entrega | Condição para avançar |
|---|---|---|---|
| 0 · Imediata | Engenharia e operação | Identificar versões e recursos ativos, preparar cópia descartável e testes de regressão | Matriz de ambientes registrada sem segredos. Restauração ensaiada antes de alterar tabelas. |
| 1 · Crítica | Frontend clínico e QA | C01 · Proteger o rascunho de evolução | Sair, voltar ou receber erro nunca descarta edição sem decisão explícita. |
| 2 · Alta | Backend, frontend e QA | E01 · Publicação. A01–A02 · Reserva e validação. O01 · Implantação | Testes de contrato e migração passam nas versões usadas. Executar em paralelo com C01 quando houver equipe disponível. |
| 3 · Alta | Backend e operação | S01 · Corrigir sitemap e respostas HTTP. B01 · Reduzir dados clínicos | Rotas válidas continuam funcionando. A tela inicial clínica recebe só o necessário. |
| 4 · Média | Produto, design e frontend | A03 · Jornada pública. N01–N02 e D01–D02 · Navegação e acessibilidade | Tarefas centrais funcionam em telas estreitas, por teclado e após recarregar a página. |
| 5 · Incremental | Engenharia e responsável editorial | B02–B03 · Módulos e carregamento. E02 e S02 · Leitura e SEO. A04 · Integrações | Fazer extrações junto das entregas relacionadas. Ampliar a estrutura apenas com necessidade demonstrada. |

As prioridades refletem risco de perda de trabalho, publicação indevida, bloqueio de tarefas e custo de manutenção. Não há estimativa de calendário sem saber quais versões estão ativas e quem executará as tarefas.

## 1. Proteger registros e corrigir contratos

### C01 · Evolução clínica

- [x] Reproduzir o [teste A → B com capturas](diagnostico.md#1-onde-se-perde-uma-edição) em um teste de navegador versionado. Cobrir atendimento em andamento, consulta concluída com rascunho e evolução avulsa.
- [x] Mostrar “Alterações não salvas” assim que qualquer campo, modelo ou texto rico mudar. Distinguir também “Salvando”, “Salvo”, “Conflito” e “Falha ao salvar”. Uma resposta atrasada de A não pode marcar B como salvo.
- [x] Na saída por Agenda, ficha, menu, Voltar ou fechamento do diálogo, oferecer salvar e sair, continuar editando ou descartar com confirmação. Aguardar a gravação antes de navegar. Para recarregar ou fechar a aba, avisar enquanto houver alterações pendentes.
- [x] Manter o texto em edição quando houver falha de rede ou 409, orientar a reconciliação e preservar a revisão no servidor. Evitar cópia clínica em armazenamento persistente do navegador. Manter separadas anotações privadas, rascunho de evolução e finalização.

**Aceite.** Salvar A, editar B e tentar sair exige uma decisão. Ao salvar e voltar, aparece B. Somente o descarte confirmado recupera A. Repetir com duas abas, resposta lenta, desconexão e sessão expirada. O histórico finalizado continua imutável.

### E01 · Publicação confiável

- [x] Fazer o contrato representar rascunho com `published_at = NULL`. Distinguir na tela Salvar rascunho, Publicar agora e Agendar publicação. Permitir retirar um texto publicado.
- [ ] Definir o fuso editorial e documentar a conversão para UTC na persistência. Verificar a interpretação dos registros antigos antes de convertê-los. Validar a entrada e serializar datas em formato aceito pelo banco de destino. Devolver `isFeatured` como booleano.
- [x] Aplicar a mesma regra de visibilidade à lista, ao detalhe e ao sitemap. Se a coluna já representar UTC, a condição pode ser `published_at IS NOT NULL AND published_at <= UTC_TIMESTAMP()`. Retirar o corpo da listagem de resumos.

**Aceite.** Criar sem data, editar sem tocar em Destaque, agendar, conferir antes e depois do instante programado, publicar imediatamente e retirar. Em cada etapa, consultar a API como visitante. Repetir no motor e modo SQL da hospedagem. Nenhum rascunho ou texto futuro deve sair na resposta pública.

### A01–A02 · Agenda e contato

- [ ] Confirmar se há V2 atendendo reservas e inspecionar as colunas e a ordem do índice efetivo. Se só houver V3 migrada ou V4, manter a estrutura atual e incluir a regressão. Se a V2 continuar ativa, primeiro tornar a migração V3 capaz de verificar o índice completo `(owner_id, date, reserved_start)`. Depois ajustar esquema, inicialização e atualização V2 para permitir reutilizar horários cancelados com histórico preservado.
- [x] Testar criação do zero e atualização V2 → V3 → V4, inclusive reexecução. Reservar, cancelar e reservar de novo. Duas tentativas simultâneas na mesma vaga devem produzir uma reserva válida. Dois profissionais distintos devem poder reservar a mesma hora. Incluir regras de disponibilidade sobrepostas.
- [x] Alinhar os limites de nome, e-mail e telefone aos do servidor. Em 422, manter horário e dados, associar mensagens aos campos e levar o foco ao primeiro erro. Distinguir esse caso de conflito de vaga e de resultado desconhecido após falha de rede.
- [x] Exibir data completa, horário e fuso na revisão e na confirmação. Informar se a consulta foi registrada e se ainda aguarda confirmação. Exibir links e notificações somente quando disponíveis.

**Aceite.** Um nome de 121 caracteres recebe orientação específica. Um conflito de vaga permite trocar de horário preservando o contato. Revisar não envia a reserva. Duplo clique não duplica o envio. A confirmação continua compreensível sem Google ou WhatsApp.

## 2. Publicar com segurança operacional

### O01 · Testes e implantação

- [x] Separar a compilação de arquivos da execução de migrações. Usar instalação reproduzível com os arquivos de dependências travadas. Tornar explícitas as operações que escrevem no banco em cada ambiente. Manter o suporte ao pacote pré-compilado documentado para a hospedagem.
- [ ] Preservar as verificações de compatibilidade no início do servidor. Impedir a promoção de uma versão se a migração necessária falhar ou se `bootstrap.ready` não for verdadeiro. Ensaiar em cópia o retorno ao artefato anterior e a restauração do banco com a chave correspondente.
- [ ] Executar em integração contínua o build, os seis testes padrão, as suítes clínica, plataforma e workspace em bases separadas e os fluxos de navegador deste plano. Conferir quantos testes foram pulados. Evitar incluir dados de pacientes, textos clínicos e credenciais nos relatórios.

**Aceite.** Compilar sem banco é possível. Uma falha de migração em homologação impede a liberação. A matriz documenta V2, V3 e V4, laudos, portal e modelos ligados ou desligados conforme o uso. O roteiro de retorno é exercitado antes de qualquer alteração estrutural.

### S01 · Rotas HTTP e indexação

- [ ] Remover `/admin/login` do sitemap. Enquanto a página inicial for a única página pública canônica, listar apenas ela. Manter a exclusão por cabeçalho nas áreas privadas e verificar também a configuração da hospedagem quando o frontend é servido separadamente.
- [x] Restringir a resposta HTML da aplicação aos caminhos conhecidos. Entregar 404 para arquivos ausentes e URLs públicas inválidas, com página de recuperação para navegação humana. Preservar o JSON das rotas de API e os links antigos válidos.
- [ ] Validar o domínio preferencial, possíveis redirecionamentos, canonical, imagem de compartilhamento, dados estruturados e HTML renderizado no ambiente publicado. Conferir o sitemap e a inspeção de URL no Search Console quando houver acesso.

**Aceite.** Repetir a [matriz de respostas HTTP](diagnostico.md#3-publicação-e-descoberta). Testar acesso direto e atualização em Agenda com data, laudo com parâmetro de caso, ativação com fragmento e endereço legado `/profissional/v4/*`. As páginas desejadas para busca respondem 200 e têm canonical coerente. Ausências reais respondem 404.

### B01 · Leitura de dados clínicos

- [x] Medir tamanho das respostas, tempo e volume de registros lidos com bases fictícias crescentes. Começar por Meu dia, com consultas do dia, sessão ativa e pendências de qualquer data. Usar o mínimo de identificação necessário para cada ação.
- [x] Na Agenda, usar o intervalo exibido. Na lista de pacientes, buscar e paginar no servidor. Na ficha e na linha do tempo, limitar a consulta ao vínculo e ao período antes de montar a resposta. Carregar contato completo, notas, modelos e anexos quando a tarefa os exigir.
- [ ] Migrar uma tela por vez, comparando os resultados com a leitura anterior em homologação. Revalidar após salvar, ao retornar à agenda e quando um vínculo mudar. Manter o controle de acesso e o registro de leitura.

**Aceite.** O contrato de Meu dia exclui CPF, endereço, escolaridade e corpo clínico. Aumentar apenas o histórico concluído não aumenta a lista diária. Pendências antigas continuam acessíveis. Os testes entre profissionais, administrador sem perfil clínico e paciente permanecem aprovados.

## 3. Melhorar a experiência por jornada

| Jornada | Mudança proposta | Como verificar |
|---|---|---|
| A03 · Encontrar uma vaga | Oferecer “Próximo horário disponível” com busca limitada no servidor. Indicar dias com vagas usando mais que cor. Unificar o dia de referência com a agenda profissional e revalidar a vaga no envio. | Simular mês vazio, virada de dia em dois fusos, indisponibilidade da API e disputa pela última vaga. Evitar uma chamada por dia do mês. |
| N01 · Trabalhar no celular | Testar menu compacto com ações frequentes visíveis e demais itens em “Mais”. Dar destaque a Retomar atendimento quando houver sessão em curso. Conservar o menu lateral no desktop. | Comparar com as [capturas atuais](diagnostico.md#4-navegação-design-system-e-acessibilidade) em 320 e 390 px. Medir passos, erros e tempo para abrir agenda, ficha e sessão. Aceitar a mudança se melhorar o acesso sem esconder tarefas essenciais. |
| N02 · Navegar por perfil | Declarar rotas, título, destino de retorno e item ativo em um mapa do frontend. Tratar caminhos desconhecidos explicitamente. Usar títulos sem nomes de pacientes. Preservar data, visualização e filtros ao voltar. | Percorrer visitante, paciente, administrador, profissional e conta com dois papéis. Validar título, H1, foco, destaque do menu, Voltar e acesso direto. Confirmar que a API segue validando permissões. |
| D01–D02 · Design system | Mover controles neutros para `ui/`. Deixar cabeçalhos e menus que conhecem sessão nos layouts. Tornar o nível de título do estado vazio configurável. Rever nome acessível da marca e ícone por contexto. | Ampliar `/design-system` com botões, aviso de salvamento, diálogo, calendário, estado vazio e falhas. Testar teclado, foco ao fechar, zoom de 200%, leitor de tela, movimento reduzido e axe nos seis cenários. |
| E02 e S02 · Descobrir e ler | Validar com a profissional os textos sobre serviços, modalidades e próximos passos. Se houver artigos completos, criar `/conteudos/:slug` com link descritivo, identificador estável, autoria, data e metadados próprios após E01. Se o acervo for apenas de notas, mostrar a nota integral no cartão e adequar o convite à leitura. | Do celular, chegar ao conteúdo completo e voltar para a agenda. Artigos retirados deixam a listagem e o sitemap. Títulos alterados preservam o endereço ou têm redirecionamento. |

## 4. Evoluir a estrutura sem interromper entregas

**B02 · Organização sugerida.** Esta árvore representa destinos para o código que for alterado. A primeira extração útil é separar o componente de botão da lógica de requisições e retirar a navegação autenticada do design system.

```text
frontend/src/
  app/                 rotas, layouts, sessão e navegação por perfil
  ui/                  controles visuais independentes de sessão
  styles/              tokens, base e acessibilidade
  api/                 transporte HTTP e tradução de erros
  features/
    public-site/       apresentação, reserva e leitura
    admin/             disponibilidade, conteúdo e integrações
    patients/          campos comuns, validação e mapeamento de cadastro
    workspace/         agenda, atendimento e prontuário
    clinical-documents/ laudos e suas versões
    portal/            consultas, laudos liberados e perfil do paciente
backend/src/
  modules/             manter os domínios e separar casos de uso ao alterá-los
  shared/db/           conexão, transação e operações comuns de banco
  routes/              composição por recurso e perfil
```

- [ ] Preservar os pontos de entrada V2 e V3 enquanto forem necessários. Identificar quais funções de `platform/` ainda são usadas antes de movê-las. Reutilizar campos e validação sem obrigar o cadastro rápido a exibir a ficha completa.
- [ ] Separar gradualmente consultas de leitura, transições clínicas e adaptadores HTTP. Extrair a transação para a infraestrutura comum e manter regras de vínculo e autorização próximas do domínio. Testar as transições permitidas e rejeitadas nas duas camadas.
- [x] Diferenciar os nomes dos estilos do painel e da área clínica. Atualizar o mapa do README e distinguir proposta histórica, estado atual e operação nos guias V3/V4.

**B03 · Desempenho.** Carregar editor e diálogos pesados ao abrir o recurso. Cobrir todos os caminhos de importação, inclusive modelos e evoluções. Separar login, painel e laudos do carregamento inicial do site se a medição confirmar redução. Comparar requisições, bytes e tempo de abertura com cache vazio e rede limitada. O editor deve permanecer ausente em Meu dia e Agenda até ser necessário. Testar a abertura do primeiro editor para evitar transferir a demora à consulta.

**A04 · Integrações.** Simular resposta perdida após gravar, indisponibilidade do Google e erro de notificação. Garantir que repetir a mesma tentativa não crie uma segunda reserva nem mensagens duplicadas. Avaliar identificador de operação e reconciliação antes de introduzir um serviço de filas.

**Decisões adiadas.** Reavaliar pré-renderização das páginas públicas com base na inspeção de indexação e nas métricas reais de experiência. Reabrir a discussão sobre serviços separados somente diante de necessidade comprovada de escala ou implantação independente. A retirada de uma versão depende de inventário de uso, migração ensaiada e plano de retorno.

