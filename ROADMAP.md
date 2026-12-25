# Roadmap

O que falta fazer no Denarius. Reúne os pontos encontrados na revisão de código iniciada em 2026-12-25 e a ordem proposta para tratá-los.

- Um item entregue sai daqui e entra no [CHANGELOG.md](CHANGELOG.md).
- Cada item segue o fluxo do seu tamanho, descrito no [AGENTS.md](AGENTS.md). Este arquivo não substitui spec, plan nem relatório de bug.
- **Decidido:** o usuário já escolheu fazer. **Proposto:** espera a decisão dele.

## Andamento da revisão

| Parte | Estado |
| --- | --- |
| 1. Domínio do back | Em andamento: `Transaction` revisada; faltam `Account`, `Category`, `Color` e `ValueObject` |
| 2. Transação de ponta a ponta (controller, caso de uso, entidade, repositório) | A fazer |
| 3. Consultas do `TransactionRepository` e relatórios | A fazer |
| 4. Importação, inclusive os layouts sem campo de descrição (R06) | A fazer |
| 5. Contrato: `api.md`, erros e DTOs | A fazer |
| 6. Front: serviços, estado e regras | A fazer |

## Ordem proposta

| Etapa | Itens | Fluxo |
| --- | --- | --- |
| A. Enxugar os documentos de domínio | R01 | Trivial |
| B. Preparar as entidades, sem mudar regras, contrato nem banco (só o texto dos erros de nome muda) | R02, R03, R04, R05, R11 | Feature (refatoração) |
| C. Descrição obrigatória e data como dia, numa só migration e numa só quebra de contrato | R06, R07, R08 | Feature grande: back primeiro, depois front |
| Independentes | R09, R10 | Bug (R09) e trivial (R10) |

## Itens

### Documentação

**R01. Documentos de domínio só com a entidade** (decidido)
`transacao.md` descreve também listagem, relatórios, lote e leitura de arquivos. Critério para ficar: a regra ainda existiria sem API e sem tela? Tipo pelo sinal e exclusão definitiva ficam; o resto sai, depois de conferir que as specs 002 e 006 já o cobrem.
- O mesmo vale para `conta.md` e `categoria.md` (e avaliar `layout-de-importacao.md`).
- O `api.md` tem links para seções que vão sair, como `transacao.md#lote`.
- Ajustar no `AGENTS.md` a descrição desses documentos e incluir este arquivo e o `CHANGELOG.md` na tabela de estrutura.

### Entidade `Transaction`

**R02. Construtores** (proposto)
O construtor privado feito para o EF Core nunca é usado: o EF escolhe o de menos parâmetros, que é o público, e por isso valida cada registro ao ler do banco. Verificado em `Transaction`, `Account` e `Category`; `ImportLayout` está correto.
- Um construtor público, com `createdAt` opcional, e um privado sem parâmetros, que o EF passa a escolher.

**R03. `Update` atribui enquanto valida** (proposto)
Em `back/src/Denarius.Domain/Entities/Transaction.cs:42`, um valor inválido é recusado depois de a descrição e a data já terem mudado em memória. Validar tudo antes de atribuir.

**R04. Value object `Money` para o valor da transação** (decidido)
As regras de `Value` vivem em métodos estáticos da entidade, e a importação as chama sem ter uma transação (`back/src/Denarius.Domain/Imports/ImportLineReader.cs:56`). Pior, ela passa valores fictícios (`0`, `0.001`, `decimal.MaxValue`) só para obter a mensagem de erro (linhas 260 a 272).
- Mapear com `ComplexProperty`, e não com `HasConversion` (o que `Color` usa): só o primeiro mantém filtros e somas no banco. Verificado com o Npgsql; o esquema da tabela não muda.
- Oferecer uma criação que devolva o erro sem exceção e expor as mensagens, para a importação dispensar os `try/catch` e os valores fictícios.
- Só o `Value` da transação o usa: ele recusa o zero, e os saldos e totais podem ser zero, então continuam `decimal`.

**R05. `ValueObject` não define `==`** (proposto)
`EqualOperator` existe, mas nenhum operador o usa: comparar duas cores com `==` compara referências. Ninguém faz isso hoje, mas convém resolver antes de criar novos value objects.

