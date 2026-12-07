# Plano: Importação de transações

**Spec**: [spec.md](./spec.md) · **Contrato consumido**: [`back/docs/features/006-importacao-de-transacoes/contracts/transaction-batch-api.yaml`](../../../../back/docs/features/006-importacao-de-transacoes/contracts/transaction-batch-api.yaml) (1.0.0)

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
- **Sair durante a importação** confirma como a saída comum; a requisição segue, e o resultado só aparece na lista de transações.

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
