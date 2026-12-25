# Roadmap

O que falta fazer no Denarius. Reúne os pontos encontrados na revisão de código iniciada em 2026-12-25 e a ordem proposta para tratá-los.

- Um item entregue sai daqui e entra no [CHANGELOG.md](CHANGELOG.md).
- Cada item segue o fluxo do seu tamanho, descrito no [AGENTS.md](AGENTS.md). Este arquivo não substitui spec, plan nem relatório de bug.
- **Decidido:** o usuário já escolheu fazer. **Proposto:** espera a decisão dele.

## Andamento da revisão

| Parte | Estado |
| --- | --- |
| 1. Domínio do back | Entidades e value objects revisados em 2026-12-25 |
| 2. Transação de ponta a ponta (controller, caso de uso, entidade, repositório) | A fazer |
| 3. Consultas do `TransactionRepository` e relatórios | A fazer |
| 4. Importação, inclusive os layouts sem campo de descrição (R06) | A fazer |
| 5. Contrato: `api.md`, erros e DTOs | A fazer |
| 6. Front: serviços, estado e regras | A fazer |
| 7. Harness: `AGENTS.md`, skills, agentes e templates (R14) | A fazer |

## Ordem proposta

| Etapa | Itens | Fluxo |
| --- | --- | --- |
| A. Enxugar os documentos de domínio | R01 | Trivial |
| B. Preparar as entidades, sem mudar regras, contrato nem banco (só o texto dos erros de nome muda) | R02, R03, R04, R05, R11 | Feature (refatoração) |
| C. Descrição obrigatória e data como dia, numa só migration e numa só quebra de contrato | R06, R07, R08 | Feature grande: back primeiro, depois front |
| D. Excluir conta e categoria com transações, apagando-as ou movendo-as | R12, R13 | Feature grande: back primeiro, depois front |
| E. Rever o harness como um todo | R14 | Trivial; mudança de regra pede aprovação |
| Independentes | R09, R10 | Bug (R09) e trivial (R10) |

## Itens

### Documentação

**R01. Documentos de domínio só com a entidade** (decidido)
`transacao.md` descreve também listagem, relatórios, lote e leitura de arquivos. Tipo pelo sinal e exclusão definitiva ficam; o resto sai, depois de conferir que as specs 002 e 006 já o cobrem. Critério:

| A regra… | Fica em |
| --- | --- |
| vale sempre para o objeto, sem API e sem tela | documento da entidade ou do value object |
| é uma relação que nunca pode se romper (toda transação tem conta e categoria) | documento da entidade que guarda a referência (a transação) |
| é uma escolha do usuário ou um passo de uma operação (listar, importar, excluir ou mover em conjunto) | spec da feature |
| é formato, parâmetro ou status | `api.md` e `contracts/` |

- O mesmo vale para `conta.md` e `categoria.md`, que também descrevem a listagem (e avaliar `layout-de-importacao.md`).
- Cada value object tem o seu documento, e as entidades só apontam para ele. Hoje a regra de `Color` está em `categoria.md`, e `conta.md` a busca lá. Sugestão de pasta: `back/docs/dominio/objetos-de-valor/`.
- Um documento só cita outra entidade quando a regra depende dela: a conta cita a transação (o saldo é a soma delas), mas não a categoria. O efeito de excluir uma conta ou categoria padrão de um layout fica no documento do layout.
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

**R05. Value objects como `sealed record`** (proposto)
`ValueObject` sobrescreve `Equals`, mas não define o operador `==`: duas cores iguais dão `Equals` verdadeiro e `==` falso (testado). O código não compara cores com `==` hoje, mas convém resolver antes de criar os novos value objects.
- Um `sealed record` gera `Equals`, `==` e `GetHashCode`, e a classe `ValueObject` deixa de ser necessária. O domínio já usa `record` na importação, e o EF Core o aceita com `ComplexProperty` (testado).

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

