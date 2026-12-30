# Plano: Novo visual

**Spec**: [spec.md](./spec.md). Primeira de três partes: cores e fontes, componentes próprios e telas. Este plano cobre só a primeira. Entrega "Fontes" e "Gráfico "Despesas acumuladas"" (as cores) de "Para o novo visual", no `ROADMAP.md`.

**Por que uma feature nova:** nenhuma cobria a aparência do app inteiro. Aprovada pelo usuário em 2026-12-30.

**Spec aprovada pelo usuário em 2026-12-30**, com cinco decisões: vermelho para saldo negativo, e não para gasto; links sublinhados na cor do texto; foco do teclado em azul; símbolo na cor da tinta, com contorno claro na aba; e o valor do card que diminui até caber.

**Plan aprovado pelo usuário em 2026-12-30**, com cinco decisões: os cinco arquivos de fonte copiados para o repositório; os ícones desenhados por CSS; os 10 testes de hoje que mudam de expectativa; a remoção de `denarius-icon.png` e `favicon.ico`; e a conferência com o Penpot antes da entrega, e não antes do código.

## Conferência com as regras

- Organização (F1): os estilos globais em `src/`, `core/` (menu, configuração do Material e erro de abertura) e os templates das features.
- Contrato (F2 e IV): nenhum endpoint muda.
- Rotas (F2) e Banco (F3): nada.
- Material (F4): continua a base. O tema recebe as cores do desenho pelos papéis `--mat-sys-*`, o foco vem de `strong-focus-indicators`, e os ícones continuam em `mat-icon`. Código próprio: os tokens, as formas dos 14 ícones e o destaque de foco dos três controles que o Material não cobre.
- Segurança (II): nenhum `innerHTML` nem `bypassSecurityTrust*`. O app deixa de carregar estilos e fontes de terceiros.
- Performance (III): SC-003. O pacote inicial vai de 666,46 kB para 674,14 kB, com aviso em 700 kB. As fontes somam 76 kB, no lugar dos cerca de 194 kB que vêm do Google hoje.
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
- **`docs/design.md`**: "Cor" reescrita, com os papéis e os valores, e uma seção de fontes e ícones.

## Decisões

- **Tokens próprios, com o Material apontando para eles**, e não os valores direto no tema. A próxima parte troca os componentes do Material por próprios, e os tokens ficam. Os templates e os gráficos usam os nossos nomes.
- **Fontes copiadas para o repositório, sem pacote.** São cinco arquivos do `@fontsource` 5.3.2 (licença OFL 1.1, sem alteração), 76 kB no total: `source-serif-4` 600 (21,5 kB), `source-sans-3` 400 e 600 (15,7 kB cada) e `source-code-pro` 400 e 600 (11,7 e 11,6 kB). Um pacote traria centenas de arquivos e uma dependência a manter para cinco que não mudam. A versão 6.0 saiu há cinco dias e já teve três correções.
- **Ícones por `mask`, e não por fonte nem por `svgIcon`.** Uma fonte de ícones mostra o nome do ícone quando falha (FR-012). O `svgIcon` pede `bypassSecurityTrust*`, que a regra de segurança proíbe. As formas são as de hoje (Material Icons, Apache 2.0): os ícones novos são de outra parte.
- **O foco usa o recurso do Material**, que já trata cada componente. Ele não serve em três casos: a alternância e o item marcado do menu, com fundo de tinta, onde o azul some, e as bolinhas de cor do diálogo, que não são do Material. Neles, um `outline` por fora.
- **O valor do card diminui por conta em CSS**: na letra de largura fixa, cada caractere mede 0,6 do tamanho dela, então basta o número de caracteres. Medir o texto pelo código pediria um observador de tamanho.
- **Os gráficos só citam as fontes do app depois que elas chegam.** O Chart.js mede cada texto uma vez por nome de fonte. Medido na cópia: redesenhar com o mesmo nome guardava as medidas da fonte do sistema e cortava os valores do eixo.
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

