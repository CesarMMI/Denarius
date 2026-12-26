# Design

Identidade visual e padrões de interface do front. Vale para toda feature; a spec ou o plan de uma feature só descreve o que difere daqui, e o `plan.md` atualiza este arquivo quando a mudança é permanente. Comportamento de uma tela (filtros, regras de exclusão, fluxos) pertence à spec da feature, e regras de código ao `AGENTS.md`.

## Base

- **Angular Material** com o tema do projeto (`src/styles.scss`). Tokens `--mat-sys-*` para cor, tipografia e forma, sem valores soltos.
- **Densidade compacta**: o tema usa densidade `-2` e o `html` tem fonte de 14px (`src/material.scss`), para caber mais linhas por tela.
- **Temas claro e escuro**, seguindo a preferência do sistema. Cores calculadas usam `light-dark(claro, escuro)`.
- **Campos de formulário** com aparência `outline`. **Tooltips** com 500 ms de atraso para aparecer e 200 ms para sumir.
- **Idioma e formatos**: `pt-BR`. Dinheiro em BRL (`R$ 8.600,00`), data como `dd/mm/aaaa` (`dd/MM` em listas compactas), meses por extenso onde são nomeados.

## Layout

- Menu lateral fixo, com o ícone e o nome "Denarius" no topo. Itens: **Relatórios** (`insights`), **Transações** (`receipt_long`), **Importação** (`upload_file`), **Categorias** (`sell`), **Contas** (`account_balance_wallet`). O item da seção aberta fica marcado, também nas subpáginas dela (como os layouts, na Importação), e é anunciado aos leitores de tela como a página atual.
- Cada página abre com um cabeçalho (`shared/page-header`): título em destaque e as ações da página à direita.
- Conteúdo em cards de cantos arredondados, com espaçamento consistente; títulos de bloco dentro do card.
- Tabelas Material; só as linhas rolam, e o cabeçalho da página, os filtros, o cabeçalho das colunas e o contador (ou o paginador) ficam à vista. Os filtros ficam sempre no card, sem botão para ocultá-los.
- **Listas com rolagem infinita** ([005](features/005-paginacao/spec.md), alteração de 2026-12-18), nas transações, nas categorias e nas contas:
  - **Carregamento:** as linhas chegam em lotes de 50 quando o fim delas aparece na área que rola, sem clique, com um indicador depois da última linha. Uma falha mostra "Não foi possível carregar mais <itens>." e "Tentar de novo".
  - **Contador:** fica abaixo da área que rola, com o total e a seleção ("120 transações · 3 selecionadas"). Some na primeira carga, sem itens e no erro.
  - **Cabeçalho das colunas:** é fixo, com o fundo da tabela. As colunas que a API ordena se ordenam por ele (`mat-sort-header`). Texto começa de A a Z, e número e data começam do maior; o segundo clique inverte, e sempre há uma coluna ordenada.
  - **Seleção:** um checkbox por linha, na primeira coluna. O checkbox do cabeçalho marca primeiro as linhas carregadas e depois a lista inteira, e o nome e a dica dele dizem o que o próximo clique faz ("Selecionar as 50 carregadas", "Selecionar todas as 120", "Desmarcar todas"). Ela é limpa ao mudar um filtro ou a ordem. Com todas selecionadas, uma linha desmarcada continua desmarcada mesmo quando uma recarga a tira de vista.
  - **Ação sobre a seleção** (hoje, só a exclusão nas transações): um botão `outlined` com ícone, a ação e a quantidade ("Excluir 3"), o primeiro do cabeçalho da página, só enquanto há seleção. Acima do limite, ele fica desabilitado, com o motivo à esquerda dele ("Selecione até 2.000 para excluir."). Enquanto a página busca as linhas não carregadas, ele mostra um spinner.
  - **Endereço:** nada da lista vai para ele.
