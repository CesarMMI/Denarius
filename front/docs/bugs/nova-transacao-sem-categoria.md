# nova-transacao-sem-categoria

Item R55 do `ROADMAP.md`.

## Sintoma

- **Esperado**: sem nenhuma categoria, "Nova transação" não abre o diálogo e mostra "Cadastre uma categoria antes de registrar uma transação.", com "Ver categorias"; até a primeira carga das categorias, o botão fica desabilitado (002 FR-019 e cenário 12).
- **Observado**: o diálogo abre com a lista "Categoria" vazia, e "Salvar" só responde "Escolha uma categoria". O mesmo acontece ao clicar antes de as categorias chegarem. Reprodução: com uma conta e nenhuma categoria, clicar em "Nova transação".

## Causa raiz

- `transactions-page.ts:168-184`: o `openForm()` trata a falha das categorias, mas não a lista vazia nem a carga pendente. As contas têm os três tratamentos; as categorias, desde `762f3ad` (2026-10-03), só o da falha.
- `transactions-page.html:15`: o botão só olha as contas pendentes.

## Correção proposta

- As categorias ganham o mesmo tratamento das contas: botão desabilitado até a primeira carga e, sem nenhuma, a mensagem do FR-019 por 5 segundos, com "Ver categorias" levando a `/categories`.
- **Sem conta e sem categoria**, a mensagem continua a da conta, como hoje; a da categoria vem no clique seguinte, depois de a conta existir.
- **Testes**: em `transactions-page.spec.ts`, os pares dos dois casos que já existem para as contas.

## Correção aplicada

- **Aprovada pelo usuário em 2026-12-27**, como proposta. Falhavam antes: `should not open the form without any category, and offer to see the categories` e `should disable "Nova transação" until the categories first load`, em `transactions-page.spec.ts`. `should ask for an account first without any account nor category` guarda a ordem das mensagens.

## Verificação

- Suíte do front (1.757 testes, eram 1.725), lint e build verdes, na entrega do R54 ao R57.
- Reprodução original no app, com o banco vazio: o `end-user` viu primeiro a mensagem da conta e depois a da categoria, e os botões delas o levaram à tela certa.
- **Revisão final**: aprovada, com notas de documentos corrigidas.