**Conferido no navegador**, na cópia, com um banco em memória e valores de até R$ 999.999,99. Nos dois temas: Relatórios, Transações e Contas. Só no claro: Categorias, a Importação até a Leitura e os diálogos de transação e de categoria. Só no escuro: o calendário e a mensagem no rodapé. O que falta fica na T014.

- **SC-001**: menor contraste de texto de 6,6:1 em Categorias, no claro, e de 6,2:1 em Transações, no escuro. Os pares de bordas, foco e gráficos, calculados pelos valores, ficam todos acima de 3:1.
- **SC-002**: só o app e a API.
- **SC-004**, a 1366 × 768: nenhuma rolagem lateral nem texto cortado, e as mesmas 11 linhas de 44 px em Transações. O valor de -R$ 1.033.043,99 cabe no card, com a letra em 17,7 px no lugar de 21 px.
- **FR-008**: 33 paradas de Tab em Transações e "Nova transação", todas com destaque.
- **FR-013**: a versão de produção traz a cor de fundo dos dois temas no próprio HTML.

## Riscos

- **Os valores das cores vêm do registro da sessão do Penpot de 2026-12-25.** Se o desenho mudou depois, a diferença é uma linha em `_tokens.scss`, e o teste de contraste a confere. Por isso, a conferência com o Penpot aberto pode vir em qualquer momento antes da entrega.
- **Um papel novo do Material numa atualização** apareceria no azul da paleta de base. O teste de uso e a F4 da próxima parte tratam disso.
- **Um ícone fora do `_icons.scss`** apareceria como um quadrado cheio. O teste do tema falha antes.

**Limites aceitos com a spec:** cores claras de categoria no gráfico, a cor dos botões que excluem, o alto contraste do sistema e a impressão.

## Tarefas

### Lote 1: tokens, fontes e tema

- [ ] T001 Teste: contraste dos pares nos dois temas e `index.html` sem o Roboto, em `src/theme.spec.ts`; `startup-error` sem fonte própria (FR-001, FR-011, FR-013, SC-001, SC-003)
- [ ] T002 Implementar: `_tokens.scss`, `_fonts.scss` com os arquivos e as licenças, `material.scss`, `styles.scss`, `index.html`, `startup-error.ts` e o item marcado do menu (FR-001, FR-003, FR-008, FR-009, FR-012); remover `material-theme.scss`
- [ ] T003 Suíte, lint e build verdes, com o pacote inicial abaixo de 700 kB

### Lote 2: ícones e símbolo

- [ ] T004 Teste: todo ícone citado existe, `index.html` sem outro endereço e as tintas do símbolo; `sidenav`, `transactions-page` e os passos em `import-page` (FR-002, FR-011, FR-012, SC-002)
- [ ] T005 Implementar: `_icons.scss`, `material.providers.ts`, os templates, os passos da importação, o símbolo, os PNG e o `site.webmanifest`; remover `denarius-icon.png` e `favicon.ico`
- [ ] T006 Suíte, lint e build verdes

### Lote 3: valores e datas

- [ ] T007 Teste: as tabelas e os campos de "Testes previstos" (FR-004 a FR-007, FR-010)
- [ ] T008 Implementar: `.figure`, `.positive` e `.negative` nos templates, e o "Início do arquivo"
- [ ] T009 Suíte, lint e build verdes

### Lote 4: Relatórios

- [ ] T010 Teste: `chart-theme.service`, os três gráficos e `summary-cards` (FR-001, FR-004 a FR-007, FR-010, FR-012, FR-014, SC-005)
- [ ] T011 Implementar: `ChartThemeService`, os gráficos, `reports.routes.ts` e os cards
- [ ] T012 Suíte, lint e build verdes

### Depois dos lotes (agente principal)

- [ ] T013 Conferir os valores de `_tokens.scss` com o Penpot aberto
- [ ] T014 Repetir na versão final as medições de SC-001 a SC-004, em todas as páginas e diálogos, nos dois temas, também a 1440 × 900
- [ ] T015 Atualizar `docs/design.md`, as skills do front (`scaffold-feature` e `write-front-tests`: ícone pelo `fontIcon`, `.figure`, `.positive` e `.negative`), o `ROADMAP.md` e o `CHANGELOG.md`
