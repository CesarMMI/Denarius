# Roadmap

O que falta fazer no Denarius. Reúne os pontos encontrados na revisão de código iniciada em 2026-12-25 e a ordem proposta para tratá-los.

- Um item entregue entra no [CHANGELOG.md](CHANGELOG.md) e sai daqui, com as menções a ele nos outros itens. Aqui só fica o que falta.
- Cada item segue o fluxo do seu tamanho, descrito no [AGENTS.md](AGENTS.md). Este arquivo não substitui spec, plan nem relatório de bug.
- **Decidido:** o usuário já escolheu fazer. **Proposto:** espera a decisão dele.

## Partes da revisão que faltam

| Parte | O que ver |
| --- | --- |
| 3. Consultas e relatórios | Primeira leitura feita em 2026-12-26, com os achados já entregues. Falta a leitura do usuário |
| 4. Importação | Back: primeira leitura feita em 2026-12-26, com os itens R29 a R33; falta a leitura do usuário. Front: tudo, inclusive o layout que perde a conta ou a categoria padrão quando ela é excluída, sem nenhum aviso (a lista de layouts da API já traz os padrões de cada um), e, na tela, trocar para um layout sem conta e sem categoria padrão, que mantém as da tela e já mostra "Alterações não salvas: conta e categoria", e "Descartar alterações" as esvazia e volta ao Arquivo |
| 5. Contrato | `api.md`, erros e DTOs, inclusive `createdAt` e `updatedAt`, que na resposta da criação têm até 7 casas de segundo e na lista, 6; a chave `input` nos erros de um corpo inválido e os textos em inglês dos erros da consulta; o OpenAPI, que mostra como opcionais campos que os lotes exigem, e o contrato dos layouts, que não diz o 400 de um id malformado; e o 500 de quem registra, troca ou exclui uma transação, ou salva um layout, no instante em que a conta ou a categoria dela é excluída (nada é gravado, e repetir o pedido dá a resposta certa) |
| 6. Front | Serviços, estado e regras; inclusive os tipos `Account` e `Category` do `post` e do `put`, que declaram saldos, contagem e `canDelete`, e a resposta não os traz mais; a paleta de cores, que pode virar uma constante no código, sem pedido e sem falha (muda a 001 FR-009 e a SC-009); dois rótulos cortados: "Nome", nos diálogos de conta, de categoria e de layout, e "Saldo no fim do mês", nos filtros de contas; a rolagem lateral das transações numa janela de 1024 px; "Conta" repetido no resumo da Conferência ("Conta Conta corrente") e no título ao excluir ("Excluir a conta Conta corrente?"); um nome de 100 letras sem espaços, que alarga as tabelas e tira as ações da vista; e o botão das ações sem volta ("Excluir tudo"), que tem a mesma cor dos outros |
| 7. Harness | `AGENTS.md`, skills, agentes e templates (R14) |

As partes 1 (domínio do back) e 2 (transação de ponta a ponta) já foram revisadas.

## Ordem proposta

| Etapa | Itens | Fluxo |
| --- | --- | --- |
| G. Importação no back | R29 a R33 | R29: feature pequena. R30: bug. R31: refatoração. R32 e R33: mudam o contrato |
| F. Rever o harness como um todo | R14 | Trivial; mudança de regra pede aprovação |

## Itens

### Importação no back

**R29. Aspa solta junta lançamentos sem avisar** (proposto)
Uma descrição que começa com aspa e não a fecha (`"BAR A`) abre um campo que só termina na próxima aspa do arquivo. Se outra linha tiver o mesmo defeito, tudo entre as duas vira uma só linha, válida: num teste, 3 lançamentos viraram 1, com a descrição emendada e o valor do último. Com uma aspa só, o arquivo já é recusado.
- Sugestão: a linha cujo campo entre aspas atravessa uma quebra de linha vem inválida, com o motivo e a linha em que as aspas fecham. O custo é não importar uma descrição que tenha mesmo uma quebra de linha, que hoje vira espaço (spec 006, casos-limite e FR-030).
- Alternativas: só avisar, com a linha ainda válida, ou uma opção no layout para arquivos sem aspas, que pede migration e tela.

**R30. Caractere nulo num texto responde 500** (proposto)
O PostgreSQL não grava o caractere U+0000. Com ele no nome de conta, categoria ou layout, na descrição da transação ou do lote, ou no filtro de texto das três listas, a API responde 500, e não 400. Nada é gravado, e o log não traz os dados. A leitura do arquivo já o recusa. Gravidade baixa.

**R31. A leitura de uma linha está no `Domain`** (proposto)
`ImportLineReader`, `ImportLine` e `ImportRecord` só servem à leitura de um arquivo (`Imports/Preview`): interpretam o texto do extrato (`R$`, parênteses, ordem da data, linha de saldo) e não são regra do layout nem da transação. É por isso que o documento do layout descreve a leitura.
- Sugestão: levá-los para `Application/Imports/Preview`, deixar no `Domain` o layout e a sua definição, e tirar do documento a leitura e a listagem, que já estão na spec 006 e no `api.md`.
- `ImportRecord.IsBlank` só é usado nos testes: o leitor do arquivo tem a sua própria regra de linha em branco. Sai junto.

**R32. `POST api/transactions/batch/duplicates` sem uso** (proposto)
A leitura do arquivo aponta as possíveis duplicadas desde 2026-12-13 (`730a3d4`), e nenhuma tela chama mais este endpoint. Sugestão: tirá-lo, com o caso de uso `CheckBatch`, e manter a regra, que a leitura usa. É incompatível (B2), e a decisão de 2026-12-12 foi mantê-lo.

