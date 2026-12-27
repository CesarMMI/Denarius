# Importação de transações

## Objetivo

Lançar de uma vez as transações de um extrato, em vez de digitá-las uma a uma. A pessoa escolhe um arquivo CSV ou de texto exportado do banco, diz como ele é lido, confere a prévia, deixa de fora o que não quer (em especial as transações que parecem já registradas) e importa tudo numa só operação.

Um **layout** guarda como o extrato de um banco é lido (o separador, as linhas a ignorar, o cabeçalho, as colunas da data, da descrição e do valor, os formatos delas e se o sinal é invertido) e tem uma conta e uma categoria padrão, opcionais. A pessoa o define à mão, uma vez por banco, com o arquivo à vista, e o reaproveita nas importações seguintes: o extrato do mês passa a ser só escolher o arquivo e o layout.

A importação é um passo a passo, e só o passo aberto aparece: **Arquivo** (o arquivo, o layout, a conta e a categoria padrão), **Leitura** (o início do arquivo, a definição de leitura e as ações do layout) e **Conferência** (a prévia e a importação).

Quem lê o arquivo, aponta as possíveis duplicadas e guarda os layouts é a API ([`back/docs/api.md`](../../../../back/docs/api.md), contratos de [importação](../../../../back/docs/features/006-importacao-de-transacoes/contracts/import-api.yaml) e de [lotes](../../../../back/docs/features/006-importacao-de-transacoes/contracts/transaction-batch-api.yaml)). As regras da definição de leitura estão em [layout de importação](../../../../back/docs/dominio/layout-de-importacao.md), e as da leitura de um arquivo, na [spec 006 do back](../../../../back/docs/features/006-importacao-de-transacoes/spec.md); a página usa só o que a API oferece e não repete essas regras aqui.

Os cenários, os requisitos e os critérios têm número fixo: os que faltam deixaram de valer (`plan.md`, "Alteração de 2026-12-27").

## Cenários

Exemplo: o arquivo `extrato.txt`, separado por `;`, sem cabeçalho e sem linhas antes das transações, com 300 linhas como `05/11/2026;PADARIA SÃO JOÃO;-42,90`, entre elas `04/11/2026;SALDO ANTERIOR;1.500,00`; e as contas Nubank e Itaú.

### Abrir

- **24. Pelo menu**: de qualquer página, a pessoa escolhe "Importação" no menu, entre "Transações" e "Categorias". A importação abre em `/import`, com o título "Importar transações", e "Importação" fica marcado no menu, e "Transações" não.
- **1. Pelo atalho**: na página de transações, o botão "Importar" abre `/import`, também com "Importação" marcado.
- **27. Endereço salvo**: `/transactions/import` abre `/import`, e `/transactions/import/layouts?page=2` abre `/import/layouts?page=2`, já na página 2 da lista.

### Arquivo e Leitura

- **28. Primeira importação**: sem layouts salvos, a importação abre no Arquivo, com o campo "Layout" em "Nova definição". A pessoa escolhe `extrato.txt` e "Avançar", sem a conta nem a categoria: o passo não muda, e os dois campos mostram "Informe a conta." e "Informe a categoria padrão.". Com a conta Nubank e a categoria Outros, "Avançar" abre a Leitura: o início do arquivo, a definição aberta, com os valores iniciais (FR-027), e "300 linhas lidas.". "Avançar" abre a Conferência, com "extrato.txt · Conta Nubank", a prévia, "Voltar" e "Importar 299 transações" (a linha de saldo começa desmarcada).
- **29. Importação do mês**: a pessoa escolhe o arquivo e o layout "Nubank", em qualquer ordem. O layout preenche a conta e a categoria, e uma só leitura traz a prévia já com as possíveis duplicadas nessa conta. "Avançar" abre a Leitura, com a definição fechada e "300 linhas lidas, 3 inválidas."; "Avançar" abre a Conferência, e ela importa.
- **15. Extrato com cabeçalho**: num extrato com duas linhas de agência e conta e o cabeçalho `Data;Histórico;Valor`, a pessoa põe, na Leitura, 2 linhas a ignorar e marca "O arquivo tem cabeçalho". Meio segundo depois da última mudança, a página lê o arquivo de novo e descarta os ajustes das linhas; "Avançar" fica desabilitado até essa leitura terminar. A primeira linha da prévia é a 4.
- **35. Coluna tomada por outro campo**: a pessoa põe o valor na coluna 2, que era a da descrição. A coluna da descrição fica vazia, com "Informe a coluna da descrição.", o resumo da leitura dá lugar a "Corrija a definição de leitura para continuar.", e "Avançar" fica desabilitado. Com a descrição na coluna 3, a página lê o arquivo: "300 linhas lidas, 300 inválidas.".
- **22. Arquivo grande demais**: um arquivo com mais de 5 MB é recusado na hora, com "O arquivo passa de 5 MB.", sem ir à API.
- **31. Arquivo que a API recusa**: na Leitura, a mensagem da API ("O arquivo não tem transações.", com linhas a ignorar demais, por exemplo) aparece no lugar do resumo, e "Avançar" fica desabilitado até a definição ser corrigida ou, em "Voltar", outro arquivo ser escolhido.
- **34. Pular pelo alto**: com o Arquivo completo, mas sem ter aberto a Leitura, escolher "Conferência" no alto não muda o passo. Depois de passar pela Leitura, os três passos podem ser abertos pelo alto, até a pessoa escolher de novo um arquivo ou um layout.

