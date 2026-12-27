# Validação de entrada

## Objetivo

Definir, num lugar só, o que a API aceita na entrada, como ela recusa um pedido inválido e como a descrição gerada (OpenAPI) mostra os dois. Hoje o mesmo erro, um campo obrigatório que falta, tem três respostas diferentes, e só uma delas diz o motivo de um jeito que se possa mostrar a uma pessoa. As regras de cada recurso (o que é um nome válido, os limites de um lote) continuam na feature dele.

## Cenários

### Campos do corpo

1. **Dado** uma conta, uma categoria, uma transação ou um layout de importação sem um texto obrigatório (nome, cor, descrição), **quando** é criado ou editado, **então** a recusa é a mesma de quando o texto vem vazio, com o motivo da regra ("O nome não pode ser vazio.").
2. **Dado** um layout de importação sem a definição da leitura, **quando** é criado ou editado, **então** a recusa diz que ela é obrigatória.
3. **Dado** um campo do tipo errado, com um valor que não existe ou com um objeto a que falta uma parte (a definição da leitura sem as linhas a ignorar), **quando** o corpo é enviado, **então** a recusa diz qual é o campo.
4. **Dado** um lote em que o valor do segundo item é um texto, **quando** é enviado, **então** a recusa aponta `items[1].value`, sem conferir os outros itens, e nada é registrado.
5. **Dado** um número escrito como texto (`"value": "10.5"`), **quando** o corpo é enviado, **então** ele é recusado como um campo do tipo errado.
6. **Dado** um corpo vazio, `null`, que não é um objeto ou que não começa como JSON, **quando** é enviado, **então** a recusa diz isso, sem apontar um campo que o contrato não tem.
7. **Dado** a edição de uma conta que não existe, **quando** vem sem o nome, **então** a resposta é 404, como já é com o nome vazio; **quando** o corpo não pode ser lido, **então** é 400.

### Parâmetros

8. **Dado** um parâmetro que não pode ser lido (um id que não é UUID, um mês `2026-13`, uma direção `asc=x`), **quando** o pedido é feito, **então** a recusa diz qual é o parâmetro.
9. **Dado** um parâmetro fora da faixa (`pageSize=101`), **quando** o pedido é feito, **então** a recusa diz a faixa aceita.
10. **Dado** dois parâmetros inválidos no mesmo pedido, ou um id e um corpo que não podem ser lidos, **quando** ele é feito, **então** a recusa traz os dois motivos.

### Mês das listagens

11. **Dado** `dateRef=2026-01-31T23:00:00-03:00`, **quando** uma lista é pedida, **então** ela é filtrada por janeiro, o mês do dia escrito.
12. **Dado** `dateRef=01/02/2026`, `2026-1-5` ou `2026-01`, **quando** uma lista é pedida, **então** o pedido é recusado, e não lido como outra data.
13. **Dado** `dateRef` ausente ou vazio, **quando** uma lista é pedida, **então** vale o que cada lista define para a falta dele, como hoje.

## Requisitos

### Resposta a um pedido inválido

- **FR-001**: Toda resposta 400 DEVE trazer o motivo em português no `detail`, numa frase completa: o que não pôde ser lido e um parâmetro fora da faixa são citados pelo nome do contrato (FR-005, FR-007), e uma regra de negócio, pela mensagem dela. Com motivos em mais de um parâmetro, ou num parâmetro e no corpo, o `detail` traz todos, separados por espaço. De um corpo que não pode ser lido vem só o primeiro motivo, porque a leitura para nele. Num lote com itens inválidos, o `detail` diz só isso, e os motivos vêm por item.
- **FR-002**: Quando o motivo é de um parâmetro, de um campo do corpo que não pôde ser lido ou de um item de um lote, a resposta DEVE trazê-lo também em `errors`, na chave com o nome do contrato: `page`, `id`, `value`, `items[1].value`, `reading.fields[0].position`, `items[1]`. Uma regra de negócio recusada fora de um lote vem só no `detail`, sem `errors`, mesmo quando trata de um parâmetro, como um destino que não existe.
- **FR-003**: Nenhuma resposta 400 DEVE trazer um nome que não esteja no contrato ou no próprio pedido, um texto do framework no `detail` ou em `errors`, nem um valor enviado, salvo a cor inválida, que o motivo cita. O `title` é "Bad Request" em toda resposta 400.
- **FR-004**: Um texto obrigatório ausente ou nulo (nome, cor, descrição) DEVE ser recusado pela regra dele, com o mesmo motivo, o mesmo status e na mesma ordem de conferência que um texto vazio. Um layout de importação sem a definição da leitura, ou com ela nula, DEVE ser recusado com "A definição da leitura é obrigatória.", na ordem em que uma definição inválida já é. Nos dois casos, o que o pedido cita e não existe (o item editado, a categoria ou a conta) continua conferido antes (404).
- **FR-005**: Um campo do corpo que não pode ser lido DEVE ser recusado com "O campo {campo} é inválido ou está incompleto.": tipo errado, nulo onde não pode, valor que não existe ou objeto a que falta uma parte obrigatória. Nesse último caso, o campo é o objeto. Num JSON malformado, é o último campo lido. Um número, uma data ou um id ausente do corpo de uma transação continua recusado pela regra dele, e um nulo em `separator`, `delimitedText` ou `fields` da definição da leitura, também. Na leitura de um arquivo, a mesma regra vale para `reading`; ausente, vazio ou `null`, ele é recusado com "O campo reading é obrigatório.".
- **FR-006**: Um corpo que não pode ser lido, sem um campo a apontar ou num campo cujo nome não poderia ser o de um contrato (`"a b"`, `"a-b"`), DEVE ser recusado com "O JSON enviado é inválido ou está incompleto.", e um corpo vazio ou `null`, com "Envie os dados em JSON.". Um formulário malformado, em qualquer endpoint, DEVE ser recusado com "O formulário enviado é inválido.". Os três vêm sem `errors`.
- **FR-007**: Um parâmetro da rota, da consulta ou do formulário que não pode ser lido DEVE ser recusado com "O parâmetro {nome} é inválido.", e um fora da faixa, com "O parâmetro {nome} deve ser de {mínimo} a {máximo}.". Um número que passa do maior aceito pela API para um inteiro não pode ser lido. Um parâmetro vazio ou repetido continua com o efeito que tem hoje, inclusive a mensagem própria da escolha na exclusão com transações.

