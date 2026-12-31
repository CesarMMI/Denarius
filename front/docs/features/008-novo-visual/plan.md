# Plano: Novo visual

**Spec**: [spec.md](./spec.md). O novo visual entra em três partes: cores e fontes, componentes próprios e telas. Este plano cobre a primeira e, da segunda, os botões (última seção, com as tarefas em aberto).

**Primeira parte, cores e fontes**, entregue em 2026-12-31. Levou "Fontes" e "Gráfico "Despesas acumuladas"" (as cores) de "Para o novo visual", no `ROADMAP.md`.

**Por que uma feature nova:** nenhuma cobria a aparência do app inteiro. Aprovada pelo usuário em 2026-12-30.

**Spec aprovada pelo usuário em 2026-12-30**, com cinco decisões: vermelho para saldo negativo, e não para gasto; links sublinhados na cor do texto; foco do teclado em azul; símbolo na cor da tinta, com contorno claro na aba; e o valor do card que diminui até caber.

**Plan aprovado pelo usuário em 2026-12-30**, com cinco decisões: os cinco arquivos de fonte copiados para o repositório; os ícones desenhados por CSS; os 10 testes de hoje que mudam de expectativa; a remoção de `denarius-icon.png` e `favicon.ico`; e a conferência com o Penpot antes da entrega, e não antes do código.

## Conferência com as regras

- Organização (F1): os estilos globais em `src/`, `core/` (menu, configuração do Material e erro de abertura) e os templates das features.
- Contrato (F2 e IV): nenhum endpoint muda.
- Rotas (F2) e Banco (F3): nada.
- Material (F4): continua a base. O tema recebe as cores do desenho pelos papéis `--mat-sys-*`, o foco vem de `strong-focus-indicators`, e os ícones continuam em `mat-icon`. Código próprio: os tokens, as formas dos 14 ícones e o destaque de foco dos quatro controles que o Material não cobre.
- Segurança (II): nenhum `innerHTML` nem `bypassSecurityTrust*`. O app deixa de carregar estilos e fontes de terceiros.
- Performance (III): SC-003. O pacote inicial vai de 666,46 kB para 675,49 kB, com aviso em 700 kB. As fontes somam 76 kB, no lugar dos cerca de 194 kB que vêm do Google hoje.
- Dependência nova: nenhuma. Entram cinco arquivos de fonte, com as licenças (ver Decisões).

## Mudanças

- **`src/_tokens.scss`** (novo): as cores (`--color-<papel>`, com `light-dark()`) e as três famílias (`--font-serif`, `--font-sans`, `--font-mono`). É o único lugar com valores.
- **`src/_fonts.scss` e `src/fonts/`** (novos): Source Serif 4 (600), Source Sans 3 (400 e 600) e Source Code Pro (400 e 600), em `woff2`, com `font-display: swap` e as licenças.
- **`src/_icons.scss`** (novo): os 14 ícones em uso, desenhados por `mask` na cor do texto. `MAT_ICON_DEFAULT_OPTIONS`, em `material.providers.ts`, aponta para eles, e os templates passam de `<mat-icon>add</mat-icon>` a `<mat-icon fontIcon="add" />`.
- **`src/material.scss`**: os papéis do Material apontam para os tokens; seleção em tinta nas alternâncias e no menu; contorno e foco dos campos; links; foco. `material-theme.scss`, a paleta âmbar, sai.
- **`src/styles.scss`**: `.figure` (largura fixa), `.positive` (verde e negrito) e `.negative` (vermelho).
- **`src/index.html`**: sem o Google Fonts, com `color-scheme` numa `meta`, para o fundo nascer no tema.
- **Tabelas, campos e "Início do arquivo"**: `.figure` nos valores, quantidades e datas; `.positive` nos movimentos e `.negative` só nos saldos.
- **Relatórios**: `ChartThemeService` lê os tokens e diz as fontes; os três gráficos e os cards o seguem.
- **Importação**: os passos usam `matStepperIcon`, porque o Material escreve ali o nome do ícone.
- **Símbolo**: `public/icon/denarius-icon.svg`, com a tinta de cada tema; os PNG da aba e dos atalhos, gerados do mesmo desenho com um conversor avulso; e as cores do `site.webmanifest`. `denarius-icon.png` e `favicon.ico`, que nada cita, saem.
- **`docs/design.md`**: "Cor" reescrita, com os papéis (os valores ficam só em `_tokens.scss`), e uma seção de fontes e ícones.

