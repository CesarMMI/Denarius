# Plano: Importação de transações

**Spec**: [spec.md](./spec.md) · **Contratos**: [contracts/transaction-batch-api.yaml](./contracts/transaction-batch-api.yaml) (1.0.0, novo) e [contracts/import-api.yaml](./contracts/import-api.yaml) (1.0.0, novo, da [extensão](#extensão-layouts-de-importação-e-leitura-de-arquivos))

As seções de "Conferência com as regras" a "Riscos" são do lote de transações (FR-001 a FR-014, entregue). A extensão (FR-015 a FR-034) tem as suas na seção [Extensão](#extensão-layouts-de-importação-e-leitura-de-arquivos), e as tarefas das duas estão em "Tarefas".

## Conferência com as regras

- Camadas (B1):
  - O Domain ganha o construtor de `Transaction` com o horário de criação e as consultas novas nas interfaces de repositório.
  - O Application concentra as regras do lote: limite, validação por item, ordem e pareamento das duplicadas.
  - O Infrastructure implementa as consultas.
  - O `TransactionsController` só expõe os endpoints, e o `GlobalExceptionHandler` só traduz a exceção nova.
- Compatibilidade da API (B2): **aditiva**. Entram duas rotas novas, `POST api/transactions/batch` e `POST api/transactions/batch/duplicates`, e um tipo novo de erro 400 com `errors`. As rotas, os corpos e os status existentes não mudam.
- Migrations (B3): nenhuma. Se a medição do T013 pedir um índice composto, a decisão volta ao usuário antes da migration.
- Segurança (II):
  - **Entrada:** o lote tem de 1 a 2.000 itens, validados no caso de uso; cada item passa pelas regras da entidade, e a existência da categoria e da conta é conferida. O corpo tem limite de 4 MB (`[RequestSizeLimit]`), contra os 30 MB padrão do Kestrel. O estouro lança um `BadHttpRequestException` de 413 durante a leitura do corpo, que hoje cairia no caso geral do `GlobalExceptionHandler` (`GlobalExceptionHandler.cs:35`) e viraria 500; o handler passa a responder 413.
  - **Consultas:** só LINQ; as listas viram parâmetros `= ANY(@p)`.
  - **Erros:** as mensagens são fixas e não repetem dados dos itens (FR-014). A mensagem da `BatchValidationException` também é fixa, porque o middleware de exceções a registra no log.
  - **Logs:** nenhum log novo.
- Performance (III):
  - **SC-004:** registrar 2.000 itens em até 2 s; verificar 2.000 em até 500 ms, com 10.000 e com 100.000 transações.
  - **Registro:** a existência das categorias e das contas é conferida com uma consulta para cada (os ids distintos do lote), e as inserções saem num só `SaveChangesAsync`, que o Npgsql envia em lotes.
  - **Verificação:** uma consulta com os filtros no banco (FR-013) e o pareamento em memória, só sobre as transações que vieram dessa consulta.
  - A medição fica no T013.
- Dependência nova: nenhuma.

## Mudanças

- **Domínio**:
  - `Transaction` ganha um construtor público com `createdAt`, que vale para `CreatedAt` e `UpdatedAt`. O construtor atual passa a chamá-lo com `DateTime.UtcNow`. As validações não mudam (`Transaction.cs:16`).
  - `IRepository<T>.GetExistingIdsAsync(IReadOnlyCollection<Guid>)` devolve, dos ids pedidos, os que existem. Serve a categorias e contas.
  - `ITransactionRepository.ListForDuplicateCheckAsync(IReadOnlyCollection<Guid> accountIds, DateOnly from, DateOnly to, IReadOnlyCollection<decimal> values)` devolve as transações das contas pedidas, com data nos dias de `from` a `to` (inclusive) e valor entre os pedidos, ordenadas por `CreatedAt` e depois por `Id`. Os dias são `DateOnly`, como nas consultas dos relatórios (`ITransactionRepository.cs:20`).
- **Aplicação**:
  - `IO/Transactions/`:
    - `CreateTransactionBatchInput(IReadOnlyList<CreateTransactionInput?>? Items)`, que reaproveita o item da criação;
    - `TransactionBatchOutput(int Created)`;
    - `CheckTransactionBatchInput(IReadOnlyList<CheckTransactionBatchItemInput?>? Items)`;
    - `CheckTransactionBatchItemInput(Guid? AccountId, DateTime? Date, decimal? Value)`, com campos anuláveis para distinguir o campo ausente do zero;
    - `TransactionBatchDuplicatesOutput` e `TransactionBatchDuplicateOutput(int Index, Guid TransactionId, string? Description)`;
    - a constante `TransactionBatch.MaxItems = 2000`, como `PageInput.MaxSize`.
  - `Exceptions/BatchValidationException : AppException`, com a mensagem fixa "O lote tem itens inválidos." e `Errors` (chave `items[i]` → mensagens).
  - `UseCases/Transactions/CreateBatch/CreateTransactionBatchUseCase`:
    1. Recusa a contagem fora de 1 a 2.000 com uma `AppException` ("O lote deve ter de 1 a 2.000 transações.").
    2. Toma o início, o `TimeProvider` truncado ao microssegundo.
    3. Monta cada `Transaction` já com `createdAt = início + i µs` (construtor novo) e guarda a `DomainException` do item, com a mensagem da entidade. Um item nulo dá "O item do lote é obrigatório.".
    4. Confere as categorias e as contas com `GetExistingIdsAsync`, uma chamada para cada; as ausentes dão "Categoria não encontrada." e "Conta não encontrada.", as mesmas da criação de uma transação (`CreateTransactionUseCase.cs:13`).
    5. Junta todos os erros numa `BatchValidationException`.
    6. Sem erros, adiciona as transações e chama `SaveChangesAsync` uma vez.
  - `UseCases/Transactions/CheckBatch/CheckTransactionBatchUseCase`:
    1. Aplica o mesmo limite.
    2. Valida a presença dos campos, com erros por item: item nulo ("O item do lote é obrigatório."), conta ausente ou `Guid.Empty` ("A conta da transação é obrigatória.", a mesma da entidade), data ausente ("A data da transação é obrigatória.", idem) e valor ausente ("O valor da transação é obrigatório.").
    3. Toma o dia de cada item com `DateOnly.FromDateTime`, que ignora o `Kind` e a hora, e chama `ListForDuplicateCheckAsync` com as contas e os valores distintos e com o menor e o maior dia.
    4. Agrupa o resultado em filas por (conta, dia, valor), na ordem devolvida, e percorre os itens na ordem do lote, tirando da fila do item a transação registrada mais antiga.
    5. Não usa `IUnitOfWork`.
  - Registro dos dois casos de uso no `DependencyInjection.cs`.
- **Infraestrutura**:
  - `Repository<T>.GetExistingIdsAsync`: `Where(ids.Contains(e.Id)).Select(e => e.Id)`, com `AsNoTracking`.
  - `TransactionRepository.ListForDuplicateCheckAsync`: `AsNoTracking`, com `accountIds.Contains(t.AccountId)`, o período e `values.Contains(t.Value)` no `WHERE`, ordenado por `CreatedAt` e `Id`. Os dias viram instantes UTC como em `TransactionRepository.cs:141`: `Date >= from 00:00` e `Date <= to 23:59:59.9999999`. O limite de cima é inclusivo para que `9999-12-31` não estoure ao somar um dia.
  - Os índices atuais (`IX_Transactions_AccountId` e `IX_Transactions_Date`) atendem a consulta, a confirmar no T013.
- **API**:
  - `TransactionsController`:
    - `[HttpPost("batch")]` responde 201, sem `Location`, com `TransactionBatchOutput`;
    - `[HttpPost("batch/duplicates")]` responde 200 com `TransactionBatchDuplicatesOutput`;
    - os dois têm `[RequestSizeLimit(4 MB)]`.
  - `GlobalExceptionHandler`:
    - traduz a `BatchValidationException` num `HttpValidationProblemDetails` (400, com `errors`), antes do caso geral de `AppException` (`GlobalExceptionHandler.cs:34`);
    - traduz o `BadHttpRequestException` com `StatusCode` 413 em 413, com o detail fixo "O corpo da requisição passa do tamanho permitido.". Os demais `BadHttpRequestException` continuam como hoje, para não mudar outros endpoints.
  - O contrato está em `contracts/transaction-batch-api.yaml`.

## Decisões

- **Rotas sob `api/transactions`**, e não um recurso `api/imports`: o lote cria e compara transações, e a API não precisa saber de onde vêm os dados. As duas são `POST` porque o lote vai no corpo.
- **Corpo `{ "items": [...] }`**, e não um array solto, para que um campo novo no lote seja uma adição compatível.
- **Item do registro igual ao corpo do `POST api/transactions`** (`CreateTransactionInput`): as mesmas regras e mensagens, inclusive "obrigatória" para data ou conta ausentes. O item da verificação tem campos anuláveis, porque lá um valor ausente (erro, FR-012) é diferente de um valor zero (não coincide, cenário 11).
- **Formato dos erros por item:** é o `errors` da validação do MVC (`HttpValidationProblemDetails`), com chaves `items[i]` a partir de 0. Assim, o consumidor lê um só formato, venha o erro da regra ou da desserialização.
- **Ordem do lote (FR-007) pelo `CreatedAt`:**
  - O `CreatedAt` desempata a listagem depois da data (`TransactionRepository.cs:54`), e o PostgreSQL o guarda com precisão de microssegundo.
  - Com `DateTime.UtcNow` em cada item, itens seguidos cairiam no mesmo microssegundo, e o `Id` aleatório decidiria. Por isso o caso de uso atribui `início + i µs`.
  - O construtor novo deixa isso explícito no Domain, em vez de usar o `init` público de `Entity.CreatedAt`, e mantém `UpdatedAt` igual ao `CreatedAt`.
- **Verificação em duas etapas:**
  - O banco filtra pelas contas, pelo período e pelos valores do lote. Os três filtros são independentes, então chega um pouco mais que as coincidências exatas, mas sempre só transações desse recorte.
  - O pareamento um-para-um, que depende da ordem dos itens, fica em memória, em O(n).
  - Descartei fazer tudo no SQL (`unnest` dos itens com `ROW_NUMBER` dos dois lados e junção por chave e posição): exigiria SQL escrito à mão, fora do padrão LINQ do projeto, por um ganho só mensurável acima da escala do SC-004. A alternativa volta se o T013 falhar.
- **Comparação pelo dia do calendário:** `Date` é um `DateTime` e pode chegar com hora e com qualquer `Kind`. Por isso o caso de uso trabalha com `DateOnly`, o banco filtra pelo intervalo de dias em UTC, como as demais consultas, e o pareamento compara o `DateOnly` dos dois lados. O registro em lote trata a data exatamente como a criação de uma transação.
- **Valores impossíveis na verificação** (zero, mais de duas casas, acima do limite) vão à consulta sem filtro especial. O `numeric` do PostgreSQL compara exatamente, e nenhuma transação gravada tem esses valores, então eles nunca coincidem (cenário 11). Um teste de repositório confirma isso com `5,001` contra `5,00`.
- **Mensagens:** iguais às da entidade e da criação de uma transação onde o campo é o mesmo. A única nova para um campo é "O valor da transação é obrigatório.", porque na criação um valor ausente vira zero.
- **Limite de corpo de 4 MB:**
  - O maior lote legítimo, com 2.000 itens e descrições de 255 caracteres todas escapadas como `\uXXXX`, tem cerca de 3,4 MB.
  - Sem o atributo, valeriam os 30 MB do Kestrel.
  - O `TestServer` não aplica o limite: o teste confere a metadata do endpoint, o `GlobalExceptionHandlerTests` confere a tradução do 413, e o T013 confere o 413 de verdade, no Kestrel.
- **201 sem `Location`** no registro: não há um recurso único criado, e a resposta traz só a quantidade (decisão 2 do portão da spec).
- **Ajustes na spec depois do portão 1:**
  - FR-012 e "Regras de negócio e erros": item nulo é um erro por item, com a posição. O MVC não valida elementos nulos de uma lista.
  - FR-013: passou a dizer o que é lido da fonte (contas, período e valores do lote), em vez de "sem carregar as transações", que o pareamento em memória contradiria.

## Testes previstos

| Camada | Testes |
| --- | --- |
| Domain | `TransactionTests`: o construtor com `createdAt` grava `CreatedAt` e `UpdatedAt` com ele e aplica as mesmas validações (FR-002, FR-007) |
| Application | `CreateTransactionBatchUseCaseTests`: lote válido adiciona N e salva uma vez, devolvendo N (FR-001, FR-006, cenário 1); itens inválidos, inclusive nulo, com categoria ou conta inexistente e com várias falhas, viram uma `BatchValidationException` com todas as posições e motivos, sem adicionar nem salvar (FR-002 a FR-004, cenários 2 e 3); 0, `null` e 2.001 itens são recusados, e 2.000 passam (FR-005, cenário 4); `CreatedAt` estritamente crescente na ordem do lote, a partir do instante do `TimeProvider` (um `Substitute.For<TimeProvider>()`, como em `ListAccountsUseCaseTests.cs:14`) truncado ao microssegundo (FR-007); uma consulta de existência por tipo; item igual a uma transação registrada é registrado (FR-008, cenário 6) |
| Application | `CheckTransactionBatchUseCaseTests`: coincidência por conta, dia e valor, sem olhar descrição e categoria (FR-009, cenário 8); hora diferente no mesmo dia coincide; um-para-um, na ordem do lote, com a registrada antes primeiro (FR-010, cenário 9); saída com posição, id e descrição, ordenada pela posição (FR-011); outra conta, outro dia, outro valor e sinal trocado não coincidem (cenário 10); conta inexistente e valor impossível não são apontados nem dão erro (FR-012, cenário 11); item nulo e campos ausentes dão erros por item, com as mensagens do plan; limites; o repositório recebe as contas, os valores distintos e o menor e o maior dia (FR-013); datas com `Kind` `Local`, `Unspecified` e `Utc` e o dia `9999-12-31` não dão erro |
| Infrastructure | `RepositoryTests` (ou nos testes de categoria e conta): `GetExistingIdsAsync` devolve só os existentes; `TransactionRepositoryTests.ListForDuplicateCheckAsync`: filtra por conta, período (dias das pontas inclusive, com hora) e valores, não devolve `5,00` para `5,001`, ordena por `CreatedAt` e `Id` e roda num só comando com os filtros no SQL (FR-013), como `AccountRepositoryTests.cs:269`; um lote gravado com `createdAt` sequencial aparece na ordem do lote em `ListAsync`, por data decrescente e crescente (FR-007, cenário 7); um lote gravado tem os campos dos itens e muda o saldo de cada conta em `ListWithBalancesAsync` exatamente pela soma dos valores dela (SC-002); um lote em que um item viola a FK no `SaveChangesAsync` não deixa nenhuma transação gravada (FR-003, cenário 5) |
| WebAPI | `TransactionsControllerTests`: `POST batch` → 201 com `{ created }`; `BatchValidationException` → 400 com `errors["items[i]"]`; `AppException` de limite → 400; tipo errado → 400 do MVC; exceção inesperada no caso de uso → 500 com o detail genérico (cenário 5); nem o 400 por item nem o 400 do MVC contêm a descrição ou o valor enviados (FR-014); `POST batch/duplicates` → 200 com `{ duplicates }`; a metadata dos dois endpoints tem o limite de 4 MB. `GlobalExceptionHandlerTests`: a `BatchValidationException` vira 400 com `errors`, e a mensagem dela é fixa (FR-014); o `BadHttpRequestException` de 413 vira 413 com o detail fixo; `AppException`, `NotFoundException` e o `BadHttpRequestException` de outro status continuam como hoje. `RoutingExtensionsTests`: as duas rotas novas |

## Riscos

- **Reenvio duplica o lote**, porque a idempotência está fora de escopo. A verificação aponta os itens já gravados.
- **Escala da verificação:** com 100.000 transações, o filtro por três conjuntos independentes pode trazer mais candidatas que o necessário. Se o T013 passar de 500 ms, as saídas, nesta ordem, são um índice composto `(AccountId, Date)` (migration, que volta ao usuário) e depois a comparação toda no SQL.
- **Corrida com exclusões:** uma categoria ou conta excluída entre a conferência e o `SaveChangesAsync` cai na FK e responde 500 genérico, sem gravar nada (o lote é atômico). É o mesmo limite aceito na criação de uma transação.
- **Memória:** são 2.000 entidades rastreadas num só contexto, por requisição, e o T013 mede.

## Extensão: layouts de importação e leitura de arquivos

### Conferência com as regras

- Camadas (B1):
  - O Domain ganha as entidades do layout (herança TPT), a definição de leitura e a interpretação de uma linha (data, valor, descrição e saldo). A `Transaction` expõe as regras de campo.
  - O Application tem os casos de uso do layout e da leitura, as regras do arquivo (cabeçalho, linhas em branco, 2.000 linhas), a interface do leitor de texto delimitado e o pareamento de duplicadas, compartilhado com a verificação do lote.
  - O Infrastructure tem o mapeamento, a migration, o repositório e o leitor de texto delimitado (codificação, legibilidade, aspas e colunas).
  - O WebAPI só expõe: dois controllers e um binder para o JSON numa parte do multipart.
- Compatibilidade da API (B2): **aditiva**. Entram as rotas de `api/imports/layouts` e `POST api/imports/preview`. `batch` e `batch/duplicates` não mudam: o pareamento é extraído sem mudar o comportamento, e os testes atuais continuam verdes.
- Migrations (B3): `AddImportLayouts` cria três tabelas e não toca nas existentes; o `Down()` as remove. O rollback é verificado por `AddImportLayoutsMigrationTests` e aplicando e revertendo localmente.
- Segurança (II):
  - **Entrada:** a definição é validada no domínio (FR-017 a FR-020), com limites (posição, colunas e linhas ignoradas até 100). O arquivo é conferido pelo tamanho (5 MB no caso de uso; 6 MB na requisição, `[RequestSizeLimit]`), pela legibilidade e pelo limite de 2.000 linhas. A extensão e o `Content-Type` do arquivo não decidem nada.
  - **Arquivo só na memória:** por padrão, o ASP.NET passa para um arquivo temporário em disco a parte do multipart acima de 64 KB. O endpoint sobe o `MemoryBufferThreshold` (`[RequestFormLimits]`) para acima do limite da requisição, e um teste prova que nada vai para o disco (SC-006).
  - **Erros e logs:** mensagens fixas, com no máximo o número da linha (FR-034). O nome do arquivo não é lido. Nenhum log novo. O `GlobalExceptionHandler` registra a mensagem de qualquer exceção inesperada, então o leitor e o `ImportLineReader` não usam APIs que lançam exceção com o texto de entrada (`decimal.Parse`, `DateOnly.Parse`, o `UTF8Encoding` que lança `DecoderFallbackException` com os bytes): usam `TryParse`, conversão própria e a validação do UTF-8 sem exceção. Um teste com um marcador único no arquivo confere que ele não aparece na resposta nem no log (SC-006).
  - **Multipart malformado:** um corpo multipart quebrado ou um campo acima do limite do formulário lança `InvalidDataException` ao ler o formulário, o que hoje viraria 500. O endpoint responde 400 com uma mensagem fixa ("O formulário enviado é inválido."), e um `Content-Type` que não é multipart responde 415 (`[Consumes]`). O mecanismo (a `ValueProviderException` que o MVC já transforma em erro de validação, ou a leitura do formulário com a captura da `InvalidDataException`) fica com o teste, que exige 400 ou 415 com a mensagem fixa, nunca 500.
  - **Corpo do layout:** `POST` e `PUT` de `api/imports/layouts` têm `[RequestSizeLimit(64 KB)]`, contra os 30 MB padrão do Kestrel. Um layout válido tem no máximo três campos e um nome de 100 caracteres.
  - **Consultas:** só LINQ. A exclusão de uma categoria ou conta limpa o padrão dos layouts por `ON DELETE SET NULL` no banco, sem consulta nova.
- Performance (III):
  - **SC-007:** uma só consulta de duplicadas, a mesma do lote (20 ms com 100.000 transações no T013), e uma leitura linear em memória.
  - **SC-008:** o leitor guarda no máximo `ColumnCount` células por linha, mais a marca de coluna preenchida a mais, e não acumula as linhas em branco. Um teste confere a alocação, e o T038 mede o tempo.
  - **Listagem:** paginada e ordenada no banco, com `ToPagedResultAsync` e `ThenById`.
- Dependência nova: nenhuma. O Windows-1252 é decodificado por uma tabela própria, que também identifica os cinco bytes sem caractere (FR-025) e dispensa registrar o `CodePagesEncodingProvider` global.

### Mudanças

- **Domínio** (`Denarius.Domain`):
  - `Transaction`: `ValidateDescription`, `ValidateDate` e `ValidateValue` (`Transaction.cs:52-86`) passam a públicos e estáticos, sem mudar o comportamento.
  - Em `Imports/`:
    - os enums `ImportFormat` (`DelimitedText`), `ImportFieldDestination` (`Date`, `Description`, `Value`), `ImportDateFormat` (`DayMonthYear`, `MonthDayYear`, `YearMonthDay`) e `ImportValueFormat` (`CommaDecimal`, `DotDecimal`);
    - `ImportLayoutField(position, destination, dateFormat?, valueFormat?)`, que valida a posição e o formato de cada destino (FR-019);
    - `ImportReading` (abstrata), com `SkippedLines`, `HasHeader`, `InvertSign` e `Fields`, que valida as regras dos campos (FR-018 a FR-020); e `DelimitedTextReading : ImportReading`, com `Separator` (um ponto de código, FR-017) e `ColumnCount`. É a definição que a leitura recebe (FR-024) e a que o layout reaproveita;
    - `ImportLayout : Entity` (abstrata), com `Name` (FR-016), `DefaultCategoryId?`, `DefaultAccountId?`, os campos comuns da leitura e `Format`; e `DelimitedTextImportLayout : ImportLayout`, com `Separator` e `ColumnCount`, criado e editado com nome, padrões e uma `DelimitedTextReading`, e que devolve a sua definição. Uma edição com uma definição de outro formato lança `DomainException` ("O formato de um layout não pode ser alterado.");
    - `ImportRecord` (número da linha, células e a marca de coluna preenchida a mais), `ImportLine` e `ImportLineReader`, que interpreta um registro com a definição (FR-027 a FR-031), usando as regras públicas da `Transaction`.
  - `Repositories/IImportLayoutRepository : IRepository<ImportLayout>`, com `ListAsync(Page page)`, que devolve um `PagedResult<ImportLayout>`, como `IAccountRepository`.
- **Aplicação**:
  - `IO/Imports/`: as entradas do layout (`ImportLayoutInput`, com nome, padrões e `Reading`), da definição (`ImportReadingInput`, `DelimitedTextOptionsInput`, `ImportLayoutFieldInput`) e da leitura (`ImportPreviewInput`, com o `Stream`, a definição e a conta), as saídas (`ImportLayoutOutput`, `ImportPreviewOutput`, `ImportPreviewLineOutput`, `ImportPreviewDuplicateOutput`) e o mapeamento da definição para o domínio. Os enums do JSON ficam no `IO`, com os nomes do contrato (`JsonStringEnumMemberName`, como em `TransactionType.cs:6`), e são mapeados para os do domínio, como `TransactionType` e `TransactionKind`.
  - `UseCases/Imports/Layouts/{Create,Get,List,Update,Delete}`: o padrão de `UseCases/Accounts/`. A criação e a edição conferem a categoria e a conta padrão (`NotFoundException`, com as mensagens de `CreateTransactionUseCase.cs:13` e `:29`); a edição e a consulta, o layout ("Layout de importação não encontrado.").
  - `UseCases/Imports/Preview/PreviewImportUseCase`:
    1. Mapeia e valida a definição.
    2. Lê do `Stream` no máximo 5 MB e 1 byte. Acima de 5 MB, lança `AppException` ("O arquivo passa de 5 MB.").
    3. Pede os registros ao `IDelimitedTextReader`.
    4. Pula as linhas em branco, tira o cabeçalho e conta as linhas de dados. Sem nenhuma, ou na 2.001ª, lança `AppException`.
    5. Interpreta cada registro com o `ImportLineReader`.
    6. Com a conta, pareia as linhas válidas sem saldo com o `TransactionDuplicateMatcher`.
    7. Devolve as linhas, sem usar o `IUnitOfWork`.
  - `UseCases/Transactions/TransactionDuplicateMatcher` (interno): a consulta e o pareamento de `CheckTransactionBatchUseCase.cs:16-37`, para chaves (conta, dia, valor) em ordem. A verificação do lote passa a usá-lo.
  - `IDelimitedTextReader`: decodifica o arquivo, confere a legibilidade, descarta as linhas ignoradas e devolve os registros sob demanda. Os motivos do arquivo saem como `AppException`.
  - Registro dos casos de uso no `DependencyInjection.cs`.
- **Infraestrutura**:
  - `ImportLayoutConfiguration`:
    - TPT (`UseTptMappingStrategy`), com as tabelas `ImportLayouts` e `DelimitedTextImportLayouts`;
    - os campos com `OwnsMany`, na tabela `ImportLayoutFields`, com cascade;
    - os enums gravados como texto;
    - as FKs `DefaultCategoryId` e `DefaultAccountId` com `OnDelete(DeleteBehavior.SetNull)`;
    - `Name` com até 100 caracteres e `Separator` com até 2 (um ponto de código pode ter duas unidades UTF-16).
  - A migration `AddImportLayouts`, com `Down()`.
  - `ImportLayoutRepository`: a listagem com `AsNoTracking`, por `Collate(Name, pt_br_icu)`, `CreatedAt` e `ThenById`, com `ToPagedResultAsync` (`AccountRepository.cs:55-58`).
  - `Imports/DelimitedTextReader : IDelimitedTextReader`:
    - UTF-8 estrito (com BOM, só UTF-8) e, se não for válido, a tabela do Windows-1252;
    - a varredura dos caracteres de controle, com o número da linha (um 0x1A final é ignorado);
    - o descarte de `SkippedLines` linhas físicas;
    - os registros com aspas (FR-026 e casos-limite), com a linha onde cada um começa, no máximo `ColumnCount` células e a marca de coluna preenchida a mais.
  - Registro do repositório e do leitor no `DependencyInjection.cs` do Infrastructure.
- **API**:
  - `ImportLayoutsController`, em `api/imports/layouts`: `GET` paginado (`PageQuery`), `GET {id}`, `POST` (201 com `Location`), `PUT {id}` e `DELETE {id}` (204). `POST` e `PUT` com `[RequestSizeLimit(64 KB)]`.
  - `ImportsController`, em `api/imports`, com o `POST preview`:
    - o multipart, com `[Consumes("multipart/form-data")]`, `[RequestSizeLimit(6 MB)]` e `[RequestFormLimits]` (`MultipartBodyLengthLimit` de 6 MB, `MemoryBufferThreshold` acima dele e `ValueLengthLimit` de 64 KB para o `reading`);
    - multipart malformado ou campo acima do limite: 400 com "O formulário enviado é inválido." (ver "Segurança");
    - os arquivos contados em `Request.Form.Files`: nenhum dá "Envie o arquivo.", e mais de um, "Envie um só arquivo.";
    - `reading` lido por um binder de JSON (`JsonFormFieldModelBinder`), com as opções JSON do MVC: ausente ou malformado dá o 400 do MVC;
    - `accountId` opcional;
    - só o `Stream` do arquivo vai para o Application.
  - O `GlobalExceptionHandler` não muda, a não ser que o teste do multipart malformado mostre que só ele consegue traduzir a `InvalidDataException` da leitura do formulário: `DomainException` e `AppException` já dão 400, `NotFoundException` dá 404, e o 413 já é traduzido.
  - O contrato está em `contracts/import-api.yaml`.

### Decisões

- **A definição de leitura é um objeto do domínio** (`DelimitedTextReading`), que a leitura recebe e o layout reaproveita. Assim, as regras dos FR-017 a FR-020 ficam num lugar só (decisão (a) do portão da spec: a leitura recebe só a parte de leitura).
- **Herança com TPT** (decisão do usuário): `ImportLayouts` com o que é comum e `DelimitedTextImportLayouts` com `Separator` e `ColumnCount` obrigatórios no banco. Um formato novo é uma subclasse e uma tabela. O formato não muda, porque o EF não troca a classe de uma entidade salva.
- **JSON da definição sem polimorfismo**: `format` mais um objeto de opções com o nome do formato (`delimitedText`). O mesmo corpo serve ao MVC e à parte JSON do multipart, e um formato novo é uma propriedade opcional nova (aditiva). Descartei o `[JsonPolymorphic]`: ele exigiria o discriminador no início do objeto (ou `AllowOutOfOrderMetadataProperties`) e configuração própria no binder do multipart.
- **Layout = nome + padrões + `reading`**: o `reading` do cadastro é o mesmo objeto da leitura, então o consumidor envia o `reading` de um layout salvo sem transformá-lo.
- **Campos como coleção própria do layout** (`OwnsMany`), substituída inteira na edição. O banco não tem índice único na posição: o domínio garante a regra (FR-020), e o índice complicaria trocar a lista num só `SaveChanges`.
- **Enums como texto no banco**: a ordem dos membros não importa, e um valor novo não pede migração de dados.
- **Padrões com `ON DELETE SET NULL`**: o banco limpa a referência quando a categoria ou a conta é excluída, sem corrida e sem mudar os casos de uso de exclusão (FR-021). As regras atuais de exclusão (transações) continuam valendo antes.
- **`GET` por id** existe para os layouts (FR-015, "consultar"), diferente de contas e categorias, que só têm a listagem.
- **Leitor de texto delimitado no Infrastructure**, atrás de `IDelimitedTextReader`: é onde um formato que precise de biblioteca (planilha) vai ficar. A interpretação de uma linha fica no domínio, igual para todo formato tabular, e as regras do arquivo, no caso de uso.
- **Arquivo em memória pelo `MemoryBufferThreshold`**, e não lendo o multipart à mão (`MultipartReader`): menos código e o mesmo efeito, provado pelo teste do SC-006. Se o teste mostrar o contrário, a saída é o `MultipartReader`.
- **Limite da requisição de 6 MB**: os 5 MB do arquivo, mais folga para a definição e os cabeçalhos do multipart. O limite do arquivo é do caso de uso (400 com o motivo); o da requisição, do endpoint (413).
- **Data na saída** como `DateTime` à meia-noite e sem `Kind`, como em `TransactionOutput`, para o consumidor mandar o mesmo valor no lote.
- **Linha inválida só com `line` e `error`**, e os avisos (saldo e duplicada) só nas válidas (FR-027).
- **Pareamento extraído** para o `TransactionDuplicateMatcher`: uma regra, dois usos (FR-032), sem mudar o `batch/duplicates`.
- **Mensagens** fixas e listadas no contrato. Nas regras da transação, valem as mensagens do domínio (FR-029 e FR-030).
- **Skills do back desatualizadas:** a `scaffold-entity` ainda fala em `ArgumentException`. Vale o código atual (`DomainException`, `NotFoundException` e o `GlobalExceptionHandler`). Corrigir a skill fica fora desta feature (ver "Riscos").
- **Troca de formato só alcançável no domínio:** hoje o enum `format` tem um só valor, então pela API um formato diferente é o 400 do MVC (valor fora do enum). A regra fica no domínio, testada com uma subclasse de `ImportReading` só do teste, e passa a valer pela API quando houver um segundo formato.

### Testes previstos

| Camada | Testes |
| --- | --- |
| Domain | `TransactionTests`: as três regras públicas aceitam e recusam o mesmo que o construtor (FR-029, FR-030). `ImportLayoutFieldTests`: posição de 1 a 100, formato obrigatório e proibido por destino (FR-019). `DelimitedTextReadingTests`: separador (tabulação, `;`, `/` e um emoji valem; letra, algarismo, espaço, espaço não separável, aspas, controle, vazio e dois caracteres não), colunas de 1 a 100 e no mínimo a maior posição, linhas ignoradas de 0 a 100, um campo de data e um de valor, até um de descrição, posições diferentes (FR-017 a FR-020, cenário 13). `ImportLayoutTests`: nome (FR-016), padrões opcionais, edição que substitui tudo e troca de formato recusada, com uma subclasse de `ImportReading` só do teste (cenário 14). `ImportLineReaderTests`: datas nos três formatos, com os três separadores, zeros, ano de 2 algarismos, hora, data inexistente e a faixa de anos (FR-028); valores nos dois formatos, milhar, sinais, `R$`, parênteses, espaços, `−`, formas inválidas, precisão sem arredondar e inversão do sinal (FR-029, cenário 21); descrição (FR-030); ordem dos motivos, linha incompleta e colunas a mais (FR-027, cenário 18); saldo (FR-031, cenário 19) |
| Application | Os testes dos cinco casos de uso do layout: com e sem padrões, padrão inexistente (404), layout inexistente, opções ausentes e saída igual à entrada (FR-015, FR-021, cenários 12 a 14). `PreviewImportUseCaseTests`, com um `IDelimitedTextReader` falso: arquivo acima de 5 MB, cabeçalho, linhas em branco, 0 e 2.001 linhas recusadas e 2.000 aceitas, ordem e número das linhas, duplicadas só com conta e só em linhas válidas sem saldo, conta inexistente, nenhuma gravação (FR-024, FR-026, FR-032, FR-033, cenários 16, 17, 20, 22 e 23). `TransactionDuplicateMatcherTests`. Os `CheckTransactionBatchUseCaseTests` atuais continuam verdes |
| Infrastructure | `DelimitedTextReaderTests`: UTF-8 com e sem BOM, Windows-1252 com acentos, BOM com UTF-8 inválido, bytes sem caractere, controles com a linha, 0x1A final, CRLF, LF e CR, aspas (separador e quebra de linha dentro, `""`, texto depois da aspa de fechamento, aspa no meio, espaço antes), aspas sem fechamento com a linha, linhas ignoradas como texto, linha de início de cada registro, `ColumnCount` e a marca de coluna a mais, alocação dos três piores arquivos de 5 MB até 10 vezes o tamanho (FR-025, FR-026, FR-033, SC-008). Os arquivos do SC-005 (UTF-8 e Windows-1252, com e sem cabeçalho), lidos até as linhas interpretadas. `ImportLayoutRepositoryTests`: ida e volta com campos e opções (TPT), edição que troca os campos, exclusão que limpa as três tabelas, padrão nulo depois de excluir a categoria e a conta (FR-021, cenário 15), listagem por nome pt-BR, criação e id, paginação, contagem e página cada uma num só comando, sem N+1 nos campos (FR-022). `AddImportLayoutsMigrationTests`: o `Up()` cria as tabelas e as FKs; o `Down()` as remove sem tocar nas outras |
| WebAPI | `ImportLayoutsControllerTests`: as cinco rotas, 201 com `Location`, 404, 400 do domínio e do MVC (enum desconhecido), paginação. `ImportsControllerTests`: multipart válido (200); sem arquivo, com dois arquivos, `reading` ausente ou malformado e `accountId` inválido (400); multipart malformado e `reading` acima de 64 KB (400 com a mensagem fixa, nunca 500); `Content-Type` que não é multipart (415); o nome do arquivo não aparece na resposta; um marcador único do arquivo não aparece na resposta nem no log capturado, com uma linha inválida, um arquivo ilegível e aspas sem fechamento (SC-006); a metadata dos limites, inclusive os 64 KB do layout; um upload de 5 MB não vai para o disco, num teste que falha sem o `MemoryBufferThreshold` (SC-006). `RoutingExtensionsTests`: as rotas novas |

### Riscos

- **TPT com a coleção própria na base:** o EF Core aceita `OwnsMany` num tipo base de uma hierarquia TPT, mas a troca da lista na edição precisa ser provada pelo teste de repositório. A saída é `HasMany`, com uma entidade de campo com chave própria.
- **`MemoryBufferThreshold`:** se ele não valer para a parte do arquivo, a saída é ler o multipart com o `MultipartReader`, direto para a memória.
- **Regras de leitura numerosas:** são a maior parte dos testes, concentrados nos lotes 2 e 5.
- **Visibilidade na `Transaction`:** as regras ficam públicas, mas o comportamento não muda, e os testes atuais continuam.
- **`api.md` crescendo:** entram as rotas, o multipart e os erros da leitura. Se ele ficar longo demais, a divisão por assunto vai ao usuário na entrega.
- **Skill `scaffold-entity` desatualizada** (`ArgumentException`): fora do escopo; a correção vai ao usuário como pendência. Resolvido em `be55fbf`, antes do commit da extensão.

## Tarefas

- [X] T001 [P] Teste: `TransactionTests` com o construtor de `createdAt`
- [X] T002 Implementar: o construtor em `Transaction`, `IRepository<T>.GetExistingIdsAsync` e `ITransactionRepository.ListForDuplicateCheckAsync` (interfaces)
- [X] T003 Teste: `GetExistingIdsAsync` (categorias e contas), `ListForDuplicateCheckAsync` (filtros, pontas do período, valor impossível, ordem, um comando), ordem do lote na `ListAsync`, campos e saldos de um lote gravado (SC-002) e atomicidade do `SaveChangesAsync` (Infrastructure)
- [X] T004 Implementar: `Repository<T>.GetExistingIdsAsync` e `TransactionRepository.ListForDuplicateCheckAsync`
- [X] T005 [P] Teste: `CreateTransactionBatchUseCaseTests`
- [X] T006 Implementar: `TransactionBatch`, `CreateTransactionBatchInput`, `TransactionBatchOutput`, `BatchValidationException`, `CreateTransactionBatchUseCase` e o DI
- [X] T007 [P] Teste: `CheckTransactionBatchUseCaseTests`
- [X] T008 Implementar: `CheckTransactionBatchInput`, o item, as saídas, `CheckTransactionBatchUseCase` e o DI
- [X] T009 Teste: `GlobalExceptionHandlerTests` (lote inválido e 413), `TransactionsControllerTests` (os dois endpoints, 500 genérico, FR-014, limite de corpo) e `RoutingExtensionsTests`, seguindo o contrato
- [X] T010 Implementar: as duas traduções no `GlobalExceptionHandler` e os dois endpoints no `TransactionsController`
- [X] T011 `dotnet test` com as quatro suítes verdes e o build sem avisos novos
- [X] T012 Conferir o OpenAPI gerado (`/openapi/v1.json`) contra `contracts/transaction-batch-api.yaml` e ajustar o que divergir
- [X] T013 Medir o SC-004 num PostgreSQL descartável (sem tocar em `back/.data`), com a API em `Release`. Cenários: 10.000 e 100.000 transações em 12 meses e 20 contas; lote de 2.000 itens de uma conta em 12 meses, com metade coincidindo. Medir `POST batch` e `POST batch/duplicates` (mediana de 20 requisições, depois de 5 de aquecimento) e conferir o 413 com um corpo de 5 MB no Kestrel. Registrar os números aqui. Se a meta falhar, parar e levar as saídas do risco de escala ao usuário
- [X] T014 Atualizar os documentos vivos (obrigatória):
  - em `docs/dominio/transacao.md`:
    - uma seção "Lote" com o tudo ou nada, o limite de 2.000, a ordem do lote nos desempates e a regra de possível duplicada (conta, dia e valor, um-para-um, só aviso);
    - na regra "Categoria ou conta que não existe: `NotFoundException`", a ressalva de que, no lote, é um erro por item (400);
    - a linha "Origem";
  - em `docs/api.md`:
    - as rotas `api/transactions/batch` e `api/transactions/batch/duplicates` nas convenções;
    - em "Erros", que o lote inválido usa o `HttpValidationProblemDetails` (`ProblemDetails` com `errors`), e, na tabela, a `BatchValidationException` (400, `errors` por `items[i]`) e o 413 do corpo acima do limite;
    - em "Regras que cruzam endpoints", junto da regra de `accountId` inexistente (404), a exceção: categoria ou conta inexistente num item do lote é 400, e não 404.

As tarefas a partir do T015 são da extensão, em lotes para o `implementer`. Cada lote termina com a suíte verde (`docker compose run --rm test`, de dentro de `back/`).

### Lote 1: domínio do layout

- [X] T015 Teste: `TransactionTests` (regras públicas), `ImportLayoutFieldTests`, `DelimitedTextReadingTests` e `ImportLayoutTests` (FR-016 a FR-020, cenários 12 a 14)
- [X] T016 Implementar: as regras públicas da `Transaction`, os enums, `ImportLayoutField`, `ImportReading`, `DelimitedTextReading`, `ImportLayout`, `DelimitedTextImportLayout` e a interface `IImportLayoutRepository`
- [X] T017 Suíte verde

### Lote 2: interpretação de uma linha

- [X] T018 Teste: `ImportLineReaderTests` (FR-027 a FR-031, cenários 18, 19 e 21, casos-limite de espaços, aspas retiradas e datas)
- [X] T019 Implementar: `ImportRecord`, `ImportLine` e `ImportLineReader`
- [X] T020 Suíte verde

### Lote 3: persistência do layout

- [X] T021 Teste: `ImportLayoutRepositoryTests` e `AddImportLayoutsMigrationTests` (FR-015, FR-021 a FR-023, cenários 14 e 15)
- [X] T022 Implementar: `ImportLayoutConfiguration`, a migration `AddImportLayouts` (aplicada e revertida localmente) e `ImportLayoutRepository`, com o DI
- [X] T023 Suíte verde

### Lote 4: casos de uso do layout

- [X] T024 Teste: os testes dos cinco casos de uso do layout (FR-015, FR-016, FR-021, cenários 12 a 14)
- [X] T025 Implementar: as entradas e saídas do layout e da definição em `IO/Imports`, o mapeamento para o domínio e os cinco casos de uso, com o DI
- [X] T026 Suíte verde

### Lote 5: leitor de texto delimitado

- [X] T027 Teste: `DelimitedTextReaderTests`, com os arquivos do SC-005 e o teste de alocação do SC-008 (FR-025, FR-026, FR-033)
- [X] T028 Implementar: `IDelimitedTextReader` (Application) e `DelimitedTextReader` (Infrastructure), com o DI
- [X] T029 Suíte verde

### Lote 6: caso de uso da leitura

- [X] T030 Teste: `TransactionDuplicateMatcherTests` e `PreviewImportUseCaseTests` (FR-024, FR-026, FR-032, FR-033, cenários 16, 17, 20, 22 e 23), sem mudar os `CheckTransactionBatchUseCaseTests`
- [X] T031 Implementar: o `TransactionDuplicateMatcher` e o uso dele no `CheckTransactionBatchUseCase`, as entradas e saídas da leitura e o `PreviewImportUseCase`, com o DI
- [X] T032 Suíte verde

### Lote 7: endpoints

- [X] T033 Teste: `ImportLayoutsControllerTests`, `ImportsControllerTests` e `RoutingExtensionsTests`, seguindo `contracts/import-api.yaml` (FR-015, FR-022, FR-024, FR-033, FR-034, SC-006)
- [X] T034 Implementar: os dois controllers e o `JsonFormFieldModelBinder`
- [X] T035 Suíte verde

### Depois dos lotes (agente principal)

- [X] T036 Suíte completa verde e build sem avisos novos
- [X] T037 Conferir o OpenAPI gerado (`/openapi/v1.json`) contra `contracts/import-api.yaml` e ajustar o que divergir
- [X] T038 Medir num PostgreSQL descartável (sem tocar em `back/.data`), com a API em `Release`: o SC-007 (100.000 transações, arquivo de 2.000 linhas com conta, mediana de 20 requisições depois de 5 de aquecimento), o tempo do SC-008 (os três piores arquivos de 5 MB) e o 413 acima de 6 MB no Kestrel. Registrar em "Execução". Se uma meta falhar, parar e levar ao usuário
- [X] T039 Atualizar os documentos vivos (obrigatória):
  - criar `docs/dominio/layout-de-importacao.md`: campos, definição de leitura, regras de leitura de uma linha, exclusão dos padrões e origem;
  - em `docs/dominio/categoria.md` e `conta.md`: excluir a categoria ou a conta limpa o padrão dos layouts;
  - em `docs/dominio/transacao.md`: a leitura de um arquivo aplica as regras de campo da transação;
  - em `docs/api.md`: as rotas de importação, o multipart e os limites (64 KB no layout, 6 MB na leitura) nas convenções; a listagem de layouts por nome, na ordem alfabética da seção "Ordenação"; os campos de um layout na saída por posição crescente; os erros da leitura (400 do arquivo e do formulário, 415 e o 413 de 6 MB) na tabela; em "Regras que cruzam endpoints", que a leitura não grava nada e que a exclusão de categoria e conta limpa o padrão dos layouts; em "Compatibilidade", que as rotas de importação são aditivas.

## Execução

- **Onde os testes rodaram:** no container do SDK do .NET 10, com o código montado e o socket do Docker para o Testcontainers. No host, uma política de Controle de Aplicativo do Windows bloqueou o carregamento das DLLs de teste recém-compiladas ("Uma política de Controle de Aplicativo bloqueou este arquivo").
- **Ordem do TDD:**
  - T005, T007 e T009: os testes falharam primeiro contra os tipos com o caso de uso vazio (11, 15 e 12 falhas).
  - T001 e T003: o vermelho foi de compilação, porque as assinaturas não existiam. O filtro de data do T004 foi conferido por mutação: sem `t.Date <= end`, `ListForDuplicateCheckAsync_KeepsOnlyTheAccountsDaysAndValuesAsked` falha.
- **Captura nos testes de caso de uso:** as consultas de existência são registradas no próprio `Returns` do substituto, e não com `Arg.Do`, para não depender de como o NSubstitute conta as chamadas de configuração.
- **Ordem das rotas no `RoutingExtensionsTests`:** a ordenação do teste, sensível à cultura, põe `api/transactions/{id}` antes de `api/transactions/batch`.
- **T011:** 648 testes verdes (Domain 83, Application 216, Infrastructure 206, WebAPI 143). No build limpo, o único aviso é o CS8765 em `ValueObject.cs:18`, que já existia.
- **T012:** os schemas gerados batem com o contrato (`items`, os campos dos itens, `created` e `duplicates` com `index`, `transactionId` e `description`). O OpenAPI gerado lista só 200 em todos os endpoints do projeto, inclusive nos que respondem 201 e 204, porque nenhum controller declara `ProducesResponseType`. Os status ficam no contrato, como nas outras features, e nada foi ajustado.
- **T013 (SC-004):**
  - **Ambiente:** PostgreSQL 18 descartável numa rede Docker própria, sem tocar em `back/.data`, com as migrations aplicadas pela imagem do `migrate`. A API rodou em `Release` num container, com log em `Warning`. Os dados foram 50 categorias, 20 contas e transações espalhadas pelos 365 dias de 2026.
  - **Lote:** 2.000 itens de uma conta ao longo de 2026, embaralhados. Com 10.000 transações, 500 itens coincidem (todas as transações da conta); com 100.000, 1.000 coincidem.
  - **Medição:** mediana de 20 requisições, depois de 5 de aquecimento. Cada registro foi apagado depois de medido, para manter o total.

  | Transações registradas | `POST batch/duplicates` | `POST batch` (2.000 itens) |
  | --- | --- | --- |
  | 10.000 | 20,0 ms (máx. 63,3 ms) | 356,9 ms (máx. 507,8 ms) |
  | 100.000 | 18,9 ms (máx. 76,3 ms) | 368,0 ms (máx. 773,3 ms) |

  - **Resultado:** as metas (500 ms e 2 s) estão cumpridas, e a verificação apontou exatamente as coincidências esperadas. O índice composto não foi necessário: a consulta faz um Bitmap Heap Scan e trouxe 1.039 linhas para as 1.000 coincidências.
  - **Limite de corpo:**
    - um corpo de 6,8 MB recebeu 413 no Kestrel, com o detail fixo, e nada foi gravado;
    - o maior lote legítimo (2.000 itens com descrições de 255 caracteres acentuados, todas escapadas, e o valor máximo) tem 3,4 MB e foi registrado (201).

### Execução da extensão (T015 a T039)

- **TDD:** em cada lote, os testes vieram antes, contra um esqueleto que compila. Nos lotes 1, 3, 5, 6 e 7 o vermelho foi por asserção; nos lotes 2 e 4, por `NotImplementedException` do esqueleto. Nas regras públicas da `Transaction`, foi de compilação, porque elas eram privadas.
- **Decisões tomadas na implementação, onde a spec e o plan não fecham:**
  - **Ordem das regras da definição:** primeiro o campo (posição e formatos), depois a leitura (linhas ignoradas, campo nulo, posição repetida, data, valor e descrição) e por fim o texto delimitado (separador e colunas). No layout, o formato vem antes do nome.
  - **Casas decimais** contadas sem os zeros à direita: `42,900` vale 42,90, como a regra numérica da transação. Os parênteses só valem em volta de tudo (`R$ (1,00)` é "Valor inválido."), e a hora é cortada no primeiro espaço ou `T`.
  - **Linha em branco:** só espaço e tabulação nas pontas, como no texto da spec. O leitor (`DelimitedTextReader`) já não devolve os registros em branco: um registro por linha em branco passaria do limite de memória do SC-008.
  - **Campos do layout na saída** por posição crescente, porque o banco não guarda a ordem de envio. Isso foi registrado no contrato (`fields`) e no `api.md`.
  - **Existência dos padrões:** a categoria e a conta padrão são conferidas antes da validação do domínio, como em `CreateTransactionUseCase`. Na edição, o layout (404) vem primeiro.
  - **"As opções do texto delimitado são obrigatórias."** é uma `DomainException`, como as demais regras da definição.
  - **Obrigatórios do contrato:** `[JsonRequired]` nas entradas de `IO/Imports` e um conversor de enum sem inteiros (`ImportEnumConverter<T>`). A ausência, o número no lugar do nome e o `reading` ausente dão o 400 padrão do MVC, e não o valor padrão nem 500.
  - **Pareamento:** o `TransactionDuplicateMatcher` é registrado no DI para a leitura. O `CheckTransactionBatchUseCase` mantém o construtor e cria o próprio matcher, para os testes atuais não mudarem.
- **Desvios do plan no WebAPI:**
  - O `ValueLengthLimit` do `[RequestFormLimits]` só vale para formulários urlencoded. O filtro `ReadFormOrFail` lê o formulário antes do binding e recusa um campo de texto acima de 64 KB com "O formulário enviado é inválido.". O `reading` é lido inteiro, até o limite da requisição, antes de ser recusado.
  - Um corpo multipart cortado lança `IOException`, e não `InvalidDataException`: o filtro traduz as duas em 400. O `BadHttpRequestException` (413), que também deriva de `IOException`, passa direto para o `GlobalExceptionHandler`. A medição do T038 achou essa troca (413 virava 400), e `ImportsControllerBodyLimitTests` a cobre. O `GlobalExceptionHandler` não mudou.
  - O `MemoryBufferThreshold` vale para a parte do arquivo, e o `MultipartReader` não foi necessário. O teste do SC-006 aponta o `ASPNETCORE_TEMP` para uma pasta própria e falha sem o threshold.
- **Migration (B3):** `20261213115913_AddImportLayouts` foi aplicada, revertida até `AddAccounts` e reaplicada num `postgres:18.0` descartável. `AddImportLayoutsMigrationTests` repete o ciclo com dados. O risco do `OwnsMany` na base TPT não se confirmou.
- **T036:** 1.168 testes verdes depois do lote 7 (Domain 341, Application 274, Infrastructure 295, WebAPI 258). Com os testes do T037 e da correção do 413, a suíte final tem 1.172 (WebAPI 262), todos verdes. No build limpo, o único aviso é o CS8765 de `ValueObject.cs:18`, que já existia.
- **T037:**
  - Os layouts batem com o contrato: rotas, `ImportLayoutInput`, `ImportLayoutOutput`, a página, os enums com os nomes do contrato e os obrigatórios.
  - A saída da leitura também bate: `lines` e os campos de cada linha e da duplicada.
  - **Corrigido:** o corpo da leitura saía como `application/x-www-form-urlencoded`, com a definição achatada e sem o arquivo. O `ImportPreviewFormTransformer` (`Denarius.WebAPI/OpenApi/`, registrado por `AddOpenApiDocument` no `Program.cs`) o descreve como no contrato: `multipart/form-data`, com `file` binário, `reading` em JSON e `accountId`. `OpenApiDocumentTests` falhou antes do transformador.
  - **Mantido**, como em todo o projeto: só 200 nos status (até 2026-12-25; ver T012), `Page`/`PageSize` com maiúscula (até 2026-12-25; ver a feature 005) e os parâmetros anuláveis dos records em `required` (`defaultCategoryId`, `defaultAccountId` e `delimitedText`, como `description` em `CreateTransactionInput`).
- **T038 (SC-007, SC-008 e limites):**
  - **Ambiente:** `postgres:18.0` descartável (porta 55438, removido no fim), sem tocar em `back/.data`, com as migrations aplicadas pelo `migrate`. API em `Release` num container, com log em `Warning`. Dados: 50 categorias, 20 contas e 100.000 transações pelos 365 dias de 2026.
  - **Arquivo do SC-007:** 2.000 linhas UTF-8 da conta com 5.004 transações, embaralhadas. 1.000 são cópias de transações dela, e 1.000 não coincidem com nada.

  | Leitura | Mediana | Máximo | Resultado |
  | --- | --- | --- | --- |
  | SC-007: 2.000 linhas, com a conta (20 depois de 5) | 84,9 ms | 114,1 ms | 200; 2.000 linhas, exatamente 1.000 duplicadas |
  | 2.000 linhas, sem conta (20 depois de 5) | 11,1 ms | 31,2 ms | 200; nenhuma duplicada |
  | SC-008: uma só linha de 5 MB (10 depois de 2) | 57,5 ms | 78,2 ms | 200; "Linha incompleta." |
  | SC-008: uma linha com 2,6 milhões de colunas (10 depois de 2) | 224,7 ms | 338,3 ms | 200; "Linha com colunas a mais." |
  | SC-008: 5,2 milhões de linhas em branco (10 depois de 2) | 111,1 ms | 126,2 ms | 400; "O arquivo não tem transações." |

  - **Resultado:** as metas (500 ms e 2 s) estão cumpridas. A alocação do SC-008 ficou entre 2 e 4 vezes o tamanho do arquivo (`DelimitedTextReaderTests`).
  - **Limites no Kestrel:**
    - a leitura com 6,5 MB recebeu 413, com o detail fixo, depois da correção do filtro;
    - um arquivo de 5 MB + 1 byte, numa requisição abaixo de 6 MB, recebeu 400 "O arquivo passa de 5 MB.";
    - o layout com 70 KB recebeu 413;
    - o `Content-Type` JSON na leitura recebeu 415, sem corpo.
  - **SC-006:** depois de todas as leituras, o banco continuou com 100.000 transações e nenhum layout. Não havia arquivo temporário do ASP.NET no `/tmp` da API, e o log não tinha nenhum trecho dos arquivos.

## Alteração de 2026-12-25: descrição obrigatória e data como dia

**Spec**: cenários 13 e 24 a 28, FR-020, FR-027, FR-030, FR-035 a FR-037, SC-009 a SC-011 · **Contratos**: [import-api.yaml](./contracts/import-api.yaml) (2.0.0) e [transaction-batch-api.yaml](./contracts/transaction-batch-api.yaml) (2.0.0)

É parte de uma entrega única com as transações e os relatórios: a conferência com as regras, as decisões, os riscos e as tarefas estão no [plano das transações](../002-transacoes/plan.md#alteração-de-2026-12-25-descrição-obrigatória-e-data-como-dia).

## Alteração de 2026-12-26: aspas sem par

**Spec** (aprovada pelo usuário em 2026-12-26, como este plano): cenários 29 a 32, FR-018, FR-027, FR-038, FR-039, SC-012, SC-013 · **Contrato**: [import-api.yaml](./contracts/import-api.yaml) (2.1.0) · **Roadmap**: R29

### Conferência com as regras

- **I (testes primeiro):** cada mudança começa por um teste que falha. Nenhum teste atual muda (conferido numa cópia).
- **II (segurança):** os motivos têm no máximo números de linha, nunca o conteúdo do arquivo (FR-034).
- **III (performance):** a busca do separador no conteúdo dos campos entre aspas é a única passada a mais. O SC-007 e o SC-008 são medidos de novo.
- **B2:** compatível (FR-039). A descrição obrigatória, de 2026-12-25, saiu como exceção porque recusava dados e pedidos corretos; aqui nenhum pedido passa a ser recusado por falta de um dado. Um campo correto com dois sinais passa a vir inválido, o que é raro, e o motivo diz onde olhar. Tratar isso como compatível é parte da aprovação da spec.
- **B3:** sem migration.

### Mudanças

- **Domain:** `ImportRecord` ganha `UnpairedQuoteEnd`, a última linha do arquivo que o registro ocupa se algum campo tem aspas sem par, e nula se nenhum tem; `ImportLineReader` confere isso antes dos outros motivos.
- **Infrastructure:** `DelimitedTextReader` conta os sinais de cada campo entre aspas. Onde o campo e o registro começam e terminam não muda.
- **Application:** `PreviewImportUseCase` não descarta um cabeçalho com aspas sem par.

### Decisões

- **Dois sinais, e não toda quebra de linha entre aspas.** Uma aspa solta engole pelo menos um separador ou uma quebra e, quase sempre, para na aspa que abre outro campo, com texto depois. Um campo bem formado raramente reúne dois sinais. Recusar toda quebra de linha, a primeira ideia, foi descartado: recusaria também uma observação ou um cabeçalho de duas linhas legítimos, e não veria as colunas juntadas (cenário 30).
- **Conferido com arquivos gerados,** numa cópia: em 120.000 arquivos com aspas soltas e observações corretas de duas linhas (os da linha do Infrastructure, em "Testes previstos"), nenhum valor errado e nenhuma linha sumida sem aviso. O código atual, com os mesmos arquivos, deu 8.280 linhas com o valor errado e 26.475 sumidas. O falso alarme conhecido é um campo com quebra de linha e separador dentro: a linha vem inválida, e nada se perde sem aviso.
- **Limite conhecido:** duas aspas soltas que deixam um sinal só, uma no começo de uma coluna e outra no fim de uma seguinte. Na mesma linha (`"BAR A;TV 50"`), o valor ainda pode vir de outra coluna, se houver colunas depois dele. Entre a última coluna de uma linha e a primeira da seguinte, a segunda linha some; isso só acontece se a primeira coluna for um texto. Recusar um sinal só resolveria, mas recusaria também o uso mais comum das aspas.
- **É o primeiro motivo da ordem,** porque os outros (colunas a mais, data inválida) seriam consequência da junção.

### Testes previstos

| Projeto | O que cobre |
| --- | --- |
| Domain | `ImportLineReaderTests`: os dois motivos, antes de todos os outros, e sem avisos |
| Infrastructure | `DelimitedTextReaderTests`: os pares de sinais e cada sinal sozinho, em qualquer coluna e além delas, com CRLF, LF e CR e com o separador de dois caracteres UTF-16; os arquivos gerados, com semente fixa (SC-012): colunas de data, descrição, valor, saldo e observação, com uma aspa no começo, no meio ou no fim da descrição ou no começo da observação, sem aspas nos demais campos, com aspas só na descrição ou em todos, e com observações corretas de duas linhas |
| Application | `PreviewImportUseCaseTests`: o cabeçalho com aspas sem par vem como linha inválida, e a seguinte é lida como transação; a contagem de linhas |
| WebAPI | `ImportsControllerTests`: os cenários 29 e 30 de ponta a ponta, e o cabeçalho de duas linhas bem formado é descartado |

### Tarefas

- [X] T040 Testes da tabela acima, e ver falharem
- [X] T041 Implementar as mudanças
- [X] T042 Suíte completa e build; repetir os arquivos difíceis da revisão de 2026-12-26 e medir o SC-007 e o SC-008 num banco descartável. Resultado: 1.834 testes; nos arquivos da revisão, só mudou o que tinha aspas soltas em duas linhas; com 100.000 transações, 2.000 linhas em até 22 ms e os piores arquivos de 5 MB em até 155 ms (medianas), como antes
- [X] T043 Atualizar `docs/dominio/layout-de-importacao.md` (cabeçalho, aspas e ordem dos motivos), o `ROADMAP.md` e o `CHANGELOG.md`

## Alteração de 2026-12-26: retirada da verificação de um lote

**Spec** (aprovada pelo usuário em 2026-12-26, como este plano): cenários 8 a 11, 33 e 34, FR-009 a FR-013, FR-032, FR-040, FR-041, SC-003, SC-004, SC-014 · **Contratos**: [transaction-batch-api.yaml](./contracts/transaction-batch-api.yaml) (3.0.0) e [import-api.yaml](./contracts/import-api.yaml) (2.2.1, só o texto) · **Roadmap**: R32

O que as seções anteriores dizem da verificação (`CheckBatch`, `batch/duplicates`) é o histórico do lote e deixa de valer.

### Conferência com as regras

- **Arquitetura** (`back/AGENTS.md`)**:** o que só uma operação usa fica na pasta dela. O pareamento das duplicadas estava na raiz de `Transactions` porque tinha dois usos; com um só, vai para `Imports/Preview`.
- **B2:** **incompatível**, porque retira um endpoint sem versioná-lo. É a exceção à B2 que o usuário aprovou com a spec, em 2026-12-26. O caminho de migração é o consumidor ler o arquivo em `POST api/imports/preview`, uma vez por conta e enviando a conta; cada possível duplicada vem na linha dela (`line`, a do arquivo, a partir de 1), e não mais pela posição no lote (`index`, a partir de 0). O FR-041 diz o que fica sem verificação.
- **B3:** sem migration.
- **I (testes):** a remoção começa por dois testes que falham. Os testes que saem conferem só o endpoint; o que neles é da regra continua coberto (tabela abaixo).
- **II e III:** um endpoint a menos exposto; nenhuma consulta nova nem mais cara.

### Mudanças

- **Application:** saem `Transactions/CheckBatch/` (4 arquivos) e o registro no DI. `TransactionDuplicateMatcher` vai para `Imports/Preview/`, e o resultado dele deixa de ser o `TransactionBatchDuplicateOutput`, público, e vira o `TransactionDuplicateMatch`, interno, no mesmo arquivo.
- **WebAPI:** sai a ação `CheckBatch` do `TransactionsController`. O limite de 4 MB continua, porque o registro e a exclusão em massa o usam.
- **Domain e Infrastructure:** nada muda; a leitura usa `ITransactionRepository.ListForDuplicateCheckAsync`.
- **API:** `docs/api.md`, nas convenções dos lotes, na regra da leitura de um arquivo e em "Compatibilidade".

### Decisões

- **A consulta continua aceitando várias contas,** embora a leitura passe uma só. Restringi-la mudaria o repositório e os testes dele sem mudar o resultado.
- **O endereço retirado responde 404, e não 410.** Uma rota só para dizer que a outra saiu seria mais um endpoint para manter.
- **A regra fica escrita no contrato da importação,** que antes a citava do contrato dos lotes.

### Testes previstos

| Projeto | O que muda |
| --- | --- |
| WebAPI | Falham primeiro: `RoutingExtensionsTests`, com a lista de rotas sem `batch/duplicates`, e `TransactionsControllerTests`, com o `POST` nela respondendo 404 sem corpo (cenário 33). Saem os dois `CheckBatch_*`, a verificação dentro de `DeleteBatch_DoesNotChangeTheOtherRoutes` e os casos da rota em `BatchEndpoints_LimitTheRequestBodyTo4MB` e no `OpenApiDocumentTests` (três) |
| Application | `TransactionDuplicateMatcherTests` muda de pasta e ganha o que só os testes que saem cobriam: o sinal trocado, o dia anterior e a consulta sem contas nem valores repetidos. `CheckTransactionBatchUseCaseTests` sai |
| Infrastructure | `DeleteWithTransactionsTests` confere as possíveis duplicadas depois de excluir ou mover com o `IPreviewImportUseCase` e um arquivo, no lugar do `CheckBatch`, com as mesmas verificações |

O que os `CheckTransactionBatchUseCaseTests` cobrem e onde fica:

| Assunto | Depois |
| --- | --- |
| Coincidência, pareamento um a um e ordem | `TransactionDuplicateMatcherTests` e `PreviewImportUseCaseTests` |
| Outra conta, dia, valor ou sinal; conta inexistente | os mesmos, com os casos acrescentados |
| Linhas de saldo e inválidas antes de uma igual à registrada (cenário 34) | `PreviewImportUseCaseTests`, com um caso novo: a verificação não tinha essas linhas |
| Uma só consulta, com o período do lote | `TransactionDuplicateMatcherTests` |
| Valor que nenhuma transação pode ter, dia 31/12/9999, data com hora ou fuso | não chegam mais ao pareamento: só linhas válidas são comparadas, e a leitura só aceita anos de 1900 a 2999 e devolve um dia. A consulta continua testada com esse valor e esse dia (`TransactionRepositoryTests`) |
| Lote vazio, acima de 2.000 ou com campo ausente | deixam de existir com o endpoint; o registro tem os seus |

### Riscos

- **Consumidor desconhecido da rota:** passa a receber 404. Na API não há como saber quem a usa; o usuário confirmou a retirada.
- **Quem monta um lote sem ler um arquivo, ou muda uma linha depois de ler,** perde a verificação prévia (FR-041).

### Tarefas

- [X] T044 Testes da tabela acima: os dois do WebAPI, e vê-los falhar; e os do `Application` e do `Infrastructure`, que passam antes e depois (cenários 8 a 11, 33 e 34, FR-009 a FR-013, FR-032, FR-040)
- [X] T045 Retirar o endpoint, o caso de uso e os testes dele; mover o pareamento para `Imports/Preview`; ajustar os comentários que citam a verificação (`TransactionBatch.cs:3` e `TransactionDuplicateMatcher.cs:8`)
- [X] T046 Suíte completa e build; comparar a API de antes e de depois num banco descartável, com os arquivos da revisão de 2026-12-26 e as demais rotas (SC-014), e o OpenAPI com os dois contratos. Resultado: 1.816 testes (saíram 28 casos do `CheckBatch` e 6 da rota no WebAPI, e entraram 2); 343 pedidos às demais rotas, os arquivos da revisão e 6 leituras com possíveis duplicadas respondem o mesmo; do OpenAPI só saem a rota e os quatro schemas dela
- [X] T047 Atualizar `docs/api.md`, as skills `scaffold-entity` (cita `CheckTransactionBatchUseCase.cs:13`) e `add-use-case` (cita `TransactionBatchDuplicateOutput`), o `ROADMAP.md` e o `CHANGELOG.md` (obrigatória)

## Alteração de 2026-12-26: layouts sem campo de descrição

**Spec** (aprovada pelo usuário em 2026-12-26, como este plano): cenários 13, 25 e 26 (os dois últimos, retirados), FR-020, FR-035, FR-042, SC-009 e SC-015 · **Contrato**: [import-api.yaml](./contracts/import-api.yaml) (2.2.2, só o texto) · **Roadmap**: R33

O que as seções anteriores dizem do layout salvo sem campo de descrição é o histórico e deixa de valer.

### Conferência com as regras

- **B2:** **compatível**. Nenhum código muda, e nenhuma resposta. O contrato só deixa de avisar que o campo de descrição pode faltar na saída, o que não acontece com nenhum layout gravado.
- **B3:** sem migration. Uma que apagasse ou completasse layouts sem o campo não teria nada a fazer.
- **I (testes):** saem os seis testes de `LayoutWithoutDescriptionTests`, porque o requisito deles saiu. O que neles vale para qualquer layout continua coberto (tabela abaixo).
- **II e III:** nada muda.

### Decisões

- **A saída de um layout continua sem passar pelas regras da leitura** (`ImportReadingMapper.cs:30`). Conferi-las em cada consulta custaria trabalho sem proteger nada, e um registro ruim derrubaria a lista inteira. É a mesma escolha das outras entidades (`ImportLayoutRepositoryTests.GetByIdAsync_RowThatBreaksARuleOfTheEntity_ReturnsItAsSaved`).
- **Sem uma restrição no banco que exija o campo:** o `Domain` já impede salvar um layout sem ele, e o banco não garante as outras regras da definição.

### Testes previstos

Nenhum teste novo, porque nenhum comportamento muda. O que os testes que saem cobrem e onde fica:

| Assunto | Depois |
| --- | --- |
| Listar, consultar e excluir um layout | `ImportLayoutRepositoryTests`, `ListImportLayoutsUseCaseTests`, `GetImportLayoutUseCaseTests` e `DeleteImportLayoutUseCaseTests` |
| Recusar a edição e a leitura sem o campo | `DelimitedTextReadingTests.Constructor_NoDescriptionField_ThrowsDomainException`; no `WebAPI`, `ImportLayoutsControllerTests.Update_WithoutDescriptionField_Returns400WithTheDetail` e `ImportsControllerTests.Preview_DefinitionWithoutDescriptionField_Returns400WithTheDetail` |
| Uma edição recusada não muda o layout | `UpdateImportLayoutUseCaseTests.Execute_WithoutTheOptionsOfTheFormat_ThrowsDomainExceptionAndLeavesTheLayoutAsItWas` |
| Uma edição aceita troca os campos | `ImportLayoutRepositoryTests.SaveChanges_ChangingTheNameTheSeparatorAndTheFields_ReplacesTheOldOnes` |

### Riscos

- **Um layout gravado sem o campo por fora da API** (um script no banco, ou uma versão anterior a `076a42a` rodando sobre ele): a API ainda o devolve como está, mas o contrato não avisa mais. A cópia de segurança do banco local, de 2026-12-25, também não tem nenhum assim.

### Tarefas

- [X] T048 Retirar `LayoutWithoutDescriptionTests.cs`
- [X] T049 Suíte completa e build; comparar o OpenAPI gerado antes e depois (SC-015)
- [X] T050 Atualizar `docs/api.md` (a convenção da importação e o caminho de migração da exceção de 2026-12-25), `docs/dominio/layout-de-importacao.md` ("Definição de leitura" e "Origem", que cita o FR-035) e o `CHANGELOG.md` (obrigatória)

### Execução

- **SC-015:** o OpenAPI não foi gerado duas vezes, porque nenhum arquivo de `src/` mudou (`git diff main -- back/src` vazio): a API é a mesma.
- **Suíte:** 1.810 testes (eram 1.816), build sem avisos.
- **Revisão final** (`reviewer`, 2026-12-26): aprovada, com um achado LOW, o registro acima.
