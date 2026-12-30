# Navegação

## Objetivo

O que vale para todas as páginas quando a pessoa chega a elas pelo navegador: o título da aba, o que aparece num endereço que não existe e o que o endereço guarda. Sem isso, todas as abas e os favoritos dizem só "Denarius", um endereço digitado errado mostra o menu ao lado de uma tela vazia, e quem segue um link e volta encontra a página sem o mês e os filtros que tinha escolhido.

O endereço, o conteúdo, os filtros e a saída de cada página ficam na spec dela.

## Cenários

1. **Título da aba**: com a página de contas aberta, a aba diz "Contas · Denarius". Ao ir para Transações pelo menu, passa a dizer "Transações · Denarius".
2. **Favoritos**: ao salvar uma página nos favoritos, o nome sugerido é o dela.
3. **Endereço que não existe**: abrir `/transacoes` mostra a página de transações, com "Transações" marcado no menu e o endereço corrigido para `/transactions`.
4. **"Voltar" depois de um endereço que não existe**: leva à página em que a pessoa estava antes, e não ao endereço errado.
5. **Voltar a uma página com filtros**: em Contas, com novembro escolhido e a lista ordenada por "Saldo no fim do mês", a pessoa abre as transações de uma conta e usa "Voltar". Contas aparece em novembro, na mesma ordem. "Avançar" volta às transações daquela conta em novembro.
6. **Recarregar e favorito**: com Relatórios em outubro, recarregar a página continua em outubro. O endereço salvo nos favoritos, ou aberto em outra aba, também abre em outubro.
7. **Mudar filtros**: escolher um mês, um tipo e outra ordem em Transações muda o endereço a cada escolha. "Voltar" leva à página anterior, e não desfaz filtro por filtro.
8. **Menu na página aberta**: com Transações filtrada por uma categoria, clicar em "Transações" no menu mostra a lista sem filtros, na ordem padrão. "Voltar" devolve a categoria, também se a pessoa mudou outro filtro depois do clique.
9. **Texto da busca**: com "feira" na descrição e o mês de novembro, recarregar a página mantém novembro e esvazia a descrição.
10. **Valor inválido no endereço**: `/accounts?balanceSign=abc&month=2026-07` abre Contas em julho, com "Saldo no fim do mês" em "Todos", e o endereço passa a ser `/accounts?month=2026-07`.

### Casos-limite

- O endereço de uma página sem nada escolhido não tem nada depois do nome dela. Em Contas e em Relatórios, que sempre têm um mês, o mês atual é o padrão e também não aparece: um favorito salvo assim abre sempre no mês em que a pessoa está. Se o mês vira com o app aberto, "Voltar", recarregar e o menu levam ao novo.
- Clicar no menu com só o texto da busca preenchido também o limpa, sem criar um passo no "Voltar". Sem nada escolhido nem digitado, esse clique não faz nada, nem recarrega a lista.
- Escolher outro filtro mantém o texto da busca, também o que ainda está sendo digitado. O texto digitado menos de 300 ms antes de um "Voltar" pelo teclado, na mesma página, pode continuar no campo; a lista segue o que está nele.
- Mudar um filtro enquanto outra página está abrindo não a impede de abrir, e essa última escolha não volta com o "Voltar".
- Um filtro por uma conta ou categoria que foi excluída depois traz a lista vazia, com o campo em branco e o botão de limpar à vista ([002](../002-transacoes/spec.md), "Casos-limite").
- Com um diálogo aberto, um "Voltar" que só troca os filtros da mesma página faz o mesmo que um que sai dela: o de criar ou editar pergunta antes, se algo mudou ([001](../001-categorias/spec.md), FR-043), e o de excluir fecha, sem excluir nada. Só com um "Salvar" em andamento é diferente: o diálogo continua aberto até a resposta. Uma exclusão já confirmada continua, com o que foi escolhido, e o resultado aparece.
- Um parâmetro que a página não conhece fica no endereço, sem efeito, até a pessoa clicar no menu.
- Recusar a saída da página, ou a troca dos filtros, na pergunta de um diálogo ([001](../001-categorias/spec.md), FR-043), deixa os filtros e o texto da busca como estavam.
- A posição da rolagem, as linhas selecionadas e um diálogo aberto não ficam no endereço: ao voltar, a lista começa do início, sem seleção.
- Um endereço que começa como o de uma página e continua com algo que não existe (`/accounts/1`, `/import/layouts/1`) também não existe, e abre Transações.
- Maiúsculas contam: `/Accounts` não existe.
- O que vem depois de `?` num endereço que não existe continua nele, e vale o que o FR-003 e o FR-004 dizem para Transações: `/transacoes?month=2026-11` abre Transações com o filtro de novembro, e um `categoryId` malformado, com o erro da lista.
- Os endereços antigos que têm um novo no lugar levam a ele, e não a Transações: `/transactions/import` abre a importação ([006](../006-importacao-de-transacoes/spec.md)).
- Até a primeira página abrir, o título é "Denarius". Ao trocar de página pelo menu ou por um link, continua o da anterior até a nova abrir; no "Voltar" e no "Avançar", o navegador pode mostrar antes o nome que guardou. Uma página aberta cujos dados não carregaram tem o título dela.
- Quem recusa a saída, na importação ([006](../006-importacao-de-transacoes/spec.md), "Saída") ou com algo mudado num diálogo ([001](../001-categorias/spec.md), FR-043), volta a ver na aba o título da página em que está. Os passos, os filtros e os diálogos não mudam o título.

