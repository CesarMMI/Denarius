# Importação de transações

## Objetivo

Registrar de uma vez muitas transações vindas de outra fonte, como o extrato de um banco, sem lançá-las uma a uma, e saber antes quais delas parecem já registradas, para não contar o mesmo dinheiro duas vezes. Entidade em [docs/dominio/transacao.md](../../dominio/transacao.md).

Cada banco exporta o extrato num formato próprio. Para não descrever o arquivo a cada importação, o consumidor cadastra um **layout de importação** por formato de arquivo: como o arquivo é lido e em que coluna estão a data, a descrição e o valor. Com a definição de um layout, o sistema lê o arquivo e devolve as linhas interpretadas, com as inválidas e as que parecem já registradas apontadas, sem gravar nada; registrar continua sendo o lote. Entidade nova em `docs/dominio/layout-de-importacao.md`.

## Cenários

### Lote

1. **Dado** uma conta e uma categoria, **quando** o consumidor envia um lote de 300 transações válidas, **então** as 300 são registradas, a resposta informa a quantidade criada, e os saldos e os relatórios passam a incluí-las.
2. **Dado** um lote em que o terceiro item tem valor zero e o sétimo tem descrição com 256 caracteres, **quando** ele é enviado, **então** nenhuma transação é registrada e a resposta aponta os dois itens pela posição, cada um com o motivo.
3. **Dado** um lote em que um item referencia uma categoria ou uma conta inexistente, **quando** ele é enviado, **então** nenhuma transação é registrada e a resposta aponta o item e o motivo.
4. **Dado** um lote vazio, com mais de 2.000 itens, com um item nulo ou com um campo de tipo errado, **quando** ele é enviado, **então** é recusado com explicação, sem registrar nada.
5. **Dado** uma falha inesperada durante a gravação de um lote, **então** a resposta é o erro genérico (500) e nenhuma transação dele fica registrada.
6. **Dado** um lote que repete uma transação já registrada, **quando** ele é enviado, **então** ela é registrada de novo: o registro em lote não recusa duplicadas, e decidir é do consumidor.
7. **Dado** um lote com várias transações na mesma data, **quando** ele é registrado, **então** a lista de transações as ordena, nessa data, como se tivessem sido registradas uma a uma na ordem do lote: na ordem padrão (data decrescente), o último item do lote vem primeiro; na ordem por data crescente, o primeiro.

### Possíveis duplicadas na leitura de um arquivo (alterado em 2026-12-26)

8. **Dado** a transação registrada (conta A, 05/11/2026, −42,90), **quando** um arquivo com uma linha de 05/11/2026 e −42,90, com qualquer descrição que não pareça de saldo (FR-031), é lido com a conta A, **então** a linha vem apontada como possível duplicada dessa transação, com o identificador e a descrição dela, e nada é gravado.
9. **Dado** uma transação registrada (conta A, 05/11/2026, −5,00) e um arquivo com duas linhas iguais a ela, **quando** ele é lido com a conta A, **então** só a primeira das duas é apontada. Com duas transações registradas iguais, as duas são apontadas: a primeira linha com a transação registrada antes, e a segunda com a outra.
10. **Dado** uma linha com a mesma data e o mesmo valor de uma transação registrada noutra conta, ou na mesma conta com outra data ou outro valor (inclusive o mesmo valor com o sinal trocado), **quando** o arquivo é lido com a conta A, **então** a linha não é apontada.
11. **Dado** uma linha inválida ou com o aviso de linha de saldo, ou uma conta que não existe, **quando** o arquivo é lido com essa conta, **então** a linha não é apontada, sem erro.

### Layouts de importação

12. **Dado** uma categoria C e uma conta A, **quando** o consumidor cria um layout com o nome "Extrato TXT", o formato texto delimitado, o separador `;`, 3 colunas, nenhuma linha ignorada, sem cabeçalho, sem inverter o sinal, os campos 1 → data (dia, mês, ano), 2 → descrição e 3 → valor (vírgula decimal), a categoria padrão C e a conta padrão A, **então** o layout é salvo, e consultá-lo ou listá-lo devolve exatamente esses dados.
13. **Dado** um layout sem campo de data, de descrição ou de valor, com dois campos para o mesmo destino ou na mesma posição, com o formato da data num campo que não é de data (ou um campo de data sem ele), com o separador `"`, com o número de colunas menor que a maior posição dos campos ou com o nome em branco ou de 101 caracteres, **quando** o consumidor tenta criá-lo, ou deixar assim um layout salvo, **então** a solicitação é recusada com o motivo (400), e nada é salvo nem mudado. Com uma categoria ou conta padrão inexistente, a resposta é 404.
14. **Dado** o layout do cenário 12, **quando** o consumidor o edita trocando o nome, o separador e os campos, **então** os dados novos substituem os antigos. Uma edição com outro formato é recusada (400). Excluí-lo não afeta nenhuma transação. Consultar, editar ou excluir um layout inexistente responde 404. Com os layouts "Cartão", "árvore" e "Banco", a listagem os devolve na ordem "árvore", "Banco", "Cartão", paginada como as demais listas.
15. **Dado** o layout do cenário 12, **quando** a categoria C, sem transações, é excluída, **então** o layout continua existindo, sem categoria padrão. O mesmo vale para a conta A.