### Layout

- **16. Salvar como layout**: na Leitura, "Salvar como layout" abre o diálogo "Novo layout", com "Nome", "Conta padrão" e "Categoria padrão", estas duas preenchidas com a conta e a categoria padrão da tela (podem ficar em "Nenhuma"). Salvo como "Nubank", com a conta Nubank e a categoria Outros, a página mostra "Layout criado." e o campo "Layout" passa a "Nubank".
- **18. Padrão vazio**: o layout "Itaú" não tem conta padrão (nunca teve, ou a conta foi excluída). Escolhido com a conta vazia, o campo continua vazio, com a dica "Este layout não tem conta padrão.", e não se passa do Arquivo sem escolher uma; com uma conta que a pessoa escolheu, ela continua escolhida; com a conta Nubank trazida pelo layout "Nubank", que estava no campo "Layout", a conta sai, e o campo fica vazio, com a mesma dica (FR-069). Escolhida a conta, a página lê o arquivo de novo com ela e mostra, na Leitura, "Alterações não salvas: conta". Trocar "Nubank" por "Nova definição" também tira a conta e a categoria dele, e os campos ficam vazios, sem dica.
- **19. Alterar o layout**: com "Nubank" escolhido, a pessoa marca, na Leitura, "Inverter o sinal dos valores". A página mostra "Alterações não salvas: definição" e lê o arquivo de novo. "Salvar alterações" abre o diálogo "Salvar layout", com o nome "Nubank" e a conta e a categoria da tela; salvo, a página mostra "Layout salvo.". Ela também pode importar sem salvar, e a confirmação avisa "A definição de leitura não está salva como layout."; ou voltar ao que está salvo com "Descartar alterações".
- **23. Página de layouts**: "Layouts", no cabeçalho da importação, abre "Layouts de importação" (`/import/layouts`), ainda com "Importação" marcado no menu, com os layouts em ordem de nome: o nome, a conta padrão e a categoria padrão de cada um, e "Editar" e "Excluir". "Editar" abre o diálogo "Editar layout", com o nome, os padrões e a definição de leitura, sem arquivo. "Excluir" exclui na hora e mostra "Layout excluído." com "Desfazer". Sem layouts, a página diz "Nenhum layout salvo. Crie um ao importar um arquivo.", com um link para a importação. A ação "Importar" volta a `/import`.

### Conferência

- **4. Ajustar a prévia**: a pessoa troca a categoria de uma linha e desmarca outra. O total mostra "297 de 300 linhas selecionadas" e o botão, "Importar 297 transações". Trocar depois a categoria padrão muda só as linhas cuja categoria ela não trocou.
- **5. Linha de saldo**: "SALDO ANTERIOR" começa desmarcada, com o aviso "Parece uma linha de saldo", e pode ser marcada.
- **6. Possíveis duplicadas**: a linha `05/11/2026; −42,90`, que coincide com a transação já registrada "Padaria" na conta escolhida, fica desmarcada, com o aviso "Possível duplicada de: Padaria", e pode ser marcada.
- **21. Linha inválida**: a linha 8, `05/11/2026;PADARIA`, aparece desmarcada, sem poder ser marcada e sem categoria, com o motivo da API, "Linha incompleta.", no lugar da data, da descrição e do valor. O filtro "Inválidas" a mostra.
- **39. Linha sem descrição**: a linha `05/11/2026;;-42,90` aparece como inválida, com o motivo da API, "A descrição da transação é obrigatória.".
- **7. Achar as linhas**: o filtro da prévia mostra "Todas (300)", "Selecionadas (297)", "Com aviso (2)" ou "Inválidas (1)".
- **32. Voltar sem perder nada**: na Conferência, com uma linha desmarcada e outra com a categoria trocada, a pessoa volta ao Arquivo e troca a conta para Itaú. A página lê o arquivo de novo com a conta nova, mantém a marcação e a categoria de cada linha (pelo número da linha) e aplica as possíveis duplicadas da conta Itaú (FR-017). De volta à Conferência, por "Avançar" ou pelo nome do passo no alto, o alto da prévia diz "extrato.txt · Conta Itaú".
- **33. Voltar com ajustes feitos**: com a categoria de uma linha trocada, o Arquivo e a Leitura mostram "Mudar o arquivo, o layout ou a definição descarta os ajustes da Conferência.". Sem nenhum ajuste, o aviso não aparece.

### Importar e sair

