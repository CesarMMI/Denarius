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
| 5. Contrato | Primeira leitura feita em 2026-12-27, com os achados do R48 ao R53. Falta a leitura do usuário |
| 6. Front | Serviços, estado e regras; inclusive os tipos `Account` e `Category` do `post` e do `put`, que declaram saldos, contagem e `canDelete`, e a resposta não os traz mais; a paleta de cores, que pode virar uma constante no código, sem pedido e sem falha (muda a 001 FR-009 e a SC-009); dois rótulos cortados: "Nome", nos diálogos de conta, de categoria e de layout, e "Saldo no fim do mês", nos filtros de contas; a rolagem lateral das transações numa janela de 1024 px, com o filtro "Mês" cortado; "Conta" repetido no resumo da Conferência ("Conta Conta corrente") e no título ao excluir ("Excluir a conta Conta corrente?"); um nome de 100 letras sem espaços, que alarga as tabelas e tira as ações da vista; o botão das ações sem volta ("Excluir tudo"), que tem a mesma cor dos outros; o nome só com espaços, que os diálogos de conta, de categoria e de layout enviam à API, com a recusa numa mensagem no rodapé e nada no campo (a descrição da transação já é conferida na tela); os saldos de Contas e a lista de Transações, que não se atualizam sozinhos quando termina uma importação de quem saiu para lá durante o envio (só com "Recarregar"); o "Voltar" do navegador, que pula uma página depois de a pessoa recusar a saída da importação (o `canceledNavigationResolution` do Angular, hoje no padrão, tem a opção `computed`); o círculo do botão "Importar N transações", que durante o envio fica acima do texto e o empurra para baixo; a caixa do cabeçalho da prévia da importação, que marca e desmarca também as linhas que o filtro esconde (006 FR-014); a conta ou a categoria escolhida à mão, que continua ao trocar de layout sem um texto que diga isso; um campo inválido da definição de leitura, que não se vê com a definição fechada (a tela só diz "Corrija a definição de leitura para continuar."); o layout que se perde quando o "Desfazer" da exclusão falha, por exemplo porque a conta padrão dele foi excluída noutra aba; na definição de leitura, a coluna que fica vazia quando outro campo a toma, com "Informe a coluna da descrição." e sem dizer o motivo; "Inverter o sinal dos valores", cujo efeito só se vê na Conferência; os botões "Salvar alterações" e "Descartar alterações", e o aviso de que mudar a definição descarta os ajustes da Conferência, que com a definição aberta ficam abaixo dela, fora da vista numa janela de 768 px de altura (no teste de uso, a marcação de uma linha se perdeu sem a pessoa notar); o texto do arquivo na Leitura, que não mostra quais linhas são ignoradas; a tabela da Conferência, que com uma possível duplicada rola para o lado e quebra a "Situação" em cinco linhas; e o `expenses-by-category-chart.spec.ts`, fora do formato do Prettier |
| 7. Harness | Primeira leitura feita em 2026-12-27, com os achados já entregues. Falta a leitura do usuário |

As partes 1 (domínio do back) e 2 (transação de ponta a ponta) já foram revisadas.

## Ordem proposta

| Etapa | Itens | Fluxo |
| --- | --- | --- |
| O. Registrar o erro inesperado | R48 | Bug |
| P. Tirar o histórico dos contratos | R49 | Trivial, só documentos; antes das etapas que mudam contrato, para não somar mais versões a eles |
| Q. Acertar o que a API aceita, recusa e descreve | R50, R51 e R52 | Feature grande, com portão único; parte é incompatível e pede uma exceção à B2 |
| R. Igualar a precisão das datas de registro | R53 | Bug |

## Itens

Os achados da parte 5 vêm de comparar os sete contratos com o OpenAPI gerado e de cerca de 100 pedidos à API, com dados inventados, no `compose.uso.yaml`.

