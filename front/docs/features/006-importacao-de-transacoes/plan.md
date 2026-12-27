# Plano: Importação de transações

**Spec**: [spec.md](./spec.md) · **Contrato consumido**: [`back/docs/features/006-importacao-de-transacoes/contracts/transaction-batch-api.yaml`](../../../../back/docs/features/006-importacao-de-transacoes/contracts/transaction-batch-api.yaml) (1.0.0) e, desde a alteração de 2026-12-13, [`import-api.yaml`](../../../../back/docs/features/006-importacao-de-transacoes/contracts/import-api.yaml) (1.0.0), com o [`back/docs/api.md`](../../../../back/docs/api.md) e o OpenAPI da API

## Conferência com as regras

- Organização (F1): feature nova em `src/app/transaction-import/`, com `pages/`, `components/`, `services/`, `types/`, `testing/` e `parsing/` (funções puras de leitura do arquivo, como `shared/date/utils/`). As chamadas HTTP ficam só em `services/transaction-batch.service.ts`. Usa de `shared/` as listas completas de contas e categorias (`shared/accounts/account-list.service.ts:13`, `shared/categories/category-list.service.ts`), o `PageHeader`, o `ListPaginator` e o `MatChipColor`. Não importa nada de `transactions/`: a página de transações só ganha um link para a rota nova.
- Contrato (F2 e IV): `POST api/transactions/batch` e `POST api/transactions/batch/duplicates`, já na `main` (`a7c8d7b`). Os tipos de `types/transaction-batch.ts` espelham o contrato, sem campos supostos. Nenhuma mudança no back.
- Rotas (F2): `/transactions/import`, nova, carregada sob demanda a partir de `app.routes.ts`, antes de `transactions` (`app.routes.ts:10`). Nenhuma rota renomeada.
- Banco (F3): nenhuma migration.
- Material (F4): `MatSelect`, `MatCheckbox`, `MatButtonToggle` (filtro), `MatTable`, `MatDialog` (confirmações), `MatSnackBar`, `MatProgressBar`, `MatProgressSpinner` e `LiveAnnouncer` do CDK (FR-024). Código próprio: a leitura do CSV e das datas e valores (não há componente nem dependência para isso) e o diálogo de confirmação, o primeiro do app.
- Segurança (II): o arquivo é dado não confiável. Os campos são exibidos só por interpolação (sem `innerHTML` nem `bypassSecurityTrust*`), e o tamanho é conferido antes da leitura (5 MB). O conteúdo não vai para `localStorage`, `sessionStorage`, endereço nem `console` (FR-025). A API continua validando cada item; a validação da prévia é só experiência.
- Performance (III): SC-001 (prévia de 2.000 linhas em até 1 s; interação em até 100 ms) com a prévia paginada no próprio navegador (até 100 linhas por página, 50 por padrão) e as contagens em `computed`. SC-002: uma verificação por leitura ou troca de conta, e as respostas antigas descartadas. O chunk da rota é carregado sob demanda; nenhum budget muda.
- Dependência nova: nenhuma. Bibliotecas de CSV (como o Papa Parse) foram descartadas: a leitura pedida é pequena (separador, aspas, linhas) e a detecção de cabeçalho e de codificação é específica da spec de qualquer jeito.

## Mudanças

- **Leitura (`parsing/`)**, funções puras, sem Angular:
  - `decode-file.ts`: bytes → texto. `TextDecoder('utf-8', { fatal: true })`, sem o BOM; se falhar, `TextDecoder('windows-1252')`. Nulo ou controle fora de tab, CR e LF → ilegível (FR-002).
  - `csv.ts`: o texto → registros (campos e a linha onde cada um começa), com aspas, `""`, quebra de linha entre aspas, linha `sep=` e aspas sem fechamento (com a linha da abertura); a escolha do separador, do cabeçalho e das 20 linhas candidatas, os rótulos das colunas e as sugestões (FR-003 a FR-005).
  - `fields.ts`: data → `YYYY-MM-DD` (FR-007); valor → texto normalizado e número, com o motivo, e a sugestão de formato (FR-008); descrição limpa (FR-009).
  - `import-file.ts`: `readImportFile(file)` → recusa (com a mensagem, na ordem do cenário 13) ou o arquivo lido; `buildRows(file, mapping)` → as linhas com o número, os campos, o motivo (FR-010, na ordem do cenário 8) e o aviso de saldo (FR-012).
- **Tipos da importação**: `types/import.ts` com `ImportFile` (o arquivo lido: separador, linhas candidatas a cabeçalho, registros), `ImportMapping` (cabeçalho, colunas, formato), `ValueFormat`, `ImportRow` (número, campos, motivo, aviso de saldo) e `RowFilter`. `parsing/`, o estado da prévia e os componentes importam daqui, e nenhum componente importa de `pages/`.
- **Serviço e tipos da API**: `types/transaction-batch.ts` (`TransactionBatchItem`, `TransactionBatchCheckItem`, `TransactionBatchDuplicates`, `TransactionBatchResult`); `services/transaction-batch.service.ts` com `create(items)` e `checkDuplicates(items)`, URLs relativas como em `transactions.service.ts:28`.
- **Estado da prévia**: `pages/import-page/import-preview.ts`, uma classe com signals (sem injeção) criada a partir das linhas: marcação, categoria própria ou padrão, avisos de duplicada e da API, contagens e filtro, marcação geral (FR-011, FR-014), aplicação da verificação (FR-016, FR-017) e dos erros `items[i]` (FR-021), os itens das duas requisições e os totais da confirmação (FR-018).
- **Componentes** (`components/`, de apresentação, sem HTTP): recebem dados prontos por `input` (linhas da página, quantidades, opções) e devolvem as ações por `output`; a página traduz isso no `ImportPreview`.
  - `import-mapping`: linha do cabeçalho, colunas (um papel por coluna) e formato do valor (FR-004, FR-005, FR-008);
  - `import-preview-table`: filtro com as quantidades, marcação geral, tabela paginada (`ListPaginator` com estado local) com número da linha, data, descrição, valor (`.negative`), categoria por linha, situação, nomes acessíveis (FR-013, FR-014, FR-024) e "Nenhuma linha nesta situação.";
  - `confirm-dialog`: título, texto, "Cancelar" e a ação; fecha com `true` ou `false`.
- **Página** `pages/import-page`: arquivo (`<input type="file" accept=".csv,text/csv">` atrás de um botão, com o valor limpo depois de cada escolha para reler o mesmo arquivo), contas e categorias (`rxResource`, como em `transactions-page.ts:97`), estado da prévia, verificação (`switchMap`, que descarta a anterior), importação com confirmação, travas, snackbars e navegação (FR-015 a FR-022), anúncios (FR-024) e `(window:beforeunload)`. `leave-import.guard.ts`: `CanDeactivateFn` que pergunta "Descartar a importação?" com a prévia na tela e deixa sair depois da importação registrada (FR-023). `transaction-import.routes.ts` com o guard.
- **Entrada**: o botão "Importar" (`upload_file`), com `routerLink="/transactions/import"`, no cabeçalho da página de transações, antes de "Nova transação" (`transactions-page.html:18`), e a rota em `app.routes.ts`. O item "Transações" do menu continua marcado em `/transactions/import`.
- **`docs/design.md`**: o diálogo de confirmação para ação sem desfazer e para sair descartando trabalho, e o aviso do navegador ao fechar a aba nesse caso.

## Decisões

- **Rota `/transactions/import`, feature à parte em `src/app/transaction-import/`**: a importação é outra tela, com outro estado, e o caminho sob `/transactions` mantém "Transações" marcado no menu. Descartei um diálogo na página de transações (2.000 linhas não cabem num diálogo) e um item novo no menu (a importação é uma ação sobre transações).
- **Estado da prévia numa classe com signals**: as regras do FR-011 ao FR-021 são o miolo da feature; numa classe pura, cada uma tem teste sem `TestBed`, e a página só orquestra.
- **Paginação local da prévia** com o `ListPaginator` (sem endereço, sem `urlPaging`): 50 linhas por página por padrão. Renderizar 2.000 linhas com um `MatSelect` em cada uma não cumpre o SC-001; virtualização com `mat-table` exigiria código próprio.
- **Data enviada como `YYYY-MM-DDT00:00:00.000Z` montada do texto**, sem passar por `Date` local, como `DateUtils.toApiDate` faz com o dia (`date-utils.ts:6`): o dia não muda com o fuso (FR-007).
- **Valor validado no texto** (algarismos inteiros e casas) e só depois convertido em número, como no formulário (`transaction-form.ts:88`): até 13 algarismos inteiros e 2 casas cabem num `number` sem arredondar.
- **Verificação**: os itens enviados são as linhas válidas, na ordem; o `index` da resposta é a posição nesse envio. Os erros `items[i]` da importação apontam para a i-ésima linha selecionada enviada.
- **Confirmação de saída** por `CanDeactivate` e `beforeunload`, só com a prévia na tela e fora do momento depois da importação registrada.

## Testes previstos

Um `*.spec.ts` ao lado de cada arquivo novo ou alterado, com fixtures de CSV em `testing/csv-fixtures.ts` (texto e bytes em Windows-1252).

| Arquivo | Cobre |
| --- | --- |
| `decode-file.spec.ts` | UTF-8 com e sem BOM, Windows-1252 com acentos, nulo e controles → ilegível (FR-002, SC-004) |
| `csv.spec.ts` | aspas, `""`, quebra de linha entre aspas, aspa no meio de campo, linha inicial de cada registro, aspas sem fechamento, `sep=`, linhas em branco e só com separadores, separador e cabeçalho com linhas antes, 20 candidatas, rótulos "Coluna N" e "(coluna N)", sugestões (FR-003 a FR-005) |
| `fields.spec.ts` | datas válidas, inexistentes, fora de 1900–2999, com hora, ano de 2 algarismos; dia igual em qualquer fuso; valores nos dois formatos, milhar fora de grupo, sinais, `R$`, parênteses, espaço não separável, zero, 3 casas, 14 algarismos, `42,90-`; sugestão de formato; descrição com controles, vazia e com 256 (FR-007 a FR-009) |
| `import-file.spec.ts` | ordem das recusas do cenário 13; 0, 1, 2.000 e 2.001 linhas; colunas a menos e a mais (vazias e preenchidas); ordem dos motivos; saldo (FR-002, FR-010, FR-012) |
| `transaction-batch.service.spec.ts` | método, URL e corpo das duas requisições (FR-016, FR-018) |
| `import-preview.spec.ts` | marcação e categoria iniciais, categoria padrão só nas não trocadas, marcação geral, contagens e filtro, verificação (desmarca as apontadas, remarca as que ela desmarcou, mantém o resto, saldo), erros por item e quando saem, chave que não é `items[i]` (`$.items[2].value`) não vira aviso, itens e totais (FR-011 a FR-021) |
| `import-mapping.spec.ts`, `import-preview-table.spec.ts`, `confirm-dialog.spec.ts` | campos, rótulos, um papel por coluna, colunas da tabela, nomes acessíveis, paginação, filtro vazio (FR-004 a FR-008, FR-013, FR-014, FR-024) |
| `import-page.spec.ts` | escolher e reescolher o arquivo, recusas, trocar cabeçalho, coluna ou formato relê e descarta os ajustes (FR-002, FR-006); contas e categorias (carregando, falha, vazias, FR-015); verificação única, descarte da resposta antiga, "Tentar de novo" e "Nenhuma linha válida para importar." sem verificar (FR-016, FR-017, SC-002); travas, confirmação, sucesso com "Importar 1 transação" e "1 transação importada.", `items[i]`, outras falhas com nova verificação (FR-018 a FR-022, SC-003); anúncios (FR-024); nada no `localStorage`/`sessionStorage` (FR-025); `beforeunload` só com a prévia (FR-023) |
| `leave-import.guard.spec.ts` | pergunta só com a prévia; deixa sair depois da importação (FR-023) |
| `sidenav.spec.ts` | "Transações" marcado em `/transactions/import` |
| `transactions-page.spec.ts` | "Importar" leva a `/transactions/import` (FR-001) |

