# Roadmap

O que falta fazer no Denarius. Reúne os pontos encontrados na revisão de código iniciada em 2026-12-25 e a ordem proposta para tratá-los.

- Um item entregue entra no [CHANGELOG.md](CHANGELOG.md) e sai daqui, com as menções a ele nos outros itens. Aqui só fica o que falta.
- Cada item segue o fluxo do seu tamanho, descrito no [AGENTS.md](AGENTS.md). Este arquivo não substitui spec, plan nem relatório de bug.
- **Decidido:** o usuário já escolheu fazer. **Proposto:** espera a decisão dele.

## Partes da revisão que faltam

| Parte | O que ver |
| --- | --- |
| 3. Consultas e relatórios | Primeira leitura feita em 2026-12-26, com os achados já entregues. Falta a leitura do usuário |
| 4. Importação | Primeira leitura feita em 2026-12-26, no back e no front, com os achados já entregues. Falta a leitura do usuário |
| 5. Contrato | Primeira leitura feita em 2026-12-27, com os achados já entregues. Falta a leitura do usuário |
| 6. Front | Primeira leitura feita em 2026-12-27, com os achados abaixo (R58 a R67). Falta a leitura do usuário |
| 7. Harness | Primeira leitura feita em 2026-12-27, com os achados já entregues. Falta a leitura do usuário |

As partes 1 (domínio do back) e 2 (transação de ponta a ponta) já foram revisadas.

## Ordem proposta

| Etapa | Itens | Fluxo |
| --- | --- | --- |
| T. Mostrar o saldo e a lista de agora | R58 | Feature pequena |
| U. Não mudar marcações sem a pessoa ver | R59 | Feature pequena |
| V. Um só formulário e uma só gravação | R64, R67 e R66; depois o R60, que assim se corrige uma vez só | Refatoração; o R66 muda uma linha da spec e o R60 é bug |
| W. Pontas soltas | R61, R62 e R63 | Feature pequena |
| X. Dividir a página de transações | R65 | Refatoração; pode esperar o novo visual |

## Itens

Os achados da parte 6 vêm da leitura do front fora da importação e do uso das telas com 300 transações inventadas, no `compose.uso.yaml`. O que é só aparência está em "Para o novo visual".

**R58. A tela aberta não sabe do que terminou depois da troca de tela** (proposto, importância média)
Excluir uma transação, ir a Contas e clicar em "Desfazer" restaura a transação, mas os saldos na tela continuam os de antes até "Recarregar". O mesmo acontece quando uma importação termina depois de a pessoa sair dela.
- Hoje quem recarrega é a página que ficou para trás: a `infiniteList` dela busca a lista de novo, sem ninguém ver.
- Sugestão: um aviso comum de "as transações mudaram", que a página aberta escuta, e a `infiniteList` não buscar mais nada depois de destruída.

**R59. Conferência da importação: marcações que mudam sem a pessoa ver** (proposto, importância média)
- Mudar a definição descarta os ajustes da Conferência, e o aviso fica fora da vista com a definição aberta. No teste de uso do R36, a marcação de uma linha se perdeu sem a pessoa notar.
- A caixa do cabeçalho da prévia marca e desmarca também as linhas que o filtro esconde. É o que a 006 FR-014 pede; mudar é decisão.

**R60. Nome só com espaços** (proposto, importância baixa)
Os diálogos de conta, de categoria e de layout o enviam à API, e a recusa aparece no rodapé, sem nada no campo. A descrição da transação já é conferida na tela.

**R61. "Desfazer" que não devolve tudo** (proposto, importância baixa)
- Se a restauração falha, o item se perde: a mensagem de erro não oferece tentar de novo. Vale para as quatro listas.
- Uma conta ou categoria restaurada volta com outro id, e o layout que a tinha como padrão fica sem ela. As specs deixam só o aviso fora de escopo.
- Sugestão: "Tentar de novo" na mensagem de erro, e aceitar o caso do layout.

