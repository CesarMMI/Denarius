# Layout de importação

Como ler o extrato que um banco exporta: o formato do arquivo, as opções desse formato, as linhas a ignorar, se há cabeçalho, se o sinal dos valores é invertido e em que coluna estão a data, a descrição e o valor, mais uma categoria e uma conta padrão. É só uma definição: as [transações](transacao.md) não guardam o layout de onde vieram. Código: `Denarius.Domain/Imports/`.

## Campos

| Campo | Regra |
| --- | --- |
| `Id` | `Guid`, gerado na criação |
| `Name` | Obrigatório: um [nome](objetos-de-valor/nome.md). Não precisa ser único |
| `DefaultCategoryId`, `DefaultAccountId` | Opcionais. Se informados, de uma [categoria](categoria.md) e de uma [conta](conta.md) existentes. Ficam nulos quando a categoria ou a conta é excluída |
| `Format` | O formato do arquivo. Hoje só o texto delimitado (`DelimitedText`). Definido na criação e não muda depois |
| `SkippedLines` | De 0 a 100 (`MaxSkippedLines`) |
| `HasHeader`, `InvertSign` | Se o arquivo tem cabeçalho e se o sinal dos valores é invertido |
| `Fields` | Os campos (`ImportLayoutField`): posição e destino, ver [Definição de leitura](#definição-de-leitura) |
| `Separator`, `ColumnCount` | Do texto delimitado (`DelimitedTextImportLayout`) |
| `CreatedAt`, `UpdatedAt` | UTC. `UpdatedAt` muda a cada `Update` |

## Formatos

- Cada formato é uma subclasse de `ImportLayout`, com uma tabela própria (herança TPT): `ImportLayouts` guarda o comum, `DelimitedTextImportLayouts` o separador e o número de colunas, e `ImportLayoutFields` os campos. Um formato novo é uma subclasse e uma tabela.
- O formato não muda: uma edição com a definição de outro formato é recusada (`DomainException`: "O formato de um layout não pode ser alterado.").
- Os enums são gravados como texto.

## Definição de leitura

A parte de leitura de um layout (`ImportReading`; no texto delimitado, `DelimitedTextReading`), sem o nome e sem os padrões. É o que a leitura de um arquivo recebe, de um layout salvo ou ainda não salvo, e as regras abaixo valem igual no cadastro e na leitura (`DomainException`, com a primeira regra violada).

- **Separador:** um só caractere (um ponto de código Unicode), que não pode ser letra, algarismo, espaço (qualquer espaço Unicode, inclusive o não separável), aspas (`"`) nem caractere de controle além da tabulação. `/`, `-`, `.` e `,` são aceitos: a data e o valor são lidos depois da divisão em colunas.
- **Número de colunas:** de 1 a 100 (`MaxColumnCount`), e no mínimo a maior posição dos campos.
- **Campos:** a posição (o número da coluna, de 1 a 100) e o destino: data, descrição ou valor. O campo de data tem o formato da data (dia, mês, ano; mês, dia, ano; ou ano, mês, dia), e o de valor, o formato do valor (vírgula decimal, como em 1.234,56, ou ponto decimal, como em 1,234.56). Os demais campos não têm formato.
- Exatamente um campo de data, um de descrição e um de valor, cada um numa posição diferente. Um campo nulo é recusado.
- Um layout salvo antes de a descrição ser obrigatória pode não ter esse campo. Ele continua como foi salvo, e as regras acima só o recusam quando é editado ou quando a definição dele lê um arquivo.
- A ordem em que os campos são enviados não importa. O layout devolve os campos por posição crescente, porque o banco não guarda a ordem de envio.

## Regras

- **Edição:** substitui todos os dados, inclusive a lista de campos, sem mudar o formato.
- **Exclusão da categoria ou da conta padrão:** o layout continua existindo, sem o padrão (FK com `ON DELETE SET NULL`). O layout não impede a exclusão.

## Origem

Spec [006-importacao-de-transacoes](../features/006-importacao-de-transacoes/spec.md) (FR-015 a FR-023 e FR-035); a leitura de um arquivo com o layout também está lá (FR-024 a FR-034 e FR-038). A migration `AddImportLayouts` criou as três tabelas; o `Down()` as remove sem tocar nas demais.