### Leitura de um arquivo

Exemplo dos cenários 16 a 22: o arquivo `extrato.txt`, em Windows-1252, separado por `;` e sem cabeçalho, com 300 linhas como `05/11/2026;PADARIA SÃO JOÃO;-42,90`, e o layout L, igual ao do cenário 12.

16. **Leitura**: **dado** `extrato.txt` e a definição do layout L, **quando** o consumidor pede a leitura sem conta, **então** recebe as 300 linhas na ordem do arquivo, cada uma com o número da sua linha no arquivo, a data 05/11/2026, a descrição "PADARIA SÃO JOÃO", com os acentos certos, e o valor −42,90. Nada é gravado.
17. **Cabeçalho e linhas ignoradas**: **dado** um arquivo com duas linhas de agência e conta, o cabeçalho `Data;Histórico;Valor` e as transações, e um layout que ignora 2 linhas e tem cabeçalho, **quando** ele é lido, **então** a primeira linha devolvida é a 4 do arquivo, e o cabeçalho não aparece como transação.
18. **Linhas inválidas**: **dado** um arquivo em que a linha 3 tem a data `31/02/2026`, a 5 tem o valor `42,90 D`, a 6 tem o valor `0,00`, a 8 tem só duas colunas, a 9 tem uma descrição de 256 caracteres e a 10 é `05/11/2026;PADARIA;SÃO JOÃO;-42,90`, com um `;` a mais na descrição, **quando** ele é lido, **então** essas linhas vêm com os motivos "Data inválida.", "Valor inválido.", o da regra do valor zero, "Linha incompleta.", o da regra da descrição e "Linha com colunas a mais.", e as demais vêm normalmente.
19. **Linha de saldo**: **dado** a linha `04/11/2026;SALDO ANTERIOR;1.500,00`, **quando** o arquivo é lido, **então** ela vem válida, com o aviso de linha de saldo.
20. **Possíveis duplicadas**: **dado** a transação registrada (conta A, 05/11/2026, −42,90, "Padaria"), **quando** `extrato.txt` é lido com a conta A, **então** a primeira linha com 05/11/2026 e −42,90 vem apontada como possível duplicada dessa transação, com o identificador e a descrição dela, pelas regras dos cenários 8 a 11. Lida sem conta ou com outra conta, nenhuma linha vem apontada.
21. **Inverter o sinal**: **dado** uma fatura de cartão em que as compras são positivas (`120,00`), **quando** ela é lida com um layout que inverte o sinal, **então** a linha vem com o valor −120,00.
22. **Arquivo recusado**: **dado** um arquivo com mais de 5 MB, que não é texto legível (como uma planilha ou um PDF), com aspas sem fechamento, sem nenhuma linha de dados ou com mais de 2.000, **quando** ele é lido, **então** a resposta é um erro com o motivo, sem repetir o conteúdo do arquivo e sem nenhuma linha, e nada é gravado. Uma solicitação sem arquivo ou com dois arquivos também é recusada.
23. **Definição inválida**: **dado** uma definição que quebra alguma regra de leitura do layout (formato, separador, linhas ignoradas ou campos, como no cenário 13), **quando** um arquivo é lido com ela, **então** ela é recusada (400), e o arquivo não é lido.
24. **Linha sem descrição**: **dado** um arquivo em que a linha 2 é `05/11/2026;;-42,90` e a 3 é `05/11/2026;   ;-10,00`, **quando** ele é lido, **então** as duas vêm inválidas, com o motivo da regra da descrição da transação. Num layout em que a descrição é a última coluna, uma linha sem essa coluna é "Linha incompleta.".

### Layouts salvos sem campo de descrição (retirado em 2026-12-26)

25. Retirado em 2026-12-26 (FR-042). Dizia que um layout salvo sem campo de descrição era listado e consultado como foi salvo.
26. Retirado em 2026-12-26 (FR-042). Dizia que esse layout era recusado na edição e na leitura até ganhar o campo; a recusa vale para qualquer definição sem ele e está nos cenários 13 e 23.

