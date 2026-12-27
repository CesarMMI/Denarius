# Plano: Paginação e ordenação de listas

**Spec**: [spec.md](./spec.md) · **Contrato comum**: [contracts/listing.yaml](./contracts/listing.yaml) (novo)

Este plano entrega só as peças comuns e o contrato comum, testados sem nenhuma lista real. Cada lista adota o padrão no plano da própria feature, usando estas peças; este plano não cita nenhuma lista nem entidade.

## Conferência com as regras

- Camadas (B1): o pedido de página e o resultado paginado são tipos de consulta no `Domain/Repositories`, ao lado dos demais tipos de consulta de repositório. Contar e paginar uma consulta, e aplicar a direção e o desempate pelo id, ficam no `Infrastructure`. O envelope de saída e a página de entrada ficam no `Application/IO`. A leitura e a validação de `page`/`pageSize` ficam no `WebAPI`, que só compõe e lê os limites do `Application`. Nenhuma regra de negócio vai para o `WebAPI`.
- Compatibilidade da API (B2): as peças sozinhas não mudam nenhum endpoint. A mudança de formato é de cada lista que adota o padrão (FR-011), registrada no plano dela.
- Migrations (B3): nenhuma. A collation `pt_br_icu` (FR-008) já existe no banco (`DenariusDbContext.PortugueseCollation`).
- Segurança (II): `page` e `pageSize` são validados com faixa antes de chegar ao caso de uso (400 pelo `[ApiController]`). O deslocamento é calculado em `long`, então a maior página aceita não estoura (cenário 2). Tudo é LINQ (`Skip`/`Take`/`CountAsync`), sem SQL montado, e nada vai para log.
- Performance (III): contagem e página são duas consultas no banco sobre a mesma consulta, já filtrada e ordenada (SC-002). Quando o deslocamento passa do total, a consulta dos itens nem é feita. O custo da contagem é o dos filtros da lista, medido no plano de cada uma.
- Dependência nova: nenhuma.

## Mudanças

- **Domínio** (`Domain/Repositories/`):
  - `Page`: `Number` e `Size`, com `Offset` em `long`, calculado como `(Number - 1) * Size`. O construtor recusa número menor que 1 e tamanho fora de 1 a `MaxSize` com `ArgumentOutOfRangeException`, porque um valor inválido aqui é erro de programação: a entrada externa já foi validada na API. Também traz as constantes `DefaultSize` (10) e `MaxSize` (100).
  - `PagedResult<T>`: `Items` (`IReadOnlyList<T>`) e `Total` (`int`), com um `Map` para converter os itens.
- **Aplicação** (`Application/IO/`):
  - `PageInput`: `Number` (padrão 1) e `Size` (padrão `DefaultSize`), com `ToPage()`. Repete as constantes `DefaultSize` e `MaxSize` a partir das do `Page`, para o `WebAPI` não ler o `Domain`.
  - `PagedOutput<T>`: `Items` e `Total`, serializado como `{ items, total }`, com `From(PagedResult<TSource>, Func<TSource, T>)`.
- **Infraestrutura** (`Infrastructure/Repositories/`):
  - `QueryablePagingExtensions.ToPagedResultAsync(this IQueryable<T>, Page)`: faz `CountAsync` e, só se `Offset < total`, `Skip((int)Offset).Take(Size).ToListAsync()`. O deslocamento cabe em `int` sempre que é menor que o total. A contagem refaz a consulta recebida, inclusive as junções que ela tiver.
  - `QueryableOrderingExtensions`:
    - `OrderBy(key, ascending)` e `ThenBy(key, ascending)`, que aplicam a direção;
    - `ThenById(idSelector)`, o último desempate do FR-007, sempre crescente, que serve também a projeções anônimas.
- **API** (`WebAPI/Listing/`):
  - `PageQuery`: classe com as propriedades `Page` (`[Range(1, int.MaxValue)]`, padrão 1) e `PageSize` (`[Range(1, PageInput.MaxSize)]`, padrão `PageInput.DefaultSize`), ligada por `[FromQuery]`, mais `ToInput()`. É uma classe com propriedades, e não um record posicional, para o MVC ligar `page` e `pageSize` pelas propriedades e manter os padrões quando ausentes.
  - A validação do `[ApiController]` responde 400 aos valores fora da faixa e aos que não são inteiros (FR-004).
  - **Campo de ordenação definido** (FR-006): o binding de enum do MVC já recusa tanto um nome desconhecido quanto um número fora do enum (`orderBy=99`), com 400 pela validação do `[ApiController]`. Basta a lista declarar o `orderBy` como o seu enum. Esta feature verifica isso com um controller de teste.
- **Contrato** (`contracts/listing.yaml`): os parâmetros `page`, `pageSize` e `asc`, as regras de `orderBy` (descrição, porque o enum é de cada lista) e o schema `PagedList`, com `items` (array, especializado por cada lista via `allOf`) e `total`. Os contratos das listas o referenciam por `$ref` relativo.

## Decisões