**R33. Apoio aos layouts sem campo de descrição** (proposto)
Os layouts salvos no banco local já têm o campo (conferido em 2026-12-25), então o apoio aos antigos (006 FR-035) não atende nenhum dado. No back é pouco: uma ressalva no contrato e testes. No front são o diálogo de exclusão, a coluna que abre vazia e seus testes. Sugestão: tirar dos dois na leitura do front.

### Harness

**R14. Rever as skills e o harness em geral** (decidido)
Rever os `AGENTS.md`, as skills da raiz e de cada projeto, os agentes e os templates: o que ainda é útil, o que está desatualizado e o que se repete.
- As skills do back ensinam padrões que esta revisão muda, e seguir uma delas recriaria o problema. Cada uma muda junto com o item, sem esperar a revisão geral.
- A skill `scaffold-entity` manda aplicar a migration no banco local logo depois de criá-la (linhas 93 a 101). Com dados reais nesse banco, uma migration ainda em revisão pode mudá-los sem volta. Sugestão: testar em banco descartável e só aplicar na entrega, depois de uma cópia de segurança.

## Para decidir ao longo da revisão

- **Paginação e ordenação no `Domain`:** `Page`, `PagedResult` e os campos de ordenação das telas ficam no `Domain` por enquanto; avaliar depois se pertencem ao `Application`, para onde já foram as consultas dos relatórios (`IReportQueries`).
- **Enums repetidos no `Domain` e no `Application`:** os quatro da importação e os de ordenação têm os mesmos membros nos dois, com a conversão à mão (cerca de metade das 99 linhas do `ImportReadingMapper`). A repetição protege os nomes do JSON quando o `Domain` muda. Avaliar junto com o item acima.
- **Transferências e estornos:** hoje contam como receita ou despesa nos relatórios. Se importar, pedem um conceito próprio no domínio.
- **Autenticação:** a aplicação supõe um único usuário e não tem login. Tratar antes de uma demo pública.

## Avaliado, com recomendação de manter

- **Limite de 2.000 itens nos lotes, inclusive na exclusão:** mantido por enquanto, por decisão de 2026-12-25. Na exclusão ele poderia sair (100.000 em 173 ms, e o corpo de 4 MB já limita o pedido a cerca de 107 mil ids); no registro, o custo cresce com cada item (10.000 em 0,76 s; 100.000 em 9 s). Revisto na parte 4 (2026-12-26), com a mesma recomendação para as 2.000 linhas de um arquivo: com 100.000 transações no banco, ler 2.000 linhas leva 27 ms, e registrá-las, 0,34 s.
- **`IUnitOfWork` nos casos de uso:** os repositórios só preparam as mudanças, e nada vai ao banco sem o `SaveChangesAsync`. É o que permite gravar um lote inteiro ou nada.
- **`Location` no 201 de transação, conta e categoria, sem consulta por id:** mantido, por decisão de 2026-12-25. O endereço responde 405 a um `GET`, mas identifica o que foi criado e serve para editar e excluir. Tirá-lo seria incompatível, e nenhum consumidor precisa hoje da consulta; quando ela existir, usar `CreatedAtAction`.
- **Erros por exceção, e não por `BadRequest()` no controller:** o `GlobalExceptionHandler` dá o mesmo formato a todos.
- **Entrada e saída pelo sinal do valor:** o saldo é uma soma simples e não há como o tipo contradizer o valor.
- **Saldo calculado, e não armazenado:** ele nunca diverge das transações, e a soma é feita no banco. Rever só se uma medição passar da meta de 200 ms do SC-005 da spec 004; antes de armazenar, tentar um índice por conta e data.
- **Índices de `Transactions`:** os três atuais bastam. Com 100.000 transações, os relatórios levam de 4 a 23 ms, a lista de contas, 38 ms, e a consulta mais lenta, a busca por descrição, 60 ms (medianas de 2026-12-26). Rever se uma delas passar de 200 ms.
- **Duas consultas no resumo do mês atual:** a segunda soma a despesa até hoje. Juntá-las pouparia cerca de 3 ms com 100.000 transações.
- **Busca sem acento nem maiúsculas, repetida em três repositórios:** mantida, por decisão de 2026-12-26. É uma linha em cada um, e juntá-la pede montar a expressão do EF Core à mão, o que é mais difícil de ler do que a repetição.
- **`dateRef` em mês, repetido em três casos de uso:** mantido, por decisão de 2026-12-26. É só pegar o ano e o mês, sem regra escondida.
- **Herança dos layouts para um só formato:** a hierarquia (TPT) existe para receber outros formatos de arquivo, por decisão de 2026-12-12. Rever se o segundo formato não vier.
- **Arquivo em UTF-8 com um caractere cortado:** ele inteiro é lido como Windows-1252, e os acentos saem trocados ("SÃƒO"). É raro e aparece na tela antes de registrar.
- **Formas de valor não aceitas (`,50`, `5,00-`, `5,00 D`, `1 234,56`):** a linha vem inválida, com o motivo, e nada se perde. Acrescentar só quando um extrato real precisar.
- **Um só `Update`:** corrigir a transação é uma única intenção. Um método próprio só quando houver um caso de uso próprio, como recategorizar em massa.
- **Sem dividir a entidade em `partial`:** isso separa o arquivo, e não a responsabilidade. Os value objects (`Money`, `Name` e `Description`) tratam a causa.
