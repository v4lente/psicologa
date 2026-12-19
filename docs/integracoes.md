# Integrações

O painel em `/admin?tab=settings` reúne o vínculo do Google Agenda e as
informações sobre a integração com WhatsApp Cloud API.

Configure as credenciais em `backend/.env` para desenvolvimento ou em
**Environment Variables** da aplicação Node.js na Hostinger para produção.
Reinicie o backend após salvar as variáveis. O
[modelo de ambiente](../backend/.env.example) lista os campos disponíveis.

## Google Agenda e Meet

1. Crie um projeto no Google Cloud Console e habilite a Google Calendar API.
2. Configure o consentimento OAuth e crie um cliente do tipo aplicativo da web.
   A aplicação solicita os escopos `calendar.events` e `userinfo.email`.
3. Cadastre a URL de callback exatamente como será utilizada pelo backend.

| Variável | Valor ou finalidade |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Identificador do cliente OAuth |
| `GOOGLE_CLIENT_SECRET` | Segredo do cliente OAuth |
| `GOOGLE_REDIRECT_URI` | Callback do backend |
| `GOOGLE_CALENDAR_ID` | `primary` por padrão |
| `GOOGLE_TIMEZONE` | `America/Sao_Paulo` |
| `INTEGRATION_STATE_SECRET` | Segredo para assinar o estado OAuth, com fallback para `JWT_SECRET` |

URLs de callback por ambiente.

| Ambiente | URL |
| --- | --- |
| Local | `http://localhost:4000/api/admin/integrations/google/callback` |
| Produção | `https://psicologathaiscoletto.com/api/admin/integrations/google/callback` |

Após configurar o servidor, abra **Configurações** no painel, clique em
**Vincular conta Google** e autorize a conta profissional. A integração cria
eventos na agenda e solicita links do Meet para atendimentos online. Na V3, os
agendamentos usam a conta individual e o calendário principal do profissional.

Consulte o [guia de OAuth para aplicações web](https://developers.google.com/identity/protocols/oauth2/web-server).

## WhatsApp Cloud API

Crie uma aplicação na Meta for Developers com acesso ao WhatsApp Business.
Obtenha o ID do número remetente e o token de acesso na configuração da API.

| Variável | Valor ou finalidade |
| --- | --- |
| `WHATSAPP_ENABLED` | `true` para habilitar o envio |
| `WHATSAPP_API_VERSION` | Versão da Graph API, padrão `v23.0` |
| `WHATSAPP_PHONE_NUMBER_ID` | ID do número de telefone remetente |
| `WHATSAPP_ACCESS_TOKEN` | Token de acesso da API |
| `WHATSAPP_DEFAULT_COUNTRY_CODE` | `55` por padrão |

O backend tenta enviar uma confirmação após o agendamento, com data, horário e
link do Meet quando disponível. A implementação atual utiliza texto livre.
O WhatsApp permite esse formato durante a janela de atendimento de 24 horas.
Para iniciar uma conversa ou enviar confirmações fora dessa janela, é necessário
implementar modelos de mensagem aprovados pela Meta.

Consulte o [guia da Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started)
e as [regras de envio](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages).
