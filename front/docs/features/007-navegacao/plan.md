# Plano: Navegação

**Spec**: [spec.md](./spec.md). Entrega o R62 e o R63 do `ROADMAP.md`. O R63 muda a [006](../006-importacao-de-transacoes/spec.md) (cenário 12, casos-limite de "Saída", FR-023, FR-072 e SC-018), e o plano dele fica aqui, porque as duas mudanças passam pela mesma configuração do Router.

**Por que uma feature nova:** nenhuma cobria o que vale para todas as páginas, e a regra ficaria perdida na spec de Transações. Aprovada pelo usuário em 2026-12-28.

**Spec e plan aprovados pelo usuário em 2026-12-28**, num portão só, com duas decisões: o título usa o nome do cabeçalho, e não o do menu; e o endereço errado abre Transações sem mensagem.

## Conferência com as regras

- Organização (F1): `core/`, que já guarda a configuração do app, e as rotas de cada feature. Só em `transaction-import/` muda um comportamento da feature.
- Contrato (F2 e IV): nenhum endpoint.
- Rotas (F2): nenhuma renomeada; `/transactions/import` continua redirecionando para `/import`. Entra a rota final `**`.
- Banco (F3): nada.
- Material (F4): `MatDialog`, já usado, com a opção `closeOnNavigation`.
- Segurança (II): o título vem de textos fixos do código, e nada do endereço vai para ele.
- Performance (III): nenhuma requisição a mais. Bundle inicial de 663,93 kB para 664,50 kB, com aviso em 700 kB.
- Dependência nova: nenhuma.

## Mudanças

- **`core/providers/navigation.providers.ts`** (novo): `provideNavigation(routes)`, ao lado de `provideLocale` e `provideMaterial`. Reúne o `provideRouter`, a opção `canceledNavigationResolution: 'computed'` (FR-072) e o título (FR-001). O `app.config.ts` passa a usá-lo.
- **`core/injectables/page-title.ts`** (novo): uma `TitleStrategy` que junta o `title` da rota e "Denarius".
- **Rotas**: `title` em cada página, e `**` no fim de `app.routes.ts`, que redireciona para `transactions` (FR-002).
- **`transaction-import/leave-import.guard.ts`**: a pergunta não fecha mais por uma mudança de endereço, e sim quando a navegação que a abriu é cancelada por outra (FR-072).
- **`docs/design.md`**: o título da aba, em "Layout".
- **Skills do front**: o `title` da rota e a posição da rota final (`scaffold-feature`), e `provideNavigation` nos testes com as rotas reais (`write-front-tests`).

## Decisões

- **O histórico volta à posição da página, em vez de ser reescrito.** No padrão do Angular (`replace`), recusar o "Voltar" grava `/import` por cima da entrada a que o navegador chegou: medido no app, com Relatórios, Transações, Contas e Importação no histórico, o segundo "Voltar" vai a Transações e pula Contas. Com `computed`, o Router volta as posições que o navegador andou. Vale para o app inteiro, mas só a importação tem um guard de saída.
- **O guard muda junto, porque a opção sozinha criaria outro defeito.** O `MatDialog` fecha com a mudança de endereço, e o guard lê isso como recusa. Medido na cópia: com dois "Voltar" seguidos, a opção desfazia a volta, e "Descartar" deixava a pessoa na importação. Hoje esse caso funciona.
- **Escutar o `NavigationCancel`, e não o `NavigationStart`:** "Avançar" de volta à importação é uma navegação que o Router ignora, sem início. A pergunta ficava aberta, sem efeito.
- **Título pelo `title` da rota**, o recurso do próprio Angular, e não por cada página: a rota já é o lugar do nome, e uma página nova sem ele mostra "Denarius".
- **O nome no título é o do cabeçalho**, e não o do menu ("Importar transações", e não "Importação"): é o que a pessoa lê na página.
- **Descartado, uma página de "não encontrado":** decisão do usuário em 2026-12-28.

## Testes previstos

Provados numa cópia do front: dos 23 testes novos, 17 falham no código de hoje, e os outros 6 protegem o que já funciona. Dois desses 6 falham com a opção do Router e o guard de hoje. Nenhum teste atual muda de expectativa; os de `app.routes.spec.ts` passam a usar `provideNavigation`. A suíte completa da cópia passa, com 1.869 testes, lint, build e Prettier limpos.

