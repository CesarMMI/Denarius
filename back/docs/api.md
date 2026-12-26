# API

O que o OpenAPI gerado não diz. Rotas, parâmetros, schemas e status de cada endpoint estão no OpenAPI da própria API, servido em desenvolvimento por `app.MapOpenApi()` (`/openapi/v1.json`, em `Denarius.WebAPI/Program.cs`). Os contratos históricos de cada feature ficam em `docs/features/*/contracts/`. Este arquivo guarda as convenções e as regras que valem para vários endpoints, e é o ponto de partida do que um consumidor pode supor (princípio IV do `AGENTS.md` da raiz).

## Convenções

- **Rotas** em `api/<recurso>`, em camelCase (`CamelCaseRouteTransformer`): `api/accounts`, `api/categories`, `api/transactions`, `api/reports/expensesByCategory`.
- **Enums** nos parâmetros de consulta e no JSON pelo nome público, em camelCase: o tipo da transação é `all`, `in` ou `out`; o formato de um layout de importação, `delimitedText`. Nos enums da importação, um número no lugar do nome é recusado (400, com a validação padrão do MVC).
- **Mês** é sempre `yyyy-MM` (`2026-09`), no tipo `YearMonth`. Um mês malformado é recusado na ligação do parâmetro, antes de qualquer caso de uso.
- **Mês nas listagens** (`dateRef`, em `accounts`, `categories` e `transactions`): é uma data; só o ano e o mês dela valem. Em `accounts`, sem ele vale o mês atual (`America/Sao_Paulo`); nas outras, sem ele não há filtro de mês.
- **Dinheiro** é decimal exato. Valores projetados e percentuais saem arredondados para duas casas.
- **Datas de transação** são dias do calendário, sem hora nem fuso, e saem como `AAAA-MM-DD` (`2026-01-01`). Na criação, na edição e nos lotes, vale o dia como escrito, e a hora e o fuso, se houver, são ignorados: `2026-01-01`, `2026-01-01T23:59:59`, `2026-01-01T00:00:00Z` e `2026-01-01T23:00:00-03:00` são todos o dia 1º. O mês padrão dos relatórios e o "hoje" usam `America/Sao_Paulo`.
- **Listas** paginadas e ordenadas seguem as seções [Paginação](#paginação) e [Ordenação](#ordenação); o OpenAPI diz quais listas são paginadas e por quais campos cada uma ordena.
- **Caractere nulo** (U+0000) é recusado (400) no nome de uma conta, categoria ou layout, na descrição de uma transação e no texto buscado nas listas (`name` e `description`), com o motivo ("O texto da busca tem um caractere inválido.", na busca). Nesses campos, os outros caracteres de controle são aceitos.
- **Cor** da categoria e da conta é `#RRGGBB` em maiúsculas, em qualquer endpoint que a devolva. Os formatos aceitos na entrada estão em [cor](dominio/objetos-de-valor/cor.md).
- **Lotes** de transações: `POST api/transactions/batch` (registro), com o corpo `{ "items": [...] }`, e `POST api/transactions/batch/delete` (exclusão em massa), com o corpo `{ "ids": [...] }` e a resposta 200 `{ "deleted": n }`. Os dois aceitam de 1 a 2.000 elementos (os repetidos contam) e no máximo 4 MB. As regras estão nas specs [006-importacao-de-transacoes](features/006-importacao-de-transacoes/spec.md) (registro) e [002-transacoes](features/002-transacoes/spec.md) (exclusão).
- **Importação:** os layouts em `api/imports/layouts` (listagem, consulta por id, criação, edição e exclusão, com o corpo JSON de até 64 KB) e a leitura de um arquivo em `POST api/imports/preview`. A leitura é `multipart/form-data`: uma parte `file` (exatamente um arquivo, de até 5 MB), uma parte `reading` com o JSON da parte de leitura de um layout e `accountId`, opcional; a requisição inteira tem até 6 MB. O `reading` de um layout salvo vai à leitura sem transformação, e os campos dele saem por posição crescente. Um layout salvo antes de a descrição ser obrigatória pode vir sem o campo de descrição: ele é devolvido como foi salvo, e a leitura e a edição o recusam (400) até o campo ser informado. As regras da definição estão em [layout de importação](dominio/layout-de-importacao.md), e as da leitura de um arquivo, na spec [006-importacao-de-transacoes](features/006-importacao-de-transacoes/spec.md).

## Paginação

Vale para toda lista paginada (feature [005-paginacao-e-ordenacao](features/005-paginacao-e-ordenacao/spec.md)).

- **Parâmetros** opcionais na consulta: `page`, de 1 a 2147483647, e `pageSize`, de 1 a 100. Sem eles, valem `page=1` e `pageSize=10`.
- **Resposta**: um envelope `{ "items": [...], "total": n }`. `items` são os itens da página, na ordem pedida, e `total` é a quantidade de itens que atendem a todos os filtros, somando todas as páginas. O total não depende da página pedida.
- **Página além da última**, inclusive a maior aceita: `items` vazio, `total` correto e status 200.
- **Parâmetros inválidos** (`page` ou `pageSize` fora da faixa ou valor que não seja um número inteiro): 400, com a validação padrão do MVC e a chave `page` ou `pageSize` em `errors`.
- **Ordem**: a página respeita a [ordenação](#ordenação), que é total; assim, para os mesmos dados, filtros e ordem, cada item aparece em exatamente uma página.
- **Na fonte**: filtros, ordenação, contagem e paginação acontecem no banco; a API não carrega a lista inteira para devolver uma página.
- **Lista completa**: um consumidor que precise de todos os itens percorre as páginas com `pageSize=100` até chegar ao `total`.

## Ordenação

Vale para toda lista ordenável (feature [005-paginacao-e-ordenacao](features/005-paginacao-e-ordenacao/spec.md)).

- **Parâmetros** opcionais na consulta: `orderBy`, o campo, em camelCase (o binding não diferencia maiúsculas), entre os que a lista oferece, e `asc`, a direção (`true` ou `false`). O padrão de cada um é definido pela lista.
- **Campo desconhecido** (inclusive um número fora do enum da lista) ou direção inválida: 400, com a validação padrão do MVC.
- **Ordem total**, em toda lista paginada ou ordenável: depois do campo pedido (ou da ordem padrão) e dos desempates da própria lista, o identificador desempata, em ordem crescente.
- **Ordem alfabética** de textos: a do português do Brasil, igual em qualquer ambiente (collation `pt_br_icu`). Compara-se primeiro sem acentos e sem diferenciar maiúsculas; depois, a letra sem acento vem antes da acentuada; por fim, a minúscula vem antes da maiúscula.
- **Ordem fixa**: a listagem de layouts de importação não tem `orderBy` nem `asc`; ela ordena pelo nome (ordem alfabética), depois pela data de criação e pelo id, todos crescentes.
- **Na fonte**: a ordenação acontece no banco, inclusive por somas e contagens.

## Erros

O formato é `ProblemDetails` (`GlobalExceptionHandler`). Um lote com itens inválidos usa o `HttpValidationProblemDetails`, o mesmo formato da validação do MVC: um `ProblemDetails` com `errors`, cujas chaves são as posições na lista (`items[i]` nos lotes de transações, `ids[i]` na exclusão em massa, a partir de 0) e cujos valores são os motivos. Para um parâmetro da consulta, a chave é o nome dele no contrato, em camelCase (`page`, `orderBy`).

| Origem | Status | `detail` |
| --- | --- | --- |
| `NotFoundException` (conta, categoria, transação ou layout de importação inexistente) | 404 | a mensagem da exceção |
| `DomainException` (regra de domínio violada) | 400 | a mensagem da exceção, em português |
| `BatchValidationException` (lote com itens inválidos) | 400 | "O lote tem itens inválidos.", com `errors` por item |
| Exclusão em massa sem `ids`, com a lista vazia ou com mais de 2.000 ids (`AppException`) | 400 | "O lote deve ter de 1 a 2.000 identificadores." |
| `AppException` | 400 | a mensagem da exceção |
| Leitura de um arquivo recusada: sem o arquivo, com mais de um, acima de 5 MB, não legível, com aspas sem fechamento, sem transações ou com mais de 2.000 (`AppException`) | 400 | o motivo, no máximo com o número da linha; nunca o conteúdo nem o nome do arquivo |
| Formulário multipart malformado ou com um campo de texto acima de 64 KB, na leitura de um arquivo | 400 | "O formulário enviado é inválido." |
| `Content-Type` que não é `multipart/form-data`, na leitura de um arquivo | 415 | sem corpo |
| Corpo acima do limite do endpoint (`BadHttpRequestException` de 413): 4 MB nos lotes, 64 KB nos layouts de importação, 6 MB na leitura de um arquivo | 413 | "O corpo da requisição passa do tamanho permitido." |
| Qualquer outra exceção | 500 | "Ocorreu um erro inesperado.", sem detalhes internos |
| Parâmetro inválido na ligação do MVC (id da rota que não é um UUID, mês malformado, `months` fora de 1 a 24, `page` ou `pageSize` fora da faixa; na leitura de um arquivo, `reading` ausente ou com JSON inválido) | 400 | validação padrão do MVC |
| `deleteTransactions` ou `moveTransactionsTo` repetido ou sem valor, na exclusão de uma conta ou de uma categoria | 400 | validação padrão do MVC, com "Informe um só valor em moveTransactionsTo." (ou `deleteTransactions`) na chave do parâmetro |
| Corpo JSON que não pode ser lido: malformado, campo do tipo errado, valor fora de um enum ou, nos layouts de importação, campo obrigatório ausente | 400 | validação padrão do MVC, com "O JSON enviado é inválido." na chave do campo (`$.name`, `$.items[0].value`) ou, se falta um campo, na do objeto em que ele falta (`$`, `$.reading`) |

O OpenAPI declara em cada endpoint os status desta tabela que ele pode devolver, menos o 500, que vale para todos. No 400, `errors` só vem quando o motivo é por parâmetro ou por item. Também ficam fora do OpenAPI as respostas que o framework dá antes do endpoint: 415 a um corpo que não é JSON, 405 a um método que a rota não tem e 404 a uma rota que não existe.

## Regras que cruzam endpoints

- Excluir uma categoria ou uma conta com transações pede uma escolha: `deleteTransactions=true` as exclui junto, e `moveTransactionsTo={id}` as move para outra categoria ou conta. Sem a escolha, a exclusão é recusada (400), porque toda [transação](dominio/transacao.md) pertence a uma conta e a uma categoria existentes.
  - A escolha vale para todas as transações, de qualquer data, é definitiva e é tudo ou nada. Mover muda só a conta ou a categoria da transação e o `updatedAt`.
  - Um destino inexistente é 400, e não 404: o 404 só diz que a categoria ou a conta a excluir não existe.
  - Excluída, a categoria ou a conta sai dos layouts de importação que a têm como padrão, que continuam existindo sem ele, também quando as transações são movidas.
- A leitura de um arquivo (`POST api/imports/preview`) não grava nada: nem transações, nem o arquivo, que fica só na memória e não vai para o disco nem para os logs. O registro continua sendo `POST api/transactions/batch`, e as possíveis duplicadas, que só vêm com `accountId`, seguem a spec [006-importacao-de-transacoes](features/006-importacao-de-transacoes/spec.md) (FR-009 a FR-011).
- Toda transação tem descrição, categoria e conta. No `POST` e no `PUT` de `api/transactions`, `description` ausente, vazia ou só com espaços é recusada (400), e `categoryId` e `accountId` são obrigatórios (ausente ou vazio: 400; inexistente: 404). O OpenAPI mostra a `description` da entrada como anulável, porque a ausência é recusada pela regra, com a mensagem dela, e não pela validação do MVC. Num lote, categoria ou conta inexistente é um erro do item (400), e não 404, porque o recurso pedido é o lote.
- O saldo de uma conta é sempre a soma das transações dela e não pode ser informado. `api/accounts` devolve três saldos do mês pedido: ao fim do mês (com as transações futuras do mês), o movimento do mês e o de hoje.
- As respostas do `POST` e do `PUT` de uma conta ou de uma categoria trazem só o que é dela: `id`, `createdAt`, `updatedAt`, `name` e `color`. O que vem das transações (os saldos, a contagem e o `canDelete`) está só na listagem.
- Os relatórios leem só os meses que cobrem e fazem as somas no banco. Mês sem movimentação devolve zeros ou listas vazias, nunca erro (salvo o relatório que precisa de meses fora do calendário, de `0001-01` a `9999-12`, que responde 400 com o motivo).
- O relatório "transações do mês" devolve todas as transações do mês, da data mais recente para a mais antiga (na mesma data, a registrada por último primeiro), com o valor em módulo e o tipo à parte, e com a cor atual da categoria.
- "Despesas por categoria" lista as 7 maiores individualmente e soma o resto numa entrada final "Outras", sem identificador nem cor, quando há mais de 8 categorias com despesa.
- "Receitas vs despesas" cobre 12 meses por padrão, de 1 a 24, terminando no mês pedido e incluindo os meses zerados.

## Compatibilidade

- Mudanças são aditivas por padrão: endpoint novo ou campo novo e opcional não pedem versão.
- Remover ou renomear endpoint, mudar um formato ou a semântica de um status é incompatível, e só sai com versionamento e caminho de migração (B2 do `AGENTS.md` do back).
- **Exceção registrada:** o envelope da [paginação](#paginação) nas listas de contas (2.0.0), categorias (2.0.0) e transações (3.0.0) saiu sem versionar as rotas, por decisão do usuário em 2026-11-13 (features 001-categorias, 002-transacoes e 004-contas). O caminho de migração é o consumidor ler `items` e, se precisar da lista completa, percorrer as páginas.
- **Exceção registrada:** a obrigatoriedade de `accountId` nas transações (contrato de transações 2.0.0, feature [004-contas](features/004-contas/plan.md)) saiu sem versionar a rota, por decisão do usuário em 2026-11-10. O caminho de migração é o consumidor passar a enviar `accountId`; até lá, ele não consegue criar nem editar transações.
- **Exceção registrada:** a transação com `categoryId` ausente ou vazio passou de 404 a 400 (contrato de transações 4.0.0, [categoria-vazia-responde-404](bugs/categoria-vazia-responde-404.md)) sem versionar a rota, por decisão do usuário em 2026-12-25. O caminho de migração é o consumidor tratar a categoria ausente como 400.
- **Exceção registrada:** as respostas do `POST` e do `PUT` de contas (3.0.0) e de categorias (3.0.0) deixaram de trazer os saldos, a contagem e o `canDelete`, sempre zerados e verdadeiro, sem versionar as rotas, por decisão do usuário em 2026-12-25 (features [001-categorias](features/001-categorias/plan.md) e [004-contas](features/004-contas/plan.md)). O caminho de migração é o consumidor ler esses valores na listagem.
- **Exceção registrada:** nas listas paginadas, as chaves `Page` e `PageSize` de `errors` passaram a `page` e `pageSize` (contrato comum 2.0.0, feature [005-paginacao-e-ordenacao](features/005-paginacao-e-ordenacao/plan.md)) sem versionar as rotas, por decisão do usuário em 2026-12-25. O caminho de migração é o consumidor ler as chaves novas.
- **Exceção registrada:** a descrição da transação passou a ser obrigatória, as respostas passaram a trazer só o dia (`2026-01-01`, e não `2026-01-01T00:00:00Z`), e 01/01/0001 com hora passou a contar como data ausente, sem versionar as rotas, por decisão do usuário em 2026-12-25 (contratos de transações 5.0.0 e de lotes, de importação e de transações do mês 2.0.0; feature [002-transacoes](features/002-transacoes/plan.md)). O caminho de migração é o consumidor enviar sempre uma descrição e ler a data como um dia.
- **Exceção registrada:** na mesma mudança, um layout de importação passou a exigir um campo de descrição, ao salvar e ao ler um arquivo, e uma linha com a descrição em branco passou a ser inválida (contrato de importação 2.0.0, feature [006-importacao-de-transacoes](features/006-importacao-de-transacoes/plan.md)). O caminho de migração é o consumidor pedir a coluna da descrição e aceitar, na listagem, um layout antigo sem ela.
- **Exceção registrada:** `POST api/transactions/batch/duplicates`, a verificação de um lote, saiu sem versionar a rota e responde 404, por decisão do usuário em 2026-12-26 (contrato de lotes 3.0.0, feature [006-importacao-de-transacoes](features/006-importacao-de-transacoes/plan.md)). O caminho de migração é o consumidor ler o arquivo com `accountId` em `POST api/imports/preview`, que aponta as possíveis duplicadas pela mesma regra; itens que não vêm de um arquivo deixam de ter essa verificação.
- As rotas de importação (`api/imports/layouts` e `api/imports/preview`, contrato 1.0.0 da feature [006-importacao-de-transacoes](features/006-importacao-de-transacoes/contracts/import-api.yaml)) foram aditivas: nenhuma rota, corpo ou status existente mudou.
- A escolha sobre as transações ao excluir uma conta ou uma categoria (contratos de contas e de categorias 3.1.0, features [004-contas](features/004-contas/contracts/accounts-api.yaml) e [001-categorias](features/001-categorias/contracts/categories-api.yaml)) é aditiva: sem os parâmetros novos, as respostas são as mesmas.
- A exclusão em massa (`POST api/transactions/batch/delete`, contrato de transações 3.3.0 da feature [002-transacoes](features/002-transacoes/contracts/transactions-api.yaml)) é aditiva: nenhuma rota, corpo, status ou erro existente mudou.
- O CORS aceita só as origens da seção `Cors` do `appsettings`.
