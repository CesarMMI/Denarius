# categoria-vazia-responde-404

Item R09 do `ROADMAP.md`, entregue junto com o R17 (checagem de existência).

## Sintoma

Reproduzido em 2026-12-25 em `fd7a1df`, por HTTP, com um banco descartável. `POST api/transactions` e `PUT api/transactions/{id}` com `categoryId` vazio (Guid zero) ou ausente:
- **Esperado:** 400 "A categoria da transação é obrigatória.", a regra de `docs/dominio/transacao.md`. É o que o lote já responde, e a conta vazia dá o 400 equivalente.
- **Observado:** 404 "Categoria não encontrada.", o mesmo de uma categoria que não existe.

## Causa raiz

- `CreateTransactionUseCase.cs:13` e `UpdateTransactionUseCase.cs:16` procuram a categoria no banco sem tratar o id vazio. Nada é encontrado, e o 404 sai antes de a entidade aplicar a regra (`Transaction.cs:72`).
- A conta não tem o problema porque `EnsureAccountExistsAsync` deixa o id vazio para a entidade. Esse método nasceu com as contas (`d0959e4`), copiado nos dois casos de uso, e a categoria não o ganhou.
- Nenhum teste cobria o caso: há `Execute_EmptyAccountId_*`, mas não o equivalente da categoria.

## Correção proposta

1. **`ExistsAsync(Guid id)` em `IRepository`** (R17): pergunta ao banco só se o registro existe, em vez de carregar a entidade inteira.
2. **Checagem comum no `Application`:** `EnsureExistsAsync` para categoria e para conta, cada uma com a sua mensagem de 404. Substitui as cópias dos dois casos de uso e as de `ImportLayoutDefaults`.
3. **Id vazio só nas transações:** um `TransactionReferences`, no molde de `ImportLayoutDefaults`, confere as duas referências e deixa o id vazio para a entidade. Essa regra não vai na checagem comum: o layout não valida o id do padrão, e pular a checagem ali levaria o erro à chave estrangeira (500). Nos layouts, id vazio continua 404.
4. **Contrato:** para o mesmo pedido, o status passa de 404 a 400, o que a B2 trata como incompatível. **O usuário aprovou em 2026-12-25** a exceção à B2, sem versionar a rota, com o contrato em 4.0.0; o caminho de migração é o consumidor tratar a categoria ausente como 400. A alternativa era manter o 404 e mudar o documento de domínio.

## Correção aplicada

- `ExistsAsync` em `IRepository`, `ExistenceChecks` (categoria e conta) e `TransactionReferences` no `Application`, como proposto. Sem migration. Commit: `da017b7`.
- Falhavam antes da correção, com `NotFoundException`: `Execute_EmptyCategoryId_ThrowsDomainExceptionAndDoesNotPersist` em `CreateTransactionUseCaseTests` e `UpdateTransactionUseCaseTests`. `CreateImportLayoutUseCaseTests.Execute_EmptyDefaultIds_*` já passava e protege o 404 dos layouts.
- Os testes que simulavam `GetByIdAsync` da categoria e da conta simulam `ExistsAsync`, com as mesmas verificações.
- Documentos: `transactions-api.yaml` 4.0.0, `api.md` e a spec 002.

## Verificação

- Reprodução original, por HTTP: categoria vazia ou ausente responde 400 no `POST` e no `PUT`; inexistente continua 404, a conta responde como antes, e o layout com padrão vazio continua 404. O front não depende do 404.
- Suíte completa: 352 + 307 + 326 + 291, todos passando.
- O `reviewer` aprovou. O achado LOW foi corrigido: faltava o teste HTTP da categoria ausente, `TransactionsControllerTests.Create_WithoutCategoryId_*`.
