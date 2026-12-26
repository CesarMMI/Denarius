# Roadmap

O que falta fazer no Denarius. Reúne os pontos encontrados na revisão de código iniciada em 2026-12-25 e a ordem proposta para tratá-los.

- Um item entregue entra no [CHANGELOG.md](CHANGELOG.md) e sai daqui, com as menções a ele nos outros itens. Aqui só fica o que falta.
- Cada item segue o fluxo do seu tamanho, descrito no [AGENTS.md](AGENTS.md). Este arquivo não substitui spec, plan nem relatório de bug.
- **Decidido:** o usuário já escolheu fazer. **Proposto:** espera a decisão dele.

## Partes da revisão que faltam

| Parte | O que ver |
| --- | --- |
| 3. Consultas e relatórios | Primeira leitura feita em 2026-12-26; os achados são os itens R24 a R28. Falta a leitura do usuário |
| 4. Importação | Tudo, inclusive os layouts antigos sem campo de descrição, mantidos por enquanto; o layout que perde a conta ou a categoria padrão quando ela é excluída, sem nenhum aviso; o documento do layout, que ainda descreve a leitura do arquivo e a listagem; e, na tela, trocar para um layout sem conta e sem categoria padrão, que mantém as da tela e já mostra "Alterações não salvas: conta e categoria", e "Descartar alterações" as esvazia e volta ao Arquivo |
| 5. Contrato | `api.md`, erros e DTOs, inclusive `createdAt` e `updatedAt`, que na resposta da criação têm até 7 casas de segundo e na lista, 6; a chave `input` nos erros de um corpo inválido e os textos em inglês dos erros da consulta; e o 500 de quem registra, troca ou exclui uma transação, ou salva um layout, no instante em que a conta ou a categoria dela é excluída (nada é gravado, e repetir o pedido dá a resposta certa) |
| 6. Front | Serviços, estado e regras; inclusive os tipos `Account` e `Category` do `post` e do `put`, que declaram saldos, contagem e `canDelete`, e a resposta não os traz mais; a paleta de cores, que pode virar uma constante no código, sem pedido e sem falha (muda a 001 FR-009 e a SC-009); dois rótulos cortados: "Nome", nos diálogos de conta, de categoria e de layout, e "Saldo no fim do mês", nos filtros de contas; a rolagem lateral das transações numa janela de 1024 px; "Conta" repetido no resumo da Conferência ("Conta Conta corrente") e no título ao excluir ("Excluir a conta Conta corrente?"); um nome de 100 letras sem espaços, que alarga as tabelas e tira as ações da vista; e o botão das ações sem volta ("Excluir tudo"), que tem a mesma cor dos outros |
| 7. Harness | `AGENTS.md`, skills, agentes e templates (R14) |

As partes 1 (domínio do back) e 2 (transação de ponta a ponta) já foram revisadas.

## Ordem proposta

| Etapa | Itens | Fluxo |
| --- | --- | --- |
| G. Consultas e relatórios | R24; R25 com o R26; R27; R28 | R24: bug. Os outros não mudam as respostas da API |
| F. Rever o harness como um todo | R14 | Trivial; mudança de regra pede aprovação |

## Itens

### Consultas e relatórios

**R24. Relatório que recua para antes do ano 1 responde 500** (proposto)
O resumo e o acumulado de `0001-01` pedem o mês anterior, que não existe. A série de 12 meses falha de `0001-01` a `0001-11`, e a de 24 até `0002-11`. Os outros dois relatórios e as listagens funcionam. Sugestão: responder 400 com uma mensagem, num só lugar, o `YearMonth.AddMonths`. Gravidade baixa, porque ninguém tem dados nesse mês.

**R25. Separar as consultas dos relatórios do `ITransactionRepository`** (proposto)
A interface tem 13 métodos de três assuntos: transações, exclusão de conta e categoria e relatórios. Quatro deles (`SumByMonthAsync`, `SumExpensesByCategoryAsync`, `SumExpensesByDayAsync` e `GetWithCategoryAsync`) só servem aos relatórios e devolvem tuplas. Sugestão: uma interface `IReportQueries` em `Application/Reports`, com um tipo com nome para cada resultado, implementada no `Infrastructure`.
- O `back/AGENTS.md` se contradiz aqui: a descrição das camadas põe as interfaces de repositório no `Domain`, e a regra B1 diz que o `Application` declara o que precisa de persistência. Decidir junto e corrigir o texto.
- É o mesmo assunto de "Paginação e ordenação no `Domain`", abaixo. Começar pelos relatórios, que são só leitura, e decidir as listagens depois.

