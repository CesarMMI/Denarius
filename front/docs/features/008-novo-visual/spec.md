# Novo visual

## Objetivo

Dar ao app o visual desenhado para ele, a direção "Livro-razão": fundo de papel, tinta escura, títulos com serifa e valores em letra de largura fixa, que alinha os dígitos. A cor passa a dizer algo: verde é dinheiro que entra, e vermelho pede atenção.

O desenho entra por partes, cada uma entregue sozinha, e esta spec diz o que já vale: **as cores, as fontes e os botões**. Os outros componentes, as medidas deles, os textos e a disposição das telas continuam os de antes. O que cada tela mostra, e o que cada botão faz, fica na spec dela.

## Cenários

1. **Tema claro**: com o sistema no claro, o app abre com fundo de papel e texto quase preto. O botão principal de cada página é escuro, com o texto claro, e nada mais é âmbar, nem o símbolo no menu e na aba do navegador.
2. **Tema escuro**: com o sistema no escuro, o fundo é quase preto, o texto é claro, e o botão principal, claro com o texto escuro. Trocar o tema do sistema com o app aberto muda tudo na hora, também os gráficos e um diálogo aberto, sem recarregar.
3. **Valores alinhados**: na lista de transações, as vírgulas e os dígitos dos valores ficam uns sob os outros, e as datas também.
4. **Entrada e saída**: uma entrada de R$ 8.600,00 aparece em verde e negrito. Uma saída aparece na cor do texto, com o sinal de menos.
5. **Saldo negativo**: uma conta com "Saldo atual" de -R$ 120,00 o mostra em vermelho. Uma categoria só de gastos, com saldo de -R$ 1.842,55, o mostra na cor do texto.
6. **Despesas acumuladas**: a linha do mês escolhido é vermelha e mais grossa, e a do mês anterior, cinza e fina.
7. **Sem internet**: com o app e a API ao alcance, mas sem internet, os textos aparecem nas fontes certas, e os ícones, como desenhos.
8. **Primeira abertura numa conexão lenta**: a janela já nasce na cor do papel do tema. Os textos aparecem logo, numa fonte do sistema, e trocam quando a do app chega, também nos gráficos.
9. **Teclado**: ao andar com Tab, um destaque azul mostra onde está o foco, também num botão principal, nos dois temas.
10. **Um botão principal por vez**: em Transações, "Nova transação" é o único botão com fundo de tinta, e "Importar" tem só o contorno. Ao abrir "Nova transação", "Salvar" é o principal do diálogo, e "Cancelar" tem só o contorno.
11. **Apagar sem volta**: com 3 transações selecionadas, "Excluir 3" aparece com o contorno e o texto em vermelho. No diálogo que ele abre, "Excluir" também, e o foco começa em "Cancelar".
12. **Desistir do que se fez**: com um nome digitado em "Nova conta", Esc pergunta "Fechar sem salvar?". "Continuar editando" é o botão principal, à direita, e já tem o foco; "Descartar", à esquerda dele, tem só o contorno.
13. **Esperar a resposta**: ao clicar em "Salvar", um indicador aparece antes da palavra, na mesma linha, e o botão fica esmaecido. A palavra não se mexe: o botão cresce para a esquerda. Em "Excluir 3", o indicador toma o lugar da lixeira.
14. **Botão que parece botão**: "Layouts", na Importação, e "Tentar de novo", ao lado de um erro, têm contorno, e ninguém os confunde com um rótulo. "Ver todas", em Relatórios, é um link sublinhado, como os outros links do app.

### Casos-limite

