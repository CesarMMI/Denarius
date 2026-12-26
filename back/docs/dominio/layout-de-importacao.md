# Layout de importação

Como ler o extrato que um banco exporta: o formato do arquivo, as opções desse formato, as linhas a ignorar, se há cabeçalho, se o sinal dos valores é invertido e em que coluna estão a data, a descrição e o valor, mais uma categoria e uma conta padrão. É só uma definição: ler um arquivo com ela não grava nada, e as [transações](transacao.md) não guardam o layout de onde vieram. Código: `Denarius.Domain/Imports/`.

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

## Leitura de um arquivo

- **Arquivo:** até 5 MB (5.242.880 bytes) e texto. Com o BOM do UTF-8, é lido como UTF-8; sem ele, como UTF-8 se for UTF-8 válido, e como Windows-1252 se não for. Não é legível com um caractere de controle (U+0000 a U+001F, exceto a tabulação, o LF e o CR; U+007F; U+0080 a U+009F), salvo um único 0x1A no fim, que é ignorado; com o BOM e uma sequência UTF-8 inválida; ou, no Windows-1252, com um dos cinco bytes sem caractere (0x81, 0x8D, 0x8F, 0x90 e 0x9D). A extensão e o tipo declarado do arquivo não decidem nada.
- **Só na memória:** o arquivo não é gravado no banco, em disco nem nos logs, e o nome dele não é usado. As mensagens de erro nunca repetem o conteúdo: só o motivo e, quando houver, o número da linha.
- **Linhas:** separadas por CRLF, LF ou CR. As `SkippedLines` primeiras linhas físicas, inclusive as em branco, são descartadas como texto, antes de qualquer leitura de aspas ou colunas. Uma linha é em branco quando todos os campos, sem os espaços e as tabulações das pontas, estão vazios: ela é pulada, não conta no limite e não pode ser o cabeçalho. Com cabeçalho, a primeira linha não em branco depois das ignoradas é o cabeçalho, descartado salvo se tiver aspas sem par.
- **Arquivo recusado inteiro,** com o motivo e sem nenhuma linha (`AppException`): acima de 5 MB, não legível (com a linha do primeiro caractere inválido), com aspas sem fechamento até o fim (com a linha onde elas abrem), sem linhas de dados ou com mais de 2.000.
- **Aspas:** um campo que começa com aspa pode conter o separador, quebras de linha e aspas duplicadas (`""`), e as aspas que o envolvem são retiradas; um texto depois da aspa de fechamento faz parte do campo. Um campo que não começa com aspa, inclusive com um espaço antes dela, é lido sem aspas.
- **Aspas sem par:** um campo entre aspas com dois ou mais destes sinais, uma quebra de linha, o separador e um texto depois da aspa de fechamento, indica uma aspa solta que juntou linhas ou colunas. A linha vem inválida, em qualquer coluna e também no cabeçalho.
- **Colunas:** as colunas sem campo são ignoradas, assim como as vazias além do número de colunas. Uma coluna preenchida além dele torna a linha "Linha com colunas a mais.".

### Uma linha (`ImportLineReader`)

- Cada linha de dados vem na ordem do arquivo, com o número da linha onde ela começa (a partir de 1). Válida, traz a data, a descrição e o valor; inválida, só o primeiro motivo desta ordem: "Aspas sem par juntaram as linhas N a M." ou, numa linha só, "Aspas sem par juntaram colunas desta linha.", "Linha incompleta." (falta a coluna do campo de data, de descrição ou de valor), "Linha com colunas a mais.", "Data inválida.", "Valor inválido.", a regra do valor da transação e a regra da descrição. Uma linha inválida não tem avisos.
- **Data:** no formato do campo, sem os espaços das pontas. Três partes só de algarismos, separadas pelo mesmo caractere (`/`, `-` ou `.`) nas duas posições, com o dia e o mês de 1 ou 2 algarismos e o ano de 4 ou de 2 (lido como 20aa). O que vier depois de um espaço ou de um `T` (a hora) é ignorado. É "Data inválida." uma data vazia, fora dessa forma, que não existe ou com o ano fora de 1900 a 2999. Essa faixa de anos é só da leitura. Vale o dia do calendário, sem fuso.
- **Valor:** no formato do campo. O separador de milhar é opcional e só vale em grupos de três algarismos. Aceita o sinal (`+`, `-` ou `−`) antes ou depois de `R$`, parênteses em volta de tudo como negativo e espaços (inclusive o não separável) nas pontas e entre o sinal, o `R$` e o número. Outras formas (`42,90-`, `42,90 D`, sinal repetido, sinal com parênteses, `R$` repetido, vazio) são "Valor inválido.". O valor é conferido no texto, sem arredondar e sem limite de algarismos: mais de duas casas decimais (os zeros à direita não contam, então `42,900` vale 42,90) ou a parte inteira acima do limite recebem a regra do [dinheiro](objetos-de-valor/dinheiro.md). Com `InvertSign`, o sinal é invertido antes dessas regras.
- **Descrição:** as quebras de linha e as tabulações viram espaço, e valem as regras da [descrição](objetos-de-valor/descricao.md): em branco, a linha é inválida.
- **Linha de saldo:** uma linha válida cuja descrição começa com "SALDO" ou "S A L D O", sem distinguir maiúsculas, vem com o aviso de linha de saldo. É só um aviso: a linha continua válida.
- **Possíveis duplicadas:** com uma conta, as linhas válidas sem o aviso de saldo vêm com a possível duplicada de cada uma, pelas regras da verificação de um lote (FR-009 a FR-011 da [spec](../features/006-importacao-de-transacoes/spec.md)), como itens de um lote na ordem do arquivo. Sem conta, ou com uma conta inexistente, nenhuma linha é apontada, e não é erro.

## Regras

- Layout inexistente: `NotFoundException` ("Layout de importação não encontrado."). Categoria ou conta padrão inexistente: `NotFoundException` ("Categoria não encontrada." ou "Conta não encontrada."), como na criação de uma transação.
- **Edição:** substitui todos os dados, inclusive a lista de campos, sem mudar o formato.
- **Exclusão:** sem restrição, e não afeta nenhuma transação.
- **Exclusão da categoria ou da conta padrão:** o layout continua existindo, sem o padrão (FK com `ON DELETE SET NULL`). O layout não impede a exclusão.
- **Listagem:** ordem fixa pelo nome (alfabética, conforme a seção [Ordenação](../api.md#ordenação) do `api.md`), depois pela data de criação e pelo id, todos crescentes. Contagem, ordem e paginação são feitas no banco ([Paginação](../api.md#paginação), 10 por página sem parâmetros).

## Origem

Spec [006-importacao-de-transacoes](../features/006-importacao-de-transacoes/spec.md) (FR-015 a FR-039). A migration `AddImportLayouts` criou as três tabelas; o `Down()` as remove sem tocar nas demais.