### Descrição e data nos lotes (2026-12-25)

27. **Dado** um lote em que o segundo item não tem o campo de descrição, o terceiro o tem nulo e o quarto, só com espaços, **quando** ele é enviado, **então** nenhuma transação é registrada, e a resposta aponta os três itens pela posição, todos com o motivo da regra da descrição.
28. **Dado** itens com a data `2026-11-05`, `2026-11-05T10:30:00` e `2026-11-05T23:00:00-03:00`, **quando** o lote é registrado, **então** os três são do dia 05/11/2026. Na leitura de um arquivo, a data de uma linha válida vem como `2026-11-05`.

### Aspas sem par (2026-12-26)

29. **Linhas juntadas**: **dado** um arquivo com as linhas `05/11/2026;"BAR A;-1,00`, `06/11/2026;PAO;-2,00`, `07/11/2026;"BAR B;-3,00` e `08/11/2026;CAFE;-4,00`, em que duas descrições começam com uma aspa que não fecham, **quando** ele é lido, **então** vêm duas linhas: a 1, inválida, com o motivo "Aspas sem par juntaram as linhas 1 a 3.", e a 4, válida.
30. **Colunas juntadas**: **dado** um layout de 4 colunas (data, descrição, valor e uma sem campo, o saldo) e a linha `05/11/2026;"BAR A;"-1,00";"100,00"`, **quando** ela é lida, **então** vem inválida, com o motivo "Aspas sem par juntaram colunas desta linha.", e não com o saldo no lugar do valor.
31. **Cabeçalho**: **dado** um layout com cabeçalho e um arquivo em que a primeira linha não em branco é `Data;"Histórico;Valor` e a próxima aspa está na linha 3, **quando** ele é lido, **então** as linhas 1 a 3 não são descartadas como cabeçalho: vêm como uma linha inválida, com o motivo do cenário 29, e as demais são lidas como transações.
32. **Campos bem formados**: **dado** uma descrição ou uma coluna sem campo com só uma quebra de linha (`"nota 1` e, na linha seguinte, `nota 2"`), com só o separador (`"A; B"`) ou com texto depois da aspa de fechamento (`"BAR DO ZE" LTDA`), ou um cabeçalho com um campo de duas linhas, **quando** o arquivo é lido, **então** nada muda: as linhas vêm válidas, e o cabeçalho é descartado.

### Verificação de um lote (2026-12-26)

33. **Dado** a API depois desta alteração, **quando** um consumidor envia itens à verificação de um lote (`POST api/transactions/batch/duplicates`), **então** a resposta é 404, sem corpo, a mesma de um endereço que não existe, e nada é gravado. Ela não diz que não há duplicadas. Registrar um lote, excluir em massa e ler um arquivo respondem como antes.
34. **Dado** um consumidor que verificava os itens de um extrato de uma conta antes de registrá-los, **quando** ele lê o arquivo com essa conta, **então** as linhas vêm com as possíveis duplicadas que a verificação apontaria para os mesmos itens, sem os de saldo. As linhas de saldo e as inválidas não são comparadas (FR-032), então uma transação registrada que uma linha de saldo tomava pode ser apontada numa linha seguinte.

**Casos-limite da leitura**

- Uma linha é em branco quando todos os seus campos, sem os espaços e as tabulações das pontas, estão vazios (``, `   `, `;;;`, `; ;`, `"";""`). Ela é ignorada, não conta no limite de 2.000 e não pode ser o cabeçalho.
- Colunas sem campo, dentro do número de colunas do layout, são ignoradas, assim como as colunas vazias além dele (`05/11/2026;PADARIA;-42,90;` vale). Uma coluna preenchida além dele torna a linha "Linha com colunas a mais.".
- Uma linha sem a coluna do campo de data, de descrição ou de valor é "Linha incompleta.".
- Um campo entre aspas pode conter o separador, quebras de linha e aspas duplicadas (`""`), e as aspas que o envolvem são retiradas antes de ler a data e o valor (`"05/11/2026";"-42,90"` vale). Um texto depois da aspa de fechamento faz parte do campo. Um campo que não começa com aspa, inclusive com um espaço antes dela, é lido sem aspas: as aspas são texto, e o separador dentro dele divide o campo.
- Um campo entre aspas com dois ou mais destes, uma quebra de linha, o separador e um texto depois da aspa de fechamento, torna a linha inválida (FR-038, 2026-12-26).
- Se um campo entre aspas não fecha até o fim, o arquivo é recusado inteiro (FR-033), mesmo que outras linhas tenham aspas sem par: elas só aparecem numa nova leitura.
- Espaços nas pontas da data e do valor são ignorados (`05/11/2026; PADARIA; -42,90` vale), assim como entre o sinal, o `R$` e o número (`- 42,90`).
- Duas linhas iguais no arquivo são duas transações; com uma conta, só a primeira coincide com uma transação registrada igual a elas (FR-010).
- No formato dia, mês, ano: `05/11/26` é 05/11/2026; `5-11-2026` e `05.11.2026` valem; `05/11-2026`, com separadores diferentes, é "Data inválida.". A hora depois da data (`05/11/2026 10:30`, `2026-11-05T10:30:00`) é ignorada.