- **"Movimento do mês" de uma conta** é um movimento e um link: tem as cores do FR-006 e o sublinhado do FR-003.
- **Zero** não é entrada nem saldo negativo: aparece na cor do texto.
- **Campo com erro e com o foco**: continua vermelho, porque o erro importa mais. Sem erro, um campo de texto fica azul também quando a pessoa clica nele, já que a digitação vai para lá. O foco que o app move sozinho depois de um clique não mostra o destaque.
- **Cores da pessoa**: as escolhidas para as categorias e as contas não mudam, nem a paleta do diálogo. As etiquetas seguem a mesma regra de tons, e as fatias do gráfico, a cor da categoria, mesmo quando ela é clara demais para o fundo.
- **Botão desabilitado**: fica esmaecido, e passar o ponteiro não muda nada. Um principal desabilitado perde o fundo de tinta, para não parecer o próximo passo, e um de perigo perde o vermelho. O Tab ainda para nele, e quem confirma a importação pelo teclado não perde o foco quando "Importar N transações" se desabilita.
- **Botão apertado**: fica como sob o ponteiro, sem a onda que hoje se espalha a partir do clique.
- **Mais de um principal à vista**: só um por camada. Com "Fechar sem salvar?" sobre "Nova conta", há o da página, o do diálogo e o da pergunta.
- **Botão de ícone sob o ponteiro**: ganha um fundo do tamanho da área de clique, o que mostra qual deles o clique alcança. A linha da tabela não muda sob o ponteiro, como hoje.
- **Quantidade longa**, como "Importar 2.000 transações" ou "Excluir 2.000": o botão cresce, e o texto não quebra em duas linhas.
- **Fora das fontes**: um caractere que elas não têm, como um emoji numa descrição, aparece na do sistema.
- **O maior valor aceito** alarga mais a tabela do que antes, porque a letra de largura fixa é mais larga. O ajuste das larguras fica para a parte das telas.

## Requisitos

### Cores

- **FR-001**: O app DEVE usar as cores do desenho, um conjunto para o tema claro e outro para o escuro, e seguir o tema do sistema, também quando ele muda com o app aberto. Cada cor tem um papel, e nenhuma tela usa outra, exceto as das categorias e das contas. Os valores ficam em [`design.md`](../../design.md):

| Papel | Onde |
| --- | --- |
| Papel | O fundo das páginas e do menu e, um tom acima, o dos cards, dos campos e dos diálogos |
| Tinta | O texto principal (e, um tom mais suave, o fundo do botão principal sob o ponteiro), os títulos e os ícones; o fundo do botão principal; e o que está marcado, escolhido ou em andamento: caixas de seleção, alternâncias, o item do menu, o passo atual, o dia escolhido no calendário, a coluna ordenada e os indicadores de carregamento |
| Tinta fraca | O texto secundário, os rótulos, os contadores e a linha do mês anterior em "Despesas acumuladas" |
| Traço | As bordas dos campos e dos botões secundários, o contorno do dia de hoje e, mais claro, as linhas entre as linhas das tabelas |
| Papel sobre tinta | O texto do botão principal, das mensagens no rodapé (também o da ação, como "Desfazer"), das dicas e dos tooltips dos gráficos, que têm a tinta como fundo |
| Faixa | O que está sob o ponteiro (um tom mais forte num botão de ícone), a opção em uso numa lista de opções e o fundo de um botão principal desabilitado |
| Verde, vermelho e azul | Só o que o FR-004, o FR-005, o FR-008 e o FR-018 dizem |

- **FR-002**: O âmbar NÃO DEVE aparecer em lugar nenhum. O símbolo do menu usa a tinta do tema. O da aba, o dos atalhos e o do app instalado, que não acompanham o tema, DEVEM ter um contorno claro, para aparecer em fundo claro e escuro.
- **FR-003**: Os links no meio de um texto ou numa tabela DEVEM ser sublinhados, na cor do texto. "Ver todas", em Relatórios, é um link. Os itens do menu e os botões que levam a outra página ("Layouts" e "Importar") não são links para esta regra.
- **FR-004**: O verde DEVE dizer só que o dinheiro entra ou que algo melhorou: movimento positivo, receitas nas barras de Relatórios e variação "boa".
- **FR-005**: O vermelho DEVE dizer só que algo pede atenção ou que é despesa num gráfico: erro, saldo negativo, variação "ruim", ação que apaga sem volta (FR-018) e despesas nos gráficos. Uma saída numa lista NÃO DEVE ser vermelha.
- **FR-006**: Um **movimento** é o que passou por uma parte do dinheiro: o valor de uma transação, o "Saldo" de uma categoria e o "Movimento do mês" de uma conta. DEVE aparecer em verde e negrito quando positivo, e na cor do texto quando negativo.
- **FR-007**: Um **saldo** é o que sobrou ou faltou no total: o "Saldo atual" e o "Saldo no fim do mês" de uma conta e, em Relatórios, o saldo, o saldo projetado e a taxa de poupança do mês inteiro. DEVE aparecer em vermelho quando negativo, e na cor do texto quando positivo. Os cards de receitas e de despesas, que o título já explica, ficam na cor do texto.
- **FR-008**: O item com o foco do teclado DEVE ter um destaque azul, igual em todo o app. Num fundo de tinta, o destaque fica por fora, separado do item.