## Decisões

- **Tokens próprios, com o Material apontando para eles**, e não os valores direto no tema. A próxima parte troca os componentes do Material por próprios, e os tokens ficam. Os templates e os gráficos usam os nossos nomes.
- **Fontes copiadas para o repositório, sem pacote.** São cinco arquivos do `@fontsource` 5.3.2 (licença OFL 1.1, sem alteração nas fontes; a primeira linha de cada licença, que o pacote troca por "Google Inc.", volta a ser o aviso de direitos da Adobe que está dentro da fonte), 76 kB no total: `source-serif-4` 600 (21,5 kB), `source-sans-3` 400 e 600 (15,7 kB cada) e `source-code-pro` 400 e 600 (11,7 e 11,6 kB). Um pacote traria centenas de arquivos e uma dependência a manter para cinco que não mudam. A versão 6.0 saiu há cinco dias e já teve três correções.
- **Ícones por `mask`, e não por fonte nem por `svgIcon`.** Uma fonte de ícones mostra o nome do ícone quando falha (FR-012). O `svgIcon` pede `bypassSecurityTrust*`, que a regra de segurança proíbe. As formas são as de hoje (Material Icons, Apache 2.0): os ícones novos são de outra parte.
- **Ícones, menu e campos seguem a tabela do FR-001, e não o padrão do Material**: ícones em tinta, menu no tom da página e campos um tom acima dela (achado da revisão).
- **O contorno do foco precisa de 4 px** (2 de traço e 2 de distância) dentro de um bloco que rola. Três blocos ganharam esse espaço: "Nova transação", o diálogo de nome e cor e o conteúdo dos passos da importação.
- **Os passos que faltam ficam claros, e o nome do aberto, em negrito.** O Material pinta o aberto com a cor principal e os outros com a do texto secundário. Com a tinta no lugar do âmbar, os dois ficavam quase iguais (achado do teste de uso).
- **O foco usa o recurso do Material**, que já trata cada componente. Ele não serve em quatro casos: a alternância, o item marcado do menu e o botão das mensagens, com fundo de tinta, onde o azul some, e as bolinhas de cor do diálogo, que não são do Material. Neles, um `outline` por fora. O das mensagens fica em volta da mensagem inteira, que só tem um botão.
- **O valor do card diminui por conta em CSS**: na letra de largura fixa, cada caractere mede 0,6 do tamanho dela, então basta o número de caracteres. Medir o texto pelo código pediria um observador de tamanho.
- **Os gráficos só citam as fontes do app depois que elas chegam.** O Chart.js mede cada texto uma vez por nome de fonte. Medido na cópia: redesenhar com o mesmo nome guardava as medidas da fonte do sistema e cortava os valores do eixo.
- **A fonte vai em cada parte do gráfico.** Uma `font` na raiz das opções não chega aos eixos, à legenda nem ao tooltip (conferido no Chart.js 4.5.1). O `ChartThemeService` diz as cores, as fontes e o estilo do tooltip, e os três gráficos os usam.
- **A letra de um campo passa pelo Material.** Ele define a fonte do `input` por cima da nossa classe, e o teste da classe passava com a letra errada na tela. O `:has(.figure)` em `material.scss` usa a variável própria do campo, e não um seletor mais forte.
- **Os seletores da Leitura ficam na fonte sem serifa**, também "Formato do valor" (`1.234,56`) e os números das colunas: são escolhas de configuração. A largura fixa vai nos campos em que se digita.
- **Duas tintas dentro do arquivo do símbolo**: uma imagem não enxerga as variáveis da página. O teste do tema confere que elas são as dos tokens.
- **O que está em CSS também tem teste** (`src/theme.spec.ts`), que lê os arquivos de estilo com `vi.importActual('node:fs')`, sem dependência nova. Ele confere o contraste de cada par de cores, os ícones citados e o que o `index.html` pede.

## Testes previstos

Provados numa cópia do front. Com as cores, as fontes e os ícones novos, 10 dos 2.047 testes de hoje falham, todos por fixarem o que muda:

| Teste de hoje | Passa a exigir |
| --- | --- |
| `accounts-table`, "the negative ones in red" | vermelho nos dois saldos, e não no "Movimento do mês" |
| `categories-table`, "with their counts and balances"; `transactions-table`, "should mark the negative values"; `transactions-list`, "mark the expenses in red"; `import-preview-table`, "should mark only the negative values" | verde na entrada, e nenhuma marca na saída |
| `sidenav` (2) e `transactions-page`, "should offer "Importar"" | o ícone pelo `fontIcon`, e não pelo texto |
| `cumulative-comparison-chart`, "the month in the primary color" | vermelho e mais grosso no mês, cinza e fino no anterior |
| `chart-theme.service`, "from its Material system token" | os tokens do desenho |

Os quatro specs que montam `ChartColors` à mão mudam só nesse objeto.

| Arquivo | Testes novos |
| --- | --- |
| `src/theme.spec.ts` (novo) | contraste por par e por tema (SC-001); todo ícone citado existe (FR-012); `index.html` sem outro endereço (FR-011, SC-002); fontes de até 150 kB, com o ícone (SC-003); tintas do símbolo iguais às dos tokens (FR-002) |
| `accounts-table`, `categories-table`, `transactions-table`, `transactions-list`, `import-preview-table` | positivo, negativo e zero (FR-006, FR-007); largura fixa em valor, quantidade e data (FR-010) |
| `summary-cards` | saldo, projetado e taxa negativos em vermelho, receitas e despesas sem cor (FR-007); o tamanho pelo número de caracteres (FR-014) |
| `transaction-form`, `month-field`, `reading-form` | largura fixa nos campos de valor, data e número (FR-010) |
| `chart-theme.service` e os três gráficos | fontes do sistema até as do app chegarem, e se não chegarem (FR-012); tooltip em papel sobre tinta (FR-001); espessuras (SC-005) |
| `import-page` | o nome acessível do passo concluído e do editável, sem o nome do ícone (FR-012) |
| `startup-error` | a mensagem sem fonte própria, para seguir a do app (FR-013) |

**Conferido no navegador** em 2026-12-30, na versão de produção, com um banco em memória e valores de até R$ 999.999,99: 23 estados, entre páginas, diálogos, calendário, seleção e os três passos da importação, nos dois temas, a 1366 × 768 e a 1440 × 900.

- **SC-001**: o menor contraste de texto é de 4,9:1 no claro (o verde na linha sob o cursor) e de 5,5:1 no escuro (o número de um passo que falta, na importação). Os pares de bordas, foco e gráficos ficam acima de 3:1 (`src/theme.spec.ts`).
- **SC-002**: só o app e a API.
- **SC-003**: 76 kB de fontes; os ícones vão no CSS, com o pacote inicial em 675,49 kB (aviso em 700 kB).
- **SC-004**: nenhuma rolagem lateral nem texto cortado. Transações mostra as mesmas 12 e 15 linhas de 44 px de antes. O valor de -R$ 1.033.043,99 cabe no card, com a letra em 17,7 px e 18,9 px no lugar de 21 px.
- **FR-008**: todo tipo de controle das páginas, dos diálogos, das mensagens e dos três passos da importação mostra o foco em azul, inteiro. Em três lugares um bloco que rola cortava o contorno, e eles ganharam espaço (ver Decisões).

## Riscos

- **Os valores das cores vêm do registro da sessão do Penpot de 2026-12-25.** Se o desenho mudou depois, a diferença é uma linha em `_tokens.scss`, e o teste de contraste a confere. A conferência com o Penpot aberto (T013) seria antes da entrega; em 2026-12-31, com o Penpot fora do ar, o usuário decidiu fazer o commit sem ela e deixá-la para depois.
- **Um papel novo do Material numa atualização** apareceria no azul da paleta de base. O teste de uso e a F4 da próxima parte tratam disso.
- **Um ícone fora do `_icons.scss`** apareceria como um quadrado cheio. O teste do tema falha antes.

**Limites aceitos com a spec:** cores claras de categoria no gráfico, a cor dos botões que excluem, o alto contraste do sistema e a impressão.

## Alteração de 2026-12-31: os botões

Primeiro componente próprio da segunda parte. Muda na [spec](./spec.md): os cenários 10 a 14, os casos-limite dos botões, o FR-001, o FR-003, o FR-005 e o FR-010, os novos FR-015 a FR-022, o SC-001, o SC-006 e o SC-007. Na [006](../006-importacao-de-transacoes/spec.md), o FR-023 e o FR-068. Feature grande, só no front.