## Requisitos

### Lote

- **FR-001**: O sistema DEVE permitir registrar um lote de transações numa só solicitação, cada item com os mesmos campos da criação de uma transação: descrição, data, valor, categoria e conta.
- **FR-002**: Cada item do lote DEVE ser validado com as mesmas regras da criação de uma transação.
- **FR-003**: O registro do lote DEVE ser tudo ou nada: se algum item for inválido, ou se a gravação falhar, nenhuma transação do lote fica registrada.
- **FR-004**: Um lote recusado por itens inválidos DEVE ter na resposta todos os itens inválidos, e não só o primeiro, cada um identificado pela posição no lote e com o motivo, inclusive categoria ou conta inexistente.
- **FR-005**: O lote DEVE ter de 1 a 2.000 itens; fora disso, DEVE ser recusado sem registrar nada.
- **FR-006**: A resposta de um lote registrado DEVE informar a quantidade de transações criadas.
- **FR-007**: Nos desempates da listagem de transações, as transações de um lote DEVEM se comportar como se tivessem sido registradas uma a uma, na ordem do lote.
- **FR-008**: O registro em lote NÃO DEVE recusar itens que coincidam com transações já registradas.
- **FR-014**: As respostas de erro e os logs NÃO DEVEM repetir os dados dos itens (valores, descrições, datas): só a posição do item e o motivo.

### Possíveis duplicadas (alterado em 2026-12-26)

- **FR-009**: Uma linha lida com uma conta DEVE ser apontada como possível duplicada quando coincide com uma transação já registrada: mesma conta, mesma data e mesmo valor (com o sinal), independente da descrição e da categoria. O FR-032 diz quais linhas são comparadas.
- **FR-010**: Cada transação registrada DEVE corresponder a no máximo uma linha. As linhas DEVEM ser consideradas na ordem do arquivo e, entre as transações registradas que coincidem com elas, a registrada antes DEVE ser associada primeiro. Linhas iguais entre si não são duplicadas umas das outras.
- **FR-011**: Cada linha apontada DEVE trazer a transação registrada com que coincide: o identificador e a descrição dela. Uma linha sem essa transação ou não coincide com nenhuma, ou não foi comparada (FR-032).
- **FR-012**: Retirado em 2026-12-26. Dizia o que a verificação de um lote pedia de cada item (FR-040).
- **FR-013**: As possíveis duplicadas DEVEM ser buscadas, na fonte dos dados, só entre as transações registradas da conta, do período e dos valores das linhas comparadas, e não entre todas.

### Layouts de importação

- **FR-015**: O sistema DEVE permitir criar, consultar, listar, editar e excluir layouts de importação. Um layout tem nome, formato, as opções de leitura do formato, a categoria padrão e a conta padrão (ambas opcionais), se inverte o sinal dos valores, quantas linhas ignorar no início do arquivo, se o arquivo tem cabeçalho e os campos.
- **FR-016**: O nome DEVE ser obrigatório, sem espaços nas pontas, com 1 a 100 caracteres depois de tirá-los, e não precisa ser único.
- **FR-017**: O formato DEVE ser texto delimitado, o único por enquanto, e NÃO DEVE mudar depois da criação: uma edição com outro formato DEVE ser recusada. As opções de leitura dependem do formato. As do texto delimitado são o número de colunas do arquivo, de 1 a 100 e no mínimo a maior posição dos campos, e o separador: um só caractere (um ponto de código Unicode), que não pode ser letra, algarismo, espaço (qualquer espaço Unicode, inclusive o não separável), aspas (`"`) nem caractere de controle além da tabulação. Separadores que também aparecem na data ou no valor (`/`, `-`, `.`, `,`) são aceitos: a data e o valor são lidos depois da divisão em colunas, e o conflito vira colunas a mais (FR-027).
- **FR-018**: As linhas a ignorar DEVEM ser um inteiro de 0 a 100, contado em linhas do arquivo desde a primeira, inclusive as em branco. As linhas ignoradas são descartadas como texto, antes de qualquer leitura de aspas ou colunas. Com cabeçalho, a primeira linha que não está em branco depois das ignoradas é o cabeçalho e não é lida como transação, salvo se tiver aspas sem par (FR-038, 2026-12-26).
- **FR-019**: Cada campo DEVE ter a posição (o número da coluna, de 1 a 100) e o destino: data, descrição ou valor. O campo de data DEVE ter o formato da data (dia, mês, ano; mês, dia, ano; ou ano, mês, dia), e o de valor, o formato do valor (vírgula decimal, como em 1.234,56, ou ponto decimal, como em 1,234.56). Os demais campos NÃO DEVEM ter formato.
- **FR-020** (alterado em 2026-12-25): Um layout DEVE ter exatamente um campo de data, um de descrição e um de valor, cada um numa posição diferente.
- **FR-021**: A categoria e a conta padrão, quando informadas, DEVEM existir. Excluir uma categoria ou uma conta DEVE tirá-la dos layouts que a têm como padrão, sem excluir esses layouts. O layout não impede a exclusão, e as demais regras de exclusão (como a de ter transações) continuam valendo.
- **FR-022**: A listagem de layouts DEVE ser paginada conforme a seção "Paginação" do `api.md` e ordenada pelo nome, em ordem alfabética, com os desempates da seção "Ordenação".
- **FR-023**: Excluir um layout NÃO DEVE afetar nenhuma transação: as transações não guardam o layout de onde vieram.