### Fontes

- **FR-009**: O nome do app e os títulos das páginas, dos blocos e dos diálogos DEVEM usar a fonte com serifa. Os demais textos usam a sem serifa, exceto os do FR-010.
- **FR-010**: DEVE usar a fonte de largura fixa o texto que é inteiro um valor, um percentual, uma quantidade ou uma data, numa coluna, num campo, num card ou no eixo de um gráfico, e o "Início do arquivo" da importação. Um número com palavras em volta segue a fonte da frase, como nos contadores, na legenda e no tooltip dos gráficos e na variação dos cards. Uma opção de configuração, como as de "Formato do valor" e os números das colunas, na importação, segue a sem serifa.
- **FR-011**: As fontes e os ícones DEVEM vir do próprio app. Usar o app NÃO DEVE fazer nenhum pedido a outro serviço além da API.
- **FR-012**: Enquanto uma fonte não chega, ou se não chegar, o texto DEVE aparecer numa do sistema, do mesmo tipo. O nome de um ícone NUNCA DEVE aparecer no lugar dele.
- **FR-013**: O fundo DEVE ser o do tema desde o primeiro instante, sem clarão, e a mensagem de que o app não pôde iniciar DEVE usar as cores e a fonte novas.
- **FR-014**: Um valor num card de Relatórios NÃO DEVE ser cortado nem passar da borda: a letra dele diminui até caber.

### Botões

- **FR-015**: Todo botão de ação das páginas, dos filtros, das tabelas e dos diálogos DEVE ser de um destes quatro tipos, com a mesma aparência em todo o app. Os que fazem parte de outro componente ficam de fora (ver "Fora de escopo").

| Tipo | Aparência | Onde |
| --- | --- | --- |
| Principal | Fundo de tinta, texto de papel | A ação que conclui ou leva adiante: "Nova transação", "Nova conta", "Nova categoria", "Salvar", "Avançar", "Importar N transações" e a confirmação dela, e "Importar", na página dos layouts. Numa pergunta antes de sair, a resposta que fica (FR-019) |
| De perigo | Contorno e texto vermelhos, sem fundo | A ação que apaga sem volta (FR-018) |
| Secundário | Contorno cinza, texto de tinta, sem fundo | Todas as outras com texto: "Cancelar", "Voltar", "Tentar de novo", "Tentar novamente" nos blocos de Relatórios, "Layouts", "Importar" em Transações, "Escolher arquivo", "Salvar como layout", "Salvar alterações", "Descartar alterações" |
| De ícone | Só o ícone, sem contorno | "Recarregar", "Mês anterior" e "Próximo mês"; "Editar" e "Excluir" de uma linha; e "Limpar", dentro de um campo |