## Riscos

- **Heurística do saldo e da sugestão de colunas**: podem errar num arquivo real. A linha de saldo pode ser marcada, e as colunas e o cabeçalho podem ser trocados.
- **Datas mm/dd/aaaa** são lidas como dd/mm/aaaa sem aviso (fora de escopo, aceito na spec).
- **SC-001** depende da máquina; a medição (T029) usa o Chrome do painel de navegador no ambiente de desenvolvimento.
- **Sair durante a importação** não cancela a requisição, e a página diz isso ao perguntar (FR-068; corrigido em [sair-durante-a-importacao](../../bugs/sair-durante-a-importacao.md)).

## Tarefas

Cada lote termina com a suíte e o lint verdes (`docker compose run --rm --no-deps web npx ng test --watch=false` e `npm run lint`, de dentro de `front/`).

### Lote 1: leitura do arquivo (`parsing/`)

- [X] T001 Criar `types/import.ts` (só os tipos) e as fixtures de `testing/csv-fixtures.ts`
- [X] T002 [P] Teste: `decode-file.spec.ts`
- [X] T003 Implementar: `decode-file.ts`
- [X] T004 [P] Teste: `csv.spec.ts`
- [X] T005 Implementar: `csv.ts`
- [X] T006 [P] Teste: `fields.spec.ts`
- [X] T007 Implementar: `fields.ts`
- [X] T008 Teste: `import-file.spec.ts`
- [X] T009 Implementar: `import-file.ts`

### Lote 2: API e estado da prévia

- [X] T010 [P] Teste: `transaction-batch.service.spec.ts`
- [X] T011 Implementar: `types/transaction-batch.ts` e `services/transaction-batch.service.ts`
- [X] T012 [P] Teste: `import-preview.spec.ts`
- [X] T013 Implementar: `pages/import-page/import-preview.ts`

### Lote 3: componentes

- [X] T014 [P] Teste: `import-mapping.spec.ts`
- [X] T015 Implementar: `components/import-mapping`
- [X] T016 [P] Teste: `import-preview-table.spec.ts`
- [X] T017 Implementar: `components/import-preview-table`
- [X] T018 [P] Teste: `confirm-dialog.spec.ts`
- [X] T019 Implementar: `components/confirm-dialog`

### Lote 4: página, rota e entrada

Nesta ordem:

- [X] T020 Teste: `import-page.spec.ts`, parte do arquivo, das contas e categorias e da verificação (FR-002, FR-006, FR-015 a FR-017, SC-002)
- [X] T021 Implementar: `pages/import-page` até a verificação
- [X] T022 Teste: `import-page.spec.ts`, parte da importação (FR-018 a FR-022, FR-024, FR-025, SC-003)
- [X] T023 Implementar: a importação na página
- [X] T024 Teste: `leave-import.guard.spec.ts`, o `beforeunload` em `import-page.spec.ts` e "Transações" marcado em `sidenav.spec.ts` (FR-023)
- [X] T025 Implementar: `leave-import.guard.ts`, o `beforeunload`, `transaction-import.routes.ts` e a rota em `app.routes.ts`
- [X] T026 Teste: "Importar" em `transactions-page.spec.ts` (FR-001)
- [X] T027 Implementar: o botão "Importar" em `transactions-page.html`
- [X] T028 Suíte, lint e build verdes, sem erro de budget

### Depois dos lotes (agente principal)

- [X] T029 Medir o SC-001 no painel de navegador, com um CSV gerado de 2.000 linhas, e registrar aqui
- [X] T030 Atualizar `docs/design.md` com o diálogo de confirmação e o aviso ao sair (obrigatória)

## Execução

- **Lotes**: um `implementer` por lote. Os lotes 3 e 4 voltaram aos mesmos implementadores depois do teste de uso, com três defeitos: a tabela recriava as linhas visíveis a cada marcação (faltava `trackBy`); faltava o "N de M linhas selecionadas" (FR-014); e as quantidades não estavam em pt-BR ("2000").
- **T029 (SC-001)**: no painel de navegador (Chromium), com o `ng serve` de desenvolvimento e um CSV de 2.000 linhas injetado no campo de arquivo:
  - a prévia aparece em 101 a 321 ms;
  - marcar uma linha levava de 89 a 211 ms e, com o `trackBy`, leva de 5 a 48 ms (10 medições).
- **Teste de uso**: o `end-user` usou um extrato em Windows-1252, com linhas antes do cabeçalho, linhas de saldo, uma duplicada, linhas inválidas e aspas. Ele importou 8 transações numa conta própria, e o saldo dela bateu com as linhas importadas. O seletor de arquivos do sistema não aparece para ele: o arquivo foi carregado na página pelo agente principal.
- **Interpretações do implementador**, conferidas na revisão final:
  - as linhas candidatas a cabeçalho (FR-004) excluem as que deixariam 0 ou mais de 2.000 linhas de dados, para que trocar o cabeçalho não fuja da recusa do cenário 13 (`import-file.ts:52`);
  - um nome vazio no fim do cabeçalho conta como coluna;
  - trocar o cabeçalho sugere de novo as colunas e o formato;
  - o campo do arquivo só aparece com as contas e as categorias carregadas e não vazias.
- **Revisão final**: o `reviewer` aprovou, sem achados CRITICAL ou HIGH. O LOW da leitura que falha (`arrayBuffer()` rejeitado, por exemplo com um arquivo apagado depois de escolhido) foi corrigido depois, com aprovação do usuário: o arquivo é recusado com "Não foi possível ler o arquivo. Escolha um arquivo CSV." (teste "should treat a file that cannot be read as a refused one, with no name and no preview left"). Suíte final: 61 arquivos e 977 testes.

## Alteração de 2026-12-13: layouts de importação e leitura pela API

Entrega a alteração de mesmo nome da spec (cenários 14 a 23, FR-026 a FR-046, SC-005 a SC-009). Spec aprovada pelo usuário em 2026-12-13.

### Conferência com as regras

- **Organização (F1)**: tudo fica em `src/app/transaction-import/`. As chamadas HTTP novas ficam em `services/imports.service.ts` (leitura) e `services/import-layouts.service.ts` (layouts). As funções puras de `parsing/` dão lugar a `reading/` (a definição de leitura e o início do arquivo, sem Angular). Usa de `shared/` as listas completas de contas e categorias, o `fetchAllPages` (`shared/paging/fetch-all-pages.ts:10`), o `urlPaging`, o `ListPaginator`, o `PageHeader` e o `MatChipColor`. Não importa nada de outra feature.
- **Contrato (F2 e IV)**: `POST api/imports/preview` e o CRUD de `api/imports/layouts`, descritos no `back/docs/api.md` ("Importação") e no OpenAPI da API (`/openapi/v1.json`), já na `main` (`e0e7b55`); `POST api/transactions/batch` não muda. Os tipos espelham os schemas `ImportReading`, `ImportLayout`, `ImportLayoutPage`, `ImportPreview` e `ImportPreviewLine`, sem campos supostos. O front deixa de usar `POST api/transactions/batch/duplicates`, que continua na API. Nenhuma mudança no back.
- **Rotas (F2)**: `/transactions/import/layouts`, nova, filha de `transaction-import.routes.ts:4`, carregada sob demanda. `/transactions/import` não muda. O item "Transações" do menu continua marcado, porque o `routerLinkActive` não é exato (`sidenav.html:7`).
- **Banco (F3)**: nenhuma migration no front. A API depende da `AddImportLayouts`, já entregue com rollback; o front não funciona sem ela, e um rollback dela tira junto as rotas de importação.
- **Material (F4)**: `MatSelect`, `MatInput`, `MatCheckbox`, `MatExpansionModule` (a definição fechada com um layout salvo), `MatTable` (com uma linha própria para as inválidas, por `matRowDef` com `when`), `MatDialog`, `MatSnackBar`, `MatChips` e `LiveAnnouncer`. Código próprio: a definição de leitura (validação e conversão de/para o JSON da API), o início do arquivo e a decodificação que já existe (`parsing/decode-file.ts:6`).
- **Segurança (II)**: o arquivo vai à API só na leitura (FR-046), por `multipart/form-data`, e não vai para `localStorage`, `sessionStorage`, endereço nem `console`. O início do arquivo, os nomes dos layouts e as mensagens da API aparecem só por interpolação (sem `innerHTML` nem `bypassSecurityTrust*`). Os 5 MB são conferidos antes do envio; a API valida o arquivo e a definição de novo.
- **Performance (III)**: SC-005 com a prévia paginada de hoje e a leitura na API (até 500 ms para 2.000 linhas com conta, pela meta da própria API). SC-006 com uma leitura por gatilho, a pausa de 500 ms e o descarte das respostas antigas. Os layouts são lidos inteiros só na importação (para o campo) e em páginas na página de layouts. O chunk da rota continua sob demanda; nenhum budget muda.
- **Dependência nova**: nenhuma.

### Mudanças

- **Tipos** (`types/`):
  - `import-layout.ts`: `ImportReading`, `DelimitedTextOptions`, `ImportLayoutField`, `DateFormat`, `ValueFormat` (`commaDecimal` e `dotDecimal`), `ImportLayoutInput` e `ImportLayout`, espelhando o OpenAPI;
  - `import-preview-response.ts`: `ImportPreviewResponse`, `ImportPreviewLine` e `ImportPreviewDuplicate`. O nome evita a confusão com o `types/preview.ts` de hoje (`PreviewEntry`, `PreviewCounts`, `ToggleAllState`), que fica como está;
  - `import.ts`: o `ImportRow` ganha, até a T052, só um campo opcional, a descrição da possível duplicada, e o `raw` fica vazio nas linhas da API. Na T052 sai o que era da leitura local (`CsvRecord`, `ImportFile`, `ImportReadResult`, `ImportMapping`, o `ValueFormat` antigo e o `raw`). O `RowFilter` fica. Até lá, o `ValueFormat` novo de `import-layout.ts` e o antigo convivem em módulos diferentes, e nenhum arquivo importa os dois.
- **Leitura** (`reading/`, funções puras):
  - `reading-draft.ts`: o rascunho da definição como a tela o mostra (`ReadingDraft`: opção do separador e o "Outro", linhas a ignorar, cabeçalho, número de colunas, coluna e formato da data e do valor, coluna da descrição, inverter o sinal); os valores iniciais do cenário 14; a validação com as mensagens do FR-028; rascunho → `ImportReading` (sempre com `format: 'delimitedText'` e o objeto `delimitedText`, e com os campos por posição crescente, como a API os devolve) e `ImportReading` → rascunho; a igualdade pelos valores (FR-036); e a troca de papel de uma coluna (FR-028).
  - `decode-file.ts`: vem de `parsing/`, com o teste. Passa a tratar como a API o 0x1A único no fim (ignorado) e o BOM com UTF-8 inválido (ilegível).
  - `file-start.ts`: `fileStart(bytes)` → as 20 primeiras linhas, com o número de cada uma (CRLF, LF e CR), a marca da tabulação e o corte em 300 caracteres, ou `null` quando o início tem caracteres de controle (FR-029).
  - `preview-rows.ts`: `toImportRow(line)`, de uma linha da API para o `ImportRow`: o dia cortado do texto da data, sem passar por `Date` (FR-034), `error` → `reason`, `looksLikeBalance` → `isBalance` e a descrição da possível duplicada.
  - Saem `parsing/csv.ts`, `parsing/fields.ts` e `parsing/import-file.ts`, com os testes deles (ver Decisões).
- **Serviços**:
  - `imports.service.ts`: `preview(file, reading, accountId?)` monta o `FormData` com a parte `file`, o `reading` como campo de texto com o JSON e o `accountId` só quando há conta;
  - `import-layouts.service.ts`: `list(page)` (pedido de um `httpResource`, como `accounts.service.ts`), `listAll()` (pelo `fetchAllPages`), `create`, `update` e `delete`;
  - `transaction-batch.service.ts`: sai o `checkDuplicates`, com o teste e os tipos dele.
