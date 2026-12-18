# V4 — Área de trabalho do psicólogo e prontuário digital

As seções 1 a 8 registram a proposta que orientou o protótipo. A seção [Ativação da área de trabalho clínica](#9-ativação-da-área-de-trabalho-clínica) descreve a operação atual. A [execução da auditoria](auditoria-2026-12-17/execucao.md) registra as mudanças e verificações mais recentes.

## 1. Jornada de atendimento

A experiência será organizada de acordo com a rotina diária do psicólogo.

```mermaid
flowchart TD
    A[Agendamento] --> B[Confirmação]
    B --> C[Recepção do paciente]
    C --> D[Iniciar atendimento]
    D --> E[Consultar histórico]
    E --> F[Anotações da sessão]
    F --> G[Registrar evolução]
    G --> H[Encerrar atendimento]
    H --> I[Agendar retorno]
    H --> J[Atualizar linha do tempo]
    H --> K[Gerar documentos, se necessário]
    B --> L[Cancelamento ou falta]
    L --> J
```

### Diagnóstico atual

| Etapa | Situação atual | Evolução proposta |
|---|---|---|
| Agendamento | Disponível | Agenda visual diária, semanal e mensal |
| Confirmação | Alteração manual de status | Ações rápidas na agenda |
| Recepção | Inexistente | Registro de chegada e espera |
| Atendimento | Inexistente | Ambiente dedicado à consulta |
| Anotações | Inexistente | Editor privado com salvamento automático |
| Evolução | Inexistente | Registro clínico estruturado |
| Histórico | Lista de eventos | Linha do tempo visual e interativa |
| Retorno | Agendamento pela ficha | Agendamento ao encerrar a sessão |
| Laudos | Disponível | Integração direta com o atendimento |

## 2. Nova área de trabalho do psicólogo

### 2.1 Tela inicial — Meu dia

Após o login, o psicólogo será direcionado para sua rotina diária.

**Proposta visual**

```text
┌──────────────────────────────────────────────────────────────────┐
│ Thais Coletto                             Minha conta     Sair   │
├────────────────┬─────────────────────────────────────────────────┤
│                │                                                 │
│ ◉ Meu dia      │  Bom dia, Thais                                 │
│                │  Terça-feira, 15 de dezembro                     │
│ ▦ Agenda       │                                                 │
│                │  ┌──────────┐ ┌──────────┐ ┌──────────┐         │
│ ♙ Pacientes    │  │    08    │ │    02    │ │    03    │         │
│                │  │Consultas │ │Aguardando│ │Pendências│         │
│ ▤ Prontuários  │  └──────────┘ └──────────┘ └──────────┘         │
│                │                                                 │
│ ▧ Laudos       │  Atendimento atual                              │
│                │  ┌───────────────────────────────────────────┐  │
│ ▥ Modelos      │  │ 09:00   Maria S.        Em atendimento   │  │
│                │  │          32 anos         28 min           │  │
│ ⚙ Configurar   │  │                     [Retomar atendimento]│  │
│                │  └───────────────────────────────────────────┘  │
│                │                                                 │
│                │  Próximos pacientes                             │
│                │                                                 │
│                │  10:00  João P.     Aguardando    [Atender]     │
│                │  11:00  Ana C.      Confirmado    [Receber]     │
│                │  14:00  Carlos M.   Agendado      [Confirmar]   │
│                │                                                 │
│                │  Pendências clínicas                            │
│                │  • 2 evoluções aguardando revisão              │
│                │  • 1 laudo aguardando assinatura               │
└────────────────┴─────────────────────────────────────────────────┘
```

Os nomes e números apresentados são fictícios.

A tela deverá apresentar:

- Consultas do dia em ordem cronológica.
- Pacientes aguardando atendimento.
- Atendimento em andamento e tempo decorrido.
- Evoluções pendentes.
- Laudos pendentes de assinatura.
- Atalhos para novo paciente e novo agendamento.

O menu administrativo ficará disponível conforme as permissões da conta.

### 2.2 Agenda e recepção

A agenda terá três visualizações, diária, semanal e mensal, com navegação rápida entre datas.

Cada consulta terá ações contextuais conforme sua situação.

| Ícone | Situação | Ação principal |
|---|---|---|
| 📅 | Agendado | Confirmar |
| ✅ | Confirmado | Receber paciente |
| 🕐 | Aguardando | Iniciar atendimento |
| 🟢 | Em atendimento | Retomar atendimento |
| ✔️ | Realizado | Consultar evolução |
| ❌ | Cancelado | Reagendar |
| 👤 | Não compareceu | Registrar falta |

Na implementação, os emojis serão substituídos por ícones Lucide integrados ao design system existente.

**Recepcionamento do paciente**

Ao clicar em **Receber paciente**, abrir um painel lateral com:

- Nome e nome social.
- Idade e data de nascimento.
- Horário da consulta.
- Modalidade presencial ou online.
- Confirmação dos dados cadastrais.
- Identificação de primeira consulta ou retorno.
- Registro do horário de chegada.
- Botão para iniciar atendimento.

Em agendamentos realizados pelo site, permitir localizar ou cadastrar o paciente e confirmar o vínculo diretamente nessa tela.

O profissional poderá abrir o Google Meet nas consultas online. A entrada na reunião não deverá iniciar automaticamente o registro clínico.

## 3. Tela de atendimento clínico

Esta será a principal tela de trabalho do psicólogo.

O objetivo é permitir que ele acompanhe o histórico do paciente enquanto registra a consulta atual, com o mínimo de troca de telas.

```text
┌──────────────────────────────────────────────────────────────────────┐
│ ← Agenda       Atendimento em andamento       00:28:14   [Encerrar] │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  Maria Silva                      32 anos       Consulta nº 12       │
│  Em acompanhamento desde março    Presencial    [Ficha completa]     │
│                                                                      │
├────────────────────┬───────────────────────────┬─────────────────────┤
│                    │                           │                     │
│ LINHA DO TEMPO     │ ATENDIMENTO ATUAL         │ ÚLTIMA EVOLUÇÃO     │
│                    │                           │                     │
│ Dezembro 2026      │ Anotações  |  Evolução    │ 08/12/2026          │
│                    │                           │                     │
│ 15 ● Hoje          │ ┌───────────────────────┐ │ Registro anterior   │
│    │ Atendimento   │ │                       │ │ disponível para     │
│    │               │ │ Escreva aqui suas     │ │ consulta.           │
│ 08 ● Evolução      │ │ anotações...          │ │                     │
│    │               │ │                       │ │ [Ver completa]      │
│ 01 ● Evolução      │ │                       │ │                     │
│    │               │ │                       │ ├─────────────────────┤
│ Novembro           │ │                       │ │ PLANO TERAPÊUTICO   │
│    │               │ │                       │ │                     │
│ 24 ● Atendimento   │ │                       │ │ Objetivos atuais    │
│    │               │ │                       │ │ Próximos passos     │
│ 17 ● Laudo         │ └───────────────────────┘ │                     │
│    │               │                           ├─────────────────────┤
│ 10 ● Evolução      │ ✓ Salvo automaticamente   │ [Novo documento]    │
│                    │                           │ [Agendar retorno]    │
│ [Ver histórico]    │ [Salvar] [Finalizar]      │                     │
└────────────────────┴───────────────────────────┴─────────────────────┘
```

### 3.1 Coluna esquerda — Histórico

- Linha do tempo compacta.
- Navegação pelas consultas anteriores.
- Acesso direto às evoluções.
- Identificação de documentos emitidos.
- Filtros por período e tipo de registro.

### 3.2 Coluna central — Atendimento atual

O psicólogo terá duas áreas independentes.

**Anotações privadas**

Espaço para escrever durante a sessão, com editor de texto formatado, listas e salvamento automático.

- Conteúdo restrito ao profissional responsável.
- Salvamento automático após dois segundos de inatividade.
- Indicador de salvamento e aviso de falha.
- Recuperação do último rascunho salvo.
- Possibilidade de copiar trechos selecionados para a evolução.
- Sem disponibilização automática ao paciente.

**Evolução clínica**

Registro organizado e revisado pelo psicólogo, com os seguintes campos iniciais, personalizáveis:

| Campo | Finalidade |
|---|---|
| Objetivo da sessão | Contextualizar o atendimento |
| Relato do paciente | Registrar informações relevantes |
| Observações clínicas | Registrar observações profissionais |
| Intervenções realizadas | Documentar o trabalho desenvolvido |
| Evolução percebida | Registrar mudanças observadas |
| Plano de acompanhamento | Definir próximos passos |
| Orientações | Registrar orientações realizadas |

Permitir também um modelo de evolução em texto livre. O profissional poderá escolher entre modelos estruturados ou criar os seus próprios, reaproveitando o editor desenvolvido para laudos.

Após finalizar a evolução, alterações serão realizadas por adendos identificados, preservando o registro original, a autoria e as datas.

### 3.3 Coluna direita — Contexto do paciente

- Última evolução registrada.
- Objetivos do acompanhamento.
- Plano terapêutico vigente.
- Pendências da sessão anterior.
- Documentos recentes.
- Próxima consulta.
- Ações rápidas.

As informações poderão ser recolhidas para ampliar o espaço de escrita. Em dispositivos móveis, as três colunas serão transformadas em abas.

## 4. Linha do tempo inteligente

Esta será uma das funcionalidades centrais da V4.

Minha recomendação é combinar um **calendário clínico com uma linha do tempo vertical**, permitindo localizar visualmente os dias em que aconteceram evoluções.

### 4.1 Calendário clínico

Exemplo com dados fictícios.

```text
              ‹   Dezembro 2026   ›

        DOM   SEG   TER   QUA   QUI   SEX   SÁB

                     01    02    03    04    05
                     📝                📄

         06    07    08    09    10    11    12
                     📝          📎

         13    14   [15]   16    17    18    19
                     🟢

         20    21    22    23    24    25    26
                     📅

         27    28    29    30    31
                     📅
```

Ao selecionar um dia, o profissional visualizará os registros correspondentes sem perder o contexto do atendimento atual.

### 4.2 Linguagem visual dos eventos

| Ícone ilustrativo | Evento | Cor sugerida |
|---|---|---|
| 📝 | Evolução registrada | Verde |
| ✏️ | Evolução pendente | Âmbar |
| 💬 | Consulta realizada | Roxo |
| 📅 | Consulta futura | Azul |
| 📄 | Laudo emitido | Rosa |
| 📎 | Documento anexado | Lilás |
| 🎯 | Objetivo terapêutico atualizado | Verde-azulado |
| 📞 | Contato registrado | Azul-claro |
| ❌ | Cancelamento | Vermelho |
| ⚠️ | Não comparecimento | Laranja |
| ⭐ | Marco destacado pelo psicólogo | Dourado |

Os ícones terão texto acessível e descrições próprias. A interpretação não dependerá exclusivamente das cores.

### 4.3 Linha do tempo detalhada

```text
 HISTÓRICO DO PACIENTE

 [Todos] [Evoluções] [Consultas] [Laudos] [Documentos]

 ─────────────── DEZEMBRO 2026 ───────────────

 🟢  15 DEZ · Terça-feira
 │   Atendimento em andamento
 │   Consulta nº 12 · 09:00
 │   [Retomar atendimento]
 │
 📝  08 DEZ · Terça-feira
 │   Evolução clínica · Consulta nº 11
 │   50 minutos · Presencial
 │   ✓ Finalizada
 │   [Visualizar evolução]
 │
 📄  04 DEZ · Sexta-feira
 │   Laudo psicológico · Versão 2
 │   ✓ Assinado e disponibilizado
 │   [Visualizar documento]
 │
 📝  01 DEZ · Terça-feira
 │   Evolução clínica · Consulta nº 10
 │   [Visualizar evolução]
 │
 ─────────────── NOVEMBRO 2026 ───────────────
 │
 ⭐  24 NOV · Terça-feira
 │   Marco destacado pelo profissional
 │   [Visualizar registro]
 │
 🎯  17 NOV · Terça-feira
 │   Plano terapêutico atualizado
 │   [Consultar objetivos]
 │
 👤  10 NOV · Terça-feira
     Primeiro atendimento
     [Visualizar registro inicial]
```

### 4.4 O que tornará a timeline inteligente

A inteligência inicial será baseada nas informações registradas pelo profissional e em regras da plataforma.

- **Agrupamento por sessão** — reunir consulta, evolução e documentos relacionados no mesmo evento.
- **Identificação de pendências** — destacar consultas realizadas sem evolução finalizada.
- **Busca rápida** — encontrar registros por período, tipo ou conteúdo autorizado.
- **Marcos importantes** — permitir que o psicólogo destaque acontecimentos relevantes.
- **Continuidade do atendimento** — apresentar os próximos passos registrados na sessão anterior.
- **Navegação temporal** — permitir avançar ou retornar entre evoluções.
- **Histórico retroativo** — posicionar os registros pela data em que aconteceram, preservando separadamente a data de lançamento.
- **Múltiplos eventos no mesmo dia** — apresentar ícones agrupados e indicador de quantidade.
- **Resumo do acompanhamento** — quantidade de consultas realizadas, faltas, tempo de acompanhamento e evoluções pendentes.

A plataforma não atribuirá automaticamente diagnósticos, melhora, piora ou risco clínico. Essas avaliações permanecerão sob responsabilidade do psicólogo.

## 5. Nova ficha do paciente

A ficha será reorganizada para centralizar a trajetória clínica.

```text
┌─────────────────────────────────────────────────────────────┐
│ Maria Silva              32 anos            Em acompanhamento│
│                                                             │
│ 12 consultas     10 evoluções     2 laudos     1 pendência   │
├─────────────────────────────────────────────────────────────┤
│ Visão geral | Timeline | Prontuário | Consultas | Documentos │
│ Plano terapêutico | Cadastro | Acesso ao portal             │
└─────────────────────────────────────────────────────────────┘
```

| Aba | Conteúdo |
|---|---|
| Visão geral | Resumo do acompanhamento e próxima consulta |
| Timeline | Calendário clínico e histórico visual |
| Prontuário | Registro inicial, evoluções e adendos |
| Consultas | Agendamentos, atendimentos, faltas e cancelamentos |
| Documentos | Laudos, anexos, versões e comprovantes |
| Plano terapêutico | Objetivos, acompanhamento e revisões |
| Cadastro | Dados pessoais e contatos |
| Acesso ao portal | Convites, ativação e suspensão |

A auditoria técnica ficará separada da timeline clínica. Eventos como abertura de fichas e downloads continuarão registrados, sem poluir a visualização do acompanhamento.

## 6. Encerramento da consulta

Ao clicar em **Encerrar atendimento**, apresentar um resumo.

```text
┌──────────────────────────────────────────────┐
│ Encerrar atendimento                         │
│                                              │
│ Paciente             Maria Silva             │
│ Início               09:00                   │
│ Término              09:50                   │
│ Duração              50 minutos              │
│                                              │
│ ✓ Anotações salvas                           │
│ ✓ Evolução preenchida                        │
│ ○ Retorno ainda não agendado                 │
│                                              │
│ [Agendar retorno]                            │
│ [Criar documento]                            │
│                                              │
│ [Voltar]           [Encerrar atendimento]    │
└──────────────────────────────────────────────┘
```

Permitir encerrar a consulta com uma evolução em rascunho. Nesse caso, criar uma pendência na tela Meu dia.

O profissional poderá registrar evoluções avulsas, inclusive atendimentos anteriores à utilização da plataforma, informando a data efetiva e o contexto do registro.

## 7. Arquitetura, privacidade e permissões

### Novas estruturas de dados

| Entidade | Responsabilidade |
|---|---|
| `clinical_sessions` | Recepção, início, término e duração |
| `session_notes` | Anotações privadas e rascunhos |
| `clinical_progress` | Evoluções clínicas |
| `clinical_progress_addenda` | Adendos e correções |
| `treatment_plans` | Objetivos e planejamento terapêutico |
| `clinical_milestones` | Marcos destacados pelo profissional |
| `progress_templates` | Modelos de registros de evolução |

Reaproveitar os cadastros de pacientes, consultas, documentos, autenticação, criptografia e auditoria existentes.

A API profissional terá operações específicas para receber pacientes, iniciar e encerrar atendimentos, salvar anotações, finalizar evoluções, registrar adendos e consultar a timeline por período.

### Matriz de acesso

| Informação | Administrador sem perfil clínico | Psicólogo responsável | Paciente |
|---|:---:|:---:|:---:|
| Gestão de profissionais | ✅ | — | — |
| Agenda clínica individual | — | ✅ | Próprias consultas |
| Anotações privadas | — | ✅ | — |
| Evoluções clínicas | — | ✅ | — |
| Plano terapêutico interno | — | ✅ | — |
| Laudos liberados | — | ✅ | ✅ |
| Timeline clínica completa | — | ✅ | — |

O portal atual continuará exibindo os documentos explicitamente disponibilizados e as consultas do paciente. Eventuais solicitações de acesso ao prontuário terão fluxo próprio, sujeito à revisão das regras profissionais e legais aplicáveis.

Os dados clínicos serão criptografados, com controle de concorrência, autenticação em dois fatores e registro de acessos. Pacientes arquivados terão seus registros preservados em modo de leitura.

## 8. Estratégia de implementação

| Fase | Entrega |
|---|---|
| V4.1 | Protótipo navegável da experiência, Meu dia e agenda |
| V4.2 | Recepção, estados da consulta e tela de atendimento |
| V4.3 | Anotações privadas, prontuário e evoluções |
| V4.4 | Calendário clínico e timeline inteligente |
| V4.5 | Plano terapêutico, objetivos e marcos |
| V4.6 | Integração com laudos, retornos e pendências |
| V4.7 | Revisão de permissões, migração, testes e homologação |

As correções identificadas na avaliação da V3 serão incorporadas às respectivas fases, especialmente o bloqueio de registros arquivados e a recuperação do histórico retroativo.

### Critérios de aceitação

- Iniciar um atendimento diretamente pela agenda.
- Consultar a evolução anterior sem abandonar a sessão atual.
- Recuperar anotações após atualizar a página.
- Identificar visualmente os dias com evoluções registradas.
- Diferenciar evoluções pendentes e finalizadas.
- Preservar a data original dos registros retroativos.
- Impedir alterações em registros finalizados e pacientes arquivados, exceto pelos fluxos autorizados.
- Garantir isolamento entre profissionais e pacientes.
- Validar a experiência em computador, tablet e celular.

### Premissas iniciais

Para a primeira versão, considero que o próprio psicólogo fará a recepção, que as anotações privadas serão separadas das evoluções e que o calendário mensal funcionará em conjunto com a timeline vertical.

Manteremos a identidade visual da V2, com tons de ameixa, rosa e verde, tipografia Manrope e Playfair Display, componentes responsivos e maior aproveitamento do espaço disponível nas telas profissionais.

**A primeira entrega deverá ser um protótipo navegável com dados fictícios**, permitindo avaliar a rotina de trabalho antes de investir na implementação definitiva dos novos registros clínicos.

## 9. Ativação da área de trabalho clínica

A área clínica usa a instalação da V3 e a mesma chave em `CLINICAL_ENCRYPTION_KEY`. Com a área clínica ativa, **Meu dia** em `/profissional/area` abre a agenda individual da conta conectada. Os endereços anteriores da área profissional redirecionam para o fluxo disponível para a conta.

1. Preserve um backup recuperável da V3 e a chave clínica da instalação. Aplique a atualização em uma janela sem gravações na agenda.
2. A partir de `backend/`, execute `npm run migrate` para preparar a agenda e `npm run migrate:workspace` para preparar as tabelas clínicas. Use as credenciais de migração. As rotinas aceitam reexecução e leem as consultas, os pacientes e os laudos anteriores das tabelas existentes.
3. Configure `CLINICAL_WORKSPACE_ENABLED=true` com `PLATFORM_V3=true`. Publique a compilação do frontend e reinicie o backend. Em `/api/health`, verifique `bootstrap.ready` e confirme que `features.workspace` aparece como `true` em `/api/auth/session`.
4. Entre com a conta de psicólogo. Use **Modelos de evolução** para templates do prontuário. Os modelos e a assinatura de laudos permanecem disponíveis pelo módulo de documentos da V3, com as respectivas variáveis de ativação.

Na evolução clínica, use **Salvar rascunho** para continuar a edição depois. Se tentar sair com alterações pendentes, o diálogo oferece salvar e sair, continuar editando ou confirmar o descarte. Em caso de conflito, consulte a revisão gravada antes de reconciliar o texto. Se a sessão expirar, entre novamente em outra aba e retorne à edição para salvar. Alterações locais ficam na memória da aba. Registros finalizados recebem correções por adendo.

Para interromper o uso da área clínica, encerre os atendimentos ativos antes de desativar `CLINICAL_WORKSPACE_ENABLED`. Os registros da V4 ficam no banco e voltam a aparecer ao reativar a área clínica.

### Testes de integração

Execute a suíte em um servidor MariaDB ou MySQL descartável em `127.0.0.1`. Use um schema com prefixo `v3_test_workspace_`, configure a chave de teste, habilite V3, V4, laudos e portal, mantenha os provedores de mensagens desativados e defina `RUN_PLATFORM_INTEGRATION=1` e `RUN_WORKSPACE_INTEGRATION=1`. A suíte prepara o banco e exercita as migrações e as APIs HTTP.

```sh
node --test test/workspace.integration.test.js
```

A suíte verifica recepção, vínculo de agendamento do site, concorrência de anotações, recuperação com outra sessão, evolução retroativa, finalização, adendos, buscas por período pela API, arquivos vinculados, retornos, isolamento e modo de leitura para acompanhamentos arquivados.