**R06. Descrição obrigatória** (decidido)
Muda os FR-001 e FR-006 da spec 002, os FR-020 e FR-030 da spec 006, o contrato, os dados e o front.
- Transações antigas sem descrição recebem o nome da categoria. Desfazer a migration não as distingue das demais: o `Down()` só volta a aceitar a ausência.
- Na importação, a descrição passa a ser tratada como o valor: o layout deve ter exatamente um campo de descrição, a linha sem essa coluna é "Linha incompleta." e a célula em branco torna a linha inválida, com o motivo.
- Os layouts já salvos sem campo de descrição são mantidos por enquanto; rever na parte 4 da revisão (importação). A listagem valida cada layout de novo (`back/src/Denarius.Application/IO/Imports/ImportLayoutOutput.cs:24`), então um só deles faria a lista inteira responder 400. Por isso, devem ser devolvidos sem essa validação e recusados só ao salvar e ao importar, quando o usuário escolhe a coluna.
- A migration precisa preencher os registros antigos antes de a regra valer na leitura.

**R07. Value object `Description` para a descrição da transação** (decidido)
Pelo mesmo motivo do R04. Fica na etapa C porque, com a descrição obrigatória, ele nasce sem o caso "ausente".

**R08. Data como `DateOnly`** (proposto)
A regra diz que a data é um dia do calendário, mas ela é `DateTime` na entidade, `DateTimeOffset` na entrada da API e data com hora e fuso no banco. O front cola `T00:00:00.000Z` em cada data que envia (`front/src/app/shared/date/utils/date-utils.ts:6`).
- `DateOnly` na entidade e na API, `date` no banco. Muda o formato da data nas respostas.
- O comentário de `back/src/Denarius.Infrastructure/Repositories/TransactionRepository.cs:173` diz que a hora é sempre meia-noite, o que a entidade não garante; ele deixa de ser necessário.

### Entidades `Account`, `Category` e `ImportLayout`

**R11. Value object `Name`** (decidido)
`Account`, `Category` e `ImportLayout` repetem a mesma regra de nome: obrigatório, sem espaços nas pontas, até 100 caracteres. O `Name` a guarda num lugar só, mapeado com `ComplexProperty`, porque a busca e a ordenação por nome são feitas no banco.
- As mensagens passam a ser as mesmas para as três: "O nome não pode ser vazio." e "O nome não pode ter mais que 100 caracteres.". Hoje cada uma cita a entidade ("O nome da conta…"), e o front as mostra ao usuário. Os testes do back que conferem os textos mudam junto; os do front só simulam a resposta e não quebram.
- A verificar no plan: o construtor que o EF usa em `ImportLayout` recebe o nome como texto e deve precisar do mesmo ajuste do R02.

### Aplicação e infraestrutura

**R09. Categoria vazia responde 404** (proposto)
Na criação e na edição, categoria vazia dá "não encontrada" (404), enquanto `transacao.md` pede 400, como já fazem a conta vazia e o lote (`CreateTransactionUseCase.cs:12`, `UpdateTransactionUseCase.cs:14`). Corrigir o código muda um status code.

**R10. `GetAllAsync` sem uso** (proposto)
Só um teste chama o `GetAllAsync` de `ITransactionRepository`. Remover o método e o teste.

## Para decidir ao longo da revisão

- **Paginação e ordenação no `Domain`:** `Domain/Repositories` guarda `Page`, `PagedResult` e os campos de ordenação das telas. Avaliar na parte 2 se pertencem ao `Application`.
- **Transferências e estornos:** hoje contam como receita ou despesa nos relatórios. Se importar, pedem um conceito próprio no domínio.
- **Autenticação:** a aplicação supõe um único usuário e não tem login. Tratar antes de uma demo pública.

## Avaliado, com recomendação de manter

- **Entrada e saída pelo sinal do valor:** o saldo é uma soma simples e não há como o tipo contradizer o valor.
- **Um só `Update`:** corrigir a transação é uma única intenção. Um método próprio só quando houver um caso de uso próprio, como recategorizar em massa.
- **Sem dividir a entidade em `partial`:** isso separa o arquivo, e não a responsabilidade. Os value objects (R04, R07 e R11) tratam a causa.
