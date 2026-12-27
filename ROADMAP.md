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
| 5. Contrato | `api.md`, erros e DTOs, inclusive `createdAt` e `updatedAt`, que na resposta da criação têm até 7 casas de segundo e na lista, 6; a chave `input` nos erros de um corpo inválido e os textos em inglês dos erros da consulta; o OpenAPI, que mostra como opcionais campos que os lotes exigem, e o contrato dos layouts, que não diz o 400 de um id malformado; e o 500 de quem registra, troca ou exclui uma transação, ou salva um layout, no instante em que a conta ou a categoria dela é excluída (nada é gravado, e repetir o pedido dá a resposta certa) |
| 6. Front | Serviços, estado e regras; inclusive os tipos `Account` e `Category` do `post` e do `put`, que declaram saldos, contagem e `canDelete`, e a resposta não os traz mais; a paleta de cores, que pode virar uma constante no código, sem pedido e sem falha (muda a 001 FR-009 e a SC-009); dois rótulos cortados: "Nome", nos diálogos de conta, de categoria e de layout, e "Saldo no fim do mês", nos filtros de contas; a rolagem lateral das transações numa janela de 1024 px, com o filtro "Mês" cortado; "Conta" repetido no resumo da Conferência ("Conta Conta corrente") e no título ao excluir ("Excluir a conta Conta corrente?"); um nome de 100 letras sem espaços, que alarga as tabelas e tira as ações da vista; o botão das ações sem volta ("Excluir tudo"), que tem a mesma cor dos outros; o nome só com espaços, que os diálogos de conta, de categoria e de layout enviam à API, com a recusa numa mensagem no rodapé e nada no campo (a descrição da transação já é conferida na tela); os saldos de Contas e a lista de Transações, que não se atualizam sozinhos quando termina uma importação de quem saiu para lá durante o envio (só com "Recarregar"); o "Voltar" do navegador, que pula uma página depois de a pessoa recusar a saída da importação (o `canceledNavigationResolution` do Angular, hoje no padrão, tem a opção `computed`); o círculo do botão "Importar N transações", que durante o envio fica acima do texto e o empurra para baixo; a caixa do cabeçalho da prévia da importação, que marca e desmarca também as linhas que o filtro esconde (006 FR-014); a conta ou a categoria escolhida à mão, que continua ao trocar de layout sem um texto que diga isso; um campo inválido da definição de leitura, que não se vê com a definição fechada (a tela só diz "Corrija a definição de leitura para continuar."); o layout que se perde quando o "Desfazer" da exclusão falha, por exemplo porque a conta padrão dele foi excluída noutra aba; na definição de leitura, a coluna que fica vazia quando outro campo a toma, com "Informe a coluna da descrição." e sem dizer o motivo; "Inverter o sinal dos valores", cujo efeito só se vê na Conferência; os botões "Salvar alterações" e "Descartar alterações", e o aviso de que mudar a definição descarta os ajustes da Conferência, que com a definição aberta ficam abaixo dela, fora da vista numa janela de 768 px de altura (no teste de uso, a marcação de uma linha se perdeu sem a pessoa notar); o texto do arquivo na Leitura, que não mostra quais linhas são ignoradas; a tabela da Conferência, que com uma possível duplicada rola para o lado e quebra a "Situação" em cinco linhas; e o `expenses-by-category-chart.spec.ts`, fora do formato do Prettier |
| 7. Harness | Primeira leitura feita em 2026-12-27, com os achados do R40 ao R47. Falta a leitura do usuário |

As partes 1 (domínio do back) e 2 (transação de ponta a ponta) já foram revisadas.

## Ordem proposta

| Etapa | Itens | Fluxo |
| --- | --- | --- |
| K. Tirar os dados reais do caminho dos testes | R40 | Trivial; muda regra, que pede aprovação do texto |
| L. Pôr as skills do front em dia | R41 | Trivial; a linha do `front/AGENTS.md` pede aprovação do texto |
| M. Escrever nas regras o fluxo que funcionou | R42, R43 e R44 | Trivial; muda regra, que pede aprovação do texto |
| N. Enxugar o harness | R45, R46 e R47 | Trivial; o R45 e o R46 mudam regra |

## Itens

### Harness

**R40. Testar num banco descartável, e não no local** (proposto, importância alta)
O banco local tem transações reais, e o harness ainda manda usá-lo para testar.
- A skill `scaffold-entity` aplica e reverte a migration nele (linhas 93 a 102), e o `back/AGENTS.md:72` pede o mesmo. As skills `feature` e `bug` sobem o ambiente completo para o `end-user`, que cria dados nele.
- O `docker compose up` aplica sozinho as migrations pendentes (serviço `migrate`). Subir o app numa branch com uma migration em revisão já muda os dados reais.
- Nesta revisão, todo teste de uso rodou num banco descartável, com um script que não está no repositório.
- Sugestão: um `compose.uso.yaml` na raiz, que troca o banco por um em memória, sem volume; as skills e o `end-user` passam a usá-lo. O `docker compose config` confirma que o `back/.data` sai; falta subir o ambiente assim. O `Up` e o `Down` são verificados por teste no `Infrastructure.Tests`, como já fazem quatro migrations. O banco local só recebe a migration na entrega, com cópia de segurança e o ok do usuário.