- **Duas consultas (contagem e página)**, e não uma com `COUNT(*) OVER()`: o EF traduz as duas sem SQL próprio, inclusive sobre projeções com subconsultas correlacionadas. A alternativa exige SQL bruto.
- **Uma só consulta de entrada**, e não uma consulta de contagem separada: a contagem refaz as junções que a ordenação exigir. É mais simples, e o custo fica visível na meta de desempenho de cada lista. Se uma meta não for cumprida por isso, a sobrecarga com uma consulta de contagem própria é o primeiro passo.
- **Tipos no Domain e no Application separados** (`PagedResult` e `PagedOutput`), seguindo a separação já usada entre os tipos de consulta do `Domain` e os inputs e outputs do `Application`: o `Application` expõe o formato público, e o `Domain`, a consulta.
- **Desempate pelo id sempre crescente**, em qualquer direção: isso basta para a ordem total, e inverter o id com a direção não traz ganho.
- **Validação da faixa na API, por atributos**, e não no caso de uso: é o mecanismo de validação de parâmetros que a API já usa, com o 400 padrão do MVC documentado no `api.md`. O `Page` do Domain ainda recusa valores inválidos, como rede de segurança.
- **Página além do total sem consulta de itens**: evita um `OFFSET` enorme e o estouro de `int` no `Skip`.
- **Ordenação: só o mecanismo é comum.** O campo, o padrão e os desempates intermediários são de cada lista (FR-006), então o `orderBy` continua sendo um enum de cada controller. Comum é a direção, o desempate final pelo id e a collation `pt_br_icu`, que já é compartilhada.
- **Testes sem lista real:** os testes de infraestrutura usam um `DbContext` de teste, com uma entidade de teste (id, texto e número) criada no PostgreSQL do Testcontainers. A collation `pt_br_icu` é criada no próprio teste, como a migration faz. Assim, as peças são verificadas sem depender de nenhuma entidade do domínio.

## Testes previstos

| Camada | Testes |
| --- | --- |
| Domain | `PageTests`: `Offset` (inclusive com `int.MaxValue` e 100, sem estouro), padrões, número < 1 e tamanho fora de 1 a 100 recusados (FR-001); `PagedResultTests`: `Map` mantém o total e a ordem |
| Application | `PageInputTests`: padrões 1 e 10, constantes iguais às do `Page` e conversão em `Page`; `PagedOutputTests`: `From` converte os itens, mantém o total e serializa como `{ items, total }` (FR-002) |
| Infrastructure | `QueryablePagingExtensionsTests` (Testcontainers, `DbContext` de teste): página do meio, última página parcial, página além da última e a maior aceita, vazias e com o total (FR-002, FR-003, cenários 1 e 2); total igual em todas as páginas; percorrer todas as páginas dá a lista completa sem repetição nem omissão (SC-001); o SQL dos itens, capturado por um `DbCommandInterceptor` de teste, tem `LIMIT`/`OFFSET`, e a página além do total não executa a consulta dos itens (SC-002). `QueryableOrderingExtensionsTests`: direção nos dois sentidos; empate total desfeito pelo id crescente e estável entre páginas (FR-007, cenário 5); "agua, Agua, água, Água, Banana" com a collation (FR-008, cenário 6) |
| WebAPI | `PageQueryTests` (TestServer com um controller de teste, com `PageQuery` e um `orderBy` de enum de teste): sem parâmetros → 1 e 10; `page=0`, `page=2147483648`, `pageSize=0`, `pageSize=101`, `page=abc` → 400 `ProblemDetails`; `page=2147483647&pageSize=100` aceito; `orderBy=invalid` e `orderBy=99` → 400 (FR-001, FR-004, FR-006, cenários 3, 4 e 7) |

O SC-003 (uma lista nova sem mudar esta feature) é verificado na revisão final: os planos de adoção só usam as peças públicas daqui, e nenhum arquivo desta pasta nem das peças comuns muda neles.

## Riscos

- **Mudança de página entre requisições:** uma inclusão ou exclusão entre duas páginas desloca os itens (paginação por deslocamento). É aceito; o cursor está fora de escopo.
- **Custo da contagem:** a contagem refaz os filtros e as junções. O custo de cada lista é medido no plano dela, pela meta de desempenho dela.

## Tarefas