- **9. Importar**: "Importar 297 transações" abre a confirmação "Importar 297 transações na conta Nubank?", com o total de entradas, o de saídas e "1 linha inválida fica de fora.". Confirmada, a página registra as selecionadas num só lote, vai para `/transactions?accountId=<conta>` e mostra "297 transações importadas.".
- **10. Recusa da API**: se a API recusar o lote por itens inválidos, nada é registrado, a prévia continua como estava e cada linha recusada mostra, como aviso, o motivo que a API deu (por exemplo, "Categoria não encontrada.", se ela foi excluída noutra aba).
- **11. Falha**: se a API falhar ou não responder, a página mostra a mensagem da API ou "Não foi possível importar as transações." com "Fechar", a prévia continua, e a página lê o arquivo de novo com a conta antes de deixar importar outra vez: se o lote tiver sido registrado apesar da falha, as linhas aparecem como possíveis duplicadas, desmarcadas.
- **12. Sair**: o menu, "Layouts" ou o "Voltar" do navegador com um arquivo escolhido pergunta "Descartar a importação?" antes de sair; fechar ou recarregar a aba usa o aviso do próprio navegador. Durante o envio, a pergunta é "Sair da importação?" (FR-068): quem sai continua na página que escolheu e lê ali "297 transações importadas.".

### Casos-limite

- **Arquivo**
  - Escolher de novo o mesmo arquivo, depois de corrigi-lo fora, lê o arquivo de novo. Um arquivo alterado ou apagado depois de escolhido pode não ser lido de novo: a leitura falha como no FR-033, e escolher o arquivo de novo resolve.
  - Um extrato que só tem data e valor não pode ser importado. É consequência da regra da API, e a página não oferece um texto fixo como descrição.
  - Duas linhas iguais no arquivo são duas transações: nenhuma é duplicada da outra.
  - O início do arquivo, as descrições, os nomes dos layouts e as mensagens da API aparecem como texto, nunca como marcação.
- **Listas**
  - Uma conta ou categoria excluída noutra aba continua na escolha até a página ser aberta de novo. A leitura com uma conta inexistente não aponta duplicadas e não é erro; a importação é recusada (cenário 10), e a pessoa escolhe outra; e salvar o layout com ela é recusado, com "Conta não encontrada." ou "Categoria não encontrada.".
  - Um layout excluído noutra aba continua no campo "Layout" até a página ser aberta de novo, e a leitura com ele funciona (a definição vai na leitura); "Salvar alterações" é recusado com "Layout de importação não encontrado.".
  - Layouts com o mesmo nome aparecem todos, na ordem da API.
  - Na página de layouts, uma conta ou categoria padrão que não está nas listas carregadas (excluída depois) aparece vazia na lista e como "Nenhuma" no "Editar layout".
- **Passos**
  - Descartar as alterações (FR-036) de um layout sem conta ou sem categoria padrão esvazia esse campo, e a importação volta ao Arquivo, com a mensagem do FR-052 no campo.
  - Uma falha ao recarregar os layouts depois de salvar um troca os passos pelo erro das listas (FR-026); "Tentar de novo" traz de volta o mesmo passo, com tudo o que estava escolhido.
  - Trocar de passo durante a pausa ou a leitura da definição não a interrompe: ela segue e vale ao terminar.
- **Saída**
  - Escolher "Importação" no menu com a importação aberta não a reabre nem descarta o arquivo escolhido.
  - Recusado o descarte, a importação continua aberta, com o mesmo endereço e "Importação" marcado.
  - O "Voltar" do navegador sai da importação, com a confirmação do FR-023, e não volta um passo.

## Requisitos

### Acesso

- **FR-001**: A página de transações DEVE ter a ação "Importar", que abre a importação em `/import`.
- **FR-047**: O menu lateral DEVE ter o item "Importação", com um ícone de envio de arquivo, entre "Transações" e "Categorias", que abre a importação. O item DEVE ficar marcado como página atual na importação e na página de layouts, e "Transações" não.
- **FR-048**: A importação DEVE ficar em `/import`, carregada só quando aberta, e a página "Layouts de importação" em `/import/layouts`. "Layouts", no cabeçalho da importação, DEVE abrir a página de layouts; a ação "Importar" dela, o link da lista vazia (FR-041) e o botão "Importar" da página de transações (FR-001) DEVEM abrir `/import`.
- **FR-049**: Os endereços antigos, `/transactions/import` e `/transactions/import/layouts`, DEVEM abrir os atuais, mantendo os parâmetros do endereço (como a página e o tamanho da lista de layouts), com o endereço atual na barra do navegador e sem deixar o antigo no histórico: "Voltar" leva à página de antes dele.

### Passos

- **FR-051**: A importação DEVE ser um passo a passo horizontal com "Arquivo", "Leitura" e "Conferência", nesta ordem, que começa no Arquivo e mostra só o conteúdo do passo aberto:
  - **Arquivo**: a escolha do arquivo, com o nome ou a recusa dele, e os campos "Layout", "Conta" e "Categoria padrão", com as dicas do FR-030;
  - **Leitura**: o início do arquivo (FR-029), a definição de leitura (FR-027 e FR-028), as ações do layout (FR-035 e FR-036) e o estado da leitura (FR-055);
  - **Conferência**: o arquivo e a conta, só para leitura ("extrato.txt · Conta Nubank"), a prévia, com o filtro, o total e o andamento ou a falha da verificação das duplicadas (FR-032), e "Importar N transações".

  Os estados das listas (carregando, falha e sem conta ou categoria cadastrada) aparecem no lugar dos passos.