### Leitura de um arquivo

- **FR-024**: O sistema DEVE permitir ler um arquivo com a definição de leitura de um layout, sem gravar nada, devolvendo as linhas interpretadas. A definição vem na própria solicitação, pode ser a de um layout salvo ou uma ainda não salva, e traz só a parte de leitura: o formato, as opções do formato, as linhas ignoradas, o cabeçalho, inverter o sinal e os campos, com as regras dos FR-017 a FR-020. O nome e os padrões não fazem parte dela, e as duplicadas usam só a conta da solicitação (FR-032). A extensão e o tipo declarado do arquivo NÃO DEVEM decidir nada.
- **FR-025**: O arquivo DEVE ter até 5 MB (5.242.880 bytes) e ser texto. Com o BOM do UTF-8, é lido como UTF-8; sem ele, como UTF-8 se for UTF-8 válido, e como Windows-1252 se não for. Não é legível se tiver um caractere de controle (U+0000 a U+001F, exceto a tabulação, o LF e o CR; U+007F; e U+0080 a U+009F), salvo um único 0x1A no fim do arquivo, que é ignorado, se tiver o BOM do UTF-8 e uma sequência UTF-8 inválida, ou se, lido como Windows-1252, tiver um dos cinco bytes sem caractere (0x81, 0x8D, 0x8F, 0x90 e 0x9D).
- **FR-026**: As linhas DEVEM ser separadas por CRLF, LF ou CR, e os campos, pelo separador do layout, com os campos entre aspas como nos casos-limite. As linhas em branco (casos-limite) são ignoradas. As linhas de dados são as que sobram depois das ignoradas e do cabeçalho, de 1 a 2.000.
- **FR-027** (alterado em 2026-12-26): Cada linha de dados DEVE vir na ordem do arquivo, com o número da linha do arquivo onde ela começa (a partir de 1) e, se válida, a data, a descrição e o valor; se inválida, o primeiro motivo desta ordem: um dos dois de aspas sem par (FR-038), "Linha incompleta." (falta a coluna do campo de data, de descrição ou de valor), "Linha com colunas a mais." (uma coluna preenchida além do número de colunas do layout), "Data inválida.", "Valor inválido.", a regra do valor da transação que ela viola e a regra da descrição. Uma linha inválida não tem avisos.
- **FR-028**: A data DEVE ser lida no formato do campo, sem os espaços das pontas: três partes só de algarismos, separadas pelo mesmo caractere (`/`, `-` ou `.`) nas duas posições, com o dia e o mês de 1 ou 2 algarismos e o ano de 4 ou de 2 (lido como 20aa), ignorando o que vier depois de um espaço ou de um `T`. É "Data inválida." uma data vazia, fora dessa forma, que não existe (31/02) ou com o ano fora de 1900 a 2999. Vale o dia do calendário, sem fuso. Essa faixa de anos é só da leitura: a criação e a edição de transações não mudam.
- **FR-029**: O valor DEVE ser lido no formato do campo. O separador de milhar é opcional e só vale em grupos de três algarismos (com vírgula decimal, `42.90` é "Valor inválido."). O valor aceita o sinal (`+`, `-` ou o menos Unicode `−`) antes ou depois de `R$`, parênteses em volta de tudo como negativo e espaços (inclusive o não separável) nas pontas e entre o sinal, o `R$` e o número. Outras formas (`42,90-`, `42,90 D`), o sinal repetido (`+-42,90`), o sinal junto com parênteses (`-(42,90)`), o `R$` repetido e o valor vazio são "Valor inválido.". O valor é conferido no texto, sem arredondar: mais de duas casas decimais (os zeros à direita não contam: `42,900` vale 42,90), ou a parte inteira acima do limite, recebem a regra correspondente da transação, por mais algarismos que tenham. Num layout que inverte o sinal, o sinal é invertido antes das regras do valor da transação (diferente de zero, até duas casas decimais e até o limite).
- **FR-030**: A descrição DEVE ter as quebras de linha e as tabulações trocadas por espaço e seguir as regras da descrição da transação (obrigatória, sem espaços nas pontas, até 255 caracteres). Uma linha com a descrição em branco é inválida, com o motivo dessa regra (alterado em 2026-12-25).
- **FR-031**: Uma linha válida cuja descrição começa com "SALDO" ou "S A L D O", sem distinguir maiúsculas, DEVE vir com o aviso de linha de saldo. É uma heurística e só um aviso: a linha continua válida (inclusive um "SALDOS DO MÊS" de uma compra real), e decidir é do consumidor.
- **FR-032**: Com uma conta na solicitação, as linhas válidas sem o aviso de saldo DEVEM vir com a possível duplicada de cada uma, pelas regras dos FR-009 a FR-011. As linhas de saldo não entram no pareamento, para não tomarem a transação registrada de uma linha real. Sem conta, nenhuma linha é apontada; com uma conta inexistente, também não, e não é erro.
- **FR-033**: Um arquivo acima de 5 MB, não legível (com o número da linha do primeiro caractere inválido), com aspas sem fechamento até o fim (com o número da linha onde elas abrem), sem linhas de dados ou com mais de 2.000 DEVE ser recusado inteiro, com o motivo e sem nenhuma linha.
- **FR-034**: O sistema NÃO DEVE gravar o arquivo nem trechos dele (no banco, em disco ou nos logs) nem usar o nome dele em logs ou respostas, e as respostas de erro da leitura NÃO DEVEM repetir o conteúdo do arquivo: só o motivo e, quando houver, o número da linha. Uma solicitação com mais de um arquivo DEVE ser recusada.