- [X] T001 [P] Teste: `PageTests` e `PagedResultTests` (Domain)
- [X] T002 Implementar: `Page` e `PagedResult<T>` em `Domain/Repositories/`
- [X] T003 [P] Teste: `PageInputTests` e `PagedOutputTests` (Application)
- [X] T004 Implementar: `PageInput` e `PagedOutput<T>` em `Application/IO/`
- [X] T005 Teste: `DbContext` e entidade de teste, `QueryablePagingExtensionsTests` e `QueryableOrderingExtensionsTests` (Infrastructure)
- [X] T006 Implementar: `QueryablePagingExtensions` e `QueryableOrderingExtensions`
- [X] T007 Contrato: `contracts/listing.yaml` (1.0.0), antes dos testes da API
- [X] T008 Teste: `PageQueryTests` (WebAPI), com o controller de teste
- [X] T009 Implementar: `WebAPI/Listing/PageQuery`
- [X] T010 `dotnet test` com as quatro suítes verdes e o build sem avisos novos
- [X] T011 Atualizar os documentos vivos (obrigatória): conferir as seções "Paginação" e "Ordenação" do `docs/api.md` (já escritas na spec) contra o que foi entregue, inclusive a faixa de `page`, o `orderBy` não definido e a linha de parâmetro inválido na tabela de erros; no `back/AGENTS.md` (Restrições técnicas, Performance), acrescentar a regra genérica de que listas paginam, contam e ordenam no banco, com ordem total, sem citar entidade; `docs/dominio/`: nada, porque nenhuma entidade muda

## Execução

- **`orderBy` fora do enum:** a revisão do plan supôs que o binding aceitava `orderBy=99` e propôs `[EnumDataType]`. A mutação em T008 mostrou que, sem o atributo, `PageQueryTests.List_InvalidParameter_Returns400NamingIt` com `orderBy=99` já responde 400. O atributo não foi adotado. As listas mantêm o teste `orderBy=99` como garantia.
- **Captura do SQL (SC-002):** feita com `LogTo` no `ListingDbFixture`, como o `PostgreSqlFixture` já faz, e não com um `DbCommandInterceptor`.

## Alteração de 2026-12-25: nomes dos parâmetros nos erros e no OpenAPI

**Spec**: FR-012, FR-013, cenário 8, SC-004 · **Contrato**: [contracts/listing.yaml](./contracts/listing.yaml) (2.0.0)

### Conferência com as regras

- Camadas (B1): muda só o `WebAPI`. O `PageInput`, no `Application`, continua sem saber da consulta HTTP.
- Compatibilidade da API (B2): **incompatível** para quem lê as chaves `Page` e `PageSize` de `errors`, que passam a `page` e `pageSize`. Vale para as quatro listas que recebem um `PageInput`. Exceção à B2 aprovada pelo usuário em 2026-12-25: sai sem versionar as rotas, e o caminho de migração é o consumidor ler as chaves novas. O status, o formato do erro e os parâmetros aceitos não mudam.

### Mudanças

- **API**: `CamelCaseQueryMetadataProvider` deixa de pular as propriedades declaradas em `PageInput`. O OpenAPI e as mensagens usam os mesmos metadados e mudam junto.

### Decisões

- **Mudar o código, e não o contrato:** o contrato, o `docs/api.md` e os outros parâmetros já usam camelCase; `Page` e `PageSize` eram o nome das propriedades em C#.
- **Tratada como incompatível**, embora o contrato 1.0.0 não dissesse quais eram as chaves: um consumidor pode ter se baseado na resposta real.
- **Só o contrato comum muda de versão:** os contratos das listas não dizem quais são as chaves; a regra fica no `listing.yaml` e no `docs/api.md`, que elas seguem.
- **O texto padrão do MVC fica como está:** com `page=` ou `orderBy=99`, ele não cita parâmetro nenhum ("The value '99' is invalid."). A chave basta para saber qual é.

### Testes previstos

| Camada | Testes |
| --- | --- |
| WebAPI | Em cada uma das quatro listas paginadas, `page=0`, `page=`, `page=abc`, `pageSize=101` e `pageSize=abc` devolvem exatamente a chave `page` ou `pageSize`, e nenhum texto diz `Page` ou `PageSize` (FR-012). Em contas e em categorias, `orderBy=x` e `asc=x` devolvem exatamente a chave `orderBy` ou `asc`, como o teste de transações já confere; a lista de layouts não recebe esses dois. `Page=2&PageSize=25` continua aceito, também testado nas listas reais: o controller de `PageInputBindingTests` fica fora do alcance do `CamelCaseQueryMetadataProvider`. `OpenApiDocumentTests.QueryParameters_HaveTheNamesAndTheDefaultsOfTheContract`: os nomes passam a `page` e `pageSize`, com os mesmos padrões (SC-004) |

`TransactionsControllerTests.List_InvalidQueryParameter_KeepsTheNameOfTheErrorOfTheContract` e o teste do OpenAPI registram hoje `Page` e `PageSize`; os valores esperados mudam com o FR-012.

### Tarefas

- [X] T012 Teste: chaves e textos dos erros de `page` e `pageSize` nas quatro listas, chaves de `orderBy` e `asc` em contas e categorias (já corretas hoje, só faltava o teste), nomes sem diferenciar maiúsculas na consulta e nomes no OpenAPI, vistos falhar (FR-012, SC-004)
- [X] T013 Implementar: `CamelCaseQueryMetadataProvider` sem a exceção do `PageInput`
- [X] T014 Suíte completa verde, build sem avisos e nenhuma migration pendente
- [X] T015 Atualizar os documentos vivos (obrigatória): em `docs/api.md`, a chave dos erros de parâmetro nas seções "Paginação" e "Erros" e a exceção em "Compatibilidade"