**R62. Endereço desconhecido abre uma tela vazia** (proposto, importância baixa)
`/transacoes` mostra só o menu, sem dizer nada. Sugestão: uma rota final que leve a Transações. Junto, dar um título a cada página: hoje a aba do navegador diz "Denarius" em todas.

**R63. "Voltar" pula uma página depois de recusar a saída da importação** (proposto, importância baixa)
O `canceledNavigationResolution` do Angular está no padrão; a opção `computed` corrige. Conferir as outras saídas de página antes.

**R64. Código igual em contas e categorias** (proposto, importância baixa)
- `account-form` e `category-form` são o mesmo código: trocados os nomes, não há nenhuma linha diferente no `.ts`, no `.html` nem no `.scss`. Os testes deles somam 459 linhas.
- O salvar, o restaurar e o mostrar erro se repetem em quatro páginas: contas, categorias, transações e layouts.
- Sugestão: um formulário de nome e cor em `shared/` e uma função comum para a gravação, ao lado do `rowDeletion`. Antes do novo visual, para ele redesenhar um diálogo, e não dois.

**R65. A exclusão das selecionadas dentro da página de transações** (proposto, importância baixa)
A `transactions-page.ts` tem 362 linhas, e cerca de um terço é a exclusão das selecionadas, que sairia para uma classe própria, como no R36. Se o novo visual vier logo, fazer junto com ele.

**R66. A paleta de cores é um arquivo buscado por HTTP** (proposto, importância baixa)
São 11 cores fixas. O pedido pode falhar, e aí o diálogo fica sem elas. Uma constante no código tira o pedido, a falha e o service; muda a 001 FR-009 e a SC-009.

**R67. Tipos e sobras** (proposto, importância baixa)
- Criar e editar conta e categoria declaram uma resposta com saldos, contagem e `canDelete`, que a API não manda (F2). Ninguém lê esses campos.
- `DateUtils.toApiDate` e `toDateKey` são a mesma função.
- `expenses-by-category-chart.spec.ts` está fora do formato do Prettier.

## Para o novo visual

Detalhes de aparência que os testes de uso acharam. Corrigi-los agora seria refazer: conferir cada um no desenho novo.

- **Rótulos cortados:** "Nome", nos diálogos de conta, de categoria e de layout, e "Saldo no fim do mês", nos filtros de contas.
- **Larguras:** a rolagem lateral das transações numa janela de 1024 px, com o filtro "Mês" cortado; um nome de 100 letras sem espaços e o maior valor aceito, que alargam as tabelas e escondem as ações; a tabela da Conferência, que com uma possível duplicada rola para o lado e quebra a "Situação" em cinco linhas.
- **Textos:** "Conta" repetido no resumo da Conferência e no título ao excluir ("Excluir a conta Conta corrente?"); o valor grande demais, recusado sem dizer o máximo; nada diz que a conta ou a categoria escolhida à mão continua ao trocar de layout.
- **Botões:** o "Excluir tudo", com a mesma cor dos outros; o círculo do "Importar N transações", que empurra o texto; a dica "Excluir" de uma linha, que fica sobre a lixeira da seguinte e engole o primeiro clique.
- **Definição de leitura:** o campo inválido que não se vê com ela fechada; a coluna que fica vazia quando outro campo a toma, sem dizer o motivo; "Salvar alterações" e "Descartar alterações", fora da vista numa janela de 768 px de altura; "Inverter o sinal dos valores", cujo efeito só se vê na Conferência; o texto do arquivo, que não mostra quais linhas são ignoradas.
- **Gráfico "Despesas acumuladas":** os dois meses em laranjas quase iguais, e a linha arredondada (`tension` de 0,2), que parece descer.
- **Campo "Mês":** clicar no ano, no alto do calendário, mostra os dias, e não os anos, que só vêm num segundo clique.
- **"Nova transação":** abre sempre em "Saída", mesmo com o filtro "Entradas" em uso.
- **Fontes:** o texto e os ícones vêm do Google Fonts, no `index.html`. Sem internet, os ícones viram palavras.