### O que é aceito

- **FR-008**: `dateRef`, nas listas que o têm, DEVE aceitar as formas da data de uma transação: o dia `AAAA-MM-DD`, sozinho ou com hora e fuso. Vale o mês do dia como escrito; a hora e o fuso, se válidos, são ignorados. Qualquer outra forma DEVE ser recusada (FR-007), inclusive com espaços nas pontas e uma hora que, com o fuso, sai do calendário. `0001-01-01` é um dia de um mês válido.
- **FR-009**: Um número no JSON do corpo ou de `reading` DEVE vir como número: um texto, mesmo com algarismos, DEVE ser recusado (FR-005).

### Descrição gerada

- **FR-010**: No OpenAPI, todo campo de uma resposta de sucesso DEVE aparecer como obrigatório, inclusive os que podem vir nulos, porque a API sempre os envia; um número DEVE aparecer só como número; a conta e a categoria padrão de um layout, como opcionais na entrada; a descrição de uma transação, como não nula na entrada; e `dateRef`, como uma data (`format: date`). A definição da leitura é o mesmo objeto na entrada e na resposta: nela, `dateFormat` e `valueFormat` continuam opcionais, porque podem faltar na entrada.
- **FR-011**: Estas regras DEVEM valer para todo endpoint, inclusive os que forem criados, sem que cada um as repita.

### Compatibilidade

- **FR-012**: São incompatíveis, e saem sem versionar as rotas:
  - as chaves de `errors` dos campos do corpo, que perdem o prefixo `$.`; as chaves `$`, vazia, `input` e as com o nome interno (`Name`, `Reading.DelimitedText.Separator`), que deixam de existir; e um texto obrigatório ou a definição da leitura ausentes ou nulos, que passam de `errors` para o `detail`, e só com o primeiro motivo (antes, uma conta sem nome e sem cor recebia os dois);
  - os textos de `errors`, e o `title` de quem o compara;
  - o 404 no lugar do 400, quando falta um texto obrigatório ou a definição da leitura e o pedido cita algo que não existe (FR-004);
  - a recusa das outras formas de `dateRef` e a mudança do mês filtrado quando a hora e o fuso levam a outro dia em UTC;
  - a recusa de um número escrito como texto.

  O caminho de migração é o consumidor ler o motivo no `detail`, que passa a vir sempre; usar em `errors` as chaves com o nome do contrato; enviar `dateRef` como `AAAA-MM-DD`; e enviar os números como números. Os pedidos que já seguem os contratos, salvo o do `dateRef` cuja hora e fuso levam a outro dia em UTC, as respostas de sucesso, os outros status e os erros por item de um lote NÃO DEVEM mudar.

## Critérios de sucesso

- **SC-001**: Em todo endpoint com corpo JSON, com parâmetros ou com formulário, cada tipo de pedido inválido dos cenários responde 400 com `detail` em português, sem `$`, `input` nem texto em inglês no `detail` ou em `errors`.
- **SC-002**: No OpenAPI, nenhum campo de uma resposta de sucesso aparece como opcional, salvo os dois do FR-010, e nenhum número, como texto.
- **SC-003**: Nos contratos, os campos, os tipos, os obrigatórios das entradas e os status são os mesmos do OpenAPI.

## Fora de escopo

- As respostas que o framework dá antes do endpoint: 415 a um corpo que não é JSON, 405 e 404 de uma rota que não existe.
- Dizer em `errors` de qual campo é uma regra de negócio recusada, fora de um lote.
- Dizer qual parte falta num objeto incompleto e conferir as regras do que foi lido antes do erro.
- Um número no lugar do nome de uma opção na consulta (`orderBy=1`), que continua aceito.
