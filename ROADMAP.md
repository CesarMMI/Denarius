# Roadmap

O que falta fazer no Denarius. Reúne os pontos encontrados na revisão de código iniciada em 2026-12-25 e a ordem proposta para tratá-los.

- Um item entregue entra no [CHANGELOG.md](CHANGELOG.md) e sai daqui, com as menções a ele nos outros itens. Aqui só fica o que falta.
- Cada item segue o fluxo do seu tamanho, descrito no [AGENTS.md](AGENTS.md). Este arquivo não substitui spec, plan nem relatório de bug.
- **Decidido:** o usuário já escolheu fazer. **Proposto:** espera a decisão dele.

## Partes da revisão que faltam

| Parte | O que ver |
| --- | --- |
| 3. Consultas e relatórios | As consultas do `TransactionRepository` e os relatórios. Pelo código, o resumo e a comparação acumulada de `0001-01` respondem 500, porque pedem o mês anterior, que não existe; a série de receitas e despesas tem o mesmo problema quando recua além do ano 1 |
| 4. Importação | Tudo, inclusive os layouts sem campo de descrição (R06) e o documento do layout, que ainda descreve a leitura do arquivo e a listagem |
| 5. Contrato | `api.md`, erros e DTOs, inclusive `createdAt` e `updatedAt`, que na resposta da criação têm até 7 casas de segundo e na lista, 6; a chave `input` nos erros de um corpo inválido e os textos em inglês dos erros da consulta |
| 6. Front | Serviços, estado e regras; inclusive os tipos `Account` e `Category` do `post` e do `put`, que declaram saldos, contagem e `canDelete`, e a resposta não os traz mais; a paleta de cores, que pode virar uma constante no código, sem pedido e sem falha (muda a 001 FR-009 e a SC-009); e dois rótulos cortados: "Nome", nos diálogos de conta e de categoria, e "Saldo no fim do mês", nos filtros de contas |
| 7. Harness | `AGENTS.md`, skills, agentes e templates (R14) |

As partes 1 (domínio do back) e 2 (transação de ponta a ponta) já foram revisadas.

## Ordem proposta

| Etapa | Itens | Fluxo |
| --- | --- | --- |
| D. Descrição obrigatória e data como dia, numa só migration e numa só quebra de contrato | R06, R07, R08 | Feature grande: back primeiro, depois front |
| E. Excluir conta e categoria com transações, apagando-as ou movendo-as | R12, R13 | Feature grande: back primeiro, depois front |
| F. Rever o harness como um todo | R14 | Trivial; mudança de regra pede aprovação |

## Itens

### Entidade `Transaction`

**R06. Descrição obrigatória** (decidido)
Muda os FR-001 e FR-006 da spec 002, os FR-020 e FR-030 da spec 006, o contrato, os dados e o front.
- Transações antigas sem descrição recebem o nome da categoria. Desfazer a migration não as distingue das demais: o `Down()` só volta a aceitar a ausência.
- Na importação, a descrição passa a ser tratada como o valor: o layout deve ter exatamente um campo de descrição, a linha sem essa coluna é "Linha incompleta." e a célula em branco torna a linha inválida, com o motivo.
- Os layouts já salvos sem campo de descrição são mantidos por enquanto; rever na parte 4 da revisão (importação). A listagem valida cada layout de novo (`back/src/Denarius.Application/Imports/Layouts/List/ListImportLayoutsOutput.cs:27`), então um só deles faria a lista inteira responder 400. Por isso, devem ser devolvidos sem essa validação e recusados só ao salvar e ao importar, quando o usuário escolhe a coluna.
- A migration precisa preencher os registros antigos antes de tornar a coluna obrigatória.

**R07. Value object `Description` para a descrição da transação** (decidido)
No formato do `Money`, com `TryCreate`: a importação ainda chama `Transaction.ValidateDescription` dentro de um `try/catch`. Fica na etapa D porque, com a descrição obrigatória, ele nasce sem o caso "ausente".