**R12. Excluir uma conta com transações** (decidido)
Hoje a exclusão é recusada (FR-008 e SC-004 da spec 004, que também descarta "reatribuir e excluir"). O usuário passa a escolher entre excluir todas as transações dela ou movê-las para outra conta. As duas opções são definitivas e tudo ou nada.
- É funcionalidade, e não regra da entidade: vai para a spec 004 e para o caso de uso. No domínio fica só a regra que ela respeita, em `transacao.md`: toda transação pertence a uma conta e a uma categoria existentes.
- A conta de destino deve existir e ser diferente da excluída.
- Sugestão: a API pede a escolha explicitamente, com `?deleteTransactions=true` ou `?moveTransactionsTo={id}`, e sem nenhuma delas continua a recusar. A mudança fica aditiva, e um consumidor atual não apaga dados sem querer.
- O front de hoje exclui sem confirmação quando `canDelete` é verdadeiro, então o back não pode só passar a devolvê-lo sempre verdadeiro. O front novo pede a escolha num diálogo, com a quantidade de transações, e sem "Desfazer", que só recria a conta vazia.
- A decidir no plan: mover direto no banco ou pela entidade, com um método próprio, e atualizar o `UpdatedAt` das transações movidas.

**R13. Excluir uma categoria com transações** (decidido)
As mesmas duas opções e as mesmas regras do R12, na spec 001 (FR-009 e SC-003, que também descarta "reatribuir e excluir").
- O diálogo deve avisar que excluir as transações muda o saldo das contas e os relatórios de meses passados; mover para outra categoria não muda saldo nenhum. Sugestão: mover como opção já selecionada.

### Aplicação e infraestrutura

**R09. Categoria vazia responde 404** (proposto)
Na criação e na edição, categoria vazia dá "não encontrada" (404), enquanto `transacao.md` pede 400, como já fazem a conta vazia e o lote (`CreateTransactionUseCase.cs:12`, `UpdateTransactionUseCase.cs:14`). Corrigir o código muda um status code.

**R10. `GetAllAsync` sem uso** (proposto)
Só um teste chama o `GetAllAsync` de `ITransactionRepository`. Remover o método e o teste.

### Harness

**R14. Rever as skills e o harness em geral** (decidido)
Rever os `AGENTS.md`, as skills da raiz e de cada projeto, os agentes e os templates: o que ainda é útil, o que está desatualizado e o que se repete.
- As skills do back ensinam padrões que esta revisão muda, e seguir uma delas recriaria o problema. Cada uma muda junto com o item, sem esperar a revisão geral:

| Arquivo em `back/.claude/` | O que ensina hoje | Muda com |
| --- | --- | --- |
| `skills/scaffold-entity/SKILL.md:45` e `:133` | o construtor privado com todos os campos, que o EF não usa | R02 |
| `skills/scaffold-entity/SKILL.md:44` | métodos `Validate*` na entidade | R04, R07, R11 |
| `skills/add-value-object/SKILL.md:14` | herdar de `ValueObject` | R05 |
| `skills/add-value-object/SKILL.md:31` e `:44` | mapear com `HasConversion` | R04 |
| `templates/spec.md:21` e `templates/plan.md:49` | levar as regras permanentes para `docs/dominio/`, sem o critério do que é da entidade | R01 |

## Para decidir ao longo da revisão

- **Paginação e ordenação no `Domain`:** `Domain/Repositories` guarda `Page`, `PagedResult` e os campos de ordenação das telas. Avaliar na parte 2 se pertencem ao `Application`.
- **Transferências e estornos:** hoje contam como receita ou despesa nos relatórios. Se importar, pedem um conceito próprio no domínio.
- **Autenticação:** a aplicação supõe um único usuário e não tem login. Tratar antes de uma demo pública.

## Avaliado, com recomendação de manter

- **Entrada e saída pelo sinal do valor:** o saldo é uma soma simples e não há como o tipo contradizer o valor.
- **Saldo calculado, e não armazenado:** ele nunca diverge das transações, e a soma é feita no banco. Rever só se uma medição passar da meta de 200 ms do SC-005 da spec 004; antes de armazenar, tentar um índice por conta e data.
- **Um só `Update`:** corrigir a transação é uma única intenção. Um método próprio só quando houver um caso de uso próprio, como recategorizar em massa.
- **Sem dividir a entidade em `partial`:** isso separa o arquivo, e não a responsabilidade. Os value objects (R04, R07 e R11) tratam a causa.