**Motivo**: sem o âmbar, os 18 botões só de texto passaram a parecer rótulos, "Excluir tudo" tem a cor de "Salvar", e o indicador de "Importar N transações" empurra o texto (teste de uso da primeira parte, no `ROADMAP.md`).

**Spec aprovada pelo usuário em 2026-12-31**, com cinco decisões: os botões só de texto viram secundários, e "Ver todas", um link; vermelho só para o que apaga sem volta; nas perguntas antes de sair, o principal é a resposta que fica, à direita e com o foco, e "Cancelar" vira "Continuar importando"; todo desabilitado continua ao alcance do Tab; e o indicador vem antes do texto, que não sai do lugar.

**Plan aprovado pelo usuário em 2026-12-31**, com quatro decisões: os testes de hoje que mudam (ver "Testes previstos"); as setas de mês em traço, exceção aos ícones novos fora do escopo; o clique de um botão desabilitado barrado pelo componente; e a regra do lint que aceita um componente como atributo.

### Conferência com as regras

- Organização (F1): o botão em `shared/button/`, sem conhecer nenhuma feature; nas features, só os templates e os `imports`.
- Contrato e rotas (F2), banco (F3): nada muda.
- Componentes (F4): o botão próprio, sobre o `<button>` e o `<a>` nativos. O Angular Aria e o CDK não têm botão. Comportamento próprio, um só: desabilitar por `aria-disabled` e parar o clique (ver Decisões). O `MatButton` e o `MatIconButton` saem do código do app inteiro. O ícone, o indicador, a dica e o diálogo continuam no Material.
- Segurança (II) e dependências: nada muda.
- Performance (III): o pacote inicial vai de 636,62 kB para 636,51 kB (aviso em 700 kB). SC-004, medido abaixo.

### Mudanças

- **`shared/button/button.ts`** (novo): componente em `button[appButton], a[appButton]`. `appButton` diz o tipo (`primary`, `secondary`, `danger` ou `icon`), e os outros inputs são `icon`, `compact` (28 px), `disabled` e `busy`, que troca o ícone pelo indicador.
- **`shared/button/testing/is-disabled.ts`** (novo): `isDisabled(botão)` para os testes, no lugar das três cópias de `accounts-page`, `categories-page` e `transactions-page`.
- **`src/_tokens.scss`**: `action-hover` (a tinta mais suave do principal sob o ponteiro) e `text-disabled`.
- **`src/material.scss`**: 8 px entre as ações de um diálogo, que o Material só dá aos botões dele, e a saída das formas dos botões que ninguém mais usa.
- **`confirm-dialog`**: `stayLabel` no lugar de `cancelLabel`. Com ele, o diálogo é uma pergunta antes de sair, com a resposta que fica como principal, à direita e com o foco. Sem ele, é uma confirmação, com "Cancelar" primeiro, como hoje.
- **Os 60 botões**, em 24 templates: 59 com `appButton` e "Ver todas" como link comum. As guardas `!beingDeleted && …` das quatro tabelas saem, porque o botão já para o clique.
- **`eslint.config.js`**: `component-selector` aceita também um atributo com o prefixo `app`.
- **`src/_icons.scss`**: `chevron_left` e `chevron_right` no lugar de `arrow_left` e `arrow_right`, nas setas de mês de Relatórios (ver Decisões).

### Decisões

- **Um componente com seletor de atributo**, e não uma diretiva nem um `<app-button>`. O elemento continua a ser o `<button>` ou o `<a>` da página, com o teclado, o `type`, o `form` e o Ctrl e clique do navegador, e `mat-dialog-close`, `matStepperNext` e `matTooltip` seguem funcionando nele. Uma diretiva não desenha o ícone nem o indicador, que se repetiriam em 60 lugares.
- **`aria-disabled`, e nunca o `disabled` nativo**, que tira o botão do Tab e o foco de quem está nele (FR-020). Era o que o `disabledInteractive` do Material fazia, só onde alguém o pedia.
- **O clique de um desabilitado para na fase de captura**, com `preventDefault` e `stopImmediatePropagation`. O `matStepperNext` avança a cada clique, sem olhar o `aria-disabled`, e um `type="submit"` envia o formulário. Um listener comum do componente não serve: o Angular chama juntos todos os do mesmo elemento (provado na cópia: com ele, o clique, o envio e o passo aconteceram). Vale para o ponteiro, Enter e Espaço, que o navegador transforma em clique.
- **`busy` separado de `disabled`**: o indicador aparece só onde o FR-021 pede, e os que só esperam os dados da página usam `disabled`.
- **`stayLabel` diz o tipo da pergunta**, e não um segundo campo. A ordem, a cor e o foco andam juntos (FR-019), e as três perguntas de saída são as únicas em que a resposta que fica tem um nome próprio.
- **As setas de mês mudam de forma**, embora os ícones novos estejam fora do escopo: no tamanho do desenho (18 px), o triângulo cheio de hoje fica com cerca de 5 px e quase some. O traço é o que o paginador já usa, da mesma família (Material Icons, Apache 2.0).
- **As medidas ficam em `button.scss`**, e não em tokens. O raio de 3 px e a altura de 36 px viram tokens quando um segundo componente precisar deles.
- **Um teste lê os templates** e exige um tipo em cada botão. Um `appButton` sem o import do componente não dá erro no build: o botão só fica sem estilo.

