# Roadmap

O que falta fazer no Denarius. Reúne os pontos encontrados na revisão de código iniciada em 2026-12-25 e a ordem proposta para tratá-los.

- Um item entregue entra no [CHANGELOG.md](CHANGELOG.md) e sai daqui, com as menções a ele nos outros itens. Aqui só fica o que falta.
- Cada item segue o fluxo do seu tamanho, descrito no [AGENTS.md](AGENTS.md). Este arquivo não substitui spec, plan nem relatório de bug.
- **Decidido:** o usuário já escolheu fazer. **Proposto:** espera a decisão dele.

## Partes da revisão que faltam

| Parte | O que ver |
| --- | --- |
| 3. Consultas e relatórios | Primeira leitura feita em 2026-12-26, com os achados já entregues. Falta a leitura do usuário |
| 4. Importação | Primeira leitura feita em 2026-12-26, no back e no front, com os itens R33 a R39. Falta a leitura do usuário |
| 5. Contrato | `api.md`, erros e DTOs, inclusive `createdAt` e `updatedAt`, que na resposta da criação têm até 7 casas de segundo e na lista, 6; a chave `input` nos erros de um corpo inválido e os textos em inglês dos erros da consulta; o OpenAPI, que mostra como opcionais campos que os lotes exigem, e o contrato dos layouts, que não diz o 400 de um id malformado; e o 500 de quem registra, troca ou exclui uma transação, ou salva um layout, no instante em que a conta ou a categoria dela é excluída (nada é gravado, e repetir o pedido dá a resposta certa) |
| 6. Front | Serviços, estado e regras; inclusive os tipos `Account` e `Category` do `post` e do `put`, que declaram saldos, contagem e `canDelete`, e a resposta não os traz mais; a paleta de cores, que pode virar uma constante no código, sem pedido e sem falha (muda a 001 FR-009 e a SC-009); dois rótulos cortados: "Nome", nos diálogos de conta, de categoria e de layout, e "Saldo no fim do mês", nos filtros de contas; a rolagem lateral das transações numa janela de 1024 px; "Conta" repetido no resumo da Conferência ("Conta Conta corrente") e no título ao excluir ("Excluir a conta Conta corrente?"); um nome de 100 letras sem espaços, que alarga as tabelas e tira as ações da vista; o botão das ações sem volta ("Excluir tudo"), que tem a mesma cor dos outros; e o nome só com espaços, que os diálogos de conta, de categoria e de layout enviam à API, com a recusa numa mensagem no rodapé e nada no campo (a descrição da transação já é conferida na tela) |
| 7. Harness | `AGENTS.md`, skills, agentes e templates (R14) |

As partes 1 (domínio do back) e 2 (transação de ponta a ponta) já foram revisadas.

## Ordem proposta

| Etapa | Itens | Fluxo |
| --- | --- | --- |
| G. Importação: corrigir a saída durante o envio | R34 | Bug no front |
| H. Importação: conta, categoria e linhas de fora | R35 e R37 | Feature pequena no front |
| I. Importação: tirar o que não tem uso e dividir a página | R33, R39 e R36, nesta ordem | R33: back e front, uma spec em cada. R36 e R39: refatoração, sem mudar a tela |
| J. Spec da importação no front | R38 | Trivial, depois da regra do R14 |
| F. Rever o harness como um todo | R14 | Trivial; mudança de regra pede aprovação |

## Itens

### Importação

**R33. Apoio aos layouts sem campo de descrição** (proposto; baixa)
Os layouts salvos no banco local já têm o campo (conferido em 2026-12-25), então o apoio aos antigos não atende nenhum dado. A leitura do front confirmou o que sairia:
- **Front:** o `DeleteLayoutDialog` inteiro, o `hasDescription` e o caminho dele em `layouts-page.ts:97` e `:115`, a definição que abre sozinha (`import-page.ts`, em `chooseLayout` e em `discardChanges`) e cerca de 480 linhas de testes (006 FR-062 a FR-064 e SC-014).
- **Back:** nenhum código, só o FR-035 e o SC-009 da spec, a ressalva do contrato e os testes de `LayoutWithoutDescriptionTests`.
- **O que muda se aparecer um layout assim:** ele ainda abre, com a coluna vazia e o erro no campo. Só o "Desfazer" da exclusão falharia, com a mensagem da API.

**R34. Sair durante o envio registra a importação, mesmo escolhendo "Descartar"** (proposto; média)
Com o envio em andamento, sair da página pergunta "Descartar a importação?". Quem escolhe "Descartar" sai, mas as transações são registradas, e, quando a API responde, a pessoa é levada da página em que está para Transações. Reproduzido em 2026-12-26, com o banco pausado durante o envio. O plan (006, "Riscos") já aceitava que o pedido seguisse, mas não a pergunta errada nem a troca de página (`leave-import.guard.ts` e `import-page.ts`, em `send`).
- Sugestão: durante o envio, a pergunta passa a ser outra, "A importação está em andamento. Sair não a cancela.", com "Ficar" e "Sair". Depois de sair, o resultado aparece só na mensagem do rodapé, sem trocar de página.
- Cancelar o pedido não resolve: ele pode já ter sido registrado, e a tela não teria como saber.