- **FR-052**: O Arquivo e a Leitura DEVEM ter "Avançar", e a Leitura e a Conferência, "Voltar". O Arquivo está concluído com um arquivo aceito, um layout ou "Nova definição", a conta e a categoria padrão. Tentar sair dele antes disso, por "Avançar" ou pelo alto, NÃO DEVE mudar de passo e DEVE mostrar o que falta no próprio campo: "Escolha um arquivo.", "Informe o layout.", "Informe a conta." e "Informe a categoria padrão.". A Leitura está concluída com a definição válida e a leitura dela terminada, sem falha, mesmo sem nenhuma linha válida (os motivos aparecem na Conferência); a leitura pela conta (FR-032) não a desfaz. Enquanto a Leitura não está concluída, o "Avançar" dela DEVE ficar desabilitado, com o motivo ao lado (FR-055).
- **FR-053**: O nome de um passo, no alto, DEVE abri-lo quando todos os passos antes dele estão concluídos, e a Conferência só depois de a Leitura ter sido aberta com o arquivo e o layout em uso: escolher um arquivo, mesmo o já escolhido, um layout ou "Nova definição" pede passar por ela de novo; salvar um layout (FR-037), não. Um passo com outro não concluído antes dele NÃO DEVE abrir.
- **FR-054**: Trocar de passo NÃO DEVE ler o arquivo nem mudar nada do que foi escolhido: o arquivo, o layout, a definição e o painel dela aberto ou fechado, a conta, a categoria, as marcações, as categorias das linhas, o filtro e a página da prévia. Se descartar as alterações do layout deixar a conta ou a categoria vazia, a importação DEVE voltar ao Arquivo.
- **FR-056**: O cabeçalho da página DEVE ter só "Layouts": a importação NÃO DEVE ter "Cancelar", e sai-se dela pelo menu, como de qualquer seção. "Importar N transações" DEVE ficar na Conferência, nas condições do FR-018.
- **FR-058**: Depois que a pessoa marca ou desmarca uma linha ou troca a categoria de uma, o Arquivo e a Leitura DEVEM mostrar "Mudar o arquivo, o layout ou a definição descarta os ajustes da Conferência.", até uma leitura que os descarte. O aviso não pede resposta.
- **FR-059**: As ações do passo ("Voltar", "Avançar" e "Importar N transações"), o estado da leitura e os nomes dos passos DEVEM ficar à vista: só o conteúdo do passo rola. Na Conferência, rolam só as linhas; o filtro, o total e o paginador também ficam à vista (`docs/design.md`, "Layout"). Numa janela baixa, em que não caibam cinco linhas, a página toda rola.

### Arquivo, conta e categoria

- **FR-033**: A escolha do arquivo DEVE oferecer arquivos `.csv` e `.txt`. Um arquivo com mais de 5 MB DEVE ser recusado antes de ir à API, com "O arquivo passa de 5 MB.": o arquivo anterior, o início e a prévia saem, e o layout e a definição continuam. Numa leitura que descarta a prévia (FR-031), uma recusa da API (400) DEVE mostrar a mensagem dela na Leitura (FR-055), mantendo o arquivo e a definição, e outra falha, "Não foi possível ler o arquivo." com "Tentar de novo".
- **FR-026**: A importação DEVE ter o campo "Layout", com "Nova definição" e os layouts salvos, na ordem da API. Ele começa em "Nova definição" quando não há layouts salvos, e vazio quando há. Os layouts são carregados inteiros (todas as páginas), junto com as contas e as categorias e no mesmo estado de carregamento e de falha, com a mensagem "Não foi possível carregar as contas, as categorias e os layouts." e "Tentar de novo".
- **FR-015**: A página DEVE pedir a conta, uma para o arquivo todo, e a categoria padrão, entre todas as cadastradas. Sem nenhuma conta ou nenhuma categoria cadastrada, DEVE dizer "Cadastre uma conta antes de importar." ou "Cadastre uma categoria antes de importar.", com um link para a página de cada uma.
- **FR-030**: Escolher um layout DEVE trocar a definição pela dele e preencher a conta e a categoria padrão com os padrões dele. Um padrão vazio mantém o que a pessoa escolheu (FR-069); com o campo vazio, a página DEVE mostrar a dica "Este layout não tem conta padrão." ou "Este layout não tem categoria padrão.", inclusive antes da mensagem do FR-052, quando ela aparece ("Este layout não tem conta padrão. Informe a conta."). Escolher "Nova definição" volta a definição aos valores iniciais e também mantém o que a pessoa escolheu.
- **FR-069**: Ao escolher no campo "Layout" outro layout ou "Nova definição", a conta da tela igual à padrão do layout de que se sai DEVE sair com ele: o campo fica com a padrão do layout novo ou, sem ela, vazio. Uma conta diferente, que a pessoa escolheu no lugar da padrão, continua. A categoria padrão segue a mesma regra, em separado. A comparação é pelos valores, como no FR-036, com o layout como está salvo na hora da troca: uma conta escolhida à mão que é também a padrão dele sai do mesmo jeito. Uma escolha que a padrão de um layout substituiu não volta. Salvar um layout segue o FR-037 e não muda os campos.

### Definição de leitura

