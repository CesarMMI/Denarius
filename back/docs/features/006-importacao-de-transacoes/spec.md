# Importação de transações

## Objetivo

Registrar de uma vez muitas transações vindas de outra fonte, como o extrato de um banco, sem lançá-las uma a uma, e saber antes quais delas parecem já registradas, para não contar o mesmo dinheiro duas vezes. Entidade em [docs/dominio/transacao.md](../../dominio/transacao.md).

## Cenários

1. **Dado** uma conta e uma categoria, **quando** o consumidor envia um lote de 300 transações válidas, **então** as 300 são registradas, a resposta informa a quantidade criada, e os saldos e os relatórios passam a incluí-las.
2. **Dado** um lote em que o terceiro item tem valor zero e o sétimo tem descrição com 256 caracteres, **quando** ele é enviado, **então** nenhuma transação é registrada e a resposta aponta os dois itens pela posição, cada um com o motivo.
3. **Dado** um lote em que um item referencia uma categoria ou uma conta inexistente, **quando** ele é enviado, **então** nenhuma transação é registrada e a resposta aponta o item e o motivo.
4. **Dado** um lote vazio, com mais de 2.000 itens, com um item nulo ou com um campo de tipo errado, **quando** ele é enviado, **então** é recusado com explicação, sem registrar nada.
5. **Dado** uma falha inesperada durante a gravação de um lote, **então** a resposta é o erro genérico (500) e nenhuma transação dele fica registrada.
6. **Dado** um lote que repete uma transação já registrada, **quando** ele é enviado, **então** ela é registrada de novo: o registro em lote não recusa duplicadas, e decidir é do consumidor.
7. **Dado** um lote com várias transações na mesma data, **quando** ele é registrado, **então** a lista de transações as ordena, nessa data, como se tivessem sido registradas uma a uma na ordem do lote: na ordem padrão (data decrescente), o último item do lote vem primeiro; na ordem por data crescente, o primeiro.
8. **Dado** a transação registrada (conta A, 05/11/2026, −42,90), **quando** o consumidor verifica um lote com um item (conta A, 05/11/2026, −42,90), de qualquer descrição e categoria, **então** o item é apontado pela posição como possível duplicada dessa transação, com o identificador e a descrição dela, e nada é gravado.
9. **Dado** uma transação registrada (conta A, 05/11/2026, −5,00) e um lote com dois itens iguais a ela, **quando** o lote é verificado, **então** só o primeiro dos dois é apontado. Com duas transações registradas iguais, os dois são apontados: o primeiro item com a transação registrada antes, e o segundo com a outra.
10. **Dado** um item com a mesma data e o mesmo valor de uma transação registrada noutra conta, ou na mesma conta com outra data ou outro valor (inclusive o mesmo valor com o sinal trocado), **quando** o lote é verificado, **então** o item não é apontado.
11. **Dado** um item cuja conta não existe, ou cujo valor nenhuma transação poderia ter (zero, mais de 2 casas decimais ou acima do limite), **quando** o lote é verificado, **então** o item não é apontado, sem erro, como no filtro por conta inexistente da listagem.

## Requisitos

- **FR-001**: O sistema DEVE permitir registrar um lote de transações numa só solicitação, cada item com os mesmos campos da criação de uma transação: descrição, data, valor, categoria e conta.
- **FR-002**: Cada item do lote DEVE ser validado com as mesmas regras da criação de uma transação.
- **FR-003**: O registro do lote DEVE ser tudo ou nada: se algum item for inválido, ou se a gravação falhar, nenhuma transação do lote fica registrada.
- **FR-004**: Um lote recusado por itens inválidos DEVE ter na resposta todos os itens inválidos, e não só o primeiro, cada um identificado pela posição no lote e com o motivo, inclusive categoria ou conta inexistente.
- **FR-005**: O lote DEVE ter de 1 a 2.000 itens; fora disso, DEVE ser recusado sem registrar nada.
- **FR-006**: A resposta de um lote registrado DEVE informar a quantidade de transações criadas.
- **FR-007**: Nos desempates da listagem de transações, as transações de um lote DEVEM se comportar como se tivessem sido registradas uma a uma, na ordem do lote.
- **FR-008**: O registro em lote NÃO DEVE recusar itens que coincidam com transações já registradas.
- **FR-009**: O sistema DEVE permitir verificar um lote sem registrar nada, apontando os itens que coincidem com uma transação já registrada: mesma conta, mesma data e mesmo valor (com o sinal), independente da descrição e da categoria.
- **FR-010**: Na verificação, cada transação registrada DEVE corresponder a no máximo um item. Os itens DEVEM ser considerados na ordem do lote e, entre as transações registradas que coincidem com eles, a registrada antes DEVE ser associada primeiro. Itens iguais entre si dentro do lote não são duplicadas uns dos outros.
- **FR-011**: Cada item apontado na verificação DEVE ser identificado pela posição no lote, com a transação registrada com que ele coincide: o identificador e a descrição dela.
- **FR-012**: A verificação DEVE pedir de cada item só a conta, a data e o valor. DEVE recusar um lote vazio ou com mais de 2.000 itens, e um lote com item nulo ou sem algum desses campos, apontando esses itens pela posição, como no FR-004. Um item com conta inexistente ou com um valor fora das regras da transação não é apontado, e não é erro.
- **FR-013**: A verificação DEVE ler da fonte dos dados só as transações registradas das contas, do período e dos valores presentes no lote, e não todas as transações.
- **FR-014**: As respostas de erro e os logs NÃO DEVEM repetir os dados dos itens (valores, descrições, datas): só a posição do item e o motivo.

## Regras de negócio e erros

- Item inválido (inclusive categoria ou conta inexistente) e lote vazio ou acima de 2.000 itens: 400, sem registrar nada. Diferente da criação de uma transação, categoria ou conta inexistente num item é 400, e não 404: o recurso pedido é o lote, e o erro é de um item dele. Essa exceção à tabela de erros do `api.md` entra nele.
- O erro segue o `ProblemDetails`, com os erros identificados pela posição do item; o formato exato fica em `contracts/`. Item nulo é um item inválido, apontado pela posição. Corpo malformado ou campo de tipo errado: 400, com a validação padrão do MVC.
- Uma possível duplicada é só um aviso: duas transações legítimas podem ter a mesma conta, data e valor (dois cafés no mesmo dia).

## Critérios de sucesso

- **SC-001**: 100% dos lotes com ao menos um item inválido terminam sem nenhuma transação registrada, e 100% dos itens inválidos aparecem na resposta com o motivo.
- **SC-002**: Depois de registrar um lote de N itens, há exatamente N transações novas, com os dados dos itens, e o saldo de cada conta muda exatamente pela soma dos valores dos itens dela.
- **SC-003**: Em 100% dos casos, a verificação aponta exatamente os itens e as transações registradas definidos pelo FR-009 e pelo FR-010, nem mais nem menos.
- **SC-004**: No PostgreSQL do ambiente local de desenvolvimento, com 10.000 transações registradas, um lote de 2.000 itens é registrado em até 2 s e verificado em até 500 ms; com 100.000, a verificação continua em até 500 ms (mediana de 20 requisições).

## Fora de escopo

- Receber, ler ou interpretar arquivos de qualquer formato: a API recebe os itens já estruturados.
- Idempotência: reenviar um lote já registrado (por exemplo, depois de um timeout) o registra de novo. A verificação aponta os itens dele como possíveis duplicadas.
- Desfazer um lote, guardar o identificador da transação na fonte de origem, sugerir categorias e criar categorias ou contas a partir do lote.
- Editar ou excluir transações em lote.
