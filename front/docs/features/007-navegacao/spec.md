# Navegação

## Objetivo

O que vale para todas as páginas quando a pessoa chega a elas pelo navegador: o título da aba e o que aparece num endereço que não existe. Sem isso, todas as abas e os favoritos dizem só "Denarius", e um endereço digitado errado mostra o menu ao lado de uma tela vazia, sem explicação.

O endereço, o conteúdo e a saída de cada página ficam na spec dela.

## Cenários

1. **Título da aba**: com a página de contas aberta, a aba diz "Contas · Denarius". Ao ir para Transações pelo menu, passa a dizer "Transações · Denarius".
2. **Favoritos**: ao salvar uma página nos favoritos, o nome sugerido é o dela.
3. **Endereço que não existe**: abrir `/transacoes` mostra a página de transações, com "Transações" marcado no menu e o endereço corrigido para `/transactions`.
4. **"Voltar" depois de um endereço que não existe**: leva à página em que a pessoa estava antes, e não ao endereço errado.

### Casos-limite

- Um endereço que começa como o de uma página e continua com algo que não existe (`/accounts/1`, `/import/layouts/1`) também não existe, e abre Transações.
- Maiúsculas contam: `/Accounts` não existe.
- O que vem depois de `?` num endereço que não existe continua nele, e vale o que a [002](../002-transacoes/spec.md) diz (FR-028 e FR-029): `/transacoes?month=2026-11` abre Transações com o filtro de novembro, e um `categoryId` malformado, com o erro da lista.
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

## Critérios de sucesso

- **SC-001**: Com o app carregado, nenhum endereço mostra uma tela vazia.
- **SC-002**: Com uma aba aberta em cada página, a pessoa distingue todas pelo título, sem abri-las.
- **SC-003**: Trocar de página ou abrir um endereço que não existe não faz nenhuma requisição a mais à API.

## Fora de escopo

- Uma página de "não encontrado": o app é de uma pessoa só, e abrir Transações resolve sem uma tela a mais.
- O mês, os filtros ou o nome de uma conta no título, e os filtros no endereço.
- Uma página que não carrega porque o servidor do front parou de responder: continua como hoje, sem aviso.
- O que o leitor de tela diz e para onde vai o foco ao trocar de página: é parte do trabalho de acessibilidade já anotado na [001](../001-categorias/spec.md).
- A lista do histórico do navegador e as sugestões da barra de endereços, que são dele e podem guardar o endereço errado.