- **FR-029**: Na Leitura, com um arquivo escolhido, a página DEVE mostrar o início do arquivo: as 20 primeiras linhas (todas, se forem menos), cada uma com o número que a API dá a ela (a partir de 1, com as quebras CRLF, LF e CR), como texto e com os mesmos acentos que a leitura na API dá ao arquivo, em UTF-8 e em Windows-1252. É só exibição: não separa colunas nem trata aspas. A tabulação aparece como "→", numa cor mais fraca, e uma linha com mais de 300 caracteres aparece cortada, com "…". Um início com caracteres que a API não aceita num texto (como os de um `.xlsx`) não é exibido; um problema que só a API acha (depois da linha 20, por exemplo) aparece na recusa dela (FR-033), com o início na tela.
- **FR-027**: Na Leitura, com um arquivo escolhido e um layout ou "Nova definição" no campo "Layout", a página DEVE mostrar a definição de leitura: o separador ("Ponto e vírgula", "Vírgula", "Tabulação", "Barra vertical" ou "Outro", com um campo de um caractere), as linhas a ignorar (de 0 a 100), "O arquivo tem cabeçalho", o número de colunas (FR-067), a coluna e o formato da data ("Dia/mês/ano", "Mês/dia/ano" ou "Ano/mês/dia"), a coluna e o formato do valor ("1.234,56" ou "1,234.56"), a coluna da descrição e "Inverter o sinal dos valores". "Nova definição" começa aberta, com os valores iniciais: ponto e vírgula, nenhuma linha a ignorar, sem cabeçalho, 3 colunas, a data na coluna 1 como dia/mês/ano, a descrição na 2, o valor na 3 como "1.234,56" e sem inverter o sinal. Um layout salvo traz a definição dele, fechada, e a pessoa pode abri-la.
- **FR-028**: A definição DEVE seguir as regras da [definição de leitura da API](../../../../back/docs/dominio/layout-de-importacao.md), com o erro no próprio campo, e só vai à API quando válida: cada coluna entre 1 e o número de colunas; uma coluna por papel, e escolher para um papel a coluna de outro a tira do outro, que fica sem coluna, com a definição inválida e "Informe a coluna da data.", "Informe a coluna do valor." ou "Informe a coluna da descrição."; e, em "Outro", um só caractere (um ponto de código) que não seja letra, algarismo, espaço, aspas nem caractere de controle.
- **FR-061**: A definição de leitura DEVE exigir a coluna da descrição, na importação e em "Editar layout", como exige a da data e a do valor: não há opção para ficar sem ela.
- **FR-067**: O número de colunas DEVE ser de 3 a 100, uma para cada campo obrigatório. Fora disso, a definição fica inválida, com "Informe de 3 a 100 colunas: data, valor e descrição." no campo.

### Leitura pela API

- **FR-031**: Com um arquivo e uma definição válida, a página DEVE ler o arquivo na API (`POST api/imports/preview`), com a conta escolhida, se houver, e mostrar na prévia as linhas que a API devolve. Ela lê ao escolher o arquivo (mesmo o já escolhido; o layout e a definição em uso continuam), ao escolher um layout ou "Nova definição" e 500 ms depois da última mudança na definição. Cada uma dessas leituras descarta a prévia anterior e os ajustes das linhas e volta a prévia à primeira página, mantendo o filtro. Da primeira mudança na definição até a leitura nova chegar, as marcações, as categorias das linhas e a importação ficam desabilitadas; se, passada a pausa, a definição for igual à da prévia na tela, nada é lido, e a prévia volta a valer com os ajustes. Com a definição inválida, a prévia sai da tela, e a leitura pendente é descartada. Só vale a resposta da última leitura pedida. Escolher a conta durante uma leitura a refaz com a conta, e, durante a pausa, a conta entra na leitura pendente, sem uma leitura a mais.
- **FR-032**: Escolher ou trocar a conta, com uma prévia que tem ao menos uma linha válida, DEVE ler o arquivo de novo com a conta nova e a mesma definição, manter a marcação e a categoria de cada linha, casadas pelo número da linha, e o filtro e a página da prévia, e aplicar as possíveis duplicadas pelo FR-017. Nos FR-017, FR-018 e FR-022, a verificação das duplicadas está concluída quando há uma leitura com o arquivo, a definição e a conta em uso. Uma falha da leitura pela conta (quando ela muda, por "Tentar de novo" ou depois de uma falha da importação) mantém a prévia, deixa a importação desabilitada e mostra a mensagem da API, numa recusa (400), ou "Não foi possível verificar as duplicadas.", com "Tentar de novo". Trocar a categoria padrão NÃO DEVE ler o arquivo. Sem nenhuma linha válida, a página DEVE mostrar "Nenhuma linha válida para importar." e não lê de novo pela conta.
- **FR-055**: A Leitura DEVE mostrar, num só lugar, junto de "Avançar", o estado da leitura: "Lendo o arquivo…", com o indicador; "N linhas lidas." ("1 linha lida."), com ", M inválidas" (", 1 inválida") quando houver; "Corrija a definição de leitura para continuar.", com a definição inválida; ou a mensagem da recusa ou da falha (FR-033), com "Tentar de novo" na falha. Da mudança na definição até a leitura nova começar, o estado anterior continua, e, sem um anterior, aparece "Lendo o arquivo…". As quantidades contam todas as linhas de dados e seguem o formato pt-BR ("2.000 linhas lidas."). O Arquivo não mostra o estado da leitura, que já pode ter começado.