**R41. Pôr em dia as skills e as regras do front** (proposto, importância média)
As skills do back mudaram junto com cada item desta revisão; as do front, não. Seguir a `scaffold-feature` hoje recria o que foi trocado:
- a linha 25 manda ler o contrato em `Denarius.Application/IO/`, que não existe mais;
- as linhas 34 e 144 bloqueiam "Excluir" pelo `canDelete`; hoje a exclusão passa pelo `rowDeletion`, que a skill não cita;
- a linha 138 mostra a data com `'UTC'`, e hoje o dia vem de `slice(0, 10)`;
- a `write-front-tests` (linha 72) ainda fala em datas UTC e em campo vazio virando `null`; a receita da página usa um 409, que a API não responde;
- o `front/AGENTS.md:10` diz que as páginas guardam o estado em `httpResource`; as listas usam o `infiniteList`.

**R42. Refatoração e portão único no fluxo** (proposto, importância média)
A tabela de tamanhos do `AGENTS.md` não descreve o que funcionou nesta revisão.
- **Refatoração sem mudança de comportamento:** a tabela só a prevê como feature grande, com spec e plan. Treze dos 14 commits de refatoração foram feitos sem eles, com os testes atuais como prova. Sugestão: uma linha própria, com a proposta aprovada antes quando a mudança é ampla, os testes sem alteração de expectativa e a revisão final.
- **Portão único numa feature grande:** o R15, o R29, o R32 e o R33 mudaram contrato ou spec com um portão só, com o ok do usuário. Sugestão: permitir spec e plan juntos quando a mudança só remove ou corrige algo que já existe, sem migration.

**R43. Regras que só existem na memória do agente** (proposto, importância média)
Quem abre o repositório sem essa memória não as conhece:
- os documentos do back não citam o front nem um consumidor concreto;
- a suíte completa do front roda sozinha e com `VITEST_MAX_WORKERS=3`, porque com o padrão a memória do Docker acaba;
- a entrega tira o item daqui e o põe no `CHANGELOG.md`. Está no topo dos dois arquivos, mas nenhuma skill manda fazer.

**R44. Hash do commit no changelog** (proposto, importância média)
Um commit não contém o próprio hash, então cada entrega pede um segundo commit só para anotá-lo: foram 31 dos 73 desde 2026-12-25. Sugestão: pôr o número do item (`R40`) na mensagem do commit, que o `git log --grep` encontra, e deixar de anotar o hash no changelog e no relatório do bug. As entradas atuais ficam como estão.

**R45. Regras vencidas ou que ninguém segue** (proposto, importância baixa)
- **Specs em inglês** (seção "Idioma" do `AGENTS.md`): não existe mais nenhuma.
- **F3, "Sem banco de dados"** (`front/AGENTS.md`): pede que o front funcione com o schema de antes e de depois do rollback. Os plans da 004 e da 006 dizem que ele não funciona, e foram aprovados. O resto da regra repete o princípio IV.
- **Constituições antigas** (fim da "Governança"): um parágrafo de história, lido em toda sessão, que só serve a quem abre um relatório antigo. Sugestão: levá-lo a uma nota em `docs/bugs/` de cada projeto.
- **Detalhe das listas de transações e de categorias** (`back/AGENTS.md`, "Performance"): repete o que é do `docs/api.md` e das specs.
- **Portões e revisão:** as mesmas regras estão no `AGENTS.md` e nas skills `feature` e `bug`. Sugestão: o `AGENTS.md` diz quando e quem; as skills, como.

**R46. Tarefas entregues nos plans** (proposto, importância baixa)
Os 12 plans somam 376 tarefas, todas concluídas, e o da importação no front tem 656 linhas. Quem planeja ou revisa a próxima mudança lê tudo. Sugestão: a mesma regra da spec. Ao abrir uma mudança, as tarefas já entregues saem do plan e ficam no git; o motivo e as decisões continuam.

**R47. Skills maiores do que o seu uso** (proposto, importância baixa)
- **`angular-developer`** (4.600 linhas, instalada de `angular/skills`): nenhum documento a cita, e nenhuma sessão gravada a chamou. O tamanho pesa pouco, porque os arquivos de referência só são lidos quando abertos; o problema é contradizer o projeto: manda rodar `ng build` fora do container e preferir signal forms, quando os diálogos usam Reactive Forms. Sugestão: remover, e reinstalar se o novo visual pedir (`signal-forms.md` e `angular-aria.md` serviriam a ele).
- **Skills do projeto:** ficam as decisões e as armadilhas, que não se veem no código, e saem o que ele já mostra: os esqueletos do `recipes.md` (471 linhas, tirados dos próprios testes), as tabelas de checklist que repetem o texto e a "Project Setup" da `write-tests`, porque os quatro projetos de teste já existem.

## Para decidir ao longo da revisão

- **Paginação e ordenação no `Domain`:** `Page`, `PagedResult` e os campos de ordenação das telas ficam no `Domain` por enquanto; avaliar depois se pertencem ao `Application`, para onde já foram as consultas dos relatórios (`IReportQueries`).
- **Enums repetidos no `Domain` e no `Application`:** os quatro da importação e os de ordenação têm os mesmos membros nos dois, com a conversão à mão (cerca de metade das 99 linhas do `ImportReadingMapper`). A repetição protege os nomes do JSON quando o `Domain` muda. Avaliar junto com o item acima.
- **Specs com seções de alteração:** as 001 a 005 do front e as 002 e 006 do back ainda têm seções de alteração ou itens "Retirado". Pela regra do `AGENTS.md` ("A spec diz o que vale hoje"), cada uma é reescrita na próxima mudança dela.
- **F4, "Angular Material primeiro":** contradiz a base escolhida para o novo visual (CDK e componentes próprios). Rever quando ele começar.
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