- **Estado da prévia** (`pages/import-page/import-preview.ts`): o construtor continua recebendo `ImportRow[]`, as do `buildRows` de hoje ou as do `toImportRow`, e passa a desmarcar a possível duplicada. Criado a partir das linhas da API, ele tem a marcação inicial (inválida, saldo e possível duplicada desmarcadas, FR-034). Ganha `applyAccountRead(lines)`, que casa as linhas pelo número, aplica as possíveis duplicadas pelas regras do FR-017 e diz se as linhas são as mesmas. Saem o `checkItems` e o `applyDuplicates` por posição. Marcação geral, categorias, contagens, filtro, itens do lote, totais e erros `items[i]` continuam.
- **Componentes** (de apresentação, sem HTTP):
  - `reading-form` (novo, no lugar de `import-mapping`): os campos da definição (FR-027, FR-028), com o rascunho por `model` e os erros no próprio campo. É usado na importação e no "Editar layout";
  - `file-start` (novo): as linhas numeradas, com o nome acessível "Início do arquivo" (FR-029, FR-045);
  - `layout-dialog` (novo): "Novo layout", "Salvar layout" e "Editar layout": nome com "N/100", conta e categoria padrão com "Nenhuma" e, no "Editar layout", o `reading-form`. Segue o padrão do `account-form.ts:46`: `save` recebido nos dados, spinner, `disableClose` enquanto salva e diálogo aberto numa recusa (FR-035 a FR-038, FR-042);
  - `layouts-table` (novo): nome, os chips da conta e da categoria padrão, "Editar" e "Excluir" (FR-041);
  - `import-preview-table`: a linha inválida passa a ter o motivo no lugar da data, da descrição e do valor, numa célula só, sem categoria e com a situação vazia (FR-034);
  - `confirm-dialog`: um aviso opcional abaixo da mensagem (FR-039).
- **Página de importação** (`pages/import-page`):
  - layouts carregados com as contas e as categorias (`rxResource`, como em `import-page.ts:54`), com a mensagem nova de falha (FR-026);
  - o campo "Layout", com a escolha inicial; o arquivo (`accept=".csv,.txt"`, 5 MB conferidos no navegador) e o início dele;
  - o rascunho da definição e a leitura, num só `rxResource` cujos parâmetros são o arquivo, a definição aplicada, a conta e a tentativa, como a verificação de hoje (`import-page.ts:96`). Uma leitura de arquivo, de layout ou de definição cria uma prévia nova, e uma leitura pela conta passa pelo `applyAccountRead` (FR-031, FR-032);
  - a pausa de 500 ms, as travas enquanto ela corre, a definição igual à da prévia e a inválida (FR-031);
  - os padrões e as dicas (FR-030), "Alterações não salvas", "Salvar como layout", "Salvar alterações" e "Descartar alterações" (FR-035 a FR-037), o aviso na confirmação (FR-039), as falhas por gatilho (FR-032, FR-033), as travas da importação (FR-044) e os anúncios (FR-045);
  - "Layouts" no cabeçalho (FR-040).
- **Saída** (`leave-import.guard.ts:9`): pergunta com um arquivo escolhido, mesmo sem prévia, e não depois da importação registrada (FR-044).
- **Página de layouts** (`pages/layouts-page`, nova): a lista paginada pelo endereço (`urlPaging`, `httpResource`), as contas e as categorias inteiras, os estados, o "Editar layout" e a exclusão com "Desfazer", com o bloqueio do clique repetido como em `accounts-page.ts:100` (FR-040 a FR-043). Na rota `layouts` de `transaction-import.routes.ts`, sem o guard da importação.
- **`docs/design.md`**: o padrão de uma configuração salva editada na própria tela ("Alterações não salvas", "Salvar alterações" e "Descartar alterações") e a exibição do início de um arquivo.

### Decisões

- **A leitura é uma só, com a conta**: escolher ou trocar a conta reenvia o arquivo à leitura, e as linhas são casadas pelo número (escolha do usuário). O `batch/duplicates` sai do front, e com ele a segunda fonte de possíveis duplicadas. Se as linhas da leitura pela conta não forem as mesmas (o arquivo mudou no disco), a página trata a resposta como uma leitura nova e descarta os ajustes, em vez de casar linhas diferentes.
- **O `reading` vai como campo de texto do `FormData`**, e não como uma parte `Blob` com `application/json`: a API lê o JSON do valor do campo (`JsonFormFieldModelBinder`), e uma segunda parte de arquivo seria recusada com "Envie um só arquivo.".
- **A pausa de 500 ms fica na página**: uma mudança na definição só passa à leitura depois dela. Escolher a conta durante a pausa aplica na hora a definição pendente, para que uma só leitura leve as duas (SC-006). Passada a pausa, a definição é comparada pelo `reading-draft` com a da prévia na tela, e só a diferente é lida.
- **Rascunho próprio, separado do JSON da API**: a tela tem opções que o JSON não tem ("Outro", "Nenhuma" na descrição, um campo vazio enquanto se digita). A conversão e a validação ficam em funções puras, testadas sem `TestBed`, como o `parsing/` era. A comparação com o layout salvo é feita no JSON convertido, e por isso escrever `;` em "Outro" é igual a "Ponto e vírgula".
- **Formulário reativo no `reading-form` e no `layout-dialog`**, como em `account-form.ts`, com o validador vindo do `reading-draft`. Fica com o padrão de formulário que o projeto já usa.
- **A linha inválida usa um `matRowDef` com `when`**, com uma célula do motivo de três colunas. É o recurso do `MatTable` para uma linha com outras colunas, sem mexer nas válidas.
- **Um padrão de layout que não está nas listas carregadas conta como vazio** (FR-030 e casos-limite): a página não escolhe uma conta ou categoria que não pode mostrar.
- **O teste de uso e o SC-005 precisam da API**: a medição usa uma conta com 10.000 transações, registradas pelo `POST api/transactions/batch` (5 lotes de 2.000) no banco local de desenvolvimento.
- **Testes que saem**: os de `csv.spec.ts`, `fields.spec.ts`, `import-file.spec.ts`, `import-mapping.spec.ts` e do `checkDuplicates` saem com o comportamento que a spec tirou do front (a leitura local, a escolha de cabeçalho e de colunas e a verificação separada). Os testes de `import-preview.spec.ts`, `import-preview-table.spec.ts` e `import-page.spec.ts` sobre o que continua valendo (FR-011, FR-014, FR-017 a FR-024) são reescritos com as linhas da API e a leitura no lugar da verificação, sem perder nenhuma asserção. O que esses testes cobriam e passou à API (a descrição limpa, a linha de saldo, a ordem dos motivos, as datas, os valores, as aspas e a codificação) continua coberto pelos testes da leitura no back, e o front só exibe o resultado. A T052 registra em "Execução" uma tabela "teste removido → comportamento → onde continua coberto (front ou back)". A revisão final compara os `it(...)` de `import-preview.spec.ts`, `import-preview-table.spec.ts`, `import-page.spec.ts` e `leave-import.guard.spec.ts` antes (`e0e7b55`) e depois.

### Testes previstos

Um `*.spec.ts` ao lado de cada arquivo novo ou alterado, com os construtores de `testing/import-fixtures.ts` (linha da API, layout e definição) e os bytes de arquivo de hoje (`testing/csv-fixtures.ts`, reduzido ao que o `decode-file` e o `file-start` usam).

| Arquivo | Cobre |
| --- | --- |
| `imports.service.spec.ts` | método, URL, partes do `FormData`: uma só parte de arquivo (`file`), o `reading` como `string` (e não `Blob`) com o JSON e o `accountId` só com conta (FR-031) |
| `import-layouts.service.spec.ts` | `list` com a página, `listAll` com todas as páginas, corpo e URL de `create`, `update` e `delete` (FR-026, FR-035, FR-036, FR-042, FR-043) |
| `reading-draft.spec.ts` | valores iniciais; separadores, inclusive "Outro" com ponto de código, controle, letra, aspas e espaço; colunas fora do número de colunas; troca de papel e as mensagens; o JSON sempre com `format` e `delimitedText`; rascunho → JSON → rascunho igual (SC-009); igualdade por valor (FR-027, FR-028, FR-036) |
| `preview-rows.spec.ts` | linha válida, inválida, de saldo e com possível duplicada, com e sem descrição; o mesmo dia em qualquer fuso (FR-034) |
| `decode-file.spec.ts`, `file-start.spec.ts` | os testes de hoje do `decode-file`, mais 0x1A no fim e BOM com UTF-8 inválido; 20 linhas com CRLF, LF e CR, menos de 20, corte em 300, tabulação, acentos em UTF-8 e Windows-1252 (SC-007), início com controle → `null` (FR-029) |
| `import-preview.spec.ts` | marcação inicial pelas linhas da API; leitura pela conta mantendo os ajustes e aplicando o FR-017 pelo número da linha; linhas diferentes; o dia da data em qualquer fuso; e os testes de hoje do que continua (FR-011, FR-014, FR-017, FR-018, FR-021, FR-034) |
| `reading-form.spec.ts`, `file-start.spec.ts` (componente), `layout-dialog.spec.ts`, `layouts-table.spec.ts`, `import-preview-table.spec.ts`, `confirm-dialog.spec.ts` | campos e erros; linhas, marca da tabulação e nome acessível; os três diálogos, a recusa e o spinner; colunas e chips; a linha inválida; o aviso opcional (FR-027 a FR-029, FR-034 a FR-039, FR-041, FR-045) |
| `import-page.spec.ts` | campo "Layout" e listas (FR-026); arquivo, 5 MB e início (FR-029, FR-033); gatilhos de leitura, pausa com relógio falso, definição igual e inválida, travas (FR-031); conta durante a leitura e a pausa, ajustes mantidos, falhas por gatilho, "Nenhuma linha válida para importar." (FR-032, FR-033); padrões e dicas (FR-030); salvar, descartar e "Alterações não salvas" (FR-035 a FR-037); salvar e escolher de novo traz a definição, a conta e a categoria, menos um padrão excluído (SC-009); aviso na confirmação (FR-039); importação, `items[i]` e falha com nova leitura (FR-018 a FR-022); travas, anúncios e privacidade (FR-044 a FR-046); contagem de requisições (SC-006, SC-008) |
| `leave-import.guard.spec.ts` | pergunta com arquivo e sem prévia; não pergunta depois da importação (FR-044) |
| `layouts-page.spec.ts` | lista paginada pelo endereço, estados, chips, padrão fora das listas, editar (com a definição, a conta e a categoria do layout, menos um padrão excluído, SC-009), excluir, "Desfazer" e clique repetido (FR-040 a FR-043) |
| `transaction-import.routes.spec.ts`, `sidenav.spec.ts` | rota `layouts` sob demanda e sem o guard; "Transações" marcado em `/transactions/import/layouts` (FR-040) |

### Riscos

- **A página de importação fica grande**: muitos estados (leitura pendente, alterações, falhas por gatilho). Os testes da página usam relógio falso para a pausa e contam as requisições.
- **Testes removidos**: saem cerca de 900 linhas de testes da leitura local. A tabela da T052 e a comparação dos `it(...)` na revisão final conferem que nenhum teste de comportamento que continua saiu.
- **Reenvio do arquivo a cada troca de conta**: até 5 MB por troca; um extrato real tem perto de 100 KB.
- **Decodificação do início diferente da API** num arquivo raro: o início pode aparecer com os acentos trocados ou não aparecer, e a prévia continua certa, porque vem da API.
- **Arquivo mudado no disco depois de escolhido**: a leitura seguinte falha ou vem diferente; a página mostra a falha, e escolher o arquivo de novo resolve.

### Tarefas