### Alteração de 2026-12-25

- **FR-035**: Retirado em 2026-12-26 (FR-042). Dizia como um layout salvo sem campo de descrição era mantido.
- **FR-036**: A data DEVE ser só o dia do calendário: nas linhas de um arquivo lido, DEVE ser devolvida sem hora nem fuso (`AAAA-MM-DD`); no registro de um lote, o sistema DEVE continuar aceitando todas as formas que aceitava, com ou sem hora e fuso, e considerar só o dia como escrito, com a mesma exceção do dia 01/01/0001 com hora, que passa a contar como data ausente.
- **FR-037**: A descrição obrigatória, no lote, nos layouts e nas linhas lidas, o formato da data nas linhas lidas e a recusa do dia 01/01/0001 com hora nos lotes (FR-036) são mudanças incompatíveis e saem sem versionar as rotas, por exceção à B2 aprovada pelo usuário em 2026-12-25. O caminho de migração é o consumidor enviar sempre uma descrição em cada item, incluir o campo de descrição em cada layout e ler a data como um dia (`AAAA-MM-DD`). As demais partes dessas rotas NÃO DEVEM mudar. Os contratos são republicados em `contracts/` (importação 2.0.0 e lote 2.0.0).

### Alteração de 2026-12-26

- **FR-038**: Um campo entre aspas tem aspas sem par quando reúne ao menos dois destes sinais: o conteúdo tem uma quebra de linha; o conteúdo tem o separador; e há texto, além de espaços e tabulações, depois da aspa de fechamento. Um sinal sozinho é aceito, como antes. Uma linha com um campo assim, em qualquer coluna, com ou sem campo e além do número de colunas, DEVE vir inválida, com o motivo "Aspas sem par juntaram as linhas N a M." (N é a linha do arquivo onde ela começa, e M, a linha do arquivo onde ela termina) ou, se N e M são a mesma, "Aspas sem par juntaram colunas desta linha.". Vale também para a linha que seria o cabeçalho: ela vem como linha inválida, e a seguinte não toma o seu lugar. Ela conta como uma só no mínimo de 1 e no máximo de 2.000 linhas de dados.
- **FR-039**: A alteração é tratada como compatível: nenhum campo, formato ou significado de status muda, e o motivo de uma linha inválida ganha dois textos. Ela muda, porém, o resultado de alguns arquivos: um campo correto com dois dos sinais do FR-038, como uma observação de duas linhas que tem o separador, vinha válido e passa a vir inválido; e um cabeçalho com aspas sem par passa a contar como linha de dados, então um arquivo só com ele deixa de ser recusado, e um com ele e mais 2.000 linhas passa a ser. O contrato é republicado (importação 2.1.0).

