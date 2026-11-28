# salvar-fecha-antes-da-resposta

## Sintoma

- **Esperado** (002 FR-016, 001 FR-010, e a 004 herda os dois): depois de "Salvar", o diálogo fica aberto até a API responder, sem aceitar um segundo "Salvar". Ele só fecha quando a API aceita; numa recusa, continua aberto com o que foi digitado e mostra a mensagem (002 FR-018, 001 FR-014).
- **Observado**: o diálogo fecha no clique, e numa recusa o que foi digitado se perde. Reprodução: criar uma transação com valor `0`. O formulário aceita o zero (002 FR-014), o diálogo fecha e só então aparece "O valor da transação não pode ser zero.". O mesmo acontece com um nome de categoria ou de conta que a API recuse.

## Causa raiz

Linhas em `6e2dc7b`, antes da correção.

- `transaction-form.ts:80`, `category-form.ts:41` e `account-form.ts:41`: o `submit()` fecha o diálogo devolvendo o input. A página só envia o pedido no `afterClosed()` (`transactions-page.ts:140`, `categories-page.ts:85`, `accounts-page.ts:91`), quando já não há formulário para manter.
- `transaction-form.ts:53`: o padrão do valor aceita `0`, `0,00` etc. A nota da 002 FR-014 que atribui isso ao "padrão do valor" está desatualizada: o campo começa vazio.

## Correção proposta

- A página passa ao diálogo, em `data`, uma função `save(input) => Observable`, com o create ou o update. O formulário chama essa função e fecha só no sucesso, com o input. A própria função mostra a mensagem de sucesso e recarrega a lista, com as mesmas mensagens de hoje.
- Na recusa, o diálogo fica aberto com os campos como estavam, e a página mostra o erro, como hoje (mensagem da API ou a padrão, 5 s, "Fechar"), sem recarregar a lista.
- Enquanto o pedido está em andamento, "Salvar" fica desabilitado e mostra um spinner (como o "Excluir" da 002 FR-020), "Cancelar" fica desabilitado, e Esc e o clique fora não fecham o diálogo (`disableClose`). Com isso, não existe resposta que chegue depois de o diálogo fechar.
- O valor `0` (com ou sem casas) passa a ser recusado com "Informe um valor válido" (002 FR-014).
- Specs: saem as notas "Desvio conhecido" da 002 FR-014 e FR-016, a da 001 FR-010 (e o cenário 5), e o `[NEEDS CLARIFICATION]` da 001 sobre o FR-010; no lugar delas entra a regra de espera acima. Na 004, sai a 001 FR-010 da lista de desvios herdados.

## Correção aplicada

- **Escopo e espera aprovados pelo usuário em 2026-11-28**: os três diálogos, travados durante a espera.
- **Testes** que falhavam antes da correção: no `describe('waiting for the API')` dos specs `category-form.spec.ts`, `account-form.spec.ts` e `transaction-form.spec.ts`, os testes `should send the … and close only after the API accepts it`, `should block "Salvar", "Cancelar", Esc and a click outside, with a spinner on "Salvar"`, `should not save again while waiting` e `should stay open with what was typed when the API refuses, and save again`; e, em `transaction-form.spec.ts`, `should not save a zero value: %s`.
- **Ajuste nos specs das páginas**: o `dialogReturns()` passou a salvar pelo `save` recebido, e o `data` esperado passou a incluir esse `save`.
- **Correção**: `data.save` e `saving()` nos três formulários, com `disableClose` durante a espera; o `save()` das páginas devolve o pedido com `tap`; o validador `/[1-9]/` no valor.

## Verificação

- Suíte do front (580 testes), lint e build verdes. Revisor: aprovado, sem CRITICAL nem HIGH.