Cada lote termina com a suíte e o lint verdes (`docker compose run --rm --no-deps web npx ng test --watch=false` e `docker compose run --rm --no-deps web npm run lint`, de dentro de `front/`). Os lotes continuam a numeração da entrega anterior. Até a T051, o código antigo continua no lugar, e a página de hoje segue funcionando; ele sai na T052, quando nada mais o usa.

#### Lote 5: tipos, serviços e leitura (`reading/`)

- [X] T031 Criar os tipos de `types/import-layout.ts` e `types/import-preview-response.ts` e os construtores de `testing/import-fixtures.ts`
- [X] T032 [P] Teste: `imports.service.spec.ts` e `import-layouts.service.spec.ts` (FR-026, FR-031, FR-035, FR-036, FR-042, FR-043)
- [X] T033 Implementar: `services/imports.service.ts` e `services/import-layouts.service.ts`
- [X] T034 [P] Teste: `reading/reading-draft.spec.ts` (FR-027, FR-028, FR-036, SC-009)
- [X] T035 Implementar: `reading/reading-draft.ts`
- [X] T036 [P] Teste: `reading/decode-file.spec.ts` (o de hoje, movido, com os casos novos) e `reading/file-start.spec.ts` (FR-029, SC-007)
- [X] T037 Implementar: mover `decode-file.ts` para `reading/` e criar `reading/file-start.ts`; o `parsing/import-file.ts` passa a importar o `decode-file` de `reading/`

#### Lote 6: estado da prévia

- [X] T038 Teste: `reading/preview-rows.spec.ts` e, em `import-preview.spec.ts`, a criação pelas linhas da API e o `applyAccountRead` (FR-017, FR-032, FR-034), mantendo os testes de hoje
- [X] T039 Implementar: `reading/preview-rows.ts`, o campo opcional do `ImportRow`, a possível duplicada desmarcada na criação e o `applyAccountRead`, mantendo, até a T052, o que a página de hoje usa

#### Lote 7: componentes

- [X] T040 [P] Teste: `reading-form.spec.ts` (FR-027, FR-028)
- [X] T041 Implementar: `components/reading-form`
- [X] T042 [P] Teste: `file-start.spec.ts` do componente (FR-029, FR-045)
- [X] T043 Implementar: `components/file-start`
- [X] T044 [P] Teste: `layout-dialog.spec.ts` (FR-035 a FR-038, FR-042)
- [X] T045 Implementar: `components/layout-dialog`
- [X] T046 [P] Teste: `layouts-table.spec.ts` (FR-041)
- [X] T047 Implementar: `components/layouts-table`
- [X] T048 [P] Teste: a linha inválida em `import-preview-table.spec.ts` e o aviso em `confirm-dialog.spec.ts` (FR-034, FR-039)
- [X] T049 Implementar: a linha inválida da `import-preview-table` e o aviso do `confirm-dialog`

#### Lote 8: página de importação sobre a leitura

- [X] T050 Teste: `import-page.spec.ts`, as listas e o campo "Layout" (FR-026), o arquivo, os 5 MB e o início (FR-029, FR-033), a escolha do layout com os padrões e as dicas (FR-030), a leitura com os gatilhos, a pausa, a definição igual e a inválida e as travas (FR-031), a conta, as falhas por gatilho e "Nenhuma linha válida para importar." (FR-032 a FR-034), e a importação sobre a leitura (FR-018 a FR-022, SC-006). O relatório lista os testes de hoje que foram reescritos e os que saíram, com o motivo
- [X] T051 Implementar: a página com o `reading-form`, o `file-start` e o `imports.service`, até a importação
- [X] T052 Remover o que nada mais usa: `parsing/` (`csv`, `fields`, `import-file`), `components/import-mapping`, o `checkDuplicates` e os tipos dele, o `raw` e os tipos antigos de `types/import.ts`, o `applyDuplicates` e o `checkItems` do `ImportPreview` e o que sobrar de `testing/csv-fixtures.ts`, com os testes deles; registrar em "Execução" a tabela "teste removido → comportamento → onde continua coberto (front ou back)"

#### Lote 9: o layout na importação

- [X] T053 Teste: `import-page.spec.ts`, "Alterações não salvas", "Salvar como layout", "Salvar alterações" e "Descartar alterações" (FR-035 a FR-037, SC-009), o aviso na confirmação (FR-039), as travas da importação, os anúncios e a privacidade (FR-044 a FR-046, SC-008), e `leave-import.guard.spec.ts` (FR-044)
- [X] T054 Implementar: o layout na página, com o `layout-dialog`, e o guard

#### Lote 10: página de layouts e rota

- [X] T055 Teste: `layouts-page.spec.ts` (FR-041 a FR-043), a rota `layouts` em `transaction-import.routes.spec.ts`, "Transações" marcado em `sidenav.spec.ts` e "Layouts" no cabeçalho em `import-page.spec.ts` (FR-040)
- [X] T056 Implementar: `pages/layouts-page`, a rota `layouts` e o botão "Layouts"
- [X] T057 Suíte, lint e build verdes, sem erro de budget

#### Depois dos lotes (agente principal)

- [X] T058 Medir o SC-005 no painel de navegador, com um arquivo de 2.000 linhas e uma conta com 10.000 transações, e registrar aqui
- [X] T059 Atualizar `docs/design.md` com a configuração salva editada na tela e o início do arquivo (obrigatória)

### Execução

- **Lotes**: um `implementer` por lote.
- **Interpretações do implementador**, conferidas na revisão final:
  - lote 5: as mensagens da definição que o FR-028 não fixa ficaram "Informe o separador.", "Informe de 0 a 100 linhas.", "Informe de 1 a 100 colunas.", "A coluna deve ser de 1 a N.", "Esta coluna já é usada por outro campo." e a do separador da API sem "(a tabulação é aceita)" (`reading/reading-draft.ts:41`);
  - lote 5: o `delimitedText` de `ImportReading` é obrigatório no tipo, porque é o único formato e a API sempre o devolve com ele (o OpenAPI o marca `nullable` para formatos futuros);
  - lote 5: o `fileStart` decodifica o arquivo inteiro, como a API, e confere os caracteres de controle nas 20 primeiras linhas inteiras, inclusive na parte cortada depois dos 300 caracteres;
  - lote 6: as linhas de uma leitura pela conta são "as mesmas" quando têm a mesma quantidade e, na ordem, o mesmo número, data, descrição, valor, motivo e aviso de saldo, para pegar um arquivo mudado no disco com a mesma numeração (`pages/import-page/import-preview.ts`, `applyAccountRead`);
  - lote 7: as colunas da definição são listas de 1 até o número de colunas (até 100 com o número inválido), e uma coluna acima dele aparece vazia, com a mensagem do `reading-draft`; os rótulos que o FR-027 não fixa são "Caractere do separador", "Formato da data" e "Formato do valor" (`components/reading-form/`);
  - lote 7: o estado de erro da lista de layouts, com "Tentar de novo", fica na `layouts-table`, que já mostra o carregando e o vazio, e o clique sai por um `output` (`components/layouts-table/`).
  - lote 8: "Tentar de novo" aparece nas duas falhas da leitura pela conta (a mensagem da API numa recusa e "Não foi possível verificar as duplicadas."), porque a prévia fica com a importação desabilitada e só o botão a destrava sem escolher de novo;
  - lote 8: os campos "Layout", "Conta" e "Categoria padrão" aparecem com as listas carregadas, antes do arquivo, para o cenário 17 (arquivo e layout em qualquer ordem); a definição só aparece com um arquivo e um layout ou "Nova definição" (FR-027);
  - lote 8: o `rxResource` da leitura não cancela a requisição em voo quando os parâmetros voltam a `undefined`; a página descarta a leitura pendente com a definição inválida e com a pausa que termina igual à prévia (`pages/import-page/import-page.ts`, `dropRead`);
  - lote 8: o `trackBy` da `import-preview-table` passou a incluir a invalidez da linha, porque uma linha que ficava inválida com o mesmo índice aparecia em branco (teste "should show the reason, and then the cells again, when a row turns invalid and valid with the same index");
  - lote 9: a regra da saída (FR-044) está no `hasPendingImport` da página (arquivo escolhido e importação não registrada), que o guard e o `beforeunload` já consultavam; o red dela é o teste "should have an import to discard once a file is chosen, even with no preview";
  - lote 9: "Descartar alterações" para um layout sem conta padrão deixa a conta vazia e não lê de novo (a importação fica desabilitada até escolher uma conta, que lê pelo FR-032); só a conta diferente lê pela conta, e só a categoria diferente não lê;
  - lote 9: uma falha da lista de layouts consultada depois de salvar mostra o erro geral das listas, com "Tentar de novo", mantendo o arquivo e a definição;
  - lote 9: "Salvar como layout" aparece sempre e fica desabilitado sem arquivo, sem layout ou "Nova definição" ou com a definição inválida; depois de salvar, a definição fecha, como ao escolher um layout salvo (FR-027);
  - lote 10: o "Desfazer" da exclusão de um layout atende uma vez só (`take(1)` na ação do snackbar), o que basta para o FR-043 sem estado a mais; o link "Layouts" não fica desabilitado durante a importação (o FR-044 trava o layout, a definição e salvar, não a navegação), e sair por ele com um arquivo escolhido passa pelo `leaveImportGuard`.
- **T052, testes removidos** (os testes do back estão em `back/tests/`: `Denarius.Infrastructure.Tests/Imports/DelimitedTextReaderTests.cs`, `Denarius.Domain.Tests/Imports/ImportLineReaderTests.cs` e `Denarius.Application.Tests/UseCases/Imports/Preview/PreviewImportUseCaseTests.cs`):

