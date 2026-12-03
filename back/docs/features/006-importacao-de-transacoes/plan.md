# Plano: Importação de transações

**Spec**: [spec.md](./spec.md) · **Contrato**: [contracts/transaction-batch-api.yaml](./contracts/transaction-batch-api.yaml) (1.0.0, novo)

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

