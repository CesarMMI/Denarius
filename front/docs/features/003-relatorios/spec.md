# Painel de relatórios

## Objetivo

A página `/reports` mostra, de relance, como está um mês das finanças do usuário: resumo, gastos por categoria, tendência de receitas e despesas, ritmo de gastos e as transações mais recentes. O usuário escolhe o mês, e todos os blocos o acompanham.

Os dados vêm da API de relatórios ([back 003](../../../../back/docs/features/003-relatorios/spec.md), [contrato](../../../../back/docs/features/003-relatorios/contracts/reports-api.yaml)); a identidade visual está em [design.md](../../design.md). A atualização da página quando termina uma mudança pedida em outra tela está na [002](../002-transacoes/spec.md) (FR-048 a FR-051).

Os requisitos e os critérios têm número fixo: os que faltam deixaram de valer (`plan.md`, "Alteração de 2026-12-29").

## Cenários

### Mês e blocos

- **1. Abrir**: ao escolher "Relatórios" no menu, a página abre no mês atual, também se já estava aberta em outro.
- **2. Trocar o mês**: escolher outro mês, no seletor ou em "Mês anterior" e "Próximo mês", faz os cinco blocos mostrarem esse mês, cada um carregado uma única vez. Depois de "Ver todas", "Voltar" traz a página de volta nesse mês.
- **3. Bloco com falha**: "Tentar novamente", num bloco que falhou, recarrega só esse bloco.

### Resumo

- **4. Cinco cards**: num mês com receitas e despesas, os cards mostram saldo, receitas, despesas (valor negativo), taxa de poupança e despesa projetada, em BRL.
- **5. Comparação**: quando as despesas sobem em relação ao mês anterior, o card mostra a seta para cima, o percentual e o nome do mês anterior na cor "ruim"; receitas ou saldo subindo aparecem na cor "boa".
- **6. Sem o que comparar**: num mês sem receitas, o card da taxa de poupança indica que não há taxa. Se o mês anterior não tem valor para comparar, o card diz que não há comparação, em vez de mostrar um percentual.

### Gráficos

- **7. Despesas por categoria**: a rosca tem uma fatia por categoria, na cor dela, da maior para a menor, com legenda; com mais de cinco categorias, as quatro maiores e uma quinta, "Outras", em cor neutra. O tooltip mostra a categoria, o valor em BRL e a participação nas despesas do mês.
- **8. Receitas e despesas**: as barras cobrem os doze meses que terminam no mês escolhido, do mais antigo ao mais recente, receitas em verde e despesas em vermelho; um mês sem movimentação continua no eixo, zerado. O tooltip mostra o mês por extenso e os dois valores em BRL.
- **9. Despesas acumuladas**: no mês atual, a linha do mês, vermelha e mais grossa, vai até hoje ou até a última despesa lançada no mês, o que vier depois, e a do mês anterior, cinza, cobre o mês inteiro. A série vem pronta da API (back, FR-013); o front só a desenha. O tooltip mostra os totais dos dois meses até o dia, em BRL.

### Transações do mês

- **10. Lista**: aparecem as dez transações mais recentes, da mais nova à mais antiga, com data (dd/MM), descrição e valor, receitas em verde, sob um título que conta todas as transações do mês. Só a lista rola, não a página.
- **11. Ver todas**: abre a página de transações com o filtro "Mês" definido para o mês.
- **12. Categoria na cor**: a descrição aparece dentro de um chip com a cor da categoria, e o nome da categoria não aparece; duas transações da mesma categoria têm chips da mesma cor.
- **13. Descrição longa**: mais larga que a coluna, ela é cortada por reticências dentro do chip, que não sai do cartão, sem rolagem horizontal.
- **14. Divisor por dia**: duas transações seguidas do mesmo dia não têm divisor entre elas; de dias diferentes, têm.
- **15. Fuso do computador**: com o computador num fuso a leste de Londres, cada transação aparece no dia que a API devolve, e o divisor separa esses dias.

**Casos-limite**
- Um mês com dez transações ou menos lista todas e mantém "Ver todas".
- Um mês futuro tem projeção zero e nenhuma linha para os dias que não chegaram.
- Os nomes de categoria e as descrições vêm do usuário e são exibidos como texto.
- Recarregar um bloco que já tem dados os mantém visíveis, esmaecidos, até os novos chegarem.
- O divisor considera só as linhas exibidas (as dez mais recentes), e uma única transação não tem divisor.
- Uma transação antiga, de antes de a descrição ser obrigatória, tem como descrição o nome que a categoria dela tinha. Se ela mudar de categoria depois, só a cor do chip muda.

## Requisitos

### Página e mês

- **FR-001**: A aplicação DEVE oferecer uma página de relatórios em `/reports`, com link no menu de navegação, carregada só quando aberta.
- **FR-002**: A página DEVE abrir no mês do endereço (`/reports?month=YYYY-MM`, [007](../007-navegacao/spec.md), FR-003 a FR-006) ou, sem ele, no mês atual (America/Sao_Paulo), e oferecer, no topo, um seletor de mês que atualiza todos os blocos, com botões para o mês anterior e o próximo, e "Recarregar", que busca de novo os cinco blocos do mês escolhido.
- **FR-008**: Cada bloco DEVE carregar de forma independente e mostrar os seus próprios estados de carregamento, vazio e erro, o de erro com um botão que tenta de novo só aquele bloco.
- **FR-009**: Os valores monetários DEVEM aparecer em BRL com formatação pt-BR, inclusive nos tooltips e eixos dos gráficos; os meses DEVEM aparecer por extenso onde são nomeados.
- **FR-010**: As despesas DEVEM aparecer no mesmo vermelho nas barras e na linha do mês da comparação acumulada, com a do mês anterior em cinza e mais fina; os cards de resumo as mostram como valores negativos, na cor do texto, como o de receitas. Nas barras, as receitas usam o verde. A lista e os saldos seguem as cores de movimento e de saldo ([008](../008-novo-visual/spec.md), FR-006 e FR-007). Legenda, tooltips e ordem fixa das barras as distinguem para daltônicos.
- **FR-011**: A página DEVE ocupar a altura disponível da janela sem rolagem da página no desktop, numa grade de cards com cantos arredondados, espaçamentos consistentes e títulos; janelas estreitas ou baixas DEVEM recolhê-la numa única coluna com rolagem.
- **FR-012**: A página DEVE seguir os temas claro e escuro da aplicação; os gráficos são redesenhados quando o tema do sistema muda.