| Teste removido | Comportamento | Onde continua coberto |
| --- | --- | --- |
| `csv.spec.ts`, `parseCsv` | registros, quebras CRLF/LF/CR, aspas, `""`, aspa no meio, linhas em branco, aspas sem fechamento | back, `DelimitedTextReaderTests` (`Read_CrlfLfAndCr_SeparateTheLines`, `Read_AQuotedCell_CanHaveTheSeparatorAndLineBreaks`, `Read_DoubledQuotes_AreOneQuote`, `Read_ACellThatDoesNotStartWithAQuote_ReadsTheQuotesAsText`, `Read_BlankLines_AreNotReturnedAndTheNumbersCountThem`, `Read_AnUnclosedQuote_FailsWithTheLineWhereItOpens` e outros) |
| `csv.spec.ts`, `columnLabels`, `suggestColumns`, `analyzeCsv`; `fields.spec.ts`, `suggestValueFormat`; `import-file.spec.ts`, `suggestMapping`, candidatos a cabeçalho e "sem linha de duas colunas" | detecção do separador, do cabeçalho, das colunas e do formato | saiu da spec ("Não há detecção"); a definição manual está em `reading/reading-draft.spec.ts` e `components/reading-form/reading-form.spec.ts` |
| `fields.spec.ts`, `parseDate` | formatos e datas inválidas | back, `ImportLineReaderTests` (`Read_DayMonthYear_ReadsDate`, `Read_MonthDayYear_ReadsDate`, `Read_YearMonthDay_ReadsDate`, `Read_DayMonthYear_InvalidDate`) |
| `fields.spec.ts`, `parseDate` em 5 fusos | o mesmo dia em qualquer fuso | front, `reading/preview-rows.spec.ts` e `import-preview.spec.ts` ("should send the day of the API in the time zone %s") |
| `fields.spec.ts`, `parseValue` | formatos, sinais, zero, casas, limite | back, `ImportLineReaderTests` (`Read_CommaDecimal_ReadsValue`, `Read_DotDecimal_ReadsValue`, `Read_CommaDecimal_InvalidValue`, `Read_ZeroValue_UsesTheTransactionRule`, `Read_TooManyDecimals_UsesTheTransactionRule`, `Read_AboveTheLimit_UsesTheTransactionRule`) |
| `fields.spec.ts`, `cleanDescription` | descrição limpa, vazia, 255 | back, `ImportLineReaderTests` (`Read_Description_ReplacesBreaksAndTabsWithSpaceAndTrims`, `Read_BlankDescription_BecomesNull`, `Read_Description256Characters_UsesTheTransactionRule`) |
| `import-file.spec.ts`, recusas em ordem e limites | 5 MB, ilegível, aspas, sem transações, 2.000 linhas, linhas ignoradas | back, `PreviewImportUseCaseTests` (`Execute_FileOver5MB_RefusesItReadingOnlyOneByteMoreAndNeverCallsTheReader`, `Execute_NoRecords_RefusesTheFile`, `Execute_2000DataLines_Accepts`, `Execute_2001DataLines_RefusesTheFileWithoutReadingTheRest`) e `DelimitedTextReaderTests` (`Read_ControlCharacter_IsNotLegibleWithTheLineOfTheFirstOne`, `Read_SkippedLines_AreDiscardedAsTextAndStillCounted`); front, os 5 MB em `import-page.spec.ts` |
| `import-file.spec.ts`, codificação | acentos em UTF-8, com BOM e em Windows-1252 | back, `DelimitedTextReaderTests` (`Read_Utf8WithoutBom_DecodesAccents`, `Read_Utf8WithBom_DropsTheBom`, `Read_Windows1252_DecodesAccents`); front, `reading/decode-file.spec.ts` e `reading/file-start.spec.ts` (SC-007) |
| `import-file.spec.ts`, `buildRows`, linhas de saldo e linhas inválidas | linhas lidas, saldo, ordem dos motivos, colunas a mais | back, `ImportLineReaderTests` (`Read_ValidRecord_ReturnsLine`, `Read_BalanceDescription_WarnsAndStaysValid`, `Read_ErrorOrder_IncompleteThenExtraThenDateThenValue`, `Read_ExtraFilledColumn_IsExtraColumns`) e `PreviewImportUseCaseTests` (`Execute_ValidAndInvalidLines_ReturnsThemInTheFileOrderWithTheirNumbers`, `Execute_TwoEqualLinesAndOneRegistered_PointsOutOnlyTheFirst`); front, a exibição em `import-preview-table.spec.ts` e `import-page.spec.ts`. O texto lido de uma linha inválida não é mais exibido (FR-034) |
| `import-file.spec.ts`, 2.000 linhas em pouco tempo | desempenho da leitura local (SC-001) | SC-005 (T058) |
| `import-mapping.spec.ts` | escolha do cabeçalho, das colunas e do formato | front, `components/reading-form/reading-form.spec.ts` |
| `transaction-batch.service.spec.ts`, `checkDuplicates`; `import-preview.spec.ts`, `checkItems` | o pedido de `batch/duplicates` | o front não o faz mais; a conta na leitura está em `services/imports.service.spec.ts`; back, `PreviewImportUseCaseTests.Execute_WithAnAccount_PointsOutTheRegisteredTransactionOfTheValidLines` |
| `import-preview.spec.ts`, `applyDuplicates` | FR-017 por posição | front, `import-preview.spec.ts`, `describe('read with the account')`, pelo número da linha; o índice fora virou "should match nothing and say so when the lines are not the same" |
| `import-page.spec.ts`, "should not check before an account is chosen" e os pedidos de `batch/duplicates` | verificação separada | front, `import-page.spec.ts`, a leitura pela conta ("only keep the account, with no read" e os testes da conta) |
| `import-page.spec.ts`, cabeçalho, colunas e formato pelo `import-mapping` | releitura ao mudar o mapeamento | front, `import-page.spec.ts`, `describe('changing the definition')` |

- **T058 (SC-005)**: no painel de navegador (Chromium), com o ambiente completo no ar, uma conta com 10.000 transações (5 lotes de 2.000 pelo `POST api/transactions/batch`), um layout com ela como conta padrão e um arquivo de 2.000 linhas (86 KB, 200 delas coincidindo com transações registradas), injetado no campo de arquivo depois de escolher o layout:
  - a leitura na API, sozinha, leva de 23 a 45 ms (160 ms na primeira);
  - a prévia aparece em 110 a 286 ms (10 medições) com o `ng serve` de desenvolvimento e em 85 a 178 ms com o build de produção;
  - marcar uma linha leva de 4 a 13 ms, e trocar a categoria dela, de 10 a 14 ms (10 medições cada, desenvolvimento);
  - trocar o filtro entre conjuntos de linhas diferentes ("Todas" e "Com aviso") leva de 64 a 142 ms com o `ng serve` de desenvolvimento (mediana 71 ms, 4 de 30 acima de 100 ms) e de 51 a 73 ms com o build de produção (30 medições); entre "Todas" e "Selecionadas", de 27 a 81 ms. A medição da entrega anterior (T029) não mediu o filtro.
  - Em 2026-12-13, o usuário aceitou o SC-005 pelo build de produção, em que todas as medições ficam dentro da meta. O filtro acima de 100 ms só no `ng serve` de desenvolvimento não pede otimização neste ciclo.
- **Teste de uso**: o `end-user` usou um extrato em Windows-1252, sem cabeçalho, com linhas de saldo, uma linha incompleta e aspas, com duas contas e uma categoria próprias; o arquivo foi carregado na página pelo agente principal. Ele definiu a leitura com "Nova definição", salvou o layout, trocou a conta (as possíveis duplicadas da outra conta apareceram e saíram), alterou e descartou a definição, importou 10 transações, editou, excluiu e restaurou o layout e, com o extrato do mês seguinte, importou só as 2 linhas novas em 4 ações (SC-008), com as já importadas desmarcadas como possíveis duplicadas. O agente principal conferiu a recusa acima de 5 MB sem leitura na API. Um defeito voltou ao lote 7: os campos empilhados do `layout-dialog` e do `reading-form` não tinham espaço entre as linhas, e o erro de um campo cobria o rótulo do seguinte (testes "should space the stacked fields so an error does not cover the next label" e "should space the rows of fields so an error does not cover the next label"). As demais observações seguem a spec: a leitura nova descarta os ajustes (FR-031), a regra do FR-017 remarca a linha que a pessoa tinha desmarcado depois de a conta trocar e voltar, os nomes repetidos são permitidos, a exclusão não pede confirmação (FR-043), a coluna escolhida para outro papel sai dele (FR-028), "Salvar como layout" fica desabilitado sem arquivo (FR-035) e a definição fecha depois de salvar (interpretação do lote 9). Os cenários 15 (cabeçalho e linhas a ignorar), 18 (dica do padrão vazio) e a recusa da API do cenário 22 ficaram só nos testes da página.
- **Revisão final**: o `reviewer` aprovou, sem achados CRITICAL ou HIGH, depois de comparar os `it(...)` de `import-preview.spec.ts`, `import-preview-table.spec.ts`, `import-page.spec.ts` e `leave-import.guard.spec.ts` com os de `e0e7b55` e de conferir por amostragem os testes do back da tabela da T052. Ficaram dois LOW: o `@for (preview of [current]; track preview)` (`pages/import-page/import-page.html:136`) recria a tabela a cada prévia nova, como pretendido (de volta à primeira página), e o Angular avisa NG0956 no console de desenvolvimento; e o último anúncio da importação ("Importando as transações…") continua na região do `LiveAnnouncer` depois de sair da página, como na entrega anterior. Suíte final: 67 arquivos e 1119 testes, lint limpo e build sem erro nem aviso de budget.

## Alteração de 2026-12-14: Importação no menu lateral

**Spec**: [spec.md](./spec.md), "Alteração de 2026-12-14" (FR-047 a FR-050, SC-010). Feature pequena: só o front, sem mudar contrato, dados nem segurança.

### Conferência com as regras

- Organização (F1): nenhuma pasta nova. Mudam a rota em `app.routes.ts`, os itens do menu em `core/components/sidenav/sidenav.ts:14` e os links de `transaction-import/` e de `transactions-page.html:18`; nenhuma feature passa a importar outra.
- Rotas (F2): `/transactions/import` passa a `/import`, e o caminho antigo redireciona para o novo, com o resto do caminho (`/layouts`) e os parâmetros (FR-049).
- Contrato (IV e F2) e banco (F3): nada muda.
- Material (F4): o item usa o `mat-nav-list` do menu, como os outros, com o ícone `upload_file`, o mesmo do botão "Importar" da página de transações.
- Performance: a importação continua carregada sob demanda (`loadChildren`), e o redirecionamento não carrega nenhum chunk.
- Segurança: nada muda.

### Mudanças

- `app.routes.ts`: a rota da importação passa a `import`; no lugar dela, antes de `transactions`, `transactions/import` vira um redirecionamento relativo (`redirectTo: 'import'`, por prefixo).
- `sidenav.ts`: o item "Importação" (`/import`, `upload_file`) depois de "Transações". O `routerLinkActive` de hoje marca o item em `/import` e em `/import/layouts`, e "Transações" deixa de acender ali porque o caminho não começa mais por `/transactions`.
- Links para os endereços novos: `import-page.html:2` (`/import/layouts`), `layouts-page.html:5`, `layouts-table.html:75` e `transactions-page.html:18` (`/import`).
- Sai o "Cancelar": o botão em `import-page.html:3` e o `cancel()` em `import-page.ts:301` (FR-050).
- Não mudam: a ida para `/transactions?accountId=` depois de importar e o `leaveImportGuard`.

### Decisões

- **Redirecionamento relativo, e não absoluto**: no Angular, um `redirectTo` absoluto (`'/import'`) descarta os parâmetros do endereço que ele não repete (`createQueryParams` do `ApplyRedirects`, em `@angular/router`), e o relativo os mantém, como a página e o tamanho da lista de layouts (FR-049). Um só redirecionamento por prefixo cobre `/transactions/import` e `/transactions/import/layouts`, porque o resto do caminho é mantido. O teste confere os parâmetros, para pegar uma troca futura pelo absoluto.
- **A pasta continua `transaction-import/`**: o nome descreve o assunto, e renomeá-la mexeria em dezenas de arquivos sem mudar comportamento.
- **Testes que mudam de expectativa**: o teste do menu em `sidenav.spec.ts` ("Transações" marcado na importação e nos layouts), o da rota em `transaction-import.routes.spec.ts` e os `href` de `/transactions/import` em `transactions-page.spec.ts`, `import-page.spec.ts`, `layouts-page.spec.ts` e `layouts-table.spec.ts` passam à marcação e aos endereços novos, porque a spec trocou o FR-040 pelos FR-047 e FR-048. Nenhum perde asserção: o do menu continua conferindo as três páginas e "Categorias", e o da rota, a carga sob demanda e a posição antes de `transactions`, agora do redirecionamento.
- **Testes do "Cancelar"**: o FR-050 tirou o comportamento, por decisão do usuário. Em `import-page.spec.ts`, "should go to the transactions on \"Cancelar\"" vira o teste do cabeçalho sem "Cancelar" (FR-050), e a linha `button('Cancelar')!.disabled` sai de "should lock the page, and show a spinner on the button, while the import is sent", que continua conferindo as outras travas do FR-019.
- **Histórico**: o roteador só grava o endereço final de um redirecionamento, e, ao abrir o app por um endereço salvo, substitui a entrada do navegador (a navegação inicial usa `replaceUrl`). O teste confere o "Voltar" numa navegação dentro do app, com `provideLocationMocks`; a abertura por um endereço salvo fica para o teste de uso.

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `sidenav.spec.ts` | os itens na ordem, com "Importação" e o ícone `upload_file` depois de "Transações"; "Importação" marcado em `/import` e em `/import/layouts`, e "Transações" só em `/transactions` (FR-047, SC-010) |
| `transaction-import.routes.spec.ts` | `/import` carregada sob demanda (FR-048); com as rotas do app, `/transactions/import` abre `/import`, e `/transactions/import/layouts?page=2&pageSize=25` abre `/import/layouts?page=2&pageSize=25`, sem o endereço antigo no histórico (FR-049) |
| `transactions-page.spec.ts`, `import-page.spec.ts`, `layouts-page.spec.ts`, `layouts-table.spec.ts` | os links com os endereços novos (FR-048) |
| `import-page.spec.ts` | o cabeçalho só com "Layouts" e, com a prévia, "Importar N transações" (FR-050) |

