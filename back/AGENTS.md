# Denarius — back

API REST em .NET 10 (`net10.0`), com Clean Architecture, EF Core (code-first) e PostgreSQL (Npgsql). Este arquivo acrescenta as regras específicas do back às do [`AGENTS.md`](../AGENTS.md) da raiz (TDD, segurança, performance, contrato da API e fluxo de trabalho).

## Arquitetura

Quatro projetos em `src/`, com dependências em um só sentido:

- `Denarius.Domain`: entidades, value objects e as interfaces dos repositórios das entidades. Não depende de outro projeto nem de pacote de terceiros.
- `Denarius.Application`: casos de uso, seus contratos de entrada e saída e as interfaces do resto que eles precisam da infraestrutura: as consultas das listagens e dos relatórios (`IAccountQueries`, `IReportQueries`) e I/O externo (`IDelimitedTextReader`). Depende só do `Domain`.
- `Denarius.Infrastructure`: persistência com EF Core, repositórios, consultas de leitura e migrations. Depende do `Domain` e do `Application`.
- `Denarius.WebAPI`: controllers, middleware, CORS e composição por injeção de dependência. Depende do `Application` e do `Infrastructure`.

No `Domain` e no `Application`, as pastas e os namespaces seguem o contexto (`Accounts`, `Categories`, `Transactions`, `Imports` e, no `Application`, `Reports`), e não o tipo do arquivo; o que vários contextos usam fica em `Shared`. No `Application`, cada operação tem a sua pasta (`Transactions/Create`), com o caso de uso, a interface e os tipos de entrada e saída dela; o que várias operações do contexto usam fica na raiz dele. Os testes desses dois projetos seguem a mesma estrutura.

Cada um tem o seu projeto xUnit em `tests/` (`Denarius.Domain.Tests`, `Denarius.Application.Tests`, `Denarius.Infrastructure.Tests` e `Denarius.WebAPI.Tests`). O `Denarius.WebAPI.Tests` usa `Microsoft.AspNetCore.TestHost` para testes de integração, e o `Denarius.Infrastructure.Tests` testa os repositórios e as migrations num PostgreSQL descartável (Testcontainers), por isso o `dotnet test` exige o Docker em execução.

## Princípios

### B1. Camadas

- O código fica na camada da sua responsabilidade, e nenhuma camada é pulada: um controller não usa tipos do `Infrastructure`, e o `Domain` não ganha dependências.
- O que os casos de uso precisam da infraestrutura é declarado como interface, e o `Infrastructure` a implementa. A interface do repositório de uma entidade fica no `Domain`; as das consultas das listagens e dos relatórios e a de I/O externo ficam no `Application`, no contexto que as usa.
- O `WebAPI` só compõe e expõe: regra de negócio fica no `Domain` ou no `Application`.

_Por quê:_ as camadas mantêm a regra de negócio testável isoladamente e a infraestrutura substituível.

### B2. Compatibilidade da API

- Rotas, DTOs, status codes e o formato de erro (`ProblemDetails`) continuam compatíveis com os consumidores atuais (princípio IV da raiz).
- Mudança incompatível (endpoint removido ou renomeado, formato alterado, semântica de status code diferente) só sai com versionamento e caminho de migração documentados. Adições compatíveis, como um endpoint novo ou um campo opcional, não pedem nova versão.
- Todo contrato novo ou alterado é documentado em `docs/features/NNN-nome/contracts/`, e a convenção ou regra que vale para vários endpoints entra em `docs/api.md`. Os dois dizem o que vale hoje, sem contar as versões: o `version` do contrato sobe a cada mudança, e a primeira casa, quando ela é incompatível.
- Uma exceção a esta regra, aprovada pelo usuário, fica no `plan.md` ou no relatório do bug, com a data e o caminho de migração.
- O back não cita o front nem outro consumidor concreto, nem nos documentos: fala só de "o consumidor". O efeito de uma mudança no front fica na spec e no plan do front.

_Por quê:_ a API é o único ponto de integração com quem a consome; uma quebra não coordenada derruba o consumidor sem aviso.

### B3. Migrations reversíveis