| Arquivo | Cobre |
| --- | --- |
| `core/providers/navigation.providers.spec.ts` (5) | o "Voltar" recusado uma e várias vezes, o "Avançar" depois dele, o título com e sem o nome da página (FR-072, SC-018, FR-001) |
| `app.routes.spec.ts` (13) | o título das seis páginas, cinco endereços que não existem, o que vem depois de `?` e o "Voltar" depois de um deles (FR-001, FR-002, SC-001) |
| `transaction-import/leave-import.guard.spec.ts` (8) | a pergunta também no "Avançar" (FR-023); "Voltar" e "Avançar" com a pergunta aberta, vinda do "Voltar" ou do menu; a visita anterior à importação; e a recusa da API (FR-072) |

**Conferido no navegador**, na cópia, com um banco em memória: os casos acima, `history.go(-2)` (segurar o "Voltar"), depois de recarregar a página, com um filtro no endereço errado, e o envio com a API pausada, até a resposta chegar com a pergunta aberta. Também que voltar a uma importação registrada ou descartada abre uma vazia. O aviso do navegador ao sair do app é o de fechar a aba, já coberto em `import-page.spec.ts` (`beforeunload`), e não foi refeito com o "Voltar".

**Execução**: os 17 testes previstos falharam antes do código. Suíte com 81 arquivos e 1.872 testes, com os três que a revisão pediu, lint, build (inicial 664,50 kB) e Prettier limpos.

**Teste de uso** (`end-user`, 2026-12-28, no banco em memória, já removido): os dez passos funcionaram, com "Voltar" recusado três vezes, dois "Voltar" seguidos, "Avançar" com a pergunta aberta, os seis títulos e quatro endereços errados. O que ele estranhou:

- **A aba e o endereço mudam antes da resposta à pergunta.** É do navegador: o título do documento continua o da importação, e a aba mostra o nome guardado na entrada do histórico. O texto das specs dizia o contrário e foi corrigido.
- **O endereço errado sem aviso e o nome do menu diferente do título** são as duas decisões da aprovação.
- **O "Voltar" com "Nova transação" aberta perde o que foi digitado.** Já era assim, e a [001](../001-categorias/spec.md) o aceita ("Casos-limite"). Foi para o `ROADMAP.md`, com os filtros que não voltam.

**Revisão final** (`reviewer`, 2026-12-28): aprovada, com dois achados médios e um baixo, corrigidos depois sem uma nova rodada: três testes que faltavam (o que vem depois de `?`, o "Voltar" depois de um endereço errado e a pergunta no "Avançar") e a frase da spec sobre o título entre duas páginas, que contradizia a 006.

## Riscos

- **Um redirecionamento esquecido fica escondido.** Se uma rota for renomeada sem o redirecionamento que a F2 exige, o endereço antigo passa a abrir Transações em vez de uma tela vazia. A F2 continua valendo, e o redirecionamento da importação tem teste.
- **O foco se perde** quando a pessoa usa "Voltar" duas vezes sem responder e depois fica na importação: a segunda pergunta não tem mais para onde devolvê-lo. É raro e só afeta quem usa o teclado.
- **Outro diálogo aberto** na importação ("Novo layout", a confirmação) fecha com o "Voltar", como hoje, e recusar a saída não o reabre. A confirmação fechada assim não envia nada.
- **Aba aberta antes da atualização:** as entradas antigas do histórico não têm a posição, e nelas recusar o "Voltar" pode deixar o endereço errado na barra até a próxima navegação. Ainda não há versão publicada.
- **Hospedagem:** quem publicar o app precisa entregar o `index.html` em qualquer endereço, ou a rota final nem é alcançada. É assunto da feature das imagens de produção.

## Alteração de 2026-12-29: o mês e os filtros no endereço

**Motivo**: só Transações lia o endereço, e só ao abrir. Quem escolhia um mês em Categorias ou em Relatórios, seguia um link e voltava encontrava a página no padrão, e recarregar perdia os filtros nas quatro páginas. Era a decisão 4 de "Para decidir", no `ROADMAP.md`. Entram os cenários 5 a 10, o FR-003 a FR-007, o SC-004 e o SC-005 da [spec](./spec.md). Mudam frases da [001](../001-categorias/spec.md) (casos-limite, FR-010 e FR-043), da [002](../002-transacoes/spec.md) (cenário 23, casos-limite, FR-016, FR-028 e FR-029), da [003](../003-relatorios/spec.md) (cenários 1 e 2, FR-002), da [004](../004-contas/spec.md) (cenário 2, casos-limite e FR-003) e da [005](../005-paginacao/spec.md) (casos-limite, FR-020 e "Fora de escopo"). O plano fica todo aqui.

### Conferência com as regras