### Tarefas

- [X] T060 Teste: `sidenav.spec.ts` (FR-047, SC-010) e `transaction-import.routes.spec.ts` (FR-048, FR-049)
- [X] T061 Implementar: o item do menu em `sidenav.ts` e as rotas em `app.routes.ts`
- [X] T062 Teste: os links novos em `transactions-page.spec.ts`, `import-page.spec.ts`, `layouts-page.spec.ts` e `layouts-table.spec.ts` (FR-048) e o cabeçalho sem "Cancelar" em `import-page.spec.ts` (FR-050)
- [X] T063 Implementar: os `routerLink` dos quatro templates e a saída do "Cancelar"
- [X] T064 Suíte, lint e build verdes, sem erro de budget
- [X] T065 Atualizar `docs/design.md`, "Layout": o item "Importação" (`upload_file`) no menu e a marcação por seção (o item fica marcado também nas subpáginas, como os layouts) (obrigatória)

### Execução

- **Histórico (FR-049)**: o teste confere o histórico pelo `urlChanges` do `SpyLocation` (`provideLocationMocks`), que lista cada endereço gravado: só o endereço novo aparece. Ele não usa o "Voltar", que precisaria da escuta de `popstate` que só a navegação inicial do app liga.
- **`app.spec.ts`, fora do previsto**: ele também lista os itens do menu e passou a ter "Importação" ("should link every page from the side menu").
- **`aria-current` no menu**: o teste novo "should mark only the import link on the import page and on the layouts page" (`app.spec.ts`) mostrou que, de `/import` para `/import/layouts`, o item continuava marcado na tela mas perdia o `aria-current="page"`. O `routerLinkActive` remove o atributo a cada navegação quando não tem o `ariaCurrentWhenActive`, e o `MatListItem` só o põe de volta quando o item muda de estado. O mesmo acontecia em qualquer página quando só os parâmetros do endereço mudam, como na paginação ("should keep the link marked as the current page when only the parameters of the address change"). A correção é o `ariaCurrentWhenActive="page"` em `sidenav.html`, e com ela o item da seção aberta é anunciado como a página atual também nas subpáginas, como o FR-047 pede.
- **Suíte final**: 67 arquivos e 1126 testes, lint limpo e build sem erro nem aviso de budget (bundle inicial de 659 kB).
- **Teste de uso**: com o ambiente completo no ar e sem criar dados, o `end-user` confirmou os cenários 24 a 27:
  - o item entre "Transações" e "Categorias", marcado na importação e nos layouts, com "Transações" desmarcado;
  - o cabeçalho sem "Cancelar" e o atalho da página de transações;
  - o endereço antigo aberto pela barra virando `/import`, com o "Voltar" levando de volta a `/reports`;
  - "Importação" escolhido estando na importação sem mudar nada.

  Com um arquivo carregado na página pelo agente principal, ele recusou o descarte ao escolher "Transações" (a importação continuou com o arquivo e "Importação" marcado) e aceitou ao escolher "Contas". O `?page=2` de `/transactions/import/layouts?page=2` sumiu porque havia só 3 layouts, e a lista volta à primeira página como em `/import/layouts?page=2` aberto direto; o agente principal conferiu que `/transactions/import/layouts?pageSize=25` chega a `/import/layouts?pageSize=25`. As demais observações não são desta mudança: o diálogo de descarte só com a pergunta segue o `design.md`, o realce em "Transações" depois de recusar é o foco voltando ao item clicado, e as páginas aparecem vazias por um instante enquanto carregam.
- **Revisão final**: o `reviewer` aprovou, sem achados, depois de conferir a suíte, o build, os testes alterados (nenhum perdeu asserção do que continua valendo), as referências ao endereço antigo e o `docs/design.md`.

## Alteração de 2026-12-15: importação em passos

**Spec**: [spec.md](./spec.md), "Alteração de 2026-12-15" (cenários 28 a 34, FR-051 a FR-060, SC-011 e SC-012). Feature pequena: uma tela do front, sem mudar contrato, dados nem segurança.

### Conferência com as regras

- Organização (F1): tudo fica em `transaction-import/`, menos os estilos do `MatStepper` em `src/material.scss`, onde já estão os dos outros componentes do Material. A única pasta nova é `transaction-import/injectables/`, como a de `shared/paging/injectables/`.
- Contrato (IV e F2), rotas (F2) e banco (F3): nada muda.
- Material (F4): `MatStepper` horizontal e linear, com `matStepperNext` e `matStepperPrevious`. A ordem dos passos, o foco no passo aberto, o `inert` dos fechados e o erro nos campos ao tentar sair do passo são do próprio componente. Código próprio: o que diz se cada passo está concluído, os textos em português e os estilos que deixam rolar só o conteúdo.
- Segurança (II): o nome do arquivo e o da conta, na Conferência, aparecem por interpolação. O arquivo continua só na memória da página.
- Performance (III): o `MatStepper` entra no chunk da importação, carregado sob demanda. O conteúdo dos três passos fica no DOM, e a prévia continua com até 100 linhas por vez. Nenhuma leitura muda (SC-012).
- Dependência nova: nenhuma; o `MatStepper` é do Angular Material.

### Mudanças

- **`pages/import-page/import-page.html`**: no lugar dos cards empilhados, um `mat-card` com o `mat-stepper` (`linear`, `[(selectedIndex)]` num signal da página) e três `mat-step`, com o conteúdo do FR-051:
  - **Arquivo**: o arquivo e os três campos, que passam de `[value]` a `[ngModel]` com `required` e ganham o `mat-error`; "Avançar" sempre habilitado;
  - **Leitura**: o `app-file-start`, o painel da definição e as ações do layout; embaixo, "Voltar", o estado da leitura e "Avançar";
  - **Conferência**: "extrato.txt · Conta Nubank", os avisos da verificação e a `app-import-preview-table`; embaixo, "Voltar" e "Importar N transações", que sai do cabeçalho.
- **`pages/import-page/import-page.ts`**:
  - o passo aberto, num signal que sobrevive à troca dos passos pelo erro das listas, e o "Leitura já aberta", que volta a falso em `chooseFile` e `chooseLayout` (FR-053);
  - `completed` do Arquivo (arquivo, layout, conta e categoria) e da Leitura (já aberta, prévia na tela, sem pausa, leitura nem falha, fora as da conta) (FR-052), e `editable` falso enquanto importa (FR-056);
  - o estado da leitura num só `computed` (FR-055), usado na tela e no anúncio, no lugar do `readStatus` (`import-page.ts:267`), e só com a Leitura aberta (FR-060);
  - o que difere do layout, separado em definição, conta e categoria, de onde saem o `unsaved` de hoje e o texto do FR-057;
  - `discardChanges` volta ao Arquivo se a conta ou a categoria ficar vazia (FR-054).
- **`pages/import-page/import-preview.ts`**: um signal que diz se a pessoa marcou, desmarcou ou trocou a categoria de alguma linha (FR-058). Uma prévia nova começa sem ajustes.
- **`components/import-preview-table`**: as linhas num contêiner próprio que rola, como o `.rows` das listas (`transactions-page.scss:22`); o filtro, o total e o paginador ficam fora dele.
- **`injectables/pt-br-stepper-intl.ts`** (novo): os textos do `MatStepperIntl` ("Concluído", "Editável" e "Opcional"), dado nos `providers` da página, como o `PtBrPaginatorIntl` em `list-paginator.ts:20`.
- **`src/material.scss`**: o fundo transparente do stepper e a altura dos contêineres internos dele, para rolar só o conteúdo do passo (FR-059).
- **`docs/design.md`**: o passo a passo como padrão e, em "Configuração salva editada na tela", o texto que diz o que difere e as ações junto da configuração, e não mais do campo que a escolhe.

### Decisões

- **Stepper linear com `completed` calculado, e não `stepControl`**: a conclusão da Leitura depende da leitura na API, e não de um formulário. Com `completed` ligado a um `computed`, o `next()` e o clique no alto seguem a mesma regra (`_anyControlsInvalidOrPending`, em `@angular/cdk/stepper`).
- **"Avançar" habilitado no Arquivo e desabilitado na Leitura**: no Arquivo falta preencher campos, e o padrão do projeto é mostrar o erro no campo (`docs/design.md`, "Diálogos"). Ao tentar sair de um passo, o `MatStep` já faz os campos inválidos dele mostrarem o erro. Na Leitura, o que falta é uma resposta ou uma correção, e o estado ao lado do botão diz qual.
- **`[ngModel]` com `required` nos três campos**: o `MatSelect` só mostra erro com um controle de formulário. O `ngModel` só de ida mantém o valor nos signals da página, que o layout, o descarte e a lista recarregada também mudam. Descartei um `FormGroup`, que duplicaria esse estado. É o primeiro uso do `FormsModule` no projeto, que já vem no `@angular/forms`.
- **As ações do passo ficam dentro do `mat-step`**: o `MatStepper` só leva o foco ao nome do passo aberto se o foco estava dentro dele.
- **Estilos internos do stepper em `material.scss`**: os contêineres que precisam de altura são do Material e não recebem os estilos da página. O projeto não usa `::ng-deep`, e esse arquivo já tem regras para classes do Material (`.mat-toolbar h1`).
- **O ícone de um passo concluído é o lápis**, o padrão do Material para um passo que pode ser aberto de novo.
- **Testes que mudam de expectativa**, todos em `import-page.spec.ts`, porque a spec mudou o comportamento; nenhum sai:
  - "should say there is no definition to read with while the Layout field is empty, with the start of the file": o aviso dá lugar a "Informe o layout." (FR-052);
  - os dois que esperam "Corrija a definição de leitura para ver a prévia." passam ao texto do FR-055;
  - "should announce the read of the file, its end and its failure to screen readers": os textos do FR-055, com a Leitura aberta (FR-060);
  - "should import a statement with four actions: …": seis ações (SC-011);
  - "should have no \"Cancelar\": only \"Layouts\" in the header, and \"Importar N transações\" with a preview": o cabeçalho só com "Layouts" (FR-056).

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `import-preview.spec.ts` | os ajustes: marcar, desmarcar, a marcação geral e a categoria de uma linha contam; a categoria padrão, a conta e a leitura pela conta, não (FR-058) |
| `import-preview-table.spec.ts` | o filtro, o total e o paginador fora do contêiner das linhas (FR-059) |
| `pt-br-stepper-intl.spec.ts` | os três textos (FR-060) |
| `import-page.spec.ts`, `describe('steps')` | os três passos na ordem, o primeiro aberto e o conteúdo de cada um (FR-051); cada campo que falta, por "Avançar" e pelo alto (FR-052); "Avançar" da Leitura durante a pausa, a leitura, a definição inválida, a recusa e a falha, e com nenhuma linha válida (FR-052); a Conferência fechada pelo alto até a Leitura ser aberta, de novo depois de escolher um arquivo ou um layout, e não depois de salvar (FR-053); ida e volta sem requisição e sem perder ajustes, filtro e página (FR-054, SC-012); o descarte que volta ao Arquivo e o mesmo passo depois do erro das listas (FR-054 e casos-limite) |
| `import-page.spec.ts` | os textos do estado da leitura, com singular, plural e milhar (FR-055); as travas dos passos durante a importação (FR-056); o que difere do layout (FR-057); o aviso dos ajustes (FR-058); o foco, o `inert` e os anúncios (FR-060); "extrato.txt · Conta Nubank" (FR-051); as seis ações (SC-011) |

A parte visual do FR-059 (o que rola e o que fica à vista, inclusive numa janela baixa) não tem como ser conferida no jsdom: fica para o painel de navegador (T075) e o teste de uso.

### Riscos

- **Estilos sobre classes internas do Material**: uma versão nova pode renomeá-las, e a página voltaria a rolar inteira, sem perder função. O comentário em `material.scss` diz o que depende delas.
- **`ngModel` grava o valor no campo de forma assíncrona**: testes que leem o campo logo depois da escolha podem precisar esperar o `whenStable()`. Nenhuma asserção muda por isso.