### Testes previstos

Provado numa cópia do front, com os 60 botões trocados: os 2.118 testes de hoje passam depois dos ajustes abaixo, com mais 5 novos, e o lint e o build passam.

**Testes de hoje que mudam**, a aprovar com o plano:

| Teste de hoje | Passa a exigir | Por quê |
| --- | --- | --- |
| 59 verificações do `disabled` de um botão, em 7 specs (43 em `import-page`, 6 em `transactions-page` e 2 em cada um dos cinco diálogos) | o mesmo estado, no `aria-disabled` | FR-020 |
| `unsaved-changes`, "should ask before discarding what was typed" | "Descartar" e depois "Continuar editando" | FR-019 |
| `leave-import.guard`, "should ask to discard the import…", "should say that leaving does not cancel…" e "should stay on the import…" | "Continuar importando", e "Sair" antes de "Ficar" | FR-019 |
| `confirm-dialog`, "should name the action that gives up as asked" | `stayLabel` | o nome do campo |
| `accounts-filters`, `categories-filters` e `transactions-filters` | nada: "Limpar" é achado pelo nome, e não pelo `MatButtonHarness` | não é mais do Material |
| `delete-selected-button` e `transactions-page`, o texto "Excluir N" | nada: é lido do botão, e não do `.label` | a marca sai |
| `theme.spec`, "should draw exactly the icons the app names" | nada: aceita também `icon="…"` | o ícone passa ao botão |

| Arquivo | Testes novos |
| --- | --- |
| `button.spec.ts` | o tipo e o tamanho na classe; o ícone antes do texto, e o indicador no lugar dele (FR-017, FR-021); desabilitado ou em espera: o foco fica, `aria-disabled`, nenhum clique, nenhum envio do formulário, `matStepperNext` parado e o diálogo aberto (FR-020, FR-022) |
| `confirm-dialog.spec.ts` | a ordem, o tipo e o foco inicial, na pergunta de saída e na confirmação (FR-016, FR-019) |
| `theme.spec.ts` | todo `<button>` com um tipo, exceto as bolinhas de cor, com o componente importado, e nenhum import de `@angular/material/button` (FR-015, SC-006); os pares de cores dos botões, também sob o ponteiro (SC-001) |
| `delete-with-transactions-dialog`, `delete-selected-dialog` e `delete-selected-button` | o tipo de perigo (FR-018) |
| `import-page.spec.ts` | "Importar N transações" mantém o foco na espera (FR-020) |

**Medido na cópia**, na versão de produção, com o banco em memória e valores de até R$ 999.999,99, a 1440 × 900 e a 1366 × 768, nas seis páginas:

- **SC-004**: o cabeçalho continua com 70 px e as linhas com 44 px. Transações mostra as mesmas 13 e 10 linhas inteiras, e o bloco de Relatórios, as mesmas 4 e 2. Nenhuma rolagem lateral nem botão cortado. Os diálogos ficam cerca de 5 px mais altos.
- **SC-007**: nenhum botão com menos de 28 × 28 px.
- **FR-020 e FR-021**: em "Importar 12 transações", confirmada, o foco ficou no botão, que cresceu 26 px para a esquerda, com o texto no mesmo lugar.
- **SC-001**, no claro e no escuro: texto do principal sob o ponteiro, 9,5:1 e 11,3:1; de perigo sob o ponteiro, 5,3:1 e 6,0:1; o contorno cinza sob o ponteiro, 3,3:1 nos dois.

