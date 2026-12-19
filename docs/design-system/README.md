# Design system

Inicie o frontend com `npm --prefix frontend run dev` e acesse
[o guia interativo](http://localhost:5173/design-system). Disponível em
desenvolvimento, ele demonstra paleta, tipografia, campos, botões, calendários,
diálogos e estados de salvamento com dados fictícios.

Consulte as referências do painel em [desktop](painel-desktop.png) e
[celular](painel-mobile.png).

| Recurso | Onde editar |
| --- | --- |
| Cores, fontes, espaçamentos, raios e sombras | [tokens.css](../../frontend/src/styles/tokens.css) |
| Tipografia, controles, foco e painéis | [system.css](../../frontend/src/styles/system.css) |
| Componentes compartilhados | [ui](../../frontend/src/ui) |
| Navegação por perfil | [WorkspaceHeader](../../frontend/src/features/workspace/WorkspaceHeader.jsx), [ProfessionalLayout](../../frontend/src/features/workspace/ProfessionalLayout.jsx) e [navigation.js](../../frontend/src/features/workspace/navigation.js) |
| Layouts | [Site público](../../frontend/src/styles/public.css), [administração](../../frontend/src/styles/admin.css), [prontuário](../../frontend/src/features/workspace/clinical-workspace.css) e [laudos](../../frontend/src/features/clinical-documents/professional.css) |

Use `.btn.btn-primary` na ação principal, `.btn.btn-ghost` nas ações alternativas
e `.btn.btn-text` nas ações contextuais. Mantenha rótulos visíveis nos campos e
use `DataTable` com `data-label` nas células para telas estreitas. Utilize os
componentes `Loading`, `EmptyState` e `Notice` para espera, listas vazias e erros.
Ao criar uma variante reutilizável, inclua um exemplo no
[guia de componentes](../../frontend/src/ui/DesignGuide.jsx).

Os arquivos de marca estão em [frontend/public/brand](../../frontend/public/brand).
O sistema utiliza versões horizontal, completa, símbolo e imagem de
compartilhamento. Se houver um retrato aprovado pela profissional, hospede-o no
mesmo domínio e configure `VITE_THAIS_PORTRAIT_URL`.