### Tarefas

- [X] T066 [P] Teste: os ajustes em `import-preview.spec.ts` (FR-058), o contêiner das linhas em `import-preview-table.spec.ts` (FR-059) e `pt-br-stepper-intl.spec.ts` (FR-060)
- [X] T067 Implementar: `import-preview.ts`, `import-preview-table` e `injectables/pt-br-stepper-intl.ts`
- [X] T068 Teste: `import-page.spec.ts`, os passos: conteúdo, conclusão, campos que faltam, navegação e ida e volta (FR-051 a FR-054, SC-012), e os testes que mudam de expectativa
- [X] T069 Implementar: o stepper na página, os campos com `mat-error` e o `completed` de cada passo
- [X] T070 Teste: `import-page.spec.ts`, o estado da leitura e os anúncios (FR-055, FR-060), as travas da importação (FR-056), o que difere do layout (FR-057), o aviso dos ajustes (FR-058) e as seis ações (SC-011)
- [X] T071 Implementar: o estado da leitura, os anúncios, o texto do que difere, o aviso e as travas
- [X] T072 Implementar: os estilos em `material.scss` e `import-page.scss` (FR-059)
- [X] T073 Suíte, lint e build verdes, sem erro de budget
- [X] T074 Atualizar `docs/design.md` com o passo a passo e a configuração salva editada na tela (obrigatória)
- [X] T075 Conferir no painel de navegador o FR-059, nos temas claro e escuro e numa janela baixa, e o foco e o teclado do FR-060

### Execução

- **Conferência marcada como concluída** (fora do previsto): por padrão, o `MatStep` dá por concluído um passo que já foi aberto, e a Conferência continuava com o lápis depois de outro arquivo a bloquear. O `completed` dela passou a exigir os dois passos anteriores concluídos ("should show \"Conferência\" as unavailable again when another file asks to go through \"Leitura\"").
- **Testes que passaram já na T069**: as travas durante a importação e os textos em português vêm da configuração do stepper. Cada um foi visto falhando com a peça correspondente removida (`[editable]` e `[disabled]` do "Voltar"; o `provider` do `PtBrStepperIntl`).
- **`ngModel` assíncrono**: quatro testes que leem o campo logo depois de a página mudar o valor ganharam uma espera (`fieldsWritten`), sem mudar asserção.
- **SC-005**, no painel de navegador, com o `ng serve` de desenvolvimento, 2.000 linhas e o layout cuja conta tem 10.000 transações: a leitura termina em 116 a 314 ms (6 medições), e marcar uma linha leva de 13 a 34 ms. Trocar de passo não fez nenhuma requisição (SC-012) e levou 31 e 57 ms até o quadro seguinte.
- **Suíte com o ambiente no ar**: "should keep the filter and go back to the first page when the file is read again" passou dos 5 s uma vez, com o `ng serve` rodando junto. Ele leva cerca de 3,5 s com ou sem esta mudança (medido nas duas versões), e a suíte passou inteira duas vezes com o `web` parado.
- **`material.scss`**: o Prettier também acertou o recuo de duas linhas que já estavam fora do padrão.
- **T075**, no painel de navegador: temas claro e escuro em 1440×900, e 1366×768 e 1280×560 no escuro (nesta última a página toda rola, com cinco linhas inteiras no bloco da tabela). Só com o teclado, do layout à Conferência e de volta ao Arquivo, o foco foi sempre ao nome do passo aberto.
- **Teste de uso** (`end-user`, 2026-12-15): os cenários de uso funcionaram, com uma importação de 5 transações na conta de teste. Nenhum bug. "Avançar" bloqueado sem motivo ao mudar a definição é a pausa de 500 ms, em que o FR-055 mantém o texto anterior; depois dela, a tela mostra o estado novo. O resto são impressões sobre o que a spec decidiu (a rolagem só do conteúdo, o aviso que não cita a conta porque trocá-la mantém os ajustes) ou sobre o padrão do Material (o lápis do passo concluído, o fundo do nome do passo em foco).
- **Revisão final** (`reviewer`, 2026-12-15): aprovada, com duas observações LOW e sem ação agora. As regras de `material.scss` valem para qualquer stepper horizontal futuro, e os selects com `[ngModel]` só de ida mostrariam um valor errado se a página um dia recusasse uma escolha.
- **Suíte final**: 68 arquivos e 1182 testes, lint limpo e build sem erro nem aviso de budget (bundle inicial de 662,83 kB; a página de importação, sob demanda, 93,86 kB).

## Alteração de 2026-12-25

O plano e as tarefas estão no [plan de transações](../002-transacoes/plan.md), "Alteração de 2026-12-25", porque as três features mudam juntas.

## Alteração de 2026-12-26: conta do layout anterior e linhas que ficam de fora

**Spec**: [spec.md](./spec.md), cenários 9 e 18, FR-030, FR-069, FR-070 e SC-015, editados no lugar. Itens R35 e R37 do `ROADMAP.md`. Feature pequena: uma tela do front, sem mudar contrato, dados nem segurança. Spec e plan aprovados pelo usuário em 2026-12-26.

### Conferência com as regras

- Organização (F1): só a página da importação muda. Nenhuma peça nova.
- Contrato (IV e F2) e banco (F3): nada muda. A quantidade de linhas inválidas já está na prévia (`import-preview.ts:107`).
- Segurança (II): nada novo sai do navegador nem vai para logs.
- Performance (III): trocar de layout continua fazendo uma leitura (SC-006).
- Dependência nova: nenhuma.

### Mudanças

- **`pages/import-page/import-page.html`**: a dica do layout também no `mat-error` da conta e no da categoria, antes de "Informe a conta.".
- **`pages/import-page/import-page.ts`**:
  - `chooseLayout`: antes de trocar o layout, a conta e a categoria iguais às padrão do layout de que se sai ficam vazias; depois, os padrões do layout novo entram como hoje;
  - `confirmImport`: a frase do FR-070 no fim da mensagem, depois dos totais.
- **`docs/design.md`**: em "Configuração salva editada na tela", o que veio de uma configuração sai com ela; em "Confirmação", a mensagem diz o que a ação deixa de fora.

### Decisões

- **Comparar com o layout de que se sai, em vez de guardar quem preencheu o campo**: é a mesma comparação de "Alterações não salvas" (FR-036), sem estado novo. O que ela chamaria de diferença é da pessoa e fica; o resto é do layout e sai. Guardar a origem exigiria atualizá-la também ao salvar, ao descartar e ao recarregar os layouts. O custo é uma conta escolhida à mão, e igual à do layout, também sair: a pessoa a escolhe de novo, e o erro nunca é a conta errada.
- **"Nova definição" segue a mesma regra**: ela costuma ser o começo do layout de outro banco. Manter a conta ali deixaria aberto o mesmo caminho.
- **"Alterações não salvas" não muda**: com a regra nova, a conta só difere de um layout sem conta padrão quando a pessoa a escolheu, e o aviso leva a "Salvar alterações". A sugestão contrária, no R35, sai.
- **A dica repetida no erro do campo** (achado do `scenario-finder`): quem já passou pela Leitura e volta para trocar de layout vê o erro do campo, e não a dica. Só com "Informe a conta.", a conta sumiria sem explicação justo na troca mais comum.
- **A frase das inválidas fica na mensagem, e não no aviso do diálogo**: ela completa os totais do que será importado, e o aviso já tem um uso, a definição não salva (FR-039). O `confirm-dialog` não muda.
- **Testes que mudam de expectativa**, todos em `import-page.spec.ts`, porque a spec mudou o comportamento; nenhum sai. Vistos numa cópia com a regra nova:
  - "should go back to the initial definition on "Nova definição", keeping the account and the category, and read": a conta e a categoria do layout saem;
  - "should ask to go through "Leitura" again after choosing …", com outro layout e com "Nova definição": o Arquivo passa a pedir a conta e a categoria antes de "Avançar";
  - "should drop the preview and the adjustments of the rows, and read, when another layout is chosen": espera a conta do layout anterior e continuaria verde, porque lê o campo antes de o `ngModel` o atualizar. Passa a esperar o campo vazio.

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `import-page.spec.ts`, `describe('choosing a layout')` | trocar para um layout sem padrões esvazia a conta e a categoria, mostra as dicas e lê uma vez, sem conta (FR-030, FR-069); a conta escolhida no lugar da padrão continua, com "Alterações não salvas: conta", enquanto a categoria do layout sai; a conta escolhida à mão antes de um layout com a mesma padrão, e a do layout que acabou de ser salvo, saem; um layout com padrões continua trazendo os seus; "Nova definição" segue a regra, sem dica; com o passo já tentado, o campo diz que o layout não tem conta padrão e "Informe a conta." |
| `import-page.spec.ts`, `describe('importing')` | a frase das inválidas no singular, no plural e com milhar, e nenhuma frase sem inválidas, inclusive com linhas de saldo e duplicadas desmarcadas; com a definição não salva, a frase na mensagem e o aviso do FR-039 à parte (FR-070) |

### Riscos

- **Mais um campo a preencher**: quem usava o layout de um banco para importar outro, com a mesma conta, passa a escolhê-la de novo. É o preço de não importar na conta errada.
- **Uma conta escolhida à mão continua na próxima troca**: escolhida para o "Itaú", sem padrão, ela fica ao trocar para outro layout sem padrão. É a regra pedida; "Alterações não salvas: conta" e o nome da conta, na Conferência e na confirmação, são as pistas. O mesmo vale para a conta que veio do layout quando a pessoa o salva com outra conta padrão ou com "Nenhuma": a partir daí, ela difere do layout (FR-069).
- **Trocar de layout logo depois de salvar um**, antes de a lista chegar de novo: a comparação ainda não conhece o que foi salvo, e a conta pode ficar. São milissegundos numa API local; guardar o layout salvo à parte não compensa.

### Tarefas

- [X] T076 Teste: `import-page.spec.ts`, a troca de layout (FR-030, FR-069, SC-015), com os testes que mudam de expectativa
- [X] T077 Implementar: a conta e a categoria que saem com o layout, em `chooseLayout`, e a dica no erro dos dois campos
- [X] T078 Teste: `import-page.spec.ts`, as linhas inválidas na confirmação (FR-070)
- [X] T079 Implementar: a frase em `confirmImport`
- [X] T080 Suíte, lint e build verdes, sem erro de budget
- [X] T081 Atualizar `docs/design.md`, "Configuração salva editada na tela" e "Confirmação" (obrigatória), e tirar o R35 e o R37 do `ROADMAP.md`, com a entrada no `CHANGELOG.md`
- [X] T082 Teste de uso com o `end-user`, num banco descartável, e revisão final com o `reviewer`

### Execução

- **Red**: 12 casos novos ou alterados falhavam antes. O teste do "Leitura" pedida de novo (três casos) não mudou de expectativa: a conta e a categoria passaram a ser escolhidas à mão antes da troca, e por isso ficam.
- **`import-page.scss`** (fora do previsto): sem `align-items: start`, o campo ao lado do que tem a dica esticava. Já era assim, e a mudança tornou a dica mais comum. O `reading-form` já faz o mesmo.
- **Teste de uso** (`end-user`, 2026-12-26, banco descartável, já removido): os sete passos funcionaram, da troca de layouts à importação de 4 transações, com 2 linhas inválidas de fora. O esticado do campo saiu dali. Foram para o `ROADMAP.md`, parte 6: a caixa do cabeçalho, que age também nas linhas que o filtro esconde, e a conta escolhida à mão, que continua sem um texto que diga isso. O resto já estava anotado ou é o que a spec decidiu.
- **Suíte**: 77 arquivos e 1.699 testes, lint limpo, Prettier limpo nos arquivos alterados, build sem aviso de budget (inicial 663,93 kB).
- **Revisão final** (`reviewer`, 2026-12-26): aprovada, com três achados LOW nos documentos, já corrigidos: a conta que fica depois de salvar o layout com "Nenhuma" (em "Riscos"), a ordem das frases do cenário 18 e o alcance do Prettier nesta seção.