## Requisitos

- **FR-001**: O título da aba DEVE ser o nome da página aberta, igual ao do cabeçalho dela, seguido de " · Denarius". Toda página nova segue a mesma regra. Hoje são:

| Página | Título |
| --- | --- |
| Transações | "Transações · Denarius" |
| Relatórios | "Relatórios · Denarius" |
| Importação | "Importar transações · Denarius" |
| Layouts | "Layouts de importação · Denarius" |
| Categorias | "Categorias · Denarius" |
| Contas | "Contas · Denarius" |

- **FR-002**: Um endereço que não existe DEVE abrir a página de transações, como o endereço raiz ([002](../002-transacoes/spec.md), FR-002), com o endereço corrigido, e o "Voltar" do navegador NÃO DEVE passar pelo errado. NÃO DEVE aparecer mensagem.

### O que o endereço guarda

- **FR-003**: O endereço DEVE dizer os filtros, o mês e a ordenação em uso na página, e abrir um endereço com eles DEVE mostrar a página assim, desde a primeira consulta. Só entra o que é diferente do padrão da página:

| Página | Filtros | Colunas de `orderBy` |
| --- | --- | --- |
| Transações | `type` (`in`, `out`), `categoryId`, `accountId`, `month` | `date`, `description`, `categoryName`, `accountName`, `value` |
| Contas | `withTransaction` (`true`, `false`), `balanceSign` (`positive`, `negative`, `zero`), `month` | `name`, `currentBalance` ("Saldo atual"), `balance` ("Saldo no fim do mês"), `monthBalance` ("Movimento do mês") |
| Categorias | `withTransaction`, `month` | `name`, `transactionCount` ("Transações"), `balance` |
| Relatórios | `month` | não ordena |

  `month` é `YYYY-MM`. `orderBy` vem sempre com `asc` (`true`, `false`), a direção. Os nomes são os da API, e maiúsculas contam. O padrão de cada filtro e da ordenação está na spec da página.

- **FR-004**: Um valor inválido DEVE valer como o padrão e sair do endereço, sem mensagem, sem entrada no histórico, sem consulta a mais e sem afetar os outros: um mês que não existe ou fora do formato, uma opção ou uma coluna que a página não tem, `orderBy` sem `asc` ou o contrário. O padrão escrito por extenso também sai. A exceção é `categoryId` e `accountId`, que a página não tem como julgar: eles continuam, com o resultado que a [002](../002-transacoes/spec.md) descreve ("Casos-limite").
- **FR-005**: Quando o endereço da página aberta muda por outro caminho (o menu, o "Voltar" ou o "Avançar"), a página DEVE passar a mostrar o que ele diz, com o texto da busca vazio. O item do menu DEVE levar à página sem filtros, também quando ela já está aberta, e então "Voltar" DEVE devolver os que estavam em uso.
- **FR-006**: Mudar um filtro, o mês ou a ordenação DEVE atualizar o endereço sem criar uma entrada no histórico do navegador, sem consulta a mais e sem mexer nos outros parâmetros dele. NÃO DEVE interromper a abertura de outra página nem uma exclusão começada depois da mudança.
- **FR-007**: O texto da busca, por nome ou por descrição, NÃO DEVE ir para o endereço, porque o navegador guarda os endereços no histórico, e a descrição de uma transação diz com o que a pessoa gastou.

## Critérios de sucesso

- **SC-001**: Com o app carregado, nenhum endereço mostra uma tela vazia.
- **SC-002**: Com uma aba aberta em cada página, a pessoa distingue todas pelo título, sem abri-las.
- **SC-003**: Trocar de página ou abrir um endereço que não existe não faz nenhuma requisição a mais à API.
- **SC-004**: Nas quatro páginas, seguir um link e usar "Voltar", recarregar ou abrir o endereço em outra aba traz 100% dos filtros, do mês e da ordenação que estavam em uso, menos o texto da busca (FR-007) e, depois da virada do mês, o mês atual ("Casos-limite").
- **SC-005**: Abrir um endereço com filtros faz as mesmas consultas que abrir a página sem eles, e cada mudança de filtro continua fazendo uma só.

## Fora de escopo

- Uma página de "não encontrado": o app é de uma pessoa só, e abrir Transações resolve sem uma tela a mais.
- O mês, os filtros ou o nome de uma conta no título.
- A importação: nela, o que está em uso não é um filtro, e sair já pede confirmação. A página de layouts guarda só a página e o tamanho da lista ([005](../005-paginacao/spec.md)).
- Lembrar os filtros de uma visita para outra: escolher a página no menu começa sempre sem eles.
- Uma página que não carrega porque o servidor do front parou de responder: continua como hoje, sem aviso.
- O que o leitor de tela diz e para onde vai o foco ao trocar de página: é parte do trabalho de acessibilidade já anotado na [001](../001-categorias/spec.md).
- A lista do histórico do navegador e as sugestões da barra de endereços, que são dele e podem guardar o endereço errado.