- **FR-016**: Uma página ou um diálogo NÃO DEVE ter mais de um botão principal à vista. O principal DEVE ser o último da linha de ações, à direita. Um botão do FR-015 com texto NÃO DEVE aparecer sem fundo e sem contorno.
- **FR-017**: Os botões com texto DEVEM ter a mesma altura, 36 px, com o texto em negrito e o ícone, se houver, antes dele. Os de ícone DEVEM ter 36 × 36 px no alto das páginas e 28 × 28 px numa linha de tabela e dentro de um campo. O texto de um botão NÃO DEVE quebrar de linha nem ser cortado.
- **FR-018**: DEVE ser de perigo o botão que apaga dados salvos sem oferecer "Desfazer", e o que abre a confirmação disso: "Excluir N" e "Excluir", das transações selecionadas, e "Excluir tudo" e "Mover e excluir", de uma conta ou categoria com transações. A lixeira de uma linha, que oferece "Desfazer" ou abre uma pergunta, continua em tinta.
- **FR-019**: Numa pergunta antes de sair ou de fechar ("Fechar sem salvar?", "Descartar a importação?" e "Sair da importação?"), a resposta que mantém a pessoa onde está DEVE ser a principal, à direita, e ter o foco ao abrir; a que sai ou descarta DEVE ser secundária. Cada uma diz o que faz: a da importação passa de "Cancelar" a "Continuar importando". Na confirmação de uma importação, que não se desfaz, a principal é "Importar", e o foco continua em "Cancelar".
- **FR-020**: Sob o ponteiro e apertado, um botão DEVE mudar de tom na hora, sem animação que atrase o clique. Desabilitado, DEVE ficar esmaecido, em cinza qualquer que seja o tipo, não mudar sob o ponteiro, ignorar o clique e o teclado, continuar ao alcance do Tab, sem perder o foco nem a dica que tinha, e ser anunciado como indisponível.
- **FR-021**: Os botões que hoje mostram um indicador enquanto esperam ("Salvar", "Excluir", "Excluir tudo", "Mover e excluir", "Excluir N", "Importar N transações" e a lixeira de uma linha) DEVEM mostrá-lo no lugar do ícone ou, sem ícone, antes do texto, com a aparência de desabilitado. O texto NÃO DEVE mudar, trocar de linha nem sair do lugar; um botão ao lado pode ser empurrado. "Recarregar" e os que só esperam os dados da página continuam sem indicador.
- **FR-022**: A troca da aparência NÃO DEVE mudar o que um botão faz: a ação, o nome lido pelos leitores de tela, a dica, a ordem no Tab, o funcionamento com Enter e Espaço, e o que um botão em espera ignora. O que leva a outra página continua a abrir numa aba nova com Ctrl e clique. As exceções são o nome e a ordem das respostas (FR-019) e o alcance dos desabilitados (FR-020).

## Critérios de sucesso

- **SC-001**: Nos dois temas, todo texto tem contraste de pelo menos 4,5:1 com o fundo em que está, também sob o ponteiro, e as bordas dos campos e dos botões, os ícones de ação, o destaque do foco, as barras e as linhas dos gráficos, de pelo menos 3:1. Ficam de fora o que está desabilitado, um bloco esmaecido enquanto recarrega e as cores das categorias e das contas.
- **SC-002**: Abrir e usar todas as páginas e os diálogos faz zero pedidos a outros endereços que não o do app e o da API.
- **SC-003**: Na versão de produção, as fontes e os ícones somam no máximo 150 kB na primeira abertura, e zero nas seguintes, enquanto estiverem guardados no navegador.
- **SC-004**: Em janelas de 1440 × 900 e de 1366 × 768, com valores de até R$ 999.999,99, nenhuma página ganha rolagem lateral nem texto cortado que não tinha, e as listas mostram a mesma quantidade de linhas.
- **SC-005**: Uma entrada se distingue de uma saída também sem ver cores, pelo sinal, e as duas linhas de "Despesas acumuladas", pela espessura.
- **SC-006**: Os 60 botões escritos nas páginas, nos filtros, nas tabelas e nos diálogos seguem o FR-015: 59 são de um dos quatro tipos, e "Ver todas" é um link. Nenhum fica com a aparência de antes. As quatro perguntas que usam o mesmo diálogo são conferidas uma a uma.
- **SC-007**: Todo botão tem uma área de clique de pelo menos 28 × 28 px.

## Fora de escopo

O back; os outros componentes próprios e os botões que fazem parte deles (o paginador, o calendário e o botão que o abre, as mensagens no rodapé, os passos da importação, o painel "Definição de leitura", os títulos que ordenam as colunas, as alternâncias, as bolinhas de cor e as dicas, também a de uma linha que cobre a lixeira da seguinte); o destaque da linha sob o ponteiro; os ícones novos, as outras medidas, os cantos, as linhas alternadas e o destaque da linha selecionada do desenho; o menu no alto; o sinal de "+" nas entradas e os valores sem "R$"; a projeção pontilhada em "Despesas acumuladas"; mudar a paleta das categorias e das contas; escolher o tema dentro do app; o alto contraste do sistema; a impressão; e telas pequenas.