### Prévia

- **FR-013**: A prévia DEVE mostrar cada linha de dados, em páginas, na ordem do arquivo, com o número da linha no arquivo onde ela começa, a marcação, a data, a descrição, o valor (negativo em vermelho), a categoria e a situação: o aviso de uma linha de saldo, de uma possível duplicada ou de uma recusada pela API.
- **FR-034**: Cada linha da prévia DEVE mostrar o que a API devolve. Uma linha inválida aparece desmarcada, sem categoria e sem poder ser marcada, com o motivo da API no lugar da data, da descrição e do valor. Uma linha de saldo, apontada pela API, começa desmarcada, com "Parece uma linha de saldo", e pode ser marcada; uma possível duplicada segue o cenário 6. A data exibida e a enviada são o dia que a API devolve, em qualquer fuso do navegador.
- **FR-011**: Cada linha válida DEVE começar com a categoria padrão e, se não tem aviso (FR-034), marcada, e a pessoa DEVE poder desmarcá-la e trocar a categoria dela. Trocar a categoria padrão DEVE mudar só as linhas cuja categoria não foi trocada uma a uma.
- **FR-014**: A prévia DEVE mostrar "N de M linhas selecionadas" (M conta todas as linhas de dados) e ter um filtro com "Todas", "Selecionadas", "Com aviso" e "Inválidas", cada um com a sua quantidade. O total, o filtro e a marcação geral valem para todas as linhas, e a marcação geral DEVE marcar ou desmarcar só as linhas válidas sem aviso.
- **FR-065**: O aviso de uma possível duplicada DEVE ser sempre "Possível duplicada de: <descrição>".
- **FR-017**: A cada verificação das duplicadas concluída (FR-032), as linhas apontadas DEVEM ficar desmarcadas, mesmo as que a pessoa tinha marcado depois da verificação anterior; as que a verificação anterior desmarcou e que deixaram de ser apontadas DEVEM voltar a ficar marcadas, exceto as linhas de saldo (FR-034); e as demais mantêm a escolha da pessoa. Enquanto a verificação não termina, as marcações e a importação DEVEM ficar desabilitadas.

### Importação

- **FR-018**: "Importar N transações" ("Importar 1 transação") DEVE ficar desabilitado sem conta, sem categoria padrão, sem a verificação das duplicadas concluída (FR-032) ou sem linha selecionada. Ele DEVE pedir confirmação (cenário 9), com a conta, a quantidade, o total de entradas e o de saídas, e só então enviar as linhas selecionadas, na ordem do arquivo, num só lote (`POST api/transactions/batch`), com a data, a descrição, o valor, a categoria da linha e a conta.
- **FR-070**: A confirmação da importação (FR-018) DEVE dizer, depois dos totais, quantas linhas inválidas do arquivo ficam de fora: "1 linha inválida fica de fora." ou "N linhas inválidas ficam de fora.", com o número do filtro "Inválidas" (FR-014), no formato pt-BR. Sem nenhuma, não diz nada. As linhas válidas desmarcadas e as recusadas pela API não entram nessa conta: a prévia já mostra o aviso delas. O aviso do FR-039, se houver, vem abaixo.
- **FR-039**: Com "Nova definição", ou com a definição de um layout alterada e não salva, a confirmação da importação DEVE avisar "A definição de leitura não está salva como layout."; uma diferença só na conta ou na categoria não avisa. Importar não exige salvar.
- **FR-066**: A data de cada linha importada DEVE ir à API só como o dia exibido na prévia (FR-034).
- **FR-019**: Enquanto a API responde à importação, a página NÃO DEVE permitir mudar nada (arquivo, layout, definição, conta, categorias, marcações), salvar o layout, trocar de passo nem importar de novo, e DEVE mostrar que está importando.
- **FR-020**: Com o lote registrado, a página DEVE mostrar "N transações importadas." ("1 transação importada.") e ir para `/transactions?accountId=<conta>`, salvo se a pessoa já saiu ou está saindo (FR-068).
- **FR-021**: Se a API recusar o lote com erros por item (`items[i]`, a i-ésima linha enviada), a página DEVE mostrar cada motivo, como aviso, na linha correspondente e manter a prévia como estava. O aviso sai na próxima importação, ao trocar a categoria da linha (inclusive pela categoria padrão) ou ao trocar a conta. Uma linha recusada pode continuar marcada.
- **FR-022**: Em qualquer outra falha da importação (outros 400, 413, 500 ou sem resposta), a página DEVE mostrar a mensagem da API ou "Não foi possível importar as transações." com "Fechar" e refazer a verificação das duplicadas (FR-032 e FR-017) antes de permitir importar de novo.

### Salvar o layout