- F1: a regra é de quatro features, então fica em `shared/`. F2: nenhuma rota muda de endereço, e os parâmetros que os links já usam (`categoryId`, `accountId`, `month`) mantêm o nome e o formato. F4: nenhum componente novo.
- Contrato (IV): nada muda na API nem nos pedidos a ela.
- Segurança (II): o que vem do endereço só vira filtro depois de conferido contra as opções da página; `categoryId` e `accountId` vão à API como hoje, que os valida. O texto da busca não vai para o endereço (FR-007).
- Performance (III): nenhuma consulta a mais, ao abrir nem ao filtrar (SC-005). O pacote inicial fica igual (666,46 kB; eram 666,44).
- Dependência nova: nenhuma.

### Mudança

- **`shared/address/keep-in-address.ts`** (novo): `keepInAddress({ read, write })`, que cada página chama ao ser criada. `read` leva o endereço aos filtros, e `write` diz o que o endereço deve ter. Junto ficam as funções que leem e escrevem a ordenação, uma opção, um "sim ou não" e o mês.
- **As páginas de Transações, Contas, Categorias e Relatórios**: cada uma declara o que guarda. Em Transações, sai a leitura do endereço que só valia ao abrir.
- **`docs/design.md`**: o item "Endereço", em "Listas com rolagem infinita", que hoje diz que nada da lista vai para ele.
- **Skills do front**: `keepInAddress` numa lista nova (`scaffold-feature`) e o teste do endereço (`write-front-tests`).

### Decisões

- **O texto da busca fica fora.** O motivo é o histórico do navegador, que guarda cada endereço e pode ser sincronizado entre aparelhos. Os logs, que eu tinha citado na proposta, pesam menos: a busca já vai à API no endereço do pedido.
- **Os nomes e os valores são os que a API já usa** (`withTransaction`, `balanceSign`, `orderBy`, `asc`), menos o mês, que mantém o `month=YYYY-MM` dos links de hoje. Assim, não há um segundo vocabulário para manter.
- **O endereço é substituído, e não empilhado.** Com uma entrada por filtro, sair da página pediria um "Voltar" para cada escolha. É o que a lista paginada já faz ([005](../005-paginacao/spec.md), FR-003). O clique no menu é a exceção, porque é uma navegação da pessoa, e por isso o "Voltar" devolve os filtros.
- **A página não relê o que ela mesma escreveu.** Reler esvaziaria o texto da busca a cada filtro escolhido. A navegação que só grava o endereço leva uma marca (`info`, do Router).
- **Com outra página abrindo, a gravação espera.** Gravar na hora cancelaria a ida para ela. Se a pessoa acaba ficando, o endereço é gravado quando a outra navegação termina.
- **O risco da exclusão em preparo não se confirmou.** As listas cancelam a preparação a cada navegação, e mudar um filtro passou a ser uma. Só que a mudança de filtro já a cancelava, e a navegação começa junto com ela. "Excluir" clicado logo depois abre o diálogo normalmente (conferido no navegador e em teste).
- **O mês atual não aparece no endereço** de Contas e de Relatórios. Com ele escrito, um favorito salvo em dezembro abriria em dezembro para sempre.
- **Descartado, guardar os filtros no `localStorage` ou num service:** traria a página filtrada também pelo menu, sem que nada na tela diga por quê, e não serviria a um favorito.

### Testes previstos

| Arquivo | Cobre |
| --- | --- |
| `shared/address/keep-in-address.spec.ts` (novo, 23) | com o Router e o histórico reais: abrir, corrigir, gravar sem entrada nova, "Voltar" e "Avançar", o menu com o mesmo endereço e com outro, a recusa da saída, a ida para outra página em andamento, duas mudanças seguidas e uma desfeita; e a leitura e a escrita de cada tipo de valor (FR-003 a FR-006) |
| `transactions-page.spec.ts` (+12) | abrir com os filtros numa consulta só, corrigir, gravar sem a descrição e perder os filtros e a seleção quando o endereço os perde (FR-003 a FR-005, FR-007, SC-005) |
| `accounts-page.spec.ts` (+14) e `categories-page.spec.ts` (+9) | abrir numa consulta só, corrigir e gravar sem o nome; em Contas, também o padrão escrito por extenso e `asc` sozinho |
| `reports-page.spec.ts` (+5) | abrir no mês com uma consulta por bloco, corrigir, gravar menos o mês atual, e voltar a ele pelo menu, também depois da virada do mês |

Nas três listas, também cada coluna e opção da tabela do FR-003 e o texto da busca que se esvazia quando o endereço muda (FR-005).