**R08. Data como `DateOnly`** (decidido)
A regra diz que a data é um dia do calendário, mas ela é `DateTime` na entidade, `DateTimeOffset` na entrada da API e data com hora e fuso no banco. O front cola `T00:00:00.000Z` em cada data que envia (`front/src/app/shared/date/utils/date-utils.ts:6`).
- `DateOnly` na entidade, `date` no banco e só o dia (`2026-11-30`) nas respostas. A entrada continua aceitando o que aceita hoje, inclusive com hora e fuso, que são ignorados.
- Na migration, a conversão da coluna precisa ser feita em UTC: a padrão usa o fuso da sessão e, em São Paulo, leva 30/11 para 29/11.
- O comentário de `back/src/Denarius.Infrastructure/Repositories/TransactionRepository.cs:170` diz que a hora é sempre meia-noite, o que a entidade não garante; ele deixa de ser necessário.

### Entidades `Account`, `Category` e `ImportLayout`

**R12. Excluir uma conta com transações** (decidido)
Hoje a exclusão é recusada (FR-008 e SC-004 da spec 004, que também descarta "reatribuir e excluir"). O usuário passa a escolher entre excluir todas as transações dela ou movê-las para outra conta. As duas opções são definitivas e tudo ou nada.
- É funcionalidade, e não regra da entidade: vai para a spec 004 e para o caso de uso. No domínio fica só a regra que ela respeita, em `transacao.md`: toda transação pertence a uma conta e a uma categoria existentes.
- A conta de destino deve existir e ser diferente da excluída.
- Sugestão: a API pede a escolha explicitamente, com `?deleteTransactions=true` ou `?moveTransactionsTo={id}`, e sem nenhuma delas continua a recusar. A mudança fica aditiva, e um consumidor atual não apaga dados sem querer.
- O front de hoje exclui sem confirmação quando `canDelete` é verdadeiro, então o back não pode só passar a devolvê-lo sempre verdadeiro. O front novo pede a escolha num diálogo, com a quantidade de transações, e sem "Desfazer", que só recria a conta vazia.
- A decidir no plan: mover direto no banco ou pela entidade, com um método próprio, e atualizar o `UpdatedAt` das transações movidas.
- O `IUnitOfWork` precisa oferecer uma transação de banco. O `DeleteByIdsAsync` grava na hora, fora dele: num teste, o `SaveChangesAsync` seguinte falhou e as transações continuaram excluídas. Hoje não há problema, porque a exclusão em massa só faz isso, mas aqui as transações e a conta precisam sair juntas.

**R13. Excluir uma categoria com transações** (decidido)
As mesmas duas opções e as mesmas regras do R12, na spec 001 (FR-009 e SC-003, que também descarta "reatribuir e excluir").
- O diálogo deve avisar que excluir as transações muda o saldo das contas e os relatórios de meses passados; mover para outra categoria não muda saldo nenhum. Sugestão: mover como opção já selecionada.

### Harness

**R14. Rever as skills e o harness em geral** (decidido)
Rever os `AGENTS.md`, as skills da raiz e de cada projeto, os agentes e os templates: o que ainda é útil, o que está desatualizado e o que se repete.
- As skills do back ensinam padrões que esta revisão muda, e seguir uma delas recriaria o problema. Cada uma muda junto com o item, sem esperar a revisão geral:

| Arquivo em `back/.claude/` | O que ensina hoje | Muda com |
| --- | --- | --- |
| `skills/scaffold-entity/SKILL.md:46` | o método `Validate*` da descrição na entidade | R07 |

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
- **Um só `Update`:** corrigir a transação é uma única intenção. Um método próprio só quando houver um caso de uso próprio, como recategorizar em massa.
- **Sem dividir a entidade em `partial`:** isso separa o arquivo, e não a responsabilidade. Os value objects (`Money`, `Name` e depois o R07) tratam a causa.