- **FR-035**: Com um arquivo escolhido e a definição válida, "Salvar como layout" DEVE abrir o diálogo "Novo layout", com "Nome" (obrigatório, até 100 caracteres, com o contador "N/100"), "Conta padrão" e "Categoria padrão" (opcionais, com "Nenhuma"), estas preenchidas com a conta e a categoria padrão da tela, e criar o layout com a definição em uso. Criado, a página mostra "Layout criado." e o campo "Layout" passa a ele.
- **FR-036**: Com um layout salvo escolhido, a página DEVE mostrar "Alterações não salvas" (FR-057) enquanto a definição, a conta ou a categoria padrão da tela diferirem das do layout. Nesse caso, "Salvar alterações" DEVE abrir o diálogo "Salvar layout", com o nome do layout e a conta e a categoria da tela, e editar o layout; salvo, a página mostra "Layout salvo.". "Salvar como layout" continua disponível, para criar outro a partir dele. "Descartar alterações" DEVE voltar a definição, a conta e a categoria padrão às do layout, inclusive vazias, e ler o arquivo de novo se a prévia na tela não for a dessa definição. Se for, ela volta a valer com os ajustes, a leitura de outra definição, pendente ou em andamento, é descartada, e o arquivo só é lido de novo se a conta voltar a outra (FR-032). A comparação é pelos valores: desfazer as mudanças à mão, ou escrever em "Outro" o caractere de uma das opções do separador, conta como igual. "Salvar alterações" exige, como o FR-035, um arquivo escolhido e a definição válida; "Alterações não salvas" e "Descartar alterações" valem também com a definição inválida.
- **FR-057**: "Alterações não salvas" (FR-036) DEVE dizer o que difere do layout, entre a definição, a conta e a categoria, como em "Alterações não salvas: conta" ou "Alterações não salvas: definição, conta e categoria", porque a conta e a categoria não estão à vista na Leitura.
- **FR-037**: Salvar (FR-035 e FR-036) NÃO DEVE ler o arquivo de novo nem mudar a prévia, os ajustes das linhas, a conta e a categoria da tela; "Salvar alterações" também deixa a definição aberta ou fechada, como estava. O campo "Layout" passa ao layout salvo, com a lista de layouts consultada de novo, e "Alterações não salvas" passa a comparar a tela com o que foi salvo (se o diálogo gravou outra conta ou categoria, o aviso aparece).
- **FR-038**: Os diálogos de layout DEVEM seguir o padrão dos diálogos de criar e editar (`docs/design.md`): enquanto a API responde, os botões ficam desabilitados, com o spinner; numa recusa, o diálogo continua aberto com o que foi digitado e mostra a mensagem da API (como "Conta não encontrada." ou "Layout de importação não encontrado.") ou "Não foi possível salvar o layout.".

### Página de layouts

- **FR-041**: A página DEVE listar os layouts na ordem da API, paginados como as listas (`docs/design.md`, "Listas paginadas"), com "Nome", "Conta padrão" e "Categoria padrão" (no chip da cor delas, ou vazias sem padrão) e as ações "Editar" e "Excluir". Ela carrega as contas e as categorias inteiras, para os nomes e as cores, e tem os estados de uma lista: carregando; vazia, com "Nenhum layout salvo. Crie um ao importar um arquivo." e um link para a importação; e com erro em qualquer das três consultas, com "Não foi possível carregar os layouts." e "Tentar de novo".
- **FR-042**: "Editar" DEVE abrir o diálogo "Editar layout", com o nome, a conta e a categoria padrão (com "Nenhuma") e a definição de leitura (FR-027 e FR-028), sem arquivo nem prévia, e editar o layout pelo FR-038; salvo, a página mostra "Layout salvo." e recarrega a lista. "Salvar" com o nome vazio ou a definição inválida não envia nada e leva o foco ao primeiro campo com erro, que pode estar fora da vista.
- **FR-043**: "Excluir" DEVE excluir o layout na hora, sem confirmação, e mostrar "Layout excluído." por 5 s com "Desfazer", que cria o layout de novo com os mesmos dados e mostra "Layout restaurado.". Uma recusa mostra a mensagem da API ou "Não foi possível excluir o layout." ("Não foi possível restaurar o layout.", no "Desfazer"). Enquanto a exclusão de um layout não termina, o "Excluir" dele fica desabilitado, e, enquanto a restauração não termina, um novo "Desfazer" não envia outro pedido.

### Saída, acessibilidade e privacidade

- **FR-023**: Sair da página com um arquivo escolhido, mesmo sem prévia, pelo menu, por "Layouts" ou pelo "Voltar" do navegador, DEVE pedir confirmação ("Descartar a importação?"); fechar ou recarregar a aba DEVE acionar o aviso do navegador. Depois de uma importação registrada, a saída não pede confirmação.
- **FR-068**: Enquanto a API responde à importação, a pergunta da saída DEVE ser "Sair da importação?", com "As transações já foram enviadas, e sair não cancela o registro. O resultado aparece numa mensagem.", "Ficar" e "Sair". Quem sai NÃO DEVE ser levado a outra página pela resposta, que aparece só na mensagem: a do FR-020 ou, numa recusa ou falha, "Não foi possível importar as transações.". Se a resposta chega com a pergunta aberta, ela fecha sozinha: com o lote registrado, a pessoa vai para onde tinha escolhido; numa recusa ou falha, fica na importação, como se não tivesse saído.
- **FR-024**: A marcação e a categoria de cada linha DEVEM ter nomes acessíveis com o número da linha ("Importar a linha 12", "Categoria da linha 12"), e o andamento da verificação das duplicadas e da importação DEVE ser anunciado aos leitores de tela.
- **FR-045**: O início do arquivo DEVE ter o nome acessível "Início do arquivo".
- **FR-060**: Ao trocar de passo, o foco do teclado DEVE ir ao nome do passo aberto, e os textos que os leitores de tela anunciam sobre os passos DEVEM estar em português. O conteúdo dos passos fechados NÃO DEVE receber foco nem ser lido. Com a Leitura aberta, o estado da leitura (FR-055) DEVE ser anunciado ao abrir o passo e a cada mudança; com outro passo aberto, o andamento da leitura não é anunciado.
- **FR-046**: O arquivo DEVE sair do navegador só para a leitura na API (FR-031), e nem ele nem o conteúdo dele (o início exibido e as linhas) DEVEM ser guardados no navegador (armazenamento, endereço, logs).

