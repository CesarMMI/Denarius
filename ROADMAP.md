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
| 6. Front | Primeira leitura feita em 2026-12-27, com o achado abaixo (R65). Falta a leitura do usuário |
| 7. Harness | Primeira leitura feita em 2026-12-27, com os achados já entregues. Falta a leitura do usuário |

As partes 1 (domínio do back) e 2 (transação de ponta a ponta) já foram revisadas.

## Ordem proposta

| Etapa | Itens | Fluxo |
| --- | --- | --- |
| X. Dividir a página de transações | R65 | Refatoração; pode esperar o novo visual |
| Y. Passar o front para o Angular 22 | R73 | Refatoração ampla, com a revisão final e o teste de uso; melhor depois do novo visual |

## Itens

Os achados da parte 6 vêm da leitura do front fora da importação e do uso das telas com 300 transações inventadas, no `compose.uso.yaml`. O que é só aparência está em "Para o novo visual".

**R65. A exclusão das selecionadas dentro da página de transações** (proposto, importância baixa)
A `transactions-page.ts` tem 378 linhas, e cerca de um terço é a exclusão das selecionadas, que sairia para uma classe própria, como no R36. Se o novo visual vier logo, fazer junto com ele.

**R73. O `npm audit` do front ainda aponta 27 avisos, que só saem com o Angular 22** (proposto, importância baixa)
Medido em 2026-12-30, depois da correção do Vite: 5 altos e 22 moderados, todos em ferramentas de desenvolvimento; nas dependências de produção não resta nenhum. Os altos são o `tar`, que o `@angular/cli` usa para baixar pacotes do npm, e o `beasties` com o `css-select`, o `domutils` e o `htmlparser2`, que o `@angular/build` usa no build sobre o `index.html` do próprio projeto. O Angular 21 não aceita as versões corrigidas, e a correção que o `npm audit` indica é o `@angular/build` e o `@angular/cli` 22 e o `angular-eslint` 22, uma troca de versão principal.

## Para o novo visual

A primeira das três partes, cores e fontes, foi entregue ([008](front/docs/features/008-novo-visual/spec.md)). Faltam os componentes próprios, um tipo por vez, e as telas, uma por vez.

Detalhes de aparência que os testes de uso acharam. Corrigi-los agora seria refazer: conferir cada um no desenho novo.

- **Rótulos cortados:** "Nome", nos diálogos de conta, de categoria e de layout, e "Saldo no fim do mês", nos filtros de contas.
- **Larguras:** a rolagem lateral das transações numa janela de 1024 px, com o filtro "Mês" cortado; um nome de 100 letras sem espaços e o maior valor aceito, que alargam as tabelas e escondem as ações; a tabela da Conferência, que com uma possível duplicada rola para o lado e quebra a "Situação" em cinco linhas, e as colunas dela, que mudam de largura a cada filtro.
- **Textos:** "Conta" repetido no resumo da Conferência e no título ao excluir ("Excluir a conta Conta corrente?"); o valor grande demais, recusado sem dizer o máximo; nada diz que a conta ou a categoria escolhida à mão continua ao trocar de layout; o texto do padrão excluído, em "Editar layout", não diz que dá para escolher outro ou salvar sem ele; o card "Saldo", em Relatórios, não diz que é só o do mês, e parece contradizer Contas; em "Despesas acumuladas", um mês sem dados fica na legenda, sem linha.
- **Botões:** o "Excluir tudo" e o "Excluir N", com a mesma cor dos outros; o círculo do "Importar N transações", que empurra o texto; a dica "Excluir" de uma linha, que fica sobre a lixeira da seguinte e engole o primeiro clique; a da caixa desabilitada da Conferência, que cobre a primeira linha; e as perguntas antes de descartar, em que "Descartar" chama mais atenção que o botão que preserva, e este se chama "Continuar editando" numa e "Cancelar" na da importação.
- **Definição de leitura:** o campo inválido que não se vê com ela fechada; a coluna que fica vazia quando outro campo a toma, sem dizer o motivo; "Salvar alterações" e "Descartar alterações", fora da vista numa janela de 768 px de altura; "Inverter o sinal dos valores", cujo efeito só se vê na Conferência; o texto do arquivo, que não mostra quais linhas são ignoradas; o diálogo "Editar layout", que muda de largura quando um erro aparece.
- **Gráfico "Despesas acumuladas":** a linha arredondada (`tension` de 0,2), que parece descer.
- **Campo "Mês":** clicar no ano, no alto do calendário, mostra os dias, e não os anos, que só vêm num segundo clique.
- **"Cor personalizada", nos diálogos de conta e de categoria:** o quadrado copia a cor marcada e parece uma bolinha repetida; sem texto à vista, só a dica diz o que ele é; e, com uma cor fora da paleta, nada mostra que é ele o escolhido.
- **"Informe um nome":** fica quase encostado na primeira fileira de cores.
- **"Nova transação":** abre sempre em "Saída", mesmo com o filtro "Entradas" em uso; e o "Valor" lê "4590" como R$ 4.590,00, enquanto apps de banco preenchem pelos centavos.
- **Títulos das colunas de números:** em Transações, Contas e Categorias, ficam de 70 a 160 px à esquerda dos números, sobretudo em Categorias.
- **Botões só de texto:** sem a cor de antes, "Layouts", na Importação, parece um rótulo.

## Para decidir ao longo da revisão

- **Specs com seções de alteração:** as 002 e 006 do back ainda têm seções de alteração ou itens "Retirado". Pela regra do `AGENTS.md` ("A spec diz o que vale hoje"), cada uma é reescrita na próxima mudança dela.
- **F4, "Angular Material primeiro":** contradiz a base escolhida para o novo visual (CDK e componentes próprios). Rever antes da segunda parte, a dos componentes.
- **Item excluído que só existe na mensagem:** depois dos 10 s do "Desfazer" e do "Tentar de novo", ou de outra exclusão, ele se perde sem aviso, e um diálogo aberto nesse tempo cobre a mensagem. Foi o que mais incomodou o `end-user` no teste do R61. Caminho possível: com uma mudança na API, uma lixeira de onde restaurar.
- **Página que não carrega:** se o servidor do front cai no meio do uso, um clique no menu não faz nada nem avisa. Tratar com a publicação do app, que também precisa entregar o `index.html` em qualquer endereço.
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
- **Item em dobro quando a resposta se perde:** se a API grava e a conexão cai antes de responder, um segundo "Salvar" ou "Tentar de novo" cria o item outra vez, e os dois aparecem na lista. Aceito por decisão de 2026-12-28, porque é raro. Evitar de vez pede um identificador enviado por quem chama a API, o que muda o contrato.
- **Layout que perde a conta ou a categoria padrão:** quem exclui uma conta ou categoria e a restaura recebe outra identidade, e o layout que a tinha como padrão fica sem ela. Guardar a ligação pediria mudar a API para um caso raro.
- **Um só `Update`:** corrigir a transação é uma única intenção. Um método próprio só quando houver um caso de uso próprio, como recategorizar em massa.
- **Sem dividir a entidade em `partial`:** isso separa o arquivo, e não a responsabilidade. Os value objects (`Money`, `Name` e `Description`) tratam a causa.