### Alteração de 2026-12-26: verificação de um lote

- **FR-040**: A verificação de um lote (`POST api/transactions/batch/duplicates`) DEVE ser retirada, porque a leitura de um arquivo já aponta as possíveis duplicadas (FR-032). A regra que as define não muda (FR-009 a FR-011).
- **FR-041**: Retirar a rota é incompatível e sai sem versioná-la, por exceção à B2 aprovada pelo usuário em 2026-12-26. O caminho de migração é o consumidor ler o arquivo, uma vez por conta e enviando a conta: sem ela, a leitura responde com sucesso e sem nenhuma duplicada, e a verificação recusava o item sem conta. O arquivo vai inteiro, e não só a conta, a data e o valor, com a proteção do FR-034. Ficam sem verificação prévia os itens que não vêm de um arquivo que a leitura aceita, os que o consumidor muda depois de ler e as linhas que ela não compara (FR-032); o registro continua não recusando duplicadas (FR-008). As demais rotas NÃO DEVEM mudar. O contrato dos lotes é republicado (3.0.0), e o da importação passa a descrever a regra por extenso, sem mudar nenhuma resposta (2.2.1).

### Alteração de 2026-12-26: layouts sem campo de descrição

- **FR-042**: O tratamento próprio dos layouts salvos sem campo de descrição (FR-035) DEVE ser retirado: nenhum layout gravado está assim (conferido em 2026-12-25), e desde então a API não salva um sem o campo. O FR-020 é garantido ao salvar um layout e ao ler um arquivo; a saída não o confere de novo, e o que a API devolve de um layout gravado sem o campo por outro meio deixa de ser definido. É uma alteração compatível: nenhuma resposta muda. O contrato é republicado sem a ressalva da saída (importação 2.2.2).

## Regras de negócio e erros

- Item inválido (inclusive categoria ou conta inexistente) e lote vazio ou acima de 2.000 itens: 400, sem registrar nada. Diferente da criação de uma transação, categoria ou conta inexistente num item é 400, e não 404: o recurso pedido é o lote, e o erro é de um item dele. Essa exceção à tabela de erros do `api.md` entra nele.
- O erro segue o `ProblemDetails`, com os erros identificados pela posição do item; o formato exato fica em `contracts/`. Item nulo é um item inválido, apontado pela posição. Corpo malformado ou campo de tipo errado: 400, como todo corpo que não pode ser lido (`docs/api.md`, Erros).
- Uma possível duplicada é só um aviso: duas transações legítimas podem ter a mesma conta, data e valor (dois cafés no mesmo dia). O aviso vale para o momento da leitura: conferir de novo é ler o arquivo outra vez.
- Layout inválido: 400, com o motivo, sem salvar. Edição com outro formato: 400. Layout inexistente: 404. Categoria ou conta padrão inexistente: 404 ("Categoria não encontrada." ou "Conta não encontrada."), como na criação de uma transação.
- Leitura com a definição inválida, sem o arquivo, com mais de um arquivo ou com o arquivo recusado (FR-033): 400, com o motivo. O limite da requisição de leitura deixa uma folga acima dos 5 MB do arquivo, para a definição, e fica no contrato: um arquivo acima de 5 MB numa requisição dentro desse limite é 400 ("O arquivo passa de 5 MB."); uma requisição acima dele é 413, como no `api.md`. Linhas inválidas não são erro da solicitação: a leitura responde com sucesso, e cada uma traz o seu motivo.
- O layout é só uma definição de leitura: ler um arquivo não registra nada, e o layout não é usado no registro do lote.

## Critérios de sucesso