## Fluxo e estados

A ordem na tela está no FR-051. Os estados que os requisitos não descrevem:

- **Carregando as contas, as categorias e os layouts**: indicador no lugar dos passos.
- **Verificando duplicadas** (troca de conta): indicador sobre a prévia, que continua na tela, com "Verificando possíveis duplicadas…".
- **Importando**: o botão desabilitado, com um spinner, como no "Salvar" dos diálogos.
- **Filtro sem linhas**: "Nenhuma linha nesta situação.".

## Critérios de sucesso

- **SC-003**: Em 100% das importações bem-sucedidas, as transações registradas são exatamente as linhas selecionadas, com a data, a descrição, o valor, a categoria e a conta da prévia.
- **SC-005**: No Chrome atual, na máquina do ambiente de desenvolvimento, com o ambiente completo no ar, a leitura de um arquivo de 2.000 linhas (cerca de 100 KB) termina, com a prévia pronta na Conferência, em até 1 s depois de escolhidos o arquivo e um layout cuja conta padrão tem 10.000 transações registradas, contando a leitura na API, e marcar uma linha, trocar a categoria dela ou trocar o filtro reflete na tela em até 100 ms.
- **SC-006**: Com uma definição válida, escolher o arquivo, escolher um layout ou "Nova definição", escolher ou trocar a conta, "Descartar alterações" quando o FR-036 pede uma leitura e cada pausa de 500 ms depois de mudanças na definição que a deixam diferente da prévia fazem uma única leitura na API cada, e só "Tentar de novo" ou uma falha da importação fazem outra; trocar a categoria padrão, marcar linhas, filtrar, abrir a definição e salvar o layout não fazem nenhuma. Importar faz exatamente uma requisição de registro. Abrir a importação e salvar um layout fazem ⌈L/100⌉ consultas de layouts cada (L layouts salvos; uma só com até 100).
- **SC-007**: Em 100% dos arquivos de teste em UTF-8 e em Windows-1252, os acentos do início do arquivo são iguais aos do arquivo.
- **SC-009**: Em 100% dos casos, um layout salvo e escolhido de novo, na importação ou no "Editar layout", traz exatamente a definição, a conta e a categoria padrão com que foi salvo, menos os padrões excluídos desde então.
- **SC-010**: A partir de qualquer página, a importação abre com um clique no menu.
- **SC-011**: Com um layout salvo que tem conta e categoria padrão, importar um extrato leva seis ações: escolher o arquivo, escolher o layout, "Avançar", "Avançar", "Importar N transações" e confirmar.
- **SC-012**: Trocar de passo não faz nenhuma requisição.
- **SC-013**: 100% das leituras e dos layouts enviados à API pela página têm a coluna da descrição.
- **SC-015**: Em 100% das trocas de layout, a conta da tela é a padrão do layout escolhido ou, sem ela, a que já estava na tela, se não era a padrão do layout de que se saiu; senão, o campo fica vazio. O mesmo vale para a categoria padrão.

## Fora de escopo

- **Arquivos**: outros formatos (OFX, XLSX, PDF) e codificações (UTF-16), colunas separadas de débito e crédito, valores com D/C ou sinal no fim, descrição montada com várias colunas e uma descrição fixa para arquivos sem essa coluna.
- **Leitura**: sugerir o layout, o separador, o cabeçalho ou as colunas pelo conteúdo do arquivo (pode virar uma feature própria); mostrar linhas já interpretadas na Leitura, porque elas ficam na Conferência; e mostrar o texto de uma linha inválida que não está no início do arquivo.
- **Prévia**: editar a data, a descrição ou o valor de uma linha (o arquivo é corrigido fora e escolhido de novo) e sugerir categorias pela descrição.
- **Importação**: importar mais de 2.000 transações de uma vez, em vários lotes; criar contas ou categorias pela importação; desfazer uma importação; e proteger contra a mesma importação feita ao mesmo tempo em duas abas, ou com a verificação desatualizada por transações lançadas noutra aba depois dela: a verificação não é refeita antes de importar.
- **Layouts**: criar layouts na página de layouts (só na importação, com o arquivo à vista), duplicá-los, lembrar o último layout usado, avisar ao trocar de layout com alterações não salvas no anterior e tratar um layout sem a coluna da descrição, que só existiria se fosse gravado por fora da API.
- **Passos**: o passo no endereço da página, para voltar a ele pelo navegador ou por um link (o arquivo não fica guardado, e um link para a Leitura ou a Conferência não teria o que mostrar), e telas estreitas, com os passos na vertical.
- Mudanças no back.
