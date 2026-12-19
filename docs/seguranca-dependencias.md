# Segurança das dependências

## Auditoria de 19/12/2026

A Hostinger reportou 59 ocorrências (3 críticas, 29 altas, 22 moderadas, 2 baixas e 3 sem gravidade definida). O print e a lista fornecidos detalham 32 ocorrências. Todas as versões vulneráveis identificadas nesse material foram atualizadas ou removidas da árvore de dependências.

O `npm audit` agrupa avisos por pacote e utiliza sua própria base de vulnerabilidades. Os resultados anteriores e posteriores à instalação dos novos lockfiles foram os seguintes.

| Projeto | Críticas antes | Altas antes | Moderadas antes | Baixas antes | Total antes | Total após | Produção após |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Backend | 2 | 8 | 6 | 0 | 16 | 0 | 0 |
| Frontend | 1 | 6 | 5 | 1 | 13 | 0 | 0 |
| QA | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

O MySQL2 é prioritário por processar os dados de consultas, pacientes e prontuários. Os avisos de injeção SQL, autenticação, TLS e parsing motivaram a atualização para 3.27.0. Seis identificadores GHSA da Hostinger para esse pacote estavam indisponíveis na base pública consultada durante a análise. O [changelog oficial](https://github.com/sidorares/node-mysql2/blob/master/Changelog.md) documenta correções para charset, `NO_BACKSLASH_ESCAPES`, `nestTables`, handshake TLS, opções de conexão e parsing nas versões anteriores à escolhida. A nova varredura da Hostinger ainda deverá confirmar o estado de todos os 59 alertas.

## Versões instaladas

| Pacote | Antes | Após |
| --- | --- | --- |
| mysql2 | 3.17.1 | 3.27.0 |
| express | 4.22.1 | 4.22.3 |
| proxy-addr | 2.0.7 | 2.0.8 |
| body-parser | 1.20.4 | 1.20.9 |
| path-to-regexp | 0.1.12 | 0.1.13 |
| qs | 6.14.2 | 6.16.3 |
| sharp | 0.34.5 | 0.35.6 |
| zod | 3.25.76 | 4.6.7 |
| morgan | 1.10.1 | 1.12.1 |
| gaxios | 7.1.3 | 7.3.1 |
| glob, rimraf, cross-spawn | 10.5.0, 5.0.10, 7.0.6 | Removidos da árvore |
| minimatch | 3.1.2, 9.0.5 | 3.1.5 |
| brace-expansion | 1.1.12, 2.0.2 | 1.1.22 |
| picomatch | 2.3.1 (backend) | 2.3.2 (backend) |
| semver | 7.7.4, 6.3.1 | 7.8.6, 6.3.2 |
| react-router e react-router-dom | 6.30.3 | 7.18.8 |
| vite | 5.4.21 | 6.4.6 |
| esbuild | 0.21.5 | 0.25.12 |
| rollup | 4.57.1 | 4.71.1 |
| postcss | 8.5.6 | 8.5.35 |
| @babel/core | 7.29.0 | 7.29.21 |
| baseline-browser-mapping | 2.9.19 | 2.11.45 |
| browserslist | 4.28.1 | 4.29.6 |
| nanoid | 3.3.11 | 3.3.20 |
| source-map-js | 1.2.1 | 1.3.0 |
| @remix-run/router | 1.23.2 | Removido da árvore |

A atualização de `gaxios` removeu o caminho de dependências transitivas de `cross-spawn`. O patch 2.0.8 de `proxy-addr` corrige a falsificação de IP descrita no [CVE-2026-90711](https://github.com/advisories/GHSA-jqcg-44mw-7w3h). React Router 7 elimina avisos que ainda afetam a série 6.30.x, incluindo [CVE-2026-139998](https://github.com/advisories/GHSA-x8j4-g9rr-8j87). A série 6.4 do Vite recebe correções de segurança conforme sua [política de versões](https://vite.dev/releases).

## Compatibilidade com a conexão ao banco

O driver MySQL2 agora bloqueia a obtenção de chaves RSA do servidor por um canal inseguro durante a autenticação `caching_sha2_password` ou `sha256_password`. Para MySQL 8, verifique também a conexão após reiniciar o banco, quando o cache de autenticação pode estar vazio.

Configure as variáveis abaixo no backend e nos processos de migração que precisarem de TLS. Use o endereço DNS do servidor indicado pelo provedor, correspondente ao certificado.

| Variável | Finalidade |
| --- | --- |
| `DB_TLS=true` | Ativa TLS com validação do certificado e da identidade do servidor. |
| `DB_TLS_CA_BASE64` | CA confiável do servidor em PEM codificado em Base64. Ao informar a CA, o TLS é ativado automaticamente. |
| `DB_SERVER_PUBLIC_KEY_BASE64` | Chave RSA pública e confiável do servidor em PEM codificado em Base64, para autenticação MySQL com chave fixada. |

Prefira TLS em conexões que atravessam a rede. Para bancos locais, quando o provedor exigir a opção RSA, obtenha a chave pública por um canal confiável. A chave fixada protege a autenticação. A criptografia das consultas requer TLS. Mantenha a obtenção automática de chaves públicas desabilitada.

Para codificar um arquivo PEM confiável em Base64, use `base64 -w 0 arquivo.pem` em Linux ou `[Convert]::ToBase64String([IO.File]::ReadAllBytes('C:\caminho\arquivo.pem'))` em PowerShell. Se o erro `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` ocorrer na inicialização, confirme as opções de TLS ou chave pública com a hospedagem e repita a verificação de prontidão. As três opções estão em [backend/.env.example](../backend/.env.example).

## Validação

As auditorias completas e com `--omit=dev` passaram nos três projetos. O build integrado do backend foi concluído com Vite 6.4.6. Foram executados os seguintes fluxos em ambiente local, com dados fictícios e integrações externas desativadas.

- Backend com Node.js 24.13.0 e 22.24.0. Sete testes unitários ou de HTTP sem banco aprovados nas duas versões e quatro suítes de integração executadas separadamente com Node.js 24.13.0. O build integrado também passou nas duas versões.
- MySQL 8.4.8 e MariaDB 12.2.2. Quatro suítes aprovadas em cada banco (laudos, plataforma, workspace, publicação e agenda), incluindo migrações, isolamento de usuários, autenticação e geração de PDFs. A conexão MySQL com chave RSA fixada e a conexão TLS com certificado de teste confiável foram validadas. O comando `check:ready` passou nos dois bancos após a migração.
- Testes de compatibilidade cobrem UUIDs legados, offsets de fuso horário sem dois-pontos, processamento de imagens PNG/JPEG/WebP e rejeição de imagem inválida. O teste de repetição do código TOTP utiliza o código efetivo da ativação para evitar falhas na virada dos 30 segundos.
- Navegador. Doze testes Node/Playwright aprovados, incluindo acessibilidade, agendamento, navegação e preservação de rascunhos. O smoke test Python da V2 também passou, incluindo laudos, anexos e ajustes de integração.

## Atualizar e verificar no futuro

Execute na raiz do repositório.

```bash
npm --prefix backend ci
npm --prefix frontend ci
npm --prefix qa ci
npm --prefix backend audit
npm --prefix frontend audit
npm --prefix qa audit
npm --prefix backend audit --omit=dev
npm --prefix frontend audit --omit=dev
npm --prefix qa audit --omit=dev
npm --prefix backend run build
npm --prefix backend test
```

Use `npm --prefix <projeto> update <pacote>` para atualizações compatíveis e `npm --prefix <projeto> install <pacote>@<versão>` quando precisar modificar o manifesto. Revise o diff dos lockfiles e repita instalação, auditoria e testes. O [workflow de validação](../.github/workflows/validation.yml) executa auditorias e bloqueia falhas de gravidade alta ou crítica, além dos testes com os dois bancos. Para alterações de versão principal, siga os guias de migração dos respectivos pacotes.

## Publicação na Hostinger

1. Confirme a aprovação dos testes e o resultado das auditorias da versão a publicar. Use Node.js 22 atualizado, a versão configurada na CI.
2. Confira as variáveis de ambiente existentes do aplicativo Express, principalmente `DB_`, as chaves de sessão e `CLINICAL_ENCRYPTION_KEY`. Verifique a autenticação com o novo driver em homologação, incluindo as opções de TLS quando aplicáveis.
3. Preserve o artefato implantado anteriormente e um backup recuperável do banco. A atualização de dependências dispensa novas migrações em uma base já compatível com a versão atual da plataforma. Mantenha a configuração de migrações prevista no [guia de implantação](implantacao.md#migração-e-promoção-da-versão).
4. No painel do site Node.js, faça o redeploy a partir do repositório completo atualizado, com seus lockfiles. Use raiz `backend`, entrada `index.js`, instalação `npm ci` e build `npm run build`. Se o deploy for por ZIP, gere um novo pacote com o frontend compilado e o lockfile do backend. Consulte o [procedimento de redeploy da Hostinger](https://www.hostinger.com/support/how-to-redeploy-a-node-js-application/).
5. Rode `npm --prefix backend run check:ready -- https://psicologathaiscoletto.com`. Verifique login, agenda, pacientes, prontuário, laudos, PDFs e portal com contas de teste.
6. Abra **Sites > Vulnerabilidades** no hPanel e acompanhe a nova verificação. Compare os 59 avisos originais com o resultado atualizado. Registre e investigue cada alerta remanescente, inclusive os 27 sem detalhamento no material inicial. Confira se o deploy instalou exatamente o lockfile corrigido.
7. Se houver falha de inicialização ou regressão relevante, investigue os logs de execução e utilize o rollback da implantação anterior quando necessário. Acompanhe a correção e reaplique a atualização de segurança após validar a causa da falha.

O estado da hospedagem será confirmado após esse procedimento.