## Alteração de 2026-12-26: layouts sem a coluna da descrição

**Spec**: [spec.md](./spec.md), cenários 36 a 38, FR-062 a FR-064 e SC-014 (retirados), FR-036, FR-037, FR-042 e SC-006, editados no lugar. Item R33 do `ROADMAP.md`. O back retira o mesmo apoio antes ([plan](../../../../back/docs/features/006-importacao-de-transacoes/plan.md), "layouts sem campo de descrição"). Spec e plan aprovados pelo usuário em 2026-12-26.

O que o plan da [002](../002-transacoes/plan.md) diz dos layouts antigos é o histórico e deixa de valer.

### Conferência com as regras

- Organização (F1): sai uma pasta de componente. Nenhuma peça nova.
- Contrato (IV e F2): nada muda no que o front envia ou lê. O contrato da importação 2.2.2 passa a prometer a coluna em todo layout devolvido.
- TDD (I): é uma retirada, e nenhum comportamento novo pede um teste que falhe. Os testes que saem conferem só os requisitos retirados (tabela abaixo).
- Segurança (II) e performance (III): nada muda.

### Mudanças

- **`components/delete-layout-dialog/`**: sai inteiro.
- **`pages/layouts-page/layouts-page.ts`**: `delete` volta a ser um caminho só, com "Desfazer"; o arquivo fica igual ao de antes de `2c62aa2`.
- **`pages/import-page/import-page.ts`**: `chooseLayout` não abre mais a definição, e `discardChanges` não tem mais o caminho da definição que volta inválida.
- **`reading/reading-draft.ts`** e **`testing/import-fixtures.ts`**: saem `hasDescription` e `buildReadingWithoutDescription`, que ficam sem uso.
- Os comentários que citam o apoio (`import-page.ts:141` e `:599`, `reading-draft.ts:160`) passam a dizer só o que fica.
- **`docs/design.md`**, "Confirmação": o exemplo do item que não pode ser recriado passa a ser uma conta com transações.

### Decisões

- **O `sameReading` continua comparando definições com um campo vazio.** Ele entrou com o apoio que sai, mas segue o FR-036, que compara pelos valores também com a definição inválida. Só mudam o comentário e o nome dos testes. Voltar à versão anterior quebraria um teste que não é destes layouts ("should be true after undoing a change by hand").
- **O foco no primeiro campo com erro, em "Editar layout", fica** e passa ao FR-042: ele serve a qualquer campo inválido. Os dois testes passam a esvaziar a coluna da descrição pela tela, com a coluna dela dada ao valor, e a citar o FR-042 no nome.
- **O `readingToDraft` continua aceitando uma leitura sem um dos campos:** é o que o tipo da API permite (`fields` é uma lista), e tirar isso não economiza código.

### Testes previstos

Saem 30 casos, entram 2 e ficam 1.671. Os 2 novos passam também no código de hoje: conferem com um layout completo o que só os testes que saem conferiam (achado do `scenario-finder`). São "Descartar alterações" durante a pausa ou uma leitura, que não lê e cancela a que está em andamento (FR-036), e a definição que continua aberta depois de "Salvar alterações" (FR-037). Numa cópia sem o apoio, os arquivos que ficam passam:

| Arquivo | O que sai | O que continua coberto |
| --- | --- | --- |
| `delete-layout-dialog.spec.ts` | 11, o arquivo inteiro | |
| `layouts-page.spec.ts` | 5, a exclusão com confirmação | excluir na hora, "Desfazer", a recusa e o segundo clique, para qualquer layout |
| `import-page.spec.ts` | 11, "a layout without the column of the description" | a definição inválida, o que difere, descartar com a definição inválida, salvar as alterações e o aviso da confirmação, com um layout completo |
| `layout-dialog.spec.ts` | 1; dois mudam só o começo | não salvar com a definição inválida e salvar depois de corrigi-la |
| `reading-draft.spec.ts` | 2 | a coluna obrigatória (FR-061) e as 3 a 100 colunas (FR-067) |

### Riscos

- **Um layout sem a coluna, gravado por fora da API:** visto na cópia, ele abre com a definição fechada, "Corrija a definição de leitura para continuar." e "Avançar" desabilitado, e pode ser completado. Dois casos ficam sem tratamento: "Desfazer" depois de excluí-lo mostra a recusa da API, e "Descartar alterações" depois de completá-lo deixa na tela a prévia que já tinha sido lida.

### Tarefas

- [X] T083 Teste: `import-page.spec.ts`, os 2 casos novos, passando antes da retirada
- [X] T084 Retirar o diálogo, os caminhos próprios nas duas páginas, o `hasDescription`, a fixture e os comentários, com os testes da tabela
- [X] T085 Suíte, lint e build verdes, sem erro de budget
- [X] T086 Atualizar `docs/design.md`, "Confirmação" (obrigatória), tirar o R33 do `ROADMAP.md`, anotar na parte 6 o erro que não se vê com a definição fechada e o layout que se perde quando "Desfazer" falha, e registrar a retirada no `CHANGELOG.md`
- [X] T087 Teste de uso com o `end-user`, num banco descartável (escolher, editar, excluir e desfazer um layout), e revisão final com o `reviewer`

### Execução

- **Os 2 casos novos** passavam antes da retirada e falham numa cópia em que quebrei os dois comportamentos: não cancelar a leitura em andamento e fechar a definição ao salvar.
- **Suíte**: 76 arquivos e 1.671 testes, lint limpo, Prettier limpo nos arquivos da importação, build sem aviso de budget (inicial 663,93 kB).
- **Teste de uso** (`end-user`, 2026-12-26, banco descartável, já removido): trocar de layout, descartar (depois da leitura e na hora), salvar as alterações, importar 4 transações, editar, excluir e desfazer funcionaram. Nada do que ele estranhou vem desta mudança. Quatro pontos novos foram para o `ROADMAP.md`, parte 6; o resto já estava anotado ou é o que a spec decidiu: criar um layout só na importação ("Fora de escopo"), nomes repetidos (casos-limite) e descartar que volta ao Arquivo (FR-054).
- **Revisão final** (`reviewer`, 2026-12-26, dos dois projetos): aprovada, sem achado no front.

## Alteração de 2026-12-26: a página dividida em duas classes

Refatoração, sem mudar a spec nem a tela. `import-page.ts` tinha 693 linhas, e as regras de quando ler o arquivo estavam misturadas com os passos e os diálogos.

- **`pages/import-page/layout-in-use.ts`** (`LayoutInUse`): o layout escolhido, a definição, a conta e a categoria, o que difere do salvo e o que sai ao trocar de layout.
- **`pages/import-page/import-read.ts`** (`ImportRead`): o pedido de leitura, a pausa, o cancelamento, a falha e a prévia que vale.
- **Na página** ficam o arquivo, os passos, os diálogos, as mensagens, o envio e as chamadas à API: os dois não fazem HTTP (F1).

Decisões:

- **As classes recebem signals e não se conhecem.** `ImportRead` lê a definição, a conta e a categoria da tela, e a página avisa o que mudou (`changeDefinition`, `changeAccount`, `restore`). Um `effect` no lugar do aviso não distinguiria a troca de layout, que lê na hora, da definição editada, que espera a pausa.
- **Sem um componente por passo:** dividiria o HTML, e o estado, que é a parte difícil, continuaria na página.
- **Regras com teste na classe e na página:** a repetição fica por enquanto, porque os testes da página (`import-page.spec.ts`), sem nenhuma alteração, são a prova de que nada mudou.

Execução:

- **Testes das classes**, escritos antes delas: 27 casos em `layout-in-use.spec.ts` e 31 em `import-read.spec.ts`, sem a tela, mais 3 no segundo depois da revisão. Oito quebras de propósito, numa cópia, foram todas pegas por eles.
- **Suíte**: 78 arquivos e 1.725 testes, com `import-page.spec.ts` intacto; lint e Prettier limpos, build sem aviso de budget (inicial 663,93 kB, o mesmo de antes).
- **Teste de uso** (`end-user`, 2026-12-26, banco descartável, já removido): trocar de layout, inverter o sinal e descartar, trocar a conta e a categoria, ignorar uma linha e voltar, e importar 3 transações funcionaram como antes. O que ele estranhou já é assim na `main`; dois pontos novos foram para o `ROADMAP.md`, parte 6.
- **Revisão final** (`reviewer`, 2026-12-26): aprovada, sem diferença de comportamento. Os dois achados baixos, três caminhos sem teste na classe e um comentário impreciso, estão corrigidos.

## Alteração de 2026-12-27: a spec só com o que vale hoje

Item R38 do `ROADMAP.md`, com a regra nova do `AGENTS.md` ("A spec diz o que vale hoje"), aprovados pelo usuário em 2026-12-27. Só documentação: nenhum comportamento muda. A [spec](./spec.md) era o texto de 2026-12-06 com quatro alterações empilhadas, cada uma com a lista do que substituía; agora é um texto só, por assunto. As seções acima deste plano citam a spec como ela era na data delas; a última versão com as alterações é a do commit `eaf7453`.

O que ficou manteve o número. O que saiu, e onde está a regra de hoje:

| Saiu | Hoje |
| --- | --- |
| FR-002 | escolher o mesmo arquivo de novo: FR-031; 5 MB: FR-033; codificação e texto legível: API |
| FR-003, FR-004, FR-005 | a pessoa define o separador, o cabeçalho e as colunas: FR-027 e FR-028 |
| FR-006 | FR-031 |
| FR-007, FR-008, FR-009, FR-010, FR-012 | a API lê a data, o valor, a descrição e o saldo; a tela mostra o que ela devolve: FR-034 e FR-066 |
| FR-016 | FR-032 |
| FR-025 | FR-046 |
| FR-040 | FR-047 e FR-048 |
| FR-044 | saída: FR-023; o que o envio trava: FR-019 |
| FR-050 | FR-056 |
| FR-062, FR-063, FR-064, SC-014 | retirados em 2026-12-26, sem substituto |
| SC-001, SC-002, SC-004, SC-008 | SC-005, SC-006, SC-007, SC-011 |
| cenários 2, 14 e 17 | 28 e 29; os valores iniciais da definição: FR-027 |
| cenários 3, 8, 13, 20, 25, 26 e 30 | FR-011 e FR-052; 21; 22 e 31; 32; 23; 1; 15 e 35 |
| cenários 36, 37 e 38 | retirados em 2026-12-26, sem substituto |

Decisões:

- **Os cenários também têm número fixo**, e por isso estão numa lista com o número no texto: uma lista numerada do Markdown renumeraria os que ficaram.
- **O que a API decide não se repete aqui:** a spec aponta para a do back, que tem as regras de leitura de um arquivo.
- **Duas frases ficaram mais precisas, sem mudar a tela:** no FR-011, só começa marcada a linha válida sem aviso (as de saldo e as possíveis duplicadas já começavam desmarcadas, pelos FR-034 e FR-017); no FR-023, "Layouts" está entre as saídas (era do FR-044).
- **No código**, só comentários e um título de teste, que citavam o FR-002, o FR-040, o FR-044, o SC-008 e o cenário 14.

Execução:

- **Comparação item a item**, por um script, entre a versão antiga e a nova: 85 requisitos e critérios (ficaram 62) e 39 cenários (ficaram 26). Todo número citado na spec e no código da importação existe na spec.
- **Suíte**: 78 arquivos e 1.725 testes, os mesmos de antes; lint e Prettier limpos, build sem aviso de budget.
- **Revisão final** (`reviewer`, 2026-12-27): aprovada. Conferiu 172 itens da versão antiga, com os casos-limite e o "Fora de escopo", e nenhum ficou sem destino. O único achado, baixo, era uma frase do FR-032 que estreitava o sentido, já corrigida.
