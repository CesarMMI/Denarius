# Transação

Uma movimentação de dinheiro: entrada (valor positivo) ou saída (valor negativo). Código: `Denarius.Domain/Transactions/Transaction.cs`.

## Campos

| Campo | Regra |
| --- | --- |
| `Id` | `Guid`, gerado na criação |
| `Description` | Opcional. Sem espaços nas pontas; em branco vira nulo. No máximo 255 caracteres (`DescriptionMaxLength`) |
| `Date` | Obrigatória. É o dia do calendário, sem deslocamento por fuso horário: o dia e a hora ficam como recebidos, em UTC, qualquer que seja o `Kind` (`ValidateDate`). Na API, o fuso da entrada é ignorado ([api.md](../api.md#convenções)) |
| `Value` | Diferente de zero, com no máximo 2 casas decimais e módulo até 9.999.999.999.999,99 (`ValueMaxAbsolute`). O sinal define o tipo |
| `CategoryId` | Obrigatório e de uma [categoria](categoria.md) existente |
| `AccountId` | Obrigatório e de uma [conta](conta.md) existente. Mudá-lo move a transação para a outra conta |
| `CreatedAt`, `UpdatedAt` | UTC |

## Regras

- **Tipo pelo sinal:** valor positivo é entrada (`in`), negativo é saída (`out`). Os relatórios mostram o valor em módulo (`Amount`) junto com o tipo.
- Valor zero, mais de 2 casas decimais ou acima do limite: `DomainException`. As casas extras não são arredondadas em silêncio, porque a coluna guarda só duas.
- Data ausente, categoria vazia ou conta vazia: `DomainException`. Categoria ou conta que não existe: `NotFoundException`, na criação e na edição. Num [lote](#lote), é um erro do item (400).
- O valor da transação compõe o saldo da conta dela (ver [conta](conta.md#saldo)); não há outra forma de mudar esse saldo.
- A exclusão é definitiva.
- **Datas nos relatórios:** a transação pertence ao mês e ao dia da própria data. "Hoje" e o mês padrão vêm do fuso `America/Sao_Paulo`.
- **Listagem:** filtra opcionalmente por conta (uma conta inexistente devolve lista vazia). A busca por descrição ignora maiúsculas e acentos, trata `%`, `_` e `\` como texto comum e é feita no banco. Ordena por data (padrão, decrescente), descrição, valor, nome da categoria ou nome da conta; as ordens por nome usam o nome atual, então renomear uma categoria ou conta muda a posição das suas transações. A ordem alfabética (descrição e nomes de categoria e de conta) é a da seção [Ordenação](../api.md#ordenação) do `api.md`. Desempates: data e depois horário de criação, ambos decrescentes, exceto na ordenação por data crescente, em que também são crescentes; por fim, o id. Transações sem descrição ficam no início da ordem crescente e no fim da decrescente. A listagem é paginada conforme a seção [Paginação](../api.md#paginação) (10 por página sem parâmetros).

## Lote

- **Registro em lote:** de 1 a 2.000 transações numa só operação, tudo ou nada. Cada item segue as regras da criação de uma transação. Se algum item for inválido, nada é gravado, e a resposta traz todos os itens inválidos, pela posição (`items[i]`, a partir de 0) e com os motivos, inclusive categoria ou conta inexistente. Registrado, o lote responde só com a quantidade criada.
- **Ordem:** os itens contam como registrados um a um, na ordem do lote. Cada um recebe o horário de criação 1 µs depois do anterior (o construtor de `Transaction` com `createdAt`), e é isso que os mantém na ordem do lote nos desempates da listagem.
- **Possível duplicada:** a verificação de um lote não grava nada. Um item coincide com uma transação registrada quando os dois têm a mesma conta, o mesmo dia do calendário (o dia escrito; a hora e o fuso não contam) e o mesmo valor, com o sinal, sem olhar descrição nem categoria.
  - Cada transação registrada corresponde a no máximo um item: os itens são considerados na ordem do lote, e a registrada antes é associada primeiro.
  - Itens iguais entre si não são duplicadas uns dos outros.
  - Um item com conta inexistente ou com um valor que nenhuma transação pode ter não coincide e não é erro.
  - É só um aviso: o registro em lote não recusa duplicadas.
- **Exclusão em massa:** de 1 a 2.000 identificadores numa só operação (os repetidos contam para o limite), definitiva e tudo ou nada, sem restrição por outros dados. Identificador repetido conta uma vez, e o que não corresponde a nenhuma transação é ignorado, sem erro; a resposta traz quantas foram excluídas de fato, inclusive zero, então repetir o pedido é seguro. Identificador ausente, só zeros ou fora do formato com hífens recusa o pedido inteiro, com todas as posições inválidas (`ids[i]`, a partir de 0). Com dois pedidos simultâneos, cada transação conta em uma só resposta. Os identificadores e as transações excluídas não vão para o log.

## Leitura de arquivos

- As regras de campo da descrição, da data e do valor são públicas e estáticas (`ValidateDescription`, `ValidateDate` e `ValidateValue`). A leitura de um arquivo com um [layout de importação](layout-de-importacao.md) as aplica a cada linha sem construir uma `Transaction`, com as mesmas mensagens.
- Só a leitura restringe o ano da data (de 1900 a 2999); a criação e a edição de transações não mudam.
- Ler um arquivo não registra nada: o registro continua sendo o lote.

## Origem

Specs [002-transacoes](../features/002-transacoes/spec.md), [003-relatorios](../features/003-relatorios/spec.md), [004-contas](../features/004-contas/spec.md) e [006-importacao-de-transacoes](../features/006-importacao-de-transacoes/spec.md).
