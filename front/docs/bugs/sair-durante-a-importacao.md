# sair-durante-a-importacao

## Sintoma

- **Esperado**: sair da importação durante o envio diz que ele não será cancelado, e quem saiu continua na página que escolheu. A 006 não cobre esse caso: o FR-023 e o FR-044 só falam de descartar um arquivo.
- **Observado**: a página pergunta "Descartar a importação?". Quem escolhe "Descartar" sai, as transações são registradas mesmo assim, e a pessoa é levada sozinha para Transações. Reprodução: com uma API lenta (banco pausado), importar, abrir "Contas" pelo menu durante o envio e escolher "Descartar".
- **Outros efeitos da mesma causa**, reproduzidos em testes com as rotas e os diálogos reais:
  - a resposta chega com a pergunta aberta: registrada, ela continua aberta sobre a página de Transações; recusada, continua sobre a importação;
  - a pessoa sai e volta à importação com outro arquivo: o registro do primeiro pergunta se ela quer descartar o segundo.

## Causa raiz

Linhas em `5aa75f4`, antes da correção; desde `eefa16c` (2026-12-06), que criou a importação.

- `leave-import.guard.ts:9` pergunta sempre a mesma coisa enquanto há um arquivo não registrado (`import-page.ts:313`), mesmo durante o envio (`importing`, `:282`).
- `import-page.ts:389` leva a Transações quando a API responde, sem ver se a pessoa já saiu ou está saindo.
- O plan da 006 ("Riscos") aceitou que o pedido seguisse depois da saída. Não previu a pergunta errada nem a troca de página.

## Correção proposta

- **Durante o envio, outra pergunta**: "Sair da importação?", com "As transações já foram enviadas, e sair não cancela o registro. O resultado aparece numa mensagem.", "Ficar" e "Sair". Antes do envio, a pergunta continua a de hoje. O `ConfirmDialog` ganha um rótulo opcional no lugar de "Cancelar", que aqui pareceria cancelar o envio.
- **Depois de sair, a página não muda**: só aparece a mensagem, "N transações importadas." ou "Não foi possível importar as transações.". O motivo da API, como "O lote tem itens inválidos.", só aparece para quem ficou, porque fala de linhas que não estão mais na tela.
- **A resposta chega com a pergunta aberta**: ela fecha sozinha. Registrada, a pessoa vai para onde tinha escolhido; recusada, fica na importação, com os erros nas linhas.
- **Documentos**: a 006 ganha o FR-068 e o cenário 40, e o FR-020 (ir para Transações com o lote registrado) passa a valer só para quem ficou; o `design.md` ganha a pergunta de sair durante um envio.
- **Alternativas descartadas**: cancelar o pedido, porque ele pode já ter sido registrado e a tela não saberia; impedir a saída, porque sem resposta a pessoa ficaria presa na página.
- **Fora da correção**: se a pessoa sair para Transações, a lista não se atualiza sozinha quando a importação termina, como hoje; fechar a aba durante o envio continua com o aviso do próprio navegador.

## Correção aplicada

- **Aprovada pelo usuário em 2026-12-26**, como proposta (`8c03d41`). Doze casos falhavam antes: os de `leaveImportGuard while the batch is being sent (FR-068)`, em `leave-import.guard.spec.ts`; os de `while the batch is being sent (FR-068)`, em `import-page.spec.ts`; e `should name the action that gives up as asked`, em `confirm-dialog.spec.ts`. Na spec, em vez de um cenário 40, o cenário 12 ganhou a saída durante o envio.

## Verificação

- Suíte do front (1.686 testes), lint e build verdes. Revisor: aprovado, com dois achados LOW. O do `ROADMAP.md` foi corrigido. O outro, a resposta que chega enquanto o diálogo fecha e vence o botão, ficou como está, com um teste: respeitar "Ficar" ali prenderia a pessoa na importação já registrada, com tudo desabilitado.
- Reprodução original num banco descartável, com o registro atrasado em 1 minuto: o `end-user` saiu, ficou, deixou a pergunta aberta e passou por um registro que falhou, e tudo aconteceu como proposto. A pergunta ficou clara para ele. O "Voltar" do navegador durante o envio foi conferido à parte.
- **Achado no teste de uso, no `ROADMAP.md`**: quem espera em Contas lê "3 transações importadas." ao lado do saldo antigo, até "Recarregar". A troca forçada de página escondia isso. Também foram para lá o "Voltar" que pula uma página depois de uma saída recusada e o círculo do botão de importar, que já eram assim.
