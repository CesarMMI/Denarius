# Plano: Validação de entrada

**Spec**: [spec.md](./spec.md) · **Contratos**: [problem-details.yaml](../../problem-details.yaml) (2.0.0) e os sete contratos das outras features, nas versões da tabela abaixo · Feature grande, com portão único: só corrige o que já existe, sem migration. Spec, plan e contratos aprovados pelo usuário em 2026-12-27.

## Conferência com as regras

- Camadas (B1): a leitura do pedido e a resposta ficam no `WebAPI`. No `Application` mudam só os `Input`, que continuam sem saber de HTTP. O `Domain` não muda.
- Compatibilidade da API (B2): **incompatível**, nos pontos e com o caminho de migração do FR-012. Sai sem versionar as rotas, por exceção à B2 aprovada pelo usuário em 2026-12-27.
- Migrations (B3): nenhuma.
- Segurança (II): a entrada fica mais estrita. O texto da exceção do serializador, que traz nomes de classes do servidor, continua fora da resposta (`AllowInputFormatterExceptionMessages = false`), e nenhum motivo repete o que foi enviado, salvo a cor inválida, que já era assim. Uma recusa continua fora do log.
- Performance (III): nenhuma consulta muda. A resposta só é montada quando o pedido é inválido.
- Dependência nova: nenhuma.

## Mudanças

- **Aplicação**:
  - `DateRef` das três listas passa de `DateTime?` a `DateOnly?`.
  - `CreateImportLayoutInput` e `UpdateImportLayoutInput` perdem o `JsonRequired`, e os dois padrões passam a ter valor padrão, por isso vão para o fim do construtor. `ImportReadingMapper.ToDomain` recusa a definição nula. Os campos de dentro da definição continuam `JsonRequired`.
  - `Description` de `CreateTransactionInput` e `UpdateTransactionInput` deixa de ser anulável, como o nome e a cor.
- **API**:
  - `Binding/InvalidRequestExtensions.cs` (`UseInvalidRequestAnswers`), no lugar do `JsonBodyExtensions.cs`: a resposta única, as mensagens fixas e a recusa de número como texto.
  - `Binding/ValidationMessageProvider.cs`: dá a todo atributo de validação de um `Input` uma mensagem do FR-007: a da faixa ao `[Range]`, e a de parâmetro inválido a qualquer outro.
  - `Binding/DayModelBinder.cs`: lê um `DateOnly` da consulta nas formas do FR-008.
  - `JsonFormFieldModelBinder`: a mesma mensagem do corpo JSON, com o caminho do campo.
  - `OpenApi/OutputSchemaTransformer.cs`: todo campo de um tipo `*Output` é obrigatório.

| Contrato | Versão | O que muda |
| --- | --- | --- |
| `problem-details.yaml` | 2.0.0 | `detail` sempre presente; chaves de `errors` sem `$.` |
| `categories-api.yaml` | 4.0.0 | `dateRef`; onde vem o motivo |
| `accounts-api.yaml` | 4.0.0 | `dateRef`; onde vem o motivo |
| `transactions-api.yaml` | 6.0.0 | `dateRef`; onde vem o motivo |
| `import-api.yaml` | 3.0.0 | nome e definição ausentes com a mensagem da regra; chaves dos campos; `delimitedText` obrigatório, como já era; a conta e a categoria padrão sempre presentes na resposta |
| `transaction-batch-api.yaml` | 4.0.0 | chave de um campo que não pode ser lido (`items[2].value`) |
| `listing.yaml` | 3.0.0 | o motivo também no `detail`; outros textos em `errors`, nas mesmas chaves |
| `reports-api.yaml` | 3.0.0 | o motivo também no `detail`; outros textos em `errors`, nas mesmas chaves |

## Decisões

- **Opções do framework, e não uma validação própria.** Testei numa cópia, com mais de 140 pedidos à API de antes e à alterada: as mensagens, a chave `input` e a resposta única saem de opções prontas do MVC (`ModelBindingMessageProvider`, `SuppressImplicitRequiredAttributeForNonNullableReferenceTypes`, `InvalidModelStateResponseFactory`). Descartei o FluentValidation: seria uma dependência nova para regras que o domínio já tem.
- **Um texto ausente chega ao domínio.** É a regra dele que recusa, com a mesma mensagem do texto vazio, e a API deixa de ter duas respostas para o mesmo erro. Efeitos: só o primeiro motivo aparece (antes, `{}` numa conta dizia nome e cor), e, se o pedido cita algo que não existe, o 404 vem antes, como já vinha com o texto vazio.
- **`errors` fica fora das regras de negócio** (decisão do usuário, 2026-12-27). O domínio não sabe em que campo do pedido está o valor que recusa. Ligar as duas coisas pediria um código por regra, e o `detail` já diz o que corrigir.
- **As mensagens dos atributos de validação num lugar só, no `WebAPI`.** Escrevê-las em cada `[Range]` deixaria um parâmetro novo responder em inglês por esquecimento, e o `Application` falaria de parâmetros da consulta.
- **"É inválido ou está incompleto", e não qual parte falta.** O serializador só diz isso no texto da exceção, que traz nomes de classes do servidor. Ler esse texto quebraria numa atualização do .NET.
- **Uma mensagem com o nome técnico do campo.** Um pedido que não pode ser lido é um erro de quem escreve o consumidor, e não de quem usa o app. O que uma pessoa erra ao digitar cai nas regras de negócio.
- **`dateRef` como `DateOnly`, com um leitor próprio.** O do framework aceita outras formas e lê `01/02/2026` como 2 de janeiro. O leitor segue as formas da data da transação e serve a todo parâmetro que seja um dia.
- **Recusar um número como texto.** A alternativa era manter a API permissiva e só corrigir o OpenAPI. Os contratos sempre disseram número, e aceitar mais do que eles dizem impede de mudar depois.
- **A definição da leitura continua um tipo só.** Um tipo próprio para a resposta deixaria o OpenAPI dizer que `dateFormat` e `valueFormat` sempre vêm, mas repetiria três tipos por causa de dois campos.
- **Num JSON malformado, o último campo lido.** O serializador não separa um erro de sintaxe de um valor errado sem ler um tipo interno dele. O texto "inválido ou está incompleto" vale nos dois casos.
- **O OpenAPI pelo nome do tipo.** Todo tipo de resposta já termina em `Output` (convenção do `Application`), e assim um endpoint novo segue a regra sem fazer nada. Marcar cada propriedade com `required` pediria mudar todos os `Output` e o código que os cria.