**R26. Ordenar os relatórios no banco** (proposto, junto com o R25)
As transações do mês e as despesas por categoria são ordenadas em memória, ao contrário das listagens e do princípio III.
- O empate por nome usa a cultura do servidor. Na imagem atual a ordem é a mesma da lista; com `InvariantGlobalization`, o padrão das imagens Alpine e chiseled do .NET, "Zebra" vem antes de "abacate", e "Água" fica no fim. Resolver antes de existir imagem de produção.
- As transações do mês não têm o desempate final por id que as listagens têm, e a consulta lê 13 colunas para usar 7.

**R27. Um só contrato dos relatórios** (proposto)
O `reports-api.yaml` (1.1.0) ainda descreve as transações do mês com data e hora, descrição anulável e sem a cor; o que vale está no `monthly-transactions-api.yaml` (2.0.0). Juntar os dois, o que muda o FR-022 da spec 003. No OpenAPI, o `type` de cada transação do mês aceita `all`, que nunca é devolvido e que o contrato não tem, porque o enum é o mesmo do filtro da lista.

**R28. Código repetido nos repositórios** (proposto)
- A trava da exclusão, com a regra da ordem dos ids que evita que dois pedidos cruzados se bloqueiem, é idêntica no `AccountRepository` e no `CategoryRepository`. Um erro corrigido só de um lado passaria despercebido.
- A busca sem acento nem maiúsculas está em três repositórios, e a conversão de `dateRef` em mês, em três casos de uso.

### Harness

**R14. Rever as skills e o harness em geral** (decidido)
Rever os `AGENTS.md`, as skills da raiz e de cada projeto, os agentes e os templates: o que ainda é útil, o que está desatualizado e o que se repete.
- As skills do back ensinam padrões que esta revisão muda, e seguir uma delas recriaria o problema. Cada uma muda junto com o item, sem esperar a revisão geral.
- A skill `scaffold-entity` manda aplicar a migration no banco local logo depois de criá-la (linhas 93 a 101). Com dados reais nesse banco, uma migration ainda em revisão pode mudá-los sem volta. Sugestão: testar em banco descartável e só aplicar na entrega, depois de uma cópia de segurança.

## Para decidir ao longo da revisão

- **Paginação e ordenação no `Domain`:** `Page`, `PagedResult` e os campos de ordenação das telas ficam no `Domain` por enquanto; avaliar depois se pertencem ao `Application`.
- **Transferências e estornos:** hoje contam como receita ou despesa nos relatórios. Se importar, pedem um conceito próprio no domínio.
- **Autenticação:** a aplicação supõe um único usuário e não tem login. Tratar antes de uma demo pública.

## Avaliado, com recomendação de manter

- **Limite de 2.000 itens nos lotes, inclusive na exclusão:** mantido por enquanto, por decisão de 2026-12-25. Na exclusão ele poderia sair (100.000 em 173 ms, e o corpo de 4 MB já limita o pedido a cerca de 107 mil ids); no registro, o custo cresce com cada item (10.000 em 0,76 s; 100.000 em 9 s). Rever na parte 4, junto com o limite de linhas do arquivo.
- **`IUnitOfWork` nos casos de uso:** os repositórios só preparam as mudanças, e nada vai ao banco sem o `SaveChangesAsync`. É o que permite gravar um lote inteiro ou nada.
- **`Location` no 201 de transação, conta e categoria, sem consulta por id:** mantido, por decisão de 2026-12-25. O endereço responde 405 a um `GET`, mas identifica o que foi criado e serve para editar e excluir. Tirá-lo seria incompatível, e nenhum consumidor precisa hoje da consulta; quando ela existir, usar `CreatedAtAction`.
- **Erros por exceção, e não por `BadRequest()` no controller:** o `GlobalExceptionHandler` dá o mesmo formato a todos.
- **Entrada e saída pelo sinal do valor:** o saldo é uma soma simples e não há como o tipo contradizer o valor.
- **Saldo calculado, e não armazenado:** ele nunca diverge das transações, e a soma é feita no banco. Rever só se uma medição passar da meta de 200 ms do SC-005 da spec 004; antes de armazenar, tentar um índice por conta e data.
- **Índices de `Transactions`:** os três atuais bastam. Com 100.000 transações, os relatórios levam de 4 a 23 ms, a lista de contas, 38 ms, e a consulta mais lenta, a busca por descrição, 60 ms (medianas de 2026-12-26). Rever se uma delas passar de 200 ms.
- **Duas consultas no resumo do mês atual:** a segunda soma a despesa até hoje. Juntá-las pouparia cerca de 3 ms com 100.000 transações.
- **Um só `Update`:** corrigir a transação é uma única intenção. Um método próprio só quando houver um caso de uso próprio, como recategorizar em massa.
- **Sem dividir a entidade em `partial`:** isso separa o arquivo, e não a responsabilidade. Os value objects (`Money`, `Name` e `Description`) tratam a causa.