Nenhum teste de hoje muda de expectativa.

**Prova numa cópia do front**: a suíte completa passa com 2.015 testes (hoje são 1.976), com lint, build e Prettier limpos. Dos 39 testes novos, os 16 das páginas falham no código de hoje, e os outros 23 são da peça nova, que hoje não existe.

**Conferido no navegador**, na cópia, com um banco em memória: ida e volta entre as quatro páginas; o menu com filtros, só com o texto da busca e sem nada; os endereços inválidos e o de uma página que não existe com filtros; recusar a saída com um diálogo aberto; "Excluir" logo depois de ordenar; "Voltar" na mesma página com o diálogo de excluir e com o de criar abertos; e o filtro por uma conta excluída depois.

**Execução**: 32 dos 39 testes novos falharam antes do código: os 16 das páginas e 16 da peça nova, que existia só com os nomes e os tipos. Os outros 7 protegem o que já funciona. Suíte com 86 arquivos e 2.015 testes, lint, build (inicial 666,46 kB) e Prettier limpos.

**Teste de uso** (`end-user`, 2026-12-30, no banco em memória, já removido): os dez passos funcionaram, com ida e volta entre as quatro páginas, a aba nova, o menu, a busca, o diálogo com "Voltar" e os endereços errados. O que mais o incomodou:

- **O "Voltar" que só troca os filtros por trás de "Nova transação" aberta**, sem perguntar. Nada do que ele digitou se perdeu, e é o que a [001](../001-categorias/spec.md) diz ("Casos-limite"), mas ficou mais comum com o menu, que cria um passo na mesma página. Foi para o `ROADMAP.md`.
- **A busca que some ao recarregar**: é a decisão da aprovação (FR-007).
- **Um `categoryId` malformado mostra o erro da lista**, e não a lista sem o filtro: já era assim, e é a exceção do FR-004.

**Revisão final** (`reviewer`, 2026-12-30): aprovado, com três achados médios e um baixo, todos resolvidos sem uma nova rodada:

- o FR-020 da 005 podia ser lido como se mandasse tirar do endereço também os filtros e a ordenação, e o cenário 10 da 002 ainda dizia que todo "Voltar" pergunta. Os dois textos foram corrigidos;
- faltava testar, nas páginas de verdade, o texto da busca que se esvazia (FR-005) e cada coluna e opção da tabela do FR-003. Entraram 24 testes; numa cópia com essas regras quebradas em oito pontos, os oito correspondentes falham. A suíte passa a ter 2.039.

### Riscos

- **Uma lista nova sem o `keepInAddress`** volta a perder os filtros, sem que nenhum teste acuse. A skill `scaffold-feature` passa a pedi-lo.
- **Renomear uma coluna ou uma opção na API** faz os favoritos com o nome antigo abrirem no padrão, em silêncio. É o que o FR-004 pede.
- **Limites aceitos**, apontados pelo `scenario-finder`:
  - o filtro por uma conta ou categoria excluída depois traz a lista vazia, com o campo em branco. Já acontecia com os links, e agora também com um filtro escolhido na página e o "Voltar";
  - uma escolha feita enquanto outra página abre não volta. A abertura leva milissegundos;
  - limpar pelo menu e escolher de novo o mesmo filtro deixa dois passos iguais no histórico, e o primeiro "Voltar" não muda nada na tela;
  - um ano de `0000` a `0099` no endereço vale como 19xx, e o endereço é corrigido para ele. Só acontece digitando à mão.
- **Medido e deixado como está:** com o texto ainda em digitação, um clique no menu sem nenhum intervalo entre apertar e soltar limpa o filtro, mas deixa o texto no campo. A partir de 1 ms, os dois concordam. Só um clique automatizado cai nisso, e o do `end-user` é um deles.

**Aprovação**: spec e plan aprovados pelo usuário em 2026-12-30, com quatro decisões: o texto da busca fora do endereço, a ordenação nele, o menu que abre a página sem filtros e o mês atual, que não aparece.

### Tarefas

- [X] T009 Testes que falham: `keep-in-address.spec.ts` e o endereço das quatro páginas (FR-003 a FR-007, SC-004, SC-005)
- [X] T010 `shared/address/keep-in-address.ts` e as quatro páginas
- [X] T011 Suíte, lint, build e Prettier
- [X] T012 Teste de uso com o `end-user`, no banco em memória
- [X] T013 `docs/design.md`, as skills `scaffold-feature` e `write-front-tests`, `ROADMAP.md` e `CHANGELOG.md`
- [X] T014 Revisão final do `reviewer`