## Para decidir ao longo da revisão

- **Paginação e ordenação no `Domain`:** `Page`, `PagedResult` e os campos de ordenação das telas ficam no `Domain` por enquanto; avaliar depois se pertencem ao `Application`, para onde já foram as consultas dos relatórios (`IReportQueries`).
- **Enums repetidos no `Domain` e no `Application`:** os quatro da importação e os de ordenação têm os mesmos membros nos dois, com a conversão à mão (cerca de metade das 99 linhas do `ImportReadingMapper`). A repetição protege os nomes do JSON quando o `Domain` muda. Avaliar junto com o item acima.
- **Specs com seções de alteração:** as 003 a 005 do front e as 002 e 006 do back ainda têm seções de alteração ou itens "Retirado". Pela regra do `AGENTS.md` ("A spec diz o que vale hoje"), cada uma é reescrita na próxima mudança dela.
- **Contratos de tela** (`contracts/*-ui.md`): só existem nas features 001 a 003 do front e repetem o que a spec e o código dizem. Os da 001 e da 002 ainda descrevem controles que saíram, como o botão dos filtros e o menu de ordenação, com as mudanças em seções no fim. Reescrevê-los ou tirá-los; a sugestão é tirar.
- **F4, "Angular Material primeiro":** contradiz a base escolhida para o novo visual (CDK e componentes próprios). Rever quando ele começar.
- **Filtros e mês no endereço:** Relatórios não lê nem guarda o mês nele, e as listas só o usam para começar. Quem segue um link de Categorias ou de Relatórios e volta encontra a tela sem o mês escolhido.
- **Seleção em Contas e Categorias:** marcar linhas só muda o contador, porque nenhuma ação usa a seleção (005 FR-026). Decidir se ela fica no novo visual.
- **Transferências e estornos:** hoje contam como receita ou despesa nos relatórios. Se importar, pedem um conceito próprio no domínio.
- **Autenticação:** a aplicação supõe um único usuário e não tem login. Tratar antes de uma demo pública.

## Avaliado, com recomendação de manter