- **Listas paginadas** ([005](features/005-paginacao/spec.md)), nos layouts de importação e na prévia da importação: o paginador do Material (`shared/paging/list-paginator`) fica fixo abaixo das linhas, em português ("Itens por página", "1 – 10 de 60", "Primeira página", "Página anterior", "Próxima página", "Última página"), com 10, 25, 50 ou 100 itens e 10 por padrão. A página e o tamanho ficam no endereço (`page`, `pageSize`), só quando diferentes do padrão, sem criar entradas no histórico. Sem itens ou no erro, o paginador some e vale o estado da lista.
- **Passo a passo**: uma tarefa com decisões em sequência, como a importação, usa o `MatStepper` horizontal e linear num card só, com um passo por decisão e só o conteúdo do passo aberto. Os nomes dos passos ficam no alto e abrem os já concluídos. Embaixo ficam as ações: "Voltar" à esquerda e, à direita, "Avançar" ou, no último passo, a ação que conclui. Nomes e ações ficam à vista, e só o conteúdo rola; numa tabela, só as linhas. Se faltar preencher um campo, "Avançar" mostra o erro nele. Se faltar uma resposta ou uma correção, ele fica desabilitado, com o motivo ao lado.
- **Início de um arquivo** (`transaction-import/components/file-start`): as primeiras linhas como texto, numa lista com o nome acessível do bloco ("Início do arquivo"), em fonte monoespaçada sobre `--mat-sys-surface-container`. Cada linha tem o número dela no arquivo, em cor mais fraca, e não quebra (o bloco rola na horizontal); a tabulação aparece como "→" em `--mat-sys-outline`, e uma linha longa é cortada com "…".

## Cor

- **Valor negativo** (saída) em vermelho (`--mat-sys-error`, classe global `.negative`). Entradas sem destaque.
- **Categoria e conta** aparecem como chip com o nome (`shared/mat-chip-color`): tons 90 e 30 da cor delas, o claro no fundo e o escuro no texto, trocados no tema escuro, com cerca de 7,2:1 de contraste (acima do AAA), qualquer que seja a cor. A cor vem da API, e a paleta padrão do diálogo (`shared/colors`) é a mesma para as duas.
- **Gráficos**: categorias nas cores delas e "Outras" em cor neutra; despesas no mesmo vermelho em todos; na comparação acumulada, mês atual em `primary` e mês anterior em `secondary`. Valores e eixos em pt-BR.
- **Variações** (cards de resumo): seta, percentual e nome do mês anterior; a cor é semântica, e subir é bom para receita e saldo e ruim para despesa.

## Estados e feedback

- **Carregando**: indicador no lugar das linhas, e numa recarga as linhas atuais continuam até a nova versão chegar. **Vazio** e **erro**: texto curto no lugar das linhas ("Nenhuma categoria encontrada.", "Não foi possível carregar as categorias."), e o erro de um bloco independente tem um botão que tenta de novo só ele.
- **Mensagens** (snackbar): sucesso por 3 segundos ("Categoria salva."); erro por 5 segundos com a ação "Fechar"; ação que se pode desfazer por 5 segundos com "Desfazer".
- **Confirmação**: ações que se podem desfazer não pedem confirmação (oferecem "Desfazer"). Uma exclusão que costuma oferecer "Desfazer" pede confirmação quando o item não pode ser recriado, como um layout sem a coluna da descrição, e o diálogo diz o motivo. Uma ação sem desfazer, como importar transações, e sair de uma página descartando trabalho ainda não salvo, como um arquivo escolhido na importação, pedem confirmação num diálogo com o título em forma de pergunta ("Descartar a importação?"), "Cancelar" e a ação nomeada ("Descartar"). Numa ação que apaga dados, o texto é "Esta ação não pode ser desfeita.", o foco começa em "Cancelar", e o diálogo espera a resposta da API como o "Salvar" (abaixo): na falha, continua aberto para tentar de novo. Quando a ação pede uma escolha, como o que fazer com as transações de uma categoria excluída, o diálogo mostra as opções, já com a que preserva os dados marcada, o aviso do que cada uma muda e, no botão, o nome da ação escolhida ("Mover e excluir", "Excluir tudo"); o que a escolha ainda exige, como o destino, começa vazio. Um aviso que não impede a ação vai abaixo da mensagem ("A definição de leitura não está salva como layout."). Fechar ou recarregar a aba nesse caso usa o aviso do próprio navegador.
- **Configuração salva editada na tela**: uma configuração salva usada numa tela, como o layout na importação, pode ser alterada ali mesmo. Enquanto a tela difere do que está salvo, aparecem, junto da configuração, um texto que diz o que difere ("Alterações não salvas: definição e conta"), em cor mais fraca (`--mat-sys-on-surface-variant`), "Salvar alterações" e "Descartar alterações"; "Salvar como …" cria outra a partir da tela. A comparação é pelos valores: desfazer as mudanças à mão volta ao estado salvo, sem o aviso.
- **Diálogos** de criar e editar têm "Cancelar" e "Salvar". Enquanto a API responde a um "Salvar", os dois botões ficam desabilitados, com um spinner no "Salvar", e o diálogo não fecha; numa recusa, ele continua aberto com o que foi digitado. O erro de campo é uma frase curta no próprio campo ("Informe um nome"), e o campo com limite mostra um contador "N/100".