**R48. Erro inesperado sem registro no log** (proposto, importância média)
Um 500 responde "Ocorreu um erro inesperado." e, se o EF Core não registrou a falha por conta própria, não fica rastro nenhum.
- De 999 respostas 500 provocadas no teste, o tratamento de erros da API não registrou nenhuma. Em 995 o EF Core registrou a falha do banco; as outras 4, de excluir uma transação que outro pedido acabava de excluir, não deixaram nem uma linha.
- Causa: desde o .NET 10, o middleware não registra uma exceção que um `IExceptionHandler` tratou, e o `GlobalExceptionHandler` trata todas ([mudança documentada](https://learn.microsoft.com/en-us/dotnet/core/compatibility/aspnet-core/10/exception-handler-diagnostics-suppressed)).
- Sugestão: o `SuppressDiagnosticsCallback`, em `Program.cs`, que decide por exceção: registrar só o que vira 500. As recusas (400, 404 e 413) continuam fora do log. Conferir que o texto registrado não traz dado financeiro (002 FR-021).

**R49. Contratos e `api.md` só com o que vale hoje** (proposto, importância média)
A regra "a spec diz o que vale hoje" não chegou aos contratos.
- **Histórico:** a descrição de cada contrato conta as versões, uma a uma: 33 parágrafos nos sete arquivos. A seção "Compatibilidade" do `api.md` repete as incompatíveis e tem 568 das 2.487 palavras dele. Sugestão: tirar o histórico dos dois; ele fica no git, e a exceção à B2, no `plan.md` ou no relatório do bug, onde a "Governança" já pede que ela esteja. Conferir uma a uma antes de tirar. Do `api.md` ficam a regra e o CORS.
- **Diferenças para a API:** faltam o 400 de um id malformado em três operações (excluir uma transação; consultar e excluir um layout), o corpo do 413 em quatro e os campos obrigatórios do item de um lote, que só o texto diz. O `ProblemDetails` aparece em seis contratos, com três listas de campos.
- O `api.md` chama os contratos de "históricos", e o `AGENTS.md` os trata como os atuais.

**R50. Um só formato para um pedido inválido** (proposto, importância média)
O mesmo erro, um campo obrigatório que falta, tem três respostas:

| Pedido | Resposta |
| --- | --- |
| Conta ou categoria sem `name` | `errors` com a chave `Name` e "The Name field is required." |
| Transação sem `description` | `detail` com "A descrição da transação é obrigatória." |
| Layout sem `name` | `errors` com a chave `$` e "O JSON enviado é inválido." |

- Todo corpo que não pode ser lido traz também a chave `input`, um nome interno, com "The input field is required.". Os erros da consulta e o do corpo vazio têm textos em inglês.
- O `api.md` não descreve a primeira resposta. Um consumidor que mostra o `detail` só tem o que mostrar na segunda.
- Sugestão: tirar a validação implícita do MVC para campos não anuláveis, o que deixa o nome e a cor ausentes chegarem à regra do domínio, com a mensagem dela, e deve tirar o `input` (a confirmar num teste); e traduzir os textos do framework. Mudar as chaves é incompatível.

**R51. Mês errado com um `dateRef` com fuso** (proposto, importância baixa)
`dateRef=2026-01-31T23:00:00-03:00` filtra fevereiro: a data é convertida para UTC antes de o mês ser lido. O contrato promete "qualquer data dentro do mês", e a data de uma transação vale "como escrita". `01/02/2026` também passa, lido como 2 de janeiro. Enviar só o dia (`2026-01-31`) funciona certo. Sugestão: ler o `dateRef` com a mesma regra da data da transação e recusar o que não estiver nesse formato, o que é incompatível para quem usa outros.

**R52. OpenAPI diferente do que a API faz** (proposto, importância baixa)
- **Campos que sempre vêm aparecem como opcionais:** 91 campos em 16 das 30 respostas, como `id` e `name`. Só saem como obrigatórios os que têm no construtor um parâmetro de mesmo nome e tipo.
- **Números aparecem como "número ou texto"** em 46 campos, porque a API aceita `"value": "10.5"`. O contrato só fala em número. Sugestão: aceitar só número; é incompatível para quem envia texto.
- **A conta e a categoria padrão de um layout aparecem como obrigatórias**, e a API aceita o layout sem elas.
- Um cliente gerado a partir do OpenAPI herdaria os três. Hoje nenhum consumidor é gerado assim.

**R53. `createdAt` e `updatedAt` com precisão diferente** (proposto, importância baixa)
Criar ou editar responde com até 7 casas de segundo (`17.4127674`), e a lista, com 6 (`17.412767`), que é o que o banco guarda. Quem compara os dois valores vê uma mudança que não houve. Sugestão: a `Entity` cortar em microssegundos, como o registro em lote já faz.

## Para decidir ao longo da revisão

- **Paginação e ordenação no `Domain`:** `Page`, `PagedResult` e os campos de ordenação das telas ficam no `Domain` por enquanto; avaliar depois se pertencem ao `Application`, para onde já foram as consultas dos relatórios (`IReportQueries`).
- **Enums repetidos no `Domain` e no `Application`:** os quatro da importação e os de ordenação têm os mesmos membros nos dois, com a conversão à mão (cerca de metade das 99 linhas do `ImportReadingMapper`). A repetição protege os nomes do JSON quando o `Domain` muda. Avaliar junto com o item acima.
- **Specs com seções de alteração:** as 001 a 005 do front e as 002 e 006 do back ainda têm seções de alteração ou itens "Retirado". Pela regra do `AGENTS.md` ("A spec diz o que vale hoje"), cada uma é reescrita na próxima mudança dela.
- **F4, "Angular Material primeiro":** contradiz a base escolhida para o novo visual (CDK e componentes próprios). Rever quando ele começar.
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
- **`dateRef` em mês, repetido em três casos de uso:** mantido, por decisão de 2026-12-26. É só pegar o ano e o mês, sem regra escondida.
- **Herança dos layouts para um só formato:** a hierarquia (TPT) existe para receber outros formatos de arquivo, por decisão de 2026-12-12. Rever se o segundo formato não vier.
- **Arquivo em UTF-8 com um caractere cortado:** ele inteiro é lido como Windows-1252, e os acentos saem trocados ("SÃƒO"). É raro e aparece na tela antes de registrar.
- **Prévia de 2.000 linhas toda na memória:** só a página em vista é desenhada. No ambiente de desenvolvimento, em 2026-12-26, a leitura leva cerca de 0,2 s, e marcar uma linha, marcar todas ou trocar o filtro, de 12 a 27 ms (medianas; a meta do SC-005 é 100 ms).
- **Duplicada marcada à mão volta a ficar desmarcada depois de uma falha no envio:** é o que o FR-017 pede. Sem resposta da API, as transações podem ter sido registradas, e desmarcar evita repeti-las.
- **Formas de valor não aceitas (`,50`, `5,00-`, `5,00 D`, `1 234,56`):** a linha vem inválida, com o motivo, e nada se perde. Acrescentar só quando um extrato real precisar.
- **Um só `Update`:** corrigir a transação é uma única intenção. Um método próprio só quando houver um caso de uso próprio, como recategorizar em massa.
- **Sem dividir a entidade em `partial`:** isso separa o arquivo, e não a responsabilidade. Os value objects (`Money`, `Name` e `Description`) tratam a causa.