**R35. A conta e a categoria do layout anterior ficam ao trocar de layout** (proposto; média)
Um layout sem conta padrão mantém a conta que está na tela (006 FR-030), mesmo que ela tenha vindo do layout anterior, e não da pessoa. No teste, trocar de "Extrato Nubank" para "Extrato Itaú", que tinha perdido a conta padrão porque ela foi excluída, deixou o extrato do Itaú pronto para importar na conta Nubank. As pistas são o nome da conta na Conferência e na confirmação, e "Alterações não salvas: conta", embora a pessoa não tenha mudado nada. "Descartar alterações" esvazia a conta e volta ao Arquivo.
- Sugestão: ao trocar de layout, sai o que veio do layout anterior e fica só o que a pessoa escolheu à mão. O campo vazio mostra a dica que já existe, "Este layout não tem conta padrão.".
- Sugestão: um padrão vazio no layout quer dizer "perguntar a cada vez", e não conta como diferença. "Alterações não salvas" passa a falar só do que a pessoa mudou em relação a um padrão que existe (muda o FR-036 e o cenário 18).
- Com isso, o layout que perdeu o padrão deixa de levar à conta errada. Avisar que ele perdeu o padrão fica de fora: a API não distingue isso de nunca ter tido.

**R36. A página da importação cuida de assuntos demais** (proposto; média)
`import-page.ts` tem 672 linhas e 98 membros: a leitura do arquivo na API (187 linhas), o layout em uso (153) e o resto, que é o arquivo, os passos, o envio e os anúncios (216). A leitura é a parte difícil: oito campos (cinco signals, um timer, um `Subject` e o filtro) que precisam mudar juntos para dizer se há uma prévia, uma leitura, uma pausa ou uma falha.
- Sugestão: seguir o que já deu certo com o `ImportPreview`, uma classe de estado sem HTTP e com testes próprios. Uma classe para a leitura (pedir, cancelar, esperar a pausa, aplicar e falhar) e outra para o layout em uso (definição, diferenças, padrões). A página fica com os passos, os diálogos e o envio.
- Os testes da página (3.222 linhas) continuam como estão e servem de prova.

**R37. A confirmação não diz o que fica de fora** (proposto; baixa)
"Importar 297 transações na conta Nubank?" mostra os totais, mas não que há linhas inválidas, que podem estar noutra página da prévia. Quando aspas sem par juntam várias linhas, a tela conta uma só: no teste, um arquivo de sete lançamentos, com três juntados, apareceu como "5 linhas lidas, 1 inválida.".
- Sugestão: acrescentar à confirmação "1 linha inválida fica de fora.", com o número certo. O motivo de cada uma já diz quais linhas do arquivo foram juntadas; contar os lançamentos pediria um campo novo na API, e não compensa.

**R38. A spec da importação no front é uma pilha de alterações** (proposto; baixa)
São 329 linhas: a feature original e quatro alterações, cada uma com a lista do que substitui nas anteriores. Os FR-002 a FR-010, o FR-012, o FR-016 e o FR-025 não valem mais e continuam escritos, e saber a regra de hoje pede cruzar as quatro listas. As outras specs do front seguem o mesmo modelo, em escala menor; as do back são editadas no lugar.
- Sugestão: reescrever a 006 com o que vale hoje, mantendo os números dos requisitos, e pôr a regra "a spec é editada no lugar, e o histórico fica no git" no `AGENTS.md`, junto com o R14.

**R39. Código repetido e sem uso na importação** (proposto; baixa)
- `PreviewEntry` (`types/preview.ts`) e `ImportPreviewEntry` (`import-preview.ts`) são a mesma interface.
- `COLUMN_OF` e `MAX_COLUMNS` estão em `reading-draft.ts` e em `reading-form.ts`.
- `decodeFile` só é usado pelos testes; a tela usa o `decodeText`. Os testes dele passariam a chamar o `decodeText`, com as mesmas verificações.

### Harness

**R14. Rever as skills e o harness em geral** (decidido)
Rever os `AGENTS.md`, as skills da raiz e de cada projeto, os agentes e os templates: o que ainda é útil, o que está desatualizado e o que se repete.
- As skills do back ensinam padrões que esta revisão muda, e seguir uma delas recriaria o problema. Cada uma muda junto com o item, sem esperar a revisão geral.
- A skill `scaffold-entity` manda aplicar a migration no banco local logo depois de criá-la (linhas 93 a 101). Com dados reais nesse banco, uma migration ainda em revisão pode mudá-los sem volta. Sugestão: testar em banco descartável e só aplicar na entrega, depois de uma cópia de segurança.

## Para decidir ao longo da revisão

- **Paginação e ordenação no `Domain`:** `Page`, `PagedResult` e os campos de ordenação das telas ficam no `Domain` por enquanto; avaliar depois se pertencem ao `Application`, para onde já foram as consultas dos relatórios (`IReportQueries`).
- **Enums repetidos no `Domain` e no `Application`:** os quatro da importação e os de ordenação têm os mesmos membros nos dois, com a conversão à mão (cerca de metade das 99 linhas do `ImportReadingMapper`). A repetição protege os nomes do JSON quando o `Domain` muda. Avaliar junto com o item acima.
- **Transferências e estornos:** hoje contam como receita ou despesa nos relatórios. Se importar, pedem um conceito próprio no domínio.
- **Autenticação:** a aplicação supõe um único usuário e não tem login. Tratar antes de uma demo pública.

## Avaliado, com recomendação de manter

- **Limite de 2.000 itens nos lotes, inclusive na exclusão:** mantido por enquanto, por decisão de 2026-12-25. Na exclusão ele poderia sair (100.000 em 173 ms, e o corpo de 4 MB já limita o pedido a cerca de 107 mil ids); no registro, o custo cresce com cada item (10.000 em 0,76 s; 100.000 em 9 s). Revisto na parte 4 (2026-12-26), com a mesma recomendação para as 2.000 linhas de um arquivo: com 100.000 transações no banco, ler 2.000 linhas leva 27 ms, e registrá-las, 0,34 s.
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