### Resumo e gráficos

- **FR-003**: A página DEVE mostrar cinco cards de resumo (saldo, receitas, despesas, taxa de poupança e projeção), com saldo, receitas e despesas comparados com o mês anterior por uma seta (↑/↓), o percentual, o nome do mês anterior e uma cor semântica (subir é bom para receitas e saldo, e ruim para despesas).
- **FR-004**: A página DEVE mostrar um gráfico de rosca das despesas do mês por categoria, nas cores das categorias, com no máximo cinco fatias: com mais de cinco categorias, as quatro maiores e "Outras" (a soma do resto) numa cor neutra.
- **FR-005**: A página DEVE mostrar barras de receitas e despesas dos doze meses que terminam no mês selecionado.
- **FR-006**: A página DEVE mostrar uma linha das despesas acumuladas do mês contra as do mês anterior.

### Transações do mês

- **FR-007**: A página DEVE listar as dez transações mais recentes do mês (data dd/MM, descrição e valor), da mais nova à mais antiga, com rolagem dentro do bloco, e uma ação "Ver todas" que abre a página de transações filtrada pelo mês.
- **FR-013**: A página de transações DEVE aceitar um mês no seu endereço (`?month=YYYY-MM`) e abrir com o filtro definido para esse mês ([002](../002-transacoes/spec.md), FR-028 e FR-029).
- **FR-014**: Cada linha da lista DEVE exibir a descrição da transação dentro de um chip com a cor da categoria, no mesmo estilo do chip de categoria da tabela da página de Transações.
- **FR-022**: O chip DEVE mostrar sempre a descrição da transação.
- **FR-016**: O nome da categoria NÃO DEVE aparecer na linha.
- **FR-017**: A cor do chip DEVE ser a que a API devolve para a transação (campo `color`); o front não a infere de outra fonte.
- **FR-019**: O chip DEVE respeitar a largura da coluna: descrição longa é cortada por reticências, sem rolagem horizontal nova.
- **FR-018**: Entre duas linhas seguidas da lista com o mesmo dia NÃO DEVE haver divisor; entre dias diferentes DEVE haver. A lista cobre um único mês, então dia e mês bastam.
- **FR-023**: A data de cada linha DEVE ser o dia que a API devolve, em qualquer fuso, venha ela com ou sem hora.

## Fluxo e estados

- Cabeçalho com "Recarregar", "Mês anterior", "Próximo mês" e o seletor de mês (campo de mês da aplicação, `MM/yyyy`); abaixo, a grade: cinco cards de resumo e, embaixo, rosca, barras, linha e a lista de transações.
- Carregando: indicador no bloco. Erro: o que falhou e "Tentar novamente".
- Vazio: "Sem movimentações neste mês." no resumo e na lista; a rosca e a linha dizem que não houve despesas; as barras só ficam vazias se o período inteiro não teve movimentação.
- O recolhimento da grade em telas estreitas é o único comportamento responsivo.
- Risco de acessibilidade aceito pelo usuário: na lista de transações, a categoria é indicada só pela cor, o que prejudica quem não distingue cores. Recuperar o nome por outro meio (dica de ferramenta ou rótulo de acessibilidade) está fora de escopo.

## Critérios de sucesso

- **SC-001**: Numa janela de desktop de 1366×768 ou maior, os cinco blocos ficam visíveis ao mesmo tempo, sem rolar a página.
- **SC-002**: Escolher um mês atualiza os cinco blocos com essa única ação.
- **SC-003**: Um bloco que falha nunca esconde nem bloqueia os outros quatro, e pode ser tentado de novo sozinho.
- **SC-004**: 100% dos valores monetários da página estão em BRL com formatação pt-BR, e 100% das despesas nos gráficos usam o mesmo vermelho, exceto a linha do mês anterior, cinza, e as fatias, na cor da categoria.
- **SC-005**: Usuários que nunca abrem a página de relatórios não baixam nada a mais quando a aplicação inicia.
- **SC-006**: Em 100% das linhas da lista de transações, a cor do chip é a que a API devolveu para a categoria da transação.
- **SC-007**: Em qualquer sequência de transações, o número de divisores é igual ao número de mudanças de dia entre as linhas exibidas.
- **SC-008**: Com 10 linhas e descrições de até 255 caracteres, a lista não ganha rolagem horizontal (verificação visual; os testes conferem só a estrutura que recebe o corte).
- **SC-009**: O chip e o divisor da lista não fazem nenhuma requisição: tudo vem na consulta das transações do mês.
- **SC-010**: Com o computador em America/Sao_Paulo, em UTC e em Asia/Tokyo, o dia exibido é o que a API devolveu em 100% das linhas.

## Fora de escopo

O back (a API limita as categorias a oito e devolve todas as transações do mês; a página reduz a cinco fatias e dez linhas); escolher a quantidade de meses das barras (doze, o padrão da API); uma linha de saldo sobre as barras (testada e descartada: poluía o gráfico); responsividade além de recolher a grade; agrupar as datas da lista de transações numa célula só (ideia descartada).