- Toda migration em `Denarius.Infrastructure/Migrations` tem um caminho de volta verificado: um `Down()` que desfaz o `Up()` ou, quando isso não é possível (por exemplo, numa transformação destrutiva de dados), um procedimento manual documentado junto da migration.
- Migration com rollback não verificado não é entregue.

_Por quê:_ o Denarius guarda dados financeiros; sem um rollback revisado, um deploy ruim vira perda de dados.

## Restrições técnicas

- **Performance**: consultas de leitura com `AsNoTracking()`; filtros, agrupamentos e somas traduzidos para SQL, como no `ReportQueries`; índice, criado por migration, para colunas usadas em filtros frequentes; I/O assíncrono de ponta a ponta. Listas paginadas e ordenadas contam, ordenam e paginam no banco, com ordem total (o id por último), usando as peças comuns de paginação e ordenação (`ToPagedResultAsync`, `ThenById`) e as regras de `docs/api.md`. A busca por texto ignora maiúsculas e acentos (`unaccent`), e a ordem alfabética é a pt-BR (collation `pt_br_icu`), como no `CategoryQueries`.
- **Segurança**: CORS só com as origens da seção `Cors` do `appsettings` de cada ambiente; exceções passam pelo `GlobalExceptionHandler`, e um erro inesperado responde 500 com mensagem genérica; `UseHttpsRedirection` fora de desenvolvimento; segredos locais em user-secrets (o `Denarius.WebAPI` já tem `UserSecretsId`).

## Documentos de domínio

Cada entidade tem o seu documento em `docs/dominio/<entidade>.md`, e cada value object, em `docs/dominio/objetos-de-valor/<nome>.md`. Eles dizem o que o objeto é, e não o que o sistema faz com ele:

| A regra… | Fica em |
| --- | --- |
| vale sempre para o objeto, sem API e sem tela | documento da entidade ou do value object |
| é uma relação que nunca pode se romper (toda transação tem conta e categoria) | documento da entidade que guarda a referência |
| é uma escolha do usuário ou um passo de uma operação (listar, importar, excluir ou mover em conjunto) | spec da feature |
| é formato, parâmetro ou status | `docs/api.md` e `contracts/` |

- Um documento só cita outra entidade quando a regra depende dela: a conta cita a transação, porque o saldo é a soma delas, mas não a categoria.
- A regra de um value object fica só no documento dele; as entidades que o usam apontam para lá.

## Ambiente local (Docker)

De dentro de `back/`, `docker compose up` sobe o PostgreSQL (`localhost:5433`, porta configurável por `DB_PORT`), aplica as migrations no serviço `migrate` e sobe a API com hot reload em `http://localhost:5276`. Os dados do banco ficam em `back/.data/` (fora do git), e os artefatos de build num volume (`ArtifactsPath`), e não em `bin/` e `obj/` do código montado.

## Testes e verificação

De dentro de `back/`:

- `docker compose run --rm test`: as quatro suítes passam, e comportamento novo ganha teste no projeto de testes da camada correspondente. O serviço `test` roda o `dotnet test` no container, com o mesmo SDK da API, porque há máquinas que bloqueiam no host os DLLs de teste recém-compilados; argumentos extras vão para o `dotnet test` (por exemplo, `--filter`). Ele tem um perfil próprio e fica fora do `docker compose up`. É só de desenvolvimento: o socket do Docker montado para o Testcontainers dá ao código de teste o controle do Docker do host, então ele roda só código do repositório, e os testes novos passam pela revisão antes de entrar.
- Mudou um controller ou DTO: a entrega diz se a mudança é aditiva ou incompatível e, se for incompatível, como foi versionada.
- Criou uma migration: um teste em `Denarius.Infrastructure.Tests/Migrations` verifica o `Up()` e o `Down()`, com linhas gravadas antes da mudança. O banco local (`back/.data/`) tem dados reais e não serve para testar: ele só recebe a migration na entrega, com cópia de segurança e a aprovação do usuário. Como o `docker compose up` aplica sozinho as migrations pendentes, uma branch com migration nova roda no `compose.uso.yaml` da raiz até lá.
- Mudou o domínio ou a API de forma permanente: atualize `docs/dominio/` (ver "Documentos de domínio") e `docs/api.md` (tarefa obrigatória do `plan.md`).