## Testes previstos

| Camada | Testes |
| --- | --- |
| Application | Texto ausente (nulo) recusado com a mesma mensagem do vazio, na criação e na edição de conta, categoria, transação e layout; layout com a definição nula, e a ordem: 404 do que é citado, definição, nome (FR-004, cenários 1, 2 e 7). Os três casos de uso de lista filtram pelo mês do `DateOnly` |
| WebAPI | `Binding/InvalidRequestTests` (no lugar do `InvalidJsonBodyTests`): cada tipo de pedido inválido dos cenários 3 a 6 e 8 a 10, com o `detail`, as chaves de `errors` e o `title` (FR-001 a FR-003, FR-005 a FR-007, FR-009); um inteiro acima do máximo, um parâmetro vazio e um repetido (FR-007); e, nos cenários 1, 2 e 7, com o caso de uso real e repositórios falsos, que o pedido chega a ele e o motivo volta no `detail`, sem `errors`. Um atributo de validação sem mensagem própria responde em português (FR-011). Todo endpoint com corpo JSON recusa um corpo que não é objeto e um corpo vazio, achados por reflexão, como hoje (FR-011). Nenhuma resposta tem `$`, `input`, texto em inglês nem o valor enviado (FR-003, SC-001). `dateRef` nas três listas, com as formas aceitas, as recusadas e o vazio (FR-008, cenário 13). OpenAPI: todo campo dos `*Output` é obrigatório e nenhum número é texto (FR-010, SC-002); padrões do layout opcionais; `description` não nula; `dateRef` como `date` |

**Testes que mudam de expectativa**, porque o contrato muda: os 11 casos do `InvalidJsonBodyTests` (chaves e textos) e 4 do `ImportLayoutsControllerTests` (`Create_MissingRequiredProperty…`, `Update_MissingRequiredProperty…` e `Create_ReadingNull…`: o nome e a definição ausentes passam a ser recusados pelo caso de uso, e não antes dele). **Que mudam só para compilar ou subir:** os que usam `DateRef`, os que criam um `Create/UpdateImportLayoutInput` pela ordem dos parâmetros, e os hosts de teste dos controllers, que passam a chamar `UseInvalidRequestAnswers()`. Na cópia, com isso, passam os 1.820 testes atuais, menos esses 15.

## Riscos

- **Um consumidor que leia as chaves ou os textos antigos** deixa de encontrá-los. O `detail`, que passa a vir sempre, cobre o caso mais comum.
- **Um consumidor que envie número como texto** passa a receber 400, com o nome do campo.
- **Uma atualização do framework** pode trazer uma mensagem nova em inglês. Os testes de texto pegam as que conhecemos.

## Tarefas

### Lote 1: resposta a um pedido inválido

- [X] T001 Teste: `InvalidRequestTests`, como em "Testes previstos", vistos falhar; os hosts de teste passam a usar `UseInvalidRequestAnswers()` (FR-001 a FR-007, FR-009, FR-011, SC-001)
- [X] T002 Teste, no `Application`: textos ausentes nas quatro entidades, layout com a definição nula e a ordem com o 404 (FR-004)
- [X] T003 Implementar: `InvalidRequestExtensions`, `ValidationMessageProvider`, `JsonFormFieldModelBinder`, os `Input` de layouts e de transações e o `ImportReadingMapper`; remover o `JsonBodyExtensions`
- [X] T004 Suíte verde (`docker compose run --rm test`)

### Lote 2: mês das listagens

- [X] T005 Teste: formas aceitas e recusadas de `dateRef` nas três listas, e o vazio, vistas falhar, e o mês filtrado quando a hora e o fuso levam a outro dia em UTC (FR-008)
- [X] T006 Implementar: `DateRef` como `DateOnly?`, os três casos de uso e o `DayModelBinder`
- [X] T007 Suíte verde

### Lote 3: OpenAPI

- [X] T008 Teste: obrigatórios dos `*Output`, números, padrões do layout, `description` e `dateRef`, vistos falhar (FR-010, SC-002)
- [X] T009 Implementar: `OutputSchemaTransformer`
- [X] T010 Suíte verde

### Depois dos lotes (agente principal)

- [X] T011 Repetir por HTTP, num banco descartável, os pedidos da comparação e conferir os contratos contra o OpenAPI (SC-001, SC-003)
- [X] T012 Atualizar `docs/api.md` (obrigatória): `dateRef`, números e `description` em "Convenções" e "Regras que cruzam endpoints"; "Paginação" e "Ordenação"; e a seção "Erros", com as mensagens e as chaves num lugar só. Nas outras specs, o que deixa de valer: a "validação padrão do MVC" na 006 (erro do lote) e as chaves do corpo no "Fora de escopo" da 005
- [X] T013 Tirar R50, R51 e R52 do `ROADMAP.md`, com as menções a eles, e registrá-los no `CHANGELOG.md` como **Incompatível**