- **SC-001**: 100% dos lotes com ao menos um item inválido terminam sem nenhuma transação registrada, e 100% dos itens inválidos aparecem na resposta com o motivo.
- **SC-002**: Depois de registrar um lote de N itens, há exatamente N transações novas, com os dados dos itens, e o saldo de cada conta muda exatamente pela soma dos valores dos itens dela.
- **SC-003** (alterado em 2026-12-26): Em 100% dos casos, a leitura com uma conta aponta exatamente as linhas e as transações registradas definidas pelos FR-009, FR-010 e FR-032, nem mais nem menos.
- **SC-004** (alterado em 2026-12-26): No PostgreSQL do ambiente local de desenvolvimento, com 10.000 transações registradas, um lote de 2.000 itens é registrado em até 2 s (mediana de 20 requisições). O tempo das possíveis duplicadas está no SC-007.
- **SC-005**: Em 100% dos arquivos de teste, em UTF-8 e em Windows-1252, com e sem cabeçalho, cada linha devolvida tem exatamente o número da linha, a data, a descrição (com os acentos do arquivo), o valor, o motivo e os avisos esperados.
- **SC-006**: Depois de qualquer leitura, aceita ou recusada, não há nenhuma transação nova, nenhum arquivo gravado em disco e nenhum dado do arquivo nos logs.
- **SC-007**: No PostgreSQL do ambiente local de desenvolvimento, com 100.000 transações registradas, um arquivo de 2.000 linhas é lido com uma conta em até 500 ms (mediana de 20 requisições, depois de 5 de aquecimento).
- **SC-008**: No mesmo ambiente, os piores arquivos aceitos de 5 MB (uma só linha, uma linha com milhões de colunas e milhões de linhas em branco) são lidos ou recusados em até 2 s cada, e a memória alocada pela leitura não passa de 10 vezes o tamanho do arquivo.
- **SC-009**: Retirado em 2026-12-26 (FR-042).
- **SC-010**: 100% das linhas lidas como válidas podem ser registradas num lote com a data, a descrição e o valor devolvidos, sem recusa por esses campos.
- **SC-011**: As metas de tempo do SC-004, do SC-007 e do SC-008 continuam valendo depois da alteração de 2026-12-25.

- **SC-012**: Em 100% dos arquivos de teste com aspas sem par, salvo os casos que estão em "Fora de escopo", com os demais campos entre aspas ou não, nenhuma linha válida vem com a data ou o valor de outra linha ou de outra coluna, e toda linha do arquivo em que começa uma transação e que não vem na resposta está entre N e M no motivo de uma inválida.
- **SC-013**: Em 100% dos arquivos de teste com os campos bem formados do cenário 32, a resposta é igual à de antes da alteração de 2026-12-26. As metas do SC-007 e do SC-008 continuam valendo.
- **SC-014**: Para as mesmas requisições, todas as rotas, menos a retirada e o documento OpenAPI, que deixa de descrevê-la, dão a mesma resposta antes e depois da retirada da verificação de um lote, inclusive as possíveis duplicadas da leitura de um arquivo.
- **SC-015**: Para as mesmas requisições, todas as rotas dão a mesma resposta antes e depois da alteração do FR-042, e o documento OpenAPI gerado é o mesmo.

## Fora de escopo

- Na retirada da verificação de um lote (2026-12-26): outra forma de verificar itens que não vêm de um arquivo, ou que mudaram depois da leitura; ler um arquivo com transações de várias contas numa só solicitação; e avisar de possíveis duplicadas no próprio registro do lote.
- Na alteração de 2026-12-26: recuperar uma a uma as transações juntadas; devolver N e M fora do texto do motivo; uma opção do layout para arquivos sem aspas; e reconhecer duas aspas soltas que deixam um sinal só, uma no começo de uma coluna e outra no fim de uma seguinte, porque o resultado é igual a um campo bem formado. Na mesma linha (`"BAR A;TV 50"`), ela pode vir válida com o valor de outra coluna; entre a última coluna de uma linha e a primeira da seguinte, a segunda pode sumir sem aviso. É o que já acontece hoje.
- Na alteração de 2026-12-25: preencher sozinho a descrição de uma linha que não a tem. Por isso, um arquivo sem nenhuma coluna que sirva de descrição (só data e valor) deixa de poder ser lido.
- Outros formatos além do texto delimitado (planilhas, OFX, texto de largura fixa) e outras codificações (UTF-16).
- Sugerir um layout ou descobrir o separador, o cabeçalho ou as colunas pelo conteúdo do arquivo: o layout é definido pelo consumidor.
- Registrar as transações a partir do arquivo numa só solicitação: a leitura só devolve as linhas, e o registro continua sendo o lote.
- Guardar o arquivo ou o resultado de uma leitura, e ligar a transação ao layout ou ao arquivo de origem.
- Colunas de débito e crédito separadas, indicador D/C, sinal depois do valor, descrição montada com várias colunas, datas sem separador ou com o nome do mês.
- Mudar o formato de um layout existente.
- Idempotência: reenviar um lote já registrado (por exemplo, depois de um timeout) o registra de novo. Quem não sabe se um lote foi gravado confere na listagem de transações, filtrada pela conta e pelo mês. Ler o arquivo de novo com a conta também aponta as linhas já registradas, salvo as de saldo e as registradas com outra data, valor ou conta.
- Desfazer um lote, guardar o identificador da transação na fonte de origem, sugerir categorias e criar categorias ou contas a partir do lote.
- Editar ou excluir transações em lote.