- **Portões e revisão descritos no `AGENTS.md` e também nas skills `feature` e `bug`:** mantido, por decisão de 2026-12-27. São poucas linhas, dizem o mesmo e estão onde o agente precisa delas. Uma mudança numa dessas regras precisa ser feita nos dois lugares.
- **Limite de 2.000 itens nos lotes, inclusive na exclusão:** mantido por enquanto, por decisão de 2026-12-25. Na exclusão ele poderia sair (100.000 em 173 ms, e o corpo de 4 MB já limita o pedido a cerca de 107 mil ids); no registro, o custo cresce com cada item (10.000 em 0,76 s; 100.000 em 9 s). Revisto na parte 4 (2026-12-26), com a mesma recomendação para as 2.000 linhas de um arquivo: com 100.000 transações no banco, ler 2.000 linhas leva 27 ms, e registrá-las, 0,34 s.
- **500 para quem perde uma disputa** (registrar, trocar ou excluir uma transação, ou salvar um layout, no instante em que outro pedido exclui a conta, a categoria ou a própria transação): nada é gravado, e repetir o pedido dá a resposta certa. Com dois pedidos no mesmo instante, registrar, trocar e salvar um layout falham quase sempre (995 de 1.000), e excluir a transação, raramente (4 de 250); com um só usuário, pedidos assim são raros. Os plans da 002, da 004 e da 006 já aceitam esse limite. Rever com a autenticação, se houver mais de um usuário.
- **`dateRef` nas listas e `month` nos relatórios; `value` nas transações e `amount` nos relatórios:** o `amount` é o valor sem sinal, então o nome diferente ajuda. Já o `month` seria melhor também nas listas, mas renomear é incompatível e não corrige nada.
- **Contratos escritos à mão, além do OpenAPI gerado:** eles são aprovados antes do código e dizem regras e mensagens que o OpenAPI não diz. Compará-los num teste pediria uma dependência nova só para ler YAML; por enquanto, a comparação fica por conta da revisão.
- **`IUnitOfWork` nos casos de uso:** os repositórios só preparam as mudanças, e nada vai ao banco sem o `SaveChangesAsync`. É o que permite gravar um lote inteiro ou nada.
- **`Location` no 201 de transação, conta e categoria, sem consulta por id:** mantido, por decisão de 2026-12-25. O endereço responde 405 a um `GET`, mas identifica o que foi criado e serve para editar e excluir. Tirá-lo seria incompatível, e nenhum consumidor precisa hoje da consulta; quando ela existir, usar `CreatedAtAction`.
- **Erros por exceção, e não por `BadRequest()` no controller:** o `GlobalExceptionHandler` dá o mesmo formato a todos.
- **Entrada e saída pelo sinal do valor:** o saldo é uma soma simples e não há como o tipo contradizer o valor.
- **Saldo calculado, e não armazenado:** ele nunca diverge das transações, e a soma é feita no banco. Rever só se uma medição passar da meta de 200 ms do SC-005 da spec 004; antes de armazenar, tentar um índice por conta e data.
- **Índices de `Transactions`:** os três atuais bastam. Com 100.000 transações, os relatórios levam de 4 a 23 ms, a lista de contas, 38 ms, e a consulta mais lenta, a busca por descrição, 60 ms (medianas de 2026-12-26). Rever se uma delas passar de 200 ms.
- **Duas consultas no resumo do mês atual:** a segunda soma a despesa até hoje. Juntá-las pouparia cerca de 3 ms com 100.000 transações.
- **Busca sem acento nem maiúsculas, repetida em três repositórios:** mantida, por decisão de 2026-12-26. É uma linha em cada um, e juntá-la pede montar a expressão do EF Core à mão, o que é mais difícil de ler do que a repetição.
- **Relatórios baixa todas as transações do mês para mostrar dez:** 51 kB com 300 transações e 340 kB com 2.000, em 10 e 22 ms (medianas locais de 2026-12-27). Rever se um mês passar disso.
- **`dateRef` em mês, repetido em três casos de uso:** mantido, por decisão de 2026-12-26. É só pegar o ano e o mês, sem regra escondida.
- **Herança dos layouts para um só formato:** a hierarquia (TPT) existe para receber outros formatos de arquivo, por decisão de 2026-12-12. Rever se o segundo formato não vier.
- **Arquivo em UTF-8 com um caractere cortado:** ele inteiro é lido como Windows-1252, e os acentos saem trocados ("SÃƒO"). É raro e aparece na tela antes de registrar.
- **Prévia de 2.000 linhas toda na memória:** só a página em vista é desenhada. No ambiente de desenvolvimento, em 2026-12-26, a leitura leva cerca de 0,2 s, e marcar uma linha, marcar todas ou trocar o filtro, de 12 a 27 ms (medianas; a meta do SC-005 é 100 ms).
- **Duplicada marcada à mão volta a ficar desmarcada depois de uma falha no envio:** é o que o FR-017 pede. Sem resposta da API, as transações podem ter sido registradas, e desmarcar evita repeti-las.
- **Formas de valor não aceitas (`,50`, `5,00-`, `5,00 D`, `1 234,56`):** a linha vem inválida, com o motivo, e nada se perde. Acrescentar só quando um extrato real precisar.
- **Um só `Update`:** corrigir a transação é uma única intenção. Um método próprio só quando houver um caso de uso próprio, como recategorizar em massa.
- **Sem dividir a entidade em `partial`:** isso separa o arquivo, e não a responsabilidade. Os value objects (`Money`, `Name` e `Description`) tratam a causa.