**Execução** (2026-12-31): os testes novos falharam antes do código, em cada lote. A suíte tem 2.158 testes (eram 2.118), e o lint, o build (inicial 636,51 kB) e o Prettier passam sem aviso.

**Repetido na versão final** (2026-12-31): as mesmas medidas nas seis páginas e nas duas janelas. Ao esperar, "Salvar" e "Excluir" crescem 26 px para a esquerda e a lixeira de uma linha não muda de tamanho, com o texto e o foco no mesmo lugar. Os templates têm 61 `appButton`, e não 59, porque o `confirm-dialog` escreve a mesma linha de ações duas vezes, uma para cada tipo de pergunta.

**Teste de uso** (2026-12-31, no banco em memória): o `end-user` usou os botões de todas as páginas, com o mouse e o teclado, e não achou nenhum cortado, sem resposta ou que agisse duas vezes. Uma observação era defeito desta mudança: "Ver todas" herdava a tinta fraca do card, e o FR-003 pede a cor do texto. Corrigido, com um teste em `theme.spec.ts` que falhou antes. As de aparência que ainda não estavam no `ROADMAP.md` foram para lá. Ele estranhou que "Cancelar" feche sem perguntar, quando Esc pergunta: é a regra decidida em 2026-12-29 ([plan da 001](../001-categorias/plan.md)).

**Revisão final**: aprovada, com dois achados, corrigidos sem uma nova rodada: a verificação dos templates não reconhecia `matButton` num link (provada depois com um posto de propósito), e o `design.md` não dizia que a confirmação que apaga usa o botão de perigo.

### Riscos

- **As medidas e as duas cores novas vêm das anotações da sessão do Penpot de 2026-12-25.** A conferência com o arquivo aberto (T013) passa a incluir os botões. Uma diferença se corrige em `button.scss` ou em `_tokens.scss`.
- **Um botão desabilitado ainda recebe o clique do navegador.** Se o componente faltar, ele age. O teste dos templates cobre isso.
- **O botão que abre o calendário continua do Material**, com 32 px, ao lado dos de 36 px em Relatórios. Ele muda com o calendário.
- **Se for preciso desfazer**, basta reverter o commit: nada fora do front muda.

### Tarefas

#### Lote 1: o botão

- [X] T016 Teste: `button.spec.ts` e, em `theme.spec.ts`, os pares de cores novos (FR-015, FR-017, FR-020 a FR-022, SC-001)
- [X] T017 Implementar: `shared/button/`, com `testing/is-disabled.ts`, os dois tokens e a regra do lint
- [X] T018 Suíte, lint e build verdes

#### Lote 2: os diálogos e as perguntas

- [X] T019 Teste: `confirm-dialog`, `unsaved-changes`, `leave-import.guard` e os cinco diálogos: `name-color-form`, `transaction-form`, `layout-dialog`, `delete-with-transactions-dialog` e `delete-selected-dialog` (FR-016, FR-018 a FR-021; 006: FR-023, FR-068)
- [X] T020 Implementar: os botões deles, o `stayLabel` e o espaço entre as ações em `material.scss`
- [X] T021 Suíte, lint e build verdes

#### Lote 3: as páginas, os filtros e as tabelas

- [X] T022 Teste: `import-page`, `transactions-page`, `accounts-page`, `categories-page`, os três filtros, `delete-selected-button` e, em `theme.spec.ts`, o tipo de cada botão e os ícones (FR-003, FR-015, FR-016, FR-018, FR-020, FR-021, SC-006)
- [X] T023 Implementar: os outros templates, "Ver todas" como link, as setas de mês e a limpeza do `material.scss`
- [X] T024 Suíte, lint e build verdes, com o pacote inicial abaixo de 700 kB

#### Depois dos lotes (agente principal)

- [ ] T013 Conferir com o Penpot aberto os valores de `_tokens.scss` e, agora, as medidas dos botões
- [X] T025 Repetir na versão final as medições de SC-001, SC-004, SC-006 e SC-007, em todas as páginas e diálogos, nos dois temas
- [X] T026 Atualizar `docs/design.md` (os quatro tipos, os estados, a ordem nas perguntas de saída e a ação sobre a seleção), as skills `scaffold-feature` e `write-front-tests` (`busy` no lugar do `disabledInteractive`, `isDisabled`), o `ROADMAP.md` e o `CHANGELOG.md`
