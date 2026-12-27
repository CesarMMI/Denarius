# Importação de transações

## Objetivo

Lançar de uma vez as transações de um extrato, em vez de digitá-las uma a uma. A pessoa escolhe um arquivo CSV exportado do banco ou de uma planilha, diz quais colunas são a data, a descrição e o valor, escolhe a conta e uma categoria padrão, confere a prévia, deixa de fora o que não quer (em especial as transações que parecem já registradas) e importa tudo numa só operação. A página consome só o que o back já oferece ([back 006](../../../../back/docs/features/006-importacao-de-transacoes/spec.md), [contrato de lotes 1.0.0](../../../../back/docs/features/006-importacao-de-transacoes/contracts/transaction-batch-api.yaml), [`back/docs/api.md`](../../../../back/docs/api.md)) e não muda o back: a API recebe os itens prontos, e ler o arquivo é do front.

## Cenários

Exemplo: o arquivo `extrato.csv`, separado por `;`, com duas linhas de agência e conta, o cabeçalho `Data;Histórico;Valor` e 300 linhas como `05/11/2026;PADARIA SÃO JOÃO;-42,90`, entre elas `04/11/2026;SALDO ANTERIOR;1.500,00`.

1. **Abrir**: na página de transações, o botão "Importar" abre `/transactions/import`, com o título "Importar transações" e só o campo para escolher o arquivo.
2. **Ler o arquivo**: ao escolher `extrato.csv`, a página reconhece a linha 3 como cabeçalho, sugere "Data" → data, "Histórico" → descrição e "Valor" → valor e o formato "1.234,56", e mostra a prévia com as 300 linhas, cada uma com o número da sua linha no arquivo. A pessoa pode escolher outra linha como cabeçalho, trocar as colunas e o formato; a descrição pode ficar sem coluna.
3. **Conta e categoria**: a conta e a categoria padrão começam vazias, e as duas são obrigatórias para importar. As linhas mostram a categoria padrão assim que ela é escolhida.
4. **Ajustar a prévia**: a pessoa troca a categoria de uma linha e desmarca outra. O total mostra "297 de 300 linhas selecionadas" e o botão, "Importar 297 transações". Trocar depois a categoria padrão muda só as linhas cuja categoria ela não trocou.
5. **Linha de saldo**: "SALDO ANTERIOR" começa desmarcada, com o aviso "Parece uma linha de saldo", e pode ser marcada.
6. **Possíveis duplicadas**: com a conta escolhida, a página verifica as linhas na API. A linha `05/11/2026; −42,90`, que coincide com a transação já registrada "Padaria" na mesma conta, fica desmarcada, com o aviso "Possível duplicada de: Padaria" (ou "Possível duplicada de uma transação sem descrição"), e pode ser marcada. Trocar a conta verifica de novo.
7. **Achar as linhas**: o filtro da prévia mostra "Todas (300)", "Selecionadas (297)", "Com aviso (2)" ou "Inválidas (1)".
8. **Linhas inválidas**: uma linha com problema aparece desmarcada, sem poder ser marcada, com o primeiro motivo desta ordem: "Linha incompleta", "Linha com colunas a mais", "Data inválida" (inclusive vazia), "Valor inválido" (inclusive vazio), "Valor zero", "Valor com mais de duas casas decimais", "Valor acima do limite" e "Descrição com mais de 255 caracteres".
9. **Importar**: "Importar 297 transações" abre a confirmação "Importar 297 transações na conta Nubank?", com o total de entradas, o de saídas e "1 linha inválida fica de fora.". Confirmada, a página registra as selecionadas num só lote, vai para `/transactions?accountId=<conta>` e mostra "297 transações importadas.".
10. **Recusa da API**: se a API recusar o lote por itens inválidos, nada é registrado, a prévia continua como estava e cada linha recusada mostra, como aviso, o motivo que a API deu (por exemplo, "Categoria não encontrada.", se ela foi excluída noutra aba).
11. **Falha**: se a API falhar ou não responder, a página mostra a mensagem da API ou "Não foi possível importar as transações." com "Fechar", a prévia continua, e a página verifica as duplicadas de novo antes de deixar importar outra vez: se o lote tiver sido registrado apesar da falha, as linhas aparecem como possíveis duplicadas, desmarcadas.
12. **Sair**: "Cancelar", o menu ou o "Voltar" do navegador com uma prévia na tela pergunta "Descartar a importação?" antes de sair; fechar ou recarregar a aba usa o aviso do próprio navegador. Durante o envio, a pergunta é "Sair da importação?" (FR-068): quem sai continua na página que escolheu e lê ali "297 transações importadas.".
13. **Arquivo recusado**: a página recusa o arquivo, mostra o motivo e continua na escolha do arquivo, conferindo nesta ordem: se ele tem mais de 5 MB ("O arquivo passa de 5 MB."), não é um texto legível, como um `.xlsx` ou um `.pdf` ("Não foi possível ler o arquivo. Escolha um arquivo CSV."), não tem nenhuma linha com duas colunas ou mais ("O arquivo precisa ter ao menos duas colunas, a data e o valor."), tem aspas que não fecham ("O arquivo tem aspas sem fechamento na linha N.", com a linha onde elas abrem), não tem linhas de dados ("O arquivo não tem transações.") ou tem mais de 2.000 ("O arquivo tem mais de 2.000 transações. Exporte um período menor.").

**Casos-limite**
- Linhas em branco e linhas só com separadores (`;;;`) são ignoradas e não contam no limite de 2.000. As linhas antes do cabeçalho também não contam.
- Um campo entre aspas pode conter o separador, quebras de linha e aspas duplicadas (`""`). Uma aspa no meio de um campo sem aspas é texto.
- Escolher de novo o mesmo arquivo, depois de corrigi-lo fora, lê o arquivo de novo.
- Duas linhas iguais no arquivo são duas transações: nenhuma é duplicada da outra.
- Datas no formato mm/dd/aaaa são lidas como dd/mm/aaaa (as de dia acima de 12 ficam inválidas), e anos com dois algarismos são inválidos.
- Uma categoria ou conta excluída noutra aba continua na escolha até a página ser aberta de novo; a API recusa o lote, e a pessoa escolhe outra (cenário 10).
- Nomes de colunas, descrições e mensagens aparecem como texto, nunca como marcação.

## Requisitos

### Arquivo

- **FR-001**: A página de transações DEVE ter a ação "Importar", que abre a importação em `/transactions/import`.
- **FR-002**: A importação DEVE aceitar um arquivo de texto de até 5 MB, em UTF-8 (com ou sem BOM) ou Windows-1252, com os acentos certos nos dois, e recusar os demais pelo cenário 13, sem mostrar a prévia. O arquivo é lido como UTF-8 se for UTF-8 válido, e como Windows-1252 se não for; não é legível se tiver o caractere nulo ou outros caracteres de controle além da tabulação e das quebras de linha (o que recusa `.xlsx`, `.pdf` e UTF-16). Escolher um arquivo, mesmo o já escolhido, DEVE lê-lo de novo e descartar a prévia anterior com os ajustes.
- **FR-003**: Um separador DEVE valer para o arquivo todo: o da linha `sep=` do Excel, se o arquivo começar com ela; sem ela, o primeiro de `;`, tabulação e `,` com o qual se encontra um cabeçalho com data e valor sugeridos (FR-004); sem nenhum, o primeiro deles que aparece na primeira linha não vazia. Trocar o cabeçalho não muda o separador. A leitura DEVE tratar campos entre aspas como nos casos-limite. Aspas sem fechamento até o fim do arquivo recusam o arquivo (cenário 13).
- **FR-004**: O cabeçalho DEVE ser, entre as 20 primeiras linhas não vazias, a primeira com uma coluna sugerida como data e outra como valor (FR-005) ou, sem nenhuma, a primeira com duas colunas ou mais. A pessoa DEVE poder escolher outra dessas 20 linhas, com duas colunas ou mais, como cabeçalho. As linhas de dados são as que vêm depois do cabeçalho, de 1 a 2.000 (cenário 13).
- **FR-005**: A página DEVE pedir a coluna da data e a do valor (obrigatórias) e a da descrição (opcional), sugerindo a primeira coluna cujo nome, sem distinguir maiúsculas nem acentos, começa com "data" ou "date" (data), "descricao", "historico", "lancamento" ou "description" (descrição) e "valor", "amount" ou "value" (valor). Uma coluna sem nome aparece como "Coluna N", e um nome repetido ganha "(coluna N)". Uma coluna DEVE ter um só papel: escolhê-la para um papel a tira do outro.
- **FR-006**: Trocar o cabeçalho, as colunas ou o formato do valor DEVE ler as linhas de novo e descartar os ajustes delas (FR-010 e FR-011).

### Linhas

- **FR-007**: A data DEVE ser lida como `d/m/aaaa` (com ou sem zeros) ou `aaaa-mm-dd`, ignorando o que vier depois dela, separado por espaço ou `T` (hora). É inválida uma data que não existe (31/02) ou com o ano fora de 1900 a 2999. O dia enviado à API DEVE ser exatamente o do arquivo, em qualquer fuso do navegador.
- **FR-008**: A página DEVE pedir o formato do valor, "1.234,56" ou "1,234.56", sugerindo o primeiro em que todos os valores preenchidos da coluna são válidos ("1.234,56" quando os dois servem ou nenhum serve). O separador de milhar só vale em grupos de três algarismos (com "1.234,56", `42.90` é inválido). O valor DEVE aceitar `+` ou `-` antes ou depois de `R$`, parênteses como negativo e espaços (inclusive o espaço não separável) em volta de `R$`; e DEVE seguir as regras do valor de uma transação: diferente de zero, com no máximo duas casas decimais e até 13 algarismos inteiros, conferidas no texto do valor, sem arredondar. Negativo é saída; positivo, entrada. Outras formas (`42,90-`, `42,90 D`) são "Valor inválido".
- **FR-009**: A descrição DEVE ter as quebras de linha, as tabulações e os demais caracteres de controle trocados por espaço e os espaços das pontas removidos; vazia, a transação fica sem descrição; com mais de 255 caracteres, a linha é inválida.
- **FR-010**: Uma linha com menos campos que o cabeçalho, ou com campos a mais preenchidos, DEVE ser inválida; campos a mais vazios são ignorados. Cada linha inválida DEVE mostrar o primeiro motivo, na ordem do cenário 8, ficar desmarcada e não poder ser marcada.
- **FR-011**: Cada linha válida DEVE começar marcada e com a categoria padrão, e a pessoa DEVE poder desmarcá-la e trocar a categoria dela. Trocar a categoria padrão DEVE mudar só as linhas cuja categoria não foi trocada uma a uma.
- **FR-012**: Uma linha válida cuja descrição começa com "SALDO" ou "S A L D O", sem distinguir maiúsculas, DEVE começar desmarcada, com o aviso "Parece uma linha de saldo", e poder ser marcada.

### Prévia

- **FR-013**: A prévia DEVE mostrar cada linha de dados (podendo dividi-las em páginas), na ordem do arquivo, com o número da linha no arquivo onde ela começa, a marcação, a data, a descrição, o valor (negativo em vermelho), a categoria e a situação: o motivo de uma inválida ou o aviso de uma linha de saldo, de uma possível duplicada ou de uma recusada pela API.
- **FR-014**: A prévia DEVE mostrar "N de M linhas selecionadas" (M conta todas as linhas de dados) e ter um filtro com "Todas", "Selecionadas", "Com aviso" e "Inválidas", cada um com a sua quantidade. O total, o filtro e a marcação geral valem para todas as linhas, e a marcação geral DEVE marcar ou desmarcar só as linhas válidas sem aviso.
- **FR-015**: A página DEVE pedir a conta, uma para o arquivo todo, e a categoria padrão, entre todas as cadastradas, ambas começando vazias. Sem nenhuma conta ou nenhuma categoria cadastrada, DEVE dizer "Cadastre uma conta antes de importar." ou "Cadastre uma categoria antes de importar.", com um link para a página de cada uma.

### Duplicadas

- **FR-016**: Com a conta escolhida e ao menos uma linha válida, a página DEVE verificar as linhas válidas na API (`POST api/transactions/batch/duplicates`) e mostrar as apontadas como possíveis duplicadas, com a transação com que coincidem (cenário 6). Trocar a conta, ou ler as linhas de novo (FR-006), DEVE refazer a verificação, e só vale o resultado da conta e das linhas em uso. Sem nenhuma linha válida, a página NÃO DEVE verificar e DEVE mostrar "Nenhuma linha válida para importar.".
- **FR-017**: A cada verificação concluída, as linhas apontadas DEVEM ficar desmarcadas, mesmo as que a pessoa tinha marcado depois da verificação anterior; as que a verificação anterior desmarcou e que deixaram de ser apontadas DEVEM voltar a ficar marcadas, exceto as linhas de saldo (FR-012); e as demais mantêm a escolha da pessoa. Enquanto a verificação não termina, as marcações e a importação DEVEM ficar desabilitadas. Se ela falhar, a página DEVE mostrar "Não foi possível verificar as duplicadas." com "Tentar de novo", e a importação continua desabilitada.

### Importação

- **FR-018**: "Importar N transações" ("Importar 1 transação") DEVE ficar desabilitado sem conta, sem categoria padrão, sem verificação concluída ou sem linha selecionada. Ele DEVE pedir confirmação (cenário 9), com a conta, a quantidade, o total de entradas e o de saídas, e só então enviar as linhas selecionadas, na ordem do arquivo, num só lote (`POST api/transactions/batch`), com a data, a descrição, o valor, a categoria da linha e a conta.
- **FR-070**: A confirmação da importação (FR-018) DEVE dizer, depois dos totais, quantas linhas inválidas do arquivo ficam de fora: "1 linha inválida fica de fora." ou "N linhas inválidas ficam de fora.", com o número do filtro "Inválidas" (FR-014), no formato pt-BR. Sem nenhuma, não diz nada. As linhas válidas desmarcadas e as recusadas pela API não entram nessa conta: a prévia já mostra o aviso delas. O aviso do FR-039, se houver, vem abaixo.
- **FR-019**: Enquanto a API responde à importação, a página NÃO DEVE permitir mudar nada (arquivo, cabeçalho, colunas, formato, conta, categorias, marcações) nem importar de novo, e DEVE mostrar que está importando.
- **FR-020**: Com o lote registrado, a página DEVE mostrar "N transações importadas." ("1 transação importada.") e ir para `/transactions?accountId=<conta>`, salvo se a pessoa já saiu ou está saindo (FR-068).
- **FR-021**: Se a API recusar o lote com erros por item (`items[i]`, a i-ésima linha enviada), a página DEVE mostrar cada motivo, como aviso, na linha correspondente e manter a prévia como estava. O aviso sai na próxima importação, ao trocar a categoria da linha (inclusive pela categoria padrão) ou ao trocar a conta. Uma linha recusada pode continuar marcada.
- **FR-022**: Em qualquer outra falha da importação (outros 400, 413, 500 ou sem resposta), a página DEVE mostrar a mensagem da API ou "Não foi possível importar as transações." com "Fechar" e refazer a verificação (FR-016 e FR-017) antes de permitir importar de novo.

### Saída, acessibilidade e privacidade

- **FR-023**: Sair da página com uma prévia na tela, por "Cancelar", pelo menu ou pelo "Voltar" do navegador, DEVE pedir confirmação ("Descartar a importação?"); fechar ou recarregar a aba DEVE acionar o aviso do navegador. Depois de uma importação registrada, a saída não pede confirmação. "Cancelar" volta a `/transactions`.
- **FR-068**: Enquanto a API responde à importação, a pergunta da saída DEVE ser "Sair da importação?", com "As transações já foram enviadas, e sair não cancela o registro. O resultado aparece numa mensagem.", "Ficar" e "Sair". Quem sai NÃO DEVE ser levado a outra página pela resposta, que aparece só na mensagem: a do FR-020 ou, numa recusa ou falha, "Não foi possível importar as transações.". Se a resposta chega com a pergunta aberta, ela fecha sozinha: com o lote registrado, a pessoa vai para onde tinha escolhido; numa recusa ou falha, fica na importação, como se não tivesse saído.
- **FR-024**: A marcação e a categoria de cada linha DEVEM ter nomes acessíveis com o número da linha ("Importar a linha 12", "Categoria da linha 12"), e o andamento da verificação e da importação DEVE ser anunciado aos leitores de tela.
- **FR-025**: O conteúdo do arquivo NÃO DEVE sair do navegador, exceto os campos das linhas enviados à API pelo FR-016 e pelo FR-018, nem ser guardado (armazenamento do navegador, endereço, logs).

## Fluxo e estados

Uma página só, de cima para baixo: o arquivo; o cabeçalho, as colunas e o formato do valor; a conta e a categoria padrão; a prévia com o filtro, o total selecionado e a ação "Importar N transações"; e "Cancelar". Tudo depois do arquivo aparece só quando um arquivo foi lido.

- **Carregando contas e categorias**: indicador no lugar dos campos; na falha, "Não foi possível carregar as contas e as categorias." com "Tentar de novo".
- **Verificando duplicadas**: indicador sobre a prévia, com "Verificando possíveis duplicadas…".
- **Importando**: o botão desabilitado, com um spinner, como no "Salvar" dos diálogos.
- **Filtro sem linhas**: "Nenhuma linha nesta situação.".

## Critérios de sucesso

- **SC-001**: No Chrome atual, na máquina do ambiente de desenvolvimento, a prévia de um arquivo de 2.000 linhas aparece em até 1 s depois da escolha do arquivo (sem contar a verificação na API), e marcar uma linha, trocar a categoria dela ou trocar o filtro reflete na tela em até 100 ms.
- **SC-002**: Importar faz exatamente uma requisição de registro. Cada leitura das linhas ou troca de conta, com conta escolhida e alguma linha válida, faz uma única verificação de duplicadas, e só "Tentar de novo" ou uma falha da importação fazem outra.
- **SC-003**: Em 100% das importações bem-sucedidas, as transações registradas são exatamente as linhas selecionadas, com a data, a descrição, o valor, a categoria e a conta da prévia.
- **SC-004**: Em 100% dos arquivos de teste em UTF-8 e em Windows-1252, os acentos da prévia são iguais aos do arquivo.

## Fora de escopo

- Outros formatos (OFX, XLSX, PDF) e codificações (UTF-16), arquivos sem cabeçalho, colunas separadas de débito e crédito, valores com D/C ou sinal no fim, datas mm/dd/aaaa e inverter o sinal dos valores.
- Editar a data, a descrição ou o valor de uma linha na prévia: o arquivo é corrigido fora e escolhido de novo.
- Importar mais de 2.000 transações de uma vez, em vários lotes.
- Lembrar as colunas de um banco para a próxima vez, sugerir categorias pela descrição, criar contas ou categorias pela importação e desfazer uma importação.
- Proteger contra a mesma importação feita ao mesmo tempo em duas abas, ou com a verificação desatualizada por transações lançadas noutra aba depois dela: a verificação não é refeita antes de importar.
- O back.

## Alteração de 2026-12-13: layouts de importação e leitura pela API

A API passou a ler o arquivo e a guardar layouts de importação ([`back/docs/api.md`](../../../../back/docs/api.md), "Importação", e o OpenAPI da API). Um layout diz como o extrato de um banco é lido (o separador, as linhas a ignorar, o cabeçalho, as colunas da data, da descrição e do valor, os formatos delas e se o sinal é invertido) e tem uma conta e uma categoria padrão, opcionais. A leitura de um arquivo devolve as linhas interpretadas, o motivo de cada inválida, o aviso de saldo e, com uma conta, a possível duplicada de cada linha. A importação deixa de interpretar o arquivo no navegador e passa a usar essa leitura. A pessoa define o layout à mão, uma vez por banco, com o arquivo à vista, e o reaproveita nas importações seguintes: o extrato do mês passa a ser só escolher o arquivo e o layout. Não há detecção do separador, do cabeçalho nem das colunas. O layout é criado e alterado na importação, e editado e excluído também numa página de layouts.

Esta alteração substitui a leitura do arquivo no navegador e a verificação separada das duplicadas: no Objetivo, "diz quais colunas são a data, a descrição e o valor" e a última frase; os cenários 2, 8 e 13, a primeira frase do 3 e, no 1, "só o campo para escolher o arquivo"; os casos-limite 1, 2 e 5; os FR-002 a FR-010, o FR-012, o FR-016 e o FR-025; no FR-013, o motivo de uma inválida na situação; no FR-015, "ambas começando vazias"; no FR-023, "com uma prévia na tela" (FR-044); em "Fluxo e estados", o primeiro parágrafo; os SC-001, SC-002 e SC-004; e, no Fora de escopo, "arquivos sem cabeçalho", "datas mm/dd/aaaa", "inverter o sinal dos valores" e "lembrar as colunas de um banco para a próxima vez". Nos cenários 6 e 11 e nos FR-017, FR-018 e FR-022, a verificação passa a ser a leitura do arquivo com a conta escolhida (FR-032). O resto continua valendo.

### Cenários

Exemplo: o arquivo `extrato.txt`, separado por `;`, sem cabeçalho e sem linhas antes das transações, com 300 linhas como `05/11/2026;PADARIA SÃO JOÃO;-42,90`, entre elas `04/11/2026;SALDO ANTERIOR;1.500,00`; e as contas Nubank e Itaú.

14. **Primeira importação**: sem layouts salvos, a pessoa escolhe `extrato.txt`. O campo "Layout" está em "Nova definição", e a definição de leitura aparece aberta, com os valores iniciais: separador `;`, nenhuma linha a ignorar, sem cabeçalho, 3 colunas, a data na coluna 1 como dia/mês/ano, a descrição na 2, o valor na 3 como "1.234,56" e sem inverter o sinal. O início do arquivo mostra as linhas 1 a 20, numeradas, e a página lê o arquivo na API e mostra a prévia com as 300 linhas.
15. **Ajustar a definição**: a pessoa põe o valor na coluna 2, e a descrição, que estava nela, passa a "Nenhuma". Meio segundo depois da última mudança, a página lê o arquivo de novo, e as linhas aparecem com "Valor inválido.". Ela volta o valor para a coluna 3 e a descrição para a 2, e as linhas voltam a ser válidas; cada leitura nova descarta os ajustes das linhas. Num extrato com duas linhas de agência e conta e o cabeçalho `Data;Histórico;Valor`, ela põe 2 linhas a ignorar e marca "O arquivo tem cabeçalho", e a primeira linha da prévia é a 4.
16. **Salvar como layout**: "Salvar como layout" abre o diálogo "Novo layout", com "Nome", "Conta padrão" e "Categoria padrão", estas duas preenchidas com a conta e a categoria padrão da tela (podem ficar em "Nenhuma"). Salvo como "Nubank", com a conta Nubank e a categoria Outros, a página mostra "Layout criado." e o campo "Layout" passa a "Nubank".
17. **Usar o layout**: no mês seguinte, a pessoa escolhe o arquivo e o layout "Nubank", em qualquer ordem. A conta e a categoria padrão vêm do layout, a definição aparece fechada (pode ser aberta), e uma só leitura traz a prévia já com as possíveis duplicadas na conta Nubank. "Importar 297 transações" e a confirmação bastam.
18. **Padrão vazio**: o layout "Itaú" não tem conta padrão (nunca teve, ou a conta foi excluída). Escolhido com a conta vazia, o campo continua vazio, com a dica "Este layout não tem conta padrão.", e a importação fica desabilitada; com uma conta que a pessoa escolheu, ela continua escolhida; com a conta Nubank trazida pelo layout "Nubank", que estava no campo "Layout", a conta sai, e o campo fica vazio, com a mesma dica (FR-069). Escolhida a conta, a página lê o arquivo de novo com ela e mostra "Alterações não salvas" no layout. Trocar "Nubank" por "Nova definição" também tira a conta e a categoria dele, e os campos ficam vazios, sem dica.
19. **Alterar o layout**: com "Nubank" escolhido, a pessoa marca "Inverter o sinal dos valores". A página mostra "Alterações não salvas" e lê o arquivo de novo. "Salvar alterações" abre o diálogo "Salvar layout", com o nome "Nubank" e a conta e a categoria da tela; salvo, a página mostra "Layout salvo.". Ela também pode importar sem salvar, e a confirmação avisa "A definição de leitura não está salva como layout."; ou voltar ao que está salvo com "Descartar alterações".
20. **Trocar a conta**: com a prévia na tela, uma linha desmarcada e outra com a categoria trocada, a pessoa troca a conta para Itaú. A página lê o arquivo de novo com a conta Itaú, mantém a marcação e a categoria de cada linha (pelo número da linha) e aplica as possíveis duplicadas da conta nova pelo FR-017.
21. **Linha inválida**: a linha 8, `05/11/2026;PADARIA`, aparece desmarcada, sem poder ser marcada e sem categoria, com o motivo da API, "Linha incompleta.", no lugar da data, da descrição e do valor. O filtro "Inválidas" a mostra.
22. **Arquivo recusado**: um arquivo com mais de 5 MB é recusado na hora, com "O arquivo passa de 5 MB.", sem ir à API. Os demais motivos vêm da API (por exemplo, "O arquivo não tem transações.", com linhas a ignorar demais) e aparecem no lugar da prévia; o arquivo e a definição continuam na tela, para a pessoa corrigir a definição ou escolher outro arquivo.
23. **Página de layouts**: "Layouts", no cabeçalho da importação, abre "Layouts de importação" (`/transactions/import/layouts`), com os layouts em ordem de nome: o nome, a conta padrão e a categoria padrão de cada um, e "Editar" e "Excluir". "Editar" abre o diálogo "Editar layout", com o nome, os padrões e a definição de leitura, sem arquivo. "Excluir" exclui na hora e mostra "Layout excluído." com "Desfazer". Sem layouts, a página diz "Nenhum layout salvo. Crie um ao importar um arquivo.", com um link para a importação.

**Casos-limite**
- O separador, as linhas em branco, as aspas, as datas (inclusive mm/dd/aaaa e anos com dois algarismos), os valores e a linha de saldo seguem as regras de leitura da API (`api.md`, "Importação"); a página não as repete.
- Um layout excluído noutra aba continua no campo "Layout" até a página ser aberta de novo, e a leitura com ele funciona (a definição vai na leitura); "Salvar alterações" é recusado com "Layout de importação não encontrado.".
- Uma conta ou categoria padrão excluída noutra aba depois de a página abrir: a leitura com uma conta inexistente não aponta duplicadas e não é erro; a importação é recusada como no cenário 10, e salvar o layout com ela, com "Conta não encontrada." ou "Categoria não encontrada.".
- Layouts com o mesmo nome aparecem todos, na ordem da API.
- Um arquivo com menos de 20 linhas mostra todas no início; uma linha com mais de 300 caracteres aparece cortada, com "…".
- Na página de layouts, uma conta ou categoria padrão que não está nas listas carregadas (excluída depois) aparece vazia na lista e como "Nenhuma" no "Editar layout".
- Um arquivo alterado ou apagado depois de escolhido pode não ser lido de novo: a leitura falha como no FR-033, e escolher o arquivo de novo resolve.
- O início do arquivo, os nomes dos layouts e as mensagens da API aparecem como texto, nunca como marcação.

### Requisitos

#### Layout e definição na importação

- **FR-026**: A importação DEVE ter o campo "Layout", com "Nova definição" e os layouts salvos, na ordem da API. Ele começa em "Nova definição" quando não há layouts salvos, e vazio quando há. Os layouts são carregados inteiros (todas as páginas), junto com as contas e as categorias e no mesmo estado de carregamento e de falha, cuja mensagem passa a ser "Não foi possível carregar as contas, as categorias e os layouts.".
- **FR-027**: Com um arquivo escolhido e um layout ou "Nova definição" no campo "Layout", a página DEVE mostrar a definição de leitura: o separador ("Ponto e vírgula", "Vírgula", "Tabulação", "Barra vertical" ou "Outro", com um campo de um caractere), as linhas a ignorar (de 0 a 100), "O arquivo tem cabeçalho", o número de colunas (de 1 a 100), a coluna e o formato da data ("Dia/mês/ano", "Mês/dia/ano" ou "Ano/mês/dia"), a coluna e o formato do valor ("1.234,56" ou "1,234.56"), a coluna da descrição (ou "Nenhuma") e "Inverter o sinal dos valores". "Nova definição" começa com os valores do cenário 14 e aberta; um layout salvo traz a definição dele, fechada, e a pessoa pode abri-la.
- **FR-028**: A definição DEVE seguir as regras da definição de leitura da API (`api.md`, "Importação"), com o erro no próprio campo, e só vai à API quando válida: cada coluna entre 1 e o número de colunas; uma coluna por papel, e escolher para um papel a coluna de outro a tira do outro (a descrição passa a "Nenhuma"; a data ou o valor ficam sem coluna, e a definição fica inválida, com "Informe a coluna da data." ou "Informe a coluna do valor."); e, em "Outro", um só caractere (um ponto de código) que não seja letra, algarismo, espaço, aspas nem caractere de controle.
- **FR-029**: Com um arquivo escolhido, a página DEVE mostrar o início do arquivo: as 20 primeiras linhas (todas, se forem menos), cada uma com o número que a API dá a ela (a partir de 1, com as quebras CRLF, LF e CR), como texto e com os mesmos acentos que a leitura na API dá ao arquivo, em UTF-8 e em Windows-1252. É só exibição: não separa colunas nem trata aspas. A tabulação aparece como "→", numa cor mais fraca, e uma linha com mais de 300 caracteres aparece cortada, com "…". Um início com caracteres que a API não aceita num texto (como os de um `.xlsx`) não é exibido; um problema que só a API acha (depois da linha 20, por exemplo) aparece na recusa dela (FR-033), com o início na tela.
- **FR-030**: Escolher um layout DEVE trocar a definição pela dele e preencher a conta e a categoria padrão com os padrões dele. Um padrão vazio mantém o que a pessoa escolheu (FR-069); com o campo vazio, a página DEVE mostrar a dica "Este layout não tem conta padrão." ou "Este layout não tem categoria padrão.", inclusive antes da mensagem do FR-052, quando ela aparece ("Este layout não tem conta padrão. Informe a conta."). Escolher "Nova definição" volta a definição aos valores iniciais e também mantém o que a pessoa escolheu.
- **FR-069**: Ao escolher no campo "Layout" outro layout ou "Nova definição", a conta da tela igual à padrão do layout de que se sai DEVE sair com ele: o campo fica com a padrão do layout novo ou, sem ela, vazio. Uma conta diferente, que a pessoa escolheu no lugar da padrão, continua. A categoria padrão segue a mesma regra, em separado. A comparação é pelos valores, como no FR-036, com o layout como está salvo na hora da troca: uma conta escolhida à mão que é também a padrão dele sai do mesmo jeito. Uma escolha que a padrão de um layout substituiu não volta. Salvar um layout segue o FR-037 e não muda os campos.

#### Leitura pela API

- **FR-031**: Com um arquivo e uma definição válida, a página DEVE ler o arquivo na API (`POST api/imports/preview`), com a conta escolhida, se houver, e mostrar na prévia as linhas que a API devolve. Ela lê ao escolher o arquivo (mesmo o já escolhido; o layout e a definição em uso continuam), ao escolher um layout ou "Nova definição" e 500 ms depois da última mudança na definição. Cada uma dessas leituras descarta a prévia anterior e os ajustes das linhas e volta a prévia à primeira página, mantendo o filtro. Da primeira mudança na definição até a leitura nova chegar, as marcações, as categorias das linhas e a importação ficam desabilitadas; se, passada a pausa, a definição for igual à da prévia na tela, nada é lido, e a prévia volta a valer com os ajustes. Com a definição inválida, a prévia sai da tela, e a leitura pendente é descartada. Só vale a resposta da última leitura pedida. Escolher a conta durante uma leitura a refaz com a conta, e, durante a pausa, a conta entra na leitura pendente, sem uma leitura a mais.
- **FR-032**: Escolher ou trocar a conta, com uma prévia que tem ao menos uma linha válida, DEVE ler o arquivo de novo com a conta nova e a mesma definição, manter a marcação e a categoria de cada linha, casadas pelo número da linha, e o filtro e a página da prévia, e aplicar as possíveis duplicadas pelo FR-017. Nos FR-017, FR-018 e FR-022, a verificação concluída é a leitura com o arquivo, a definição e a conta em uso. Uma falha dessa leitura (pela conta, por "Tentar de novo" ou depois de uma falha da importação) mantém a prévia, deixa a importação desabilitada e mostra a mensagem da API, numa recusa (400), ou "Não foi possível verificar as duplicadas.", com "Tentar de novo". Trocar a categoria padrão NÃO DEVE ler o arquivo. Sem nenhuma linha válida, a página DEVE mostrar "Nenhuma linha válida para importar." e não lê de novo pela conta.
- **FR-033**: A escolha do arquivo DEVE oferecer arquivos `.csv` e `.txt`. Um arquivo com mais de 5 MB DEVE ser recusado antes de ir à API, com "O arquivo passa de 5 MB.": o arquivo anterior, o início e a prévia saem, e o layout e a definição continuam. Numa leitura que descarta a prévia (FR-031), uma recusa da API (400) DEVE mostrar a mensagem dela no lugar da prévia, mantendo o arquivo e a definição, e outra falha, "Não foi possível ler o arquivo." com "Tentar de novo".
- **FR-034**: Cada linha da prévia DEVE mostrar o que a API devolve. Uma linha inválida aparece desmarcada, sem categoria e sem poder ser marcada, com o motivo da API no lugar da data, da descrição e do valor. Uma linha de saldo, apontada pela API, começa desmarcada, com "Parece uma linha de saldo", e pode ser marcada; uma possível duplicada segue o cenário 6. A data exibida e a enviada são o dia que a API devolve, em qualquer fuso do navegador.

#### Salvar o layout

- **FR-035**: Com um arquivo escolhido e a definição válida, "Salvar como layout" DEVE abrir o diálogo "Novo layout", com "Nome" (obrigatório, até 100 caracteres, com o contador "N/100"), "Conta padrão" e "Categoria padrão" (opcionais, com "Nenhuma"), estas preenchidas com a conta e a categoria padrão da tela, e criar o layout com a definição em uso. Criado, a página mostra "Layout criado." e o campo "Layout" passa a ele.
- **FR-036**: Com um layout salvo escolhido, a página DEVE mostrar "Alterações não salvas" enquanto a definição, a conta ou a categoria padrão da tela diferirem das do layout. Nesse caso, "Salvar alterações" DEVE abrir o diálogo "Salvar layout", com o nome do layout e a conta e a categoria da tela, e editar o layout; salvo, a página mostra "Layout salvo.". "Salvar como layout" continua disponível, para criar outro a partir dele. "Descartar alterações" DEVE voltar a definição, a conta e a categoria padrão às do layout, inclusive vazias, e ler o arquivo de novo se a definição tinha mudado. A comparação é pelos valores: desfazer as mudanças à mão, ou escrever em "Outro" o caractere de uma das opções do separador, conta como igual. "Salvar alterações" exige, como o FR-035, um arquivo escolhido e a definição válida; "Alterações não salvas" e "Descartar alterações" valem também com a definição inválida.
- **FR-037**: Salvar (FR-035 e FR-036) NÃO DEVE ler o arquivo de novo nem mudar a prévia, os ajustes das linhas, a conta e a categoria da tela. O campo "Layout" passa ao layout salvo, com a lista de layouts consultada de novo, e "Alterações não salvas" passa a comparar a tela com o que foi salvo (se o diálogo gravou outra conta ou categoria, o aviso aparece).
- **FR-038**: Os diálogos de layout DEVEM seguir o padrão dos diálogos de criar e editar (`docs/design.md`): enquanto a API responde, os botões ficam desabilitados, com o spinner; numa recusa, o diálogo continua aberto com o que foi digitado e mostra a mensagem da API (como "Conta não encontrada." ou "Layout de importação não encontrado.") ou "Não foi possível salvar o layout.".
- **FR-039**: Com "Nova definição", ou com a definição de um layout alterada e não salva, a confirmação da importação DEVE avisar "A definição de leitura não está salva como layout."; uma diferença só na conta ou na categoria não avisa. Importar não exige salvar.

#### Página de layouts

- **FR-040**: A importação DEVE ter "Layouts" no cabeçalho, que abre "Layouts de importação" em `/transactions/import/layouts`, com "Transações" marcado no menu e a ação "Importar", que volta a `/transactions/import`.
- **FR-041**: A página DEVE listar os layouts na ordem da API, paginados como as listas (`docs/design.md`, "Listas paginadas"), com "Nome", "Conta padrão" e "Categoria padrão" (no chip da cor delas, ou vazias sem padrão) e as ações "Editar" e "Excluir". Ela carrega as contas e as categorias inteiras, para os nomes e as cores, e tem os estados de uma lista: carregando; vazia, com "Nenhum layout salvo. Crie um ao importar um arquivo." e um link para a importação; e com erro em qualquer das três consultas, com "Não foi possível carregar os layouts." e "Tentar de novo".
- **FR-042**: "Editar" DEVE abrir o diálogo "Editar layout", com o nome, a conta e a categoria padrão (com "Nenhuma") e a definição de leitura (FR-027 e FR-028), sem arquivo nem prévia, e editar o layout pelo FR-038; salvo, a página mostra "Layout salvo." e recarrega a lista.
- **FR-043**: "Excluir" DEVE excluir o layout na hora, sem confirmação, e mostrar "Layout excluído." por 5 s com "Desfazer", que cria o layout de novo com os mesmos dados e mostra "Layout restaurado.". Uma recusa mostra a mensagem da API ou "Não foi possível excluir o layout." ("Não foi possível restaurar o layout.", no "Desfazer"). Enquanto a exclusão de um layout não termina, o "Excluir" dele fica desabilitado, e, enquanto a restauração não termina, um novo "Desfazer" não envia outro pedido.

#### Saída, acessibilidade e privacidade

- **FR-044**: A confirmação de saída (FR-023) DEVE valer com um arquivo escolhido, mesmo sem prévia, inclusive ao abrir a página de layouts. Enquanto a API responde à importação (FR-019), o layout, a definição e as ações de salvar também ficam desabilitados.
- **FR-045**: O andamento da leitura DEVE ser anunciado aos leitores de tela, como o da verificação (FR-024), e o início do arquivo DEVE ter o nome acessível "Início do arquivo".
- **FR-046**: O arquivo DEVE sair do navegador só para a leitura na API (FR-031), e nem ele nem o conteúdo dele (o início exibido e as linhas) DEVEM ser guardados no navegador (armazenamento, endereço, logs).

### Fluxo e estados

Uma página só, de cima para baixo: o arquivo e o campo "Layout", com "Salvar como layout", "Salvar alterações", "Descartar alterações" e "Alterações não salvas" junto dele; a definição de leitura e o início do arquivo; a conta e a categoria padrão; e a prévia. No cabeçalho, "Layouts", "Cancelar" e, com a prévia, "Importar N transações".

- **Arquivo sem layout**: com layouts salvos e o campo "Layout" vazio, o início do arquivo aparece, e no lugar da definição, "Escolha um layout ou \"Nova definição\" para ler o arquivo.".
- **Definição mudada**: até a leitura nova, a prévia continua, com as marcações, as categorias das linhas e a importação desabilitadas.
- **Definição inválida**: no lugar da prévia, "Corrija a definição de leitura para ver a prévia.".
- **Lendo o arquivo**: indicador no lugar da prévia, com "Lendo o arquivo…".
- **Verificando duplicadas** (troca de conta): como hoje, o indicador sobre a prévia, que continua na tela.

### Critérios de sucesso

- **SC-005**: No Chrome atual, na máquina do ambiente de desenvolvimento, com o ambiente completo no ar, a prévia de um arquivo de 2.000 linhas (cerca de 100 KB) aparece em até 1 s depois de escolhidos o arquivo e um layout cuja conta padrão tem 10.000 transações registradas, contando a leitura na API, e marcar uma linha, trocar a categoria dela ou trocar o filtro reflete na tela em até 100 ms.
- **SC-006**: Com uma definição válida, escolher o arquivo, escolher um layout ou "Nova definição", escolher ou trocar a conta, "Descartar alterações" com a definição mudada e cada pausa de 500 ms depois de mudanças na definição que a deixam diferente da prévia fazem uma única leitura na API cada, e só "Tentar de novo" ou uma falha da importação fazem outra; trocar a categoria padrão, marcar linhas, filtrar, abrir a definição e salvar o layout não fazem nenhuma. Importar faz exatamente uma requisição de registro. Abrir a importação e salvar um layout fazem ⌈L/100⌉ consultas de layouts cada (L layouts salvos; uma só com até 100).
- **SC-007**: Em 100% dos arquivos de teste em UTF-8 e em Windows-1252, os acentos do início do arquivo são iguais aos do arquivo.
- **SC-008**: Com um layout salvo que tem conta e categoria padrão, importar um extrato leva quatro ações: escolher o arquivo, escolher o layout, "Importar N transações" e confirmar.
- **SC-009**: Em 100% dos casos, um layout salvo e escolhido de novo, na importação ou no "Editar layout", traz exatamente a definição, a conta e a categoria padrão com que foi salvo, menos os padrões excluídos desde então.
- **SC-015**: Em 100% das trocas de layout, a conta da tela é a padrão do layout escolhido ou, sem ela, a que já estava na tela, se não era a padrão do layout de que se saiu; senão, o campo fica vazio. O mesmo vale para a categoria padrão.

### Fora de escopo

- Sugerir o layout, o separador, o cabeçalho ou as colunas pelo conteúdo do arquivo; pode virar uma feature própria.
- Criar layouts na página de layouts (só na importação, com o arquivo à vista), duplicá-los, lembrar o último layout usado e avisar ao trocar de layout com alterações não salvas no anterior.
- Mostrar o texto de uma linha inválida que não está no início do arquivo.
- Continuam fora: outros formatos e codificações, colunas de débito e crédito, valores com D/C ou sinal no fim e descrição montada com várias colunas.
- Mudanças no back: a página usa só o que a API oferece.

## Alteração de 2026-12-14: Importação no menu lateral

A importação deixa de ser uma página dentro de Transações e passa a ter o seu próprio item, "Importação", no menu lateral. O endereço acompanha o menu: `/import`, e `/import/layouts` para a página de layouts. Os endereços antigos continuam funcionando, porque a pessoa pode tê-los salvo. O botão "Importar" da página de transações continua, como atalho. A importação perde o "Cancelar", que levava de volta a Transações: sai-se dela pelo menu, como de qualquer seção.

Esta alteração substitui `/transactions/import` por `/import` no cenário 1 e no FR-001 e `/transactions/import/layouts` por `/import/layouts` no cenário 23, e o FR-040 inteiro pelos FR-047 e FR-048. Ela tira o "Cancelar" do cenário 12, do FR-023 (inclusive a última frase, "\"Cancelar\" volta a `/transactions`") e, em "Fluxo e estados" da alteração de 2026-12-13, do cabeçalho (FR-050). O resto continua valendo.

### Cenários

24. **Abrir pelo menu**: de qualquer página, a pessoa escolhe "Importação" no menu, entre "Transações" e "Categorias". A importação abre em `/import`, com "Importação" marcado no menu e "Transações" não.
25. **Layouts**: "Layouts", no cabeçalho da importação, abre `/import/layouts`, ainda com "Importação" marcado; a ação "Importar" volta a `/import`.
26. **Atalho**: na página de transações, "Importar" abre `/import`, com "Importação" marcado.
27. **Endereço salvo**: `/transactions/import` abre `/import`, e `/transactions/import/layouts?page=2` abre `/import/layouts?page=2`, já na página 2 da lista.

**Casos-limite**
- Escolher "Importação" no menu com a importação aberta não a reabre nem descarta o arquivo escolhido.
- Sair da importação pelo menu com um arquivo escolhido continua pedindo confirmação (FR-023 e FR-044). Recusado o descarte, a importação continua aberta, com o mesmo endereço e "Importação" marcado.
- Depois de importar, a página continua indo para `/transactions?accountId=<conta>` (cenário 9).

### Requisitos

- **FR-047**: O menu lateral DEVE ter o item "Importação", com um ícone de envio de arquivo, entre "Transações" e "Categorias", que abre a importação. O item DEVE ficar marcado como página atual na importação e na página de layouts, e "Transações" não.
- **FR-048**: A importação DEVE ficar em `/import`, carregada só quando aberta, e a página "Layouts de importação" em `/import/layouts`. "Layouts", no cabeçalho da importação, DEVE abrir a página de layouts; a ação "Importar" dela, o link da lista vazia (FR-041) e o botão "Importar" da página de transações (FR-001) DEVEM abrir `/import`.
- **FR-049**: Os endereços antigos, `/transactions/import` e `/transactions/import/layouts`, DEVEM abrir os novos, mantendo os parâmetros do endereço (como a página e o tamanho da lista de layouts), com o endereço novo na barra do navegador e sem deixar o antigo no histórico: "Voltar" leva à página de antes dele.
- **FR-050**: A importação NÃO DEVE ter "Cancelar". No cabeçalho ficam "Layouts" e, com a prévia, "Importar N transações".

### Critérios de sucesso

- **SC-010**: A partir de qualquer página, a importação abre com um clique no menu.

## Alteração de 2026-12-15: importação em passos

A importação mostra tudo de uma vez, do arquivo à prévia, e fica poluída. Ela passa a ser um passo a passo com três passos, e só o passo aberto aparece: **Arquivo** (o arquivo, o layout, a conta e a categoria padrão), **Leitura** (o início do arquivo, a definição de leitura e as ações do layout) e **Conferência** (a prévia e a importação). O que cada campo faz, as leituras na API e as regras da prévia não mudam.

Esta alteração substitui:

- nos cenários 14, 15, 18, 19 e 20, só o lugar de cada coisa: a conta e a categoria ficam no Arquivo, a definição e "Alterações não salvas" na Leitura, e a prévia na Conferência; no 17, "\"Importar 297 transações\" e a confirmação bastam" (cenário 29); no 22, "no lugar da prévia" (cenário 31);
- em "Fluxo e estados" da alteração de 2026-12-13, o primeiro parágrafo e os estados "Arquivo sem layout", "Definição mudada", "Definição inválida" e "Lendo o arquivo" (FR-051, FR-052 e FR-055);
- no FR-027 e no FR-029, o momento em que a definição e o início do arquivo aparecem: com a Leitura aberta;
- no FR-033, "no lugar da prévia": a recusa e a falha da leitura aparecem na Leitura (FR-055);
- no FR-036, o texto "Alterações não salvas", que passa a dizer o que difere (FR-057);
- no FR-045, o anúncio da leitura (FR-060);
- no FR-050, a última frase: "Importar N transações" passa do cabeçalho da página à Conferência (FR-056);
- o SC-008, pelo SC-011, e, no SC-005, "a prévia de um arquivo de 2.000 linhas (cerca de 100 KB) aparece" por "a leitura de um arquivo de 2.000 linhas (cerca de 100 KB) termina, com a prévia pronta na Conferência,".

O resto continua valendo.

### Cenários

28. **Primeira importação**: sem layouts salvos, a importação abre no Arquivo, com o campo "Layout" em "Nova definição". A pessoa escolhe o `extrato.txt` do cenário 14 e "Avançar", sem a conta nem a categoria: o passo não muda, e os dois campos mostram "Informe a conta." e "Informe a categoria padrão.". Com a conta Nubank e a categoria Outros, "Avançar" abre a Leitura: o início do arquivo, a definição aberta e "300 linhas lidas.". "Avançar" abre a Conferência, com "extrato.txt · Conta Nubank", a prévia, "Voltar" e "Importar 299 transações" (a linha de saldo começa desmarcada).
29. **Importação do mês**: a pessoa escolhe o arquivo e o layout "Nubank", que preenche a conta e a categoria. "Avançar" abre a Leitura, com a definição fechada e "300 linhas lidas, 3 inválidas."; "Avançar" abre a Conferência, e ela importa.
30. **Ajustar a leitura**: na Leitura, a pessoa põe o valor na coluna 2. "Avançar" fica desabilitado até a leitura nova, e o resumo passa a "300 linhas lidas, 300 inválidas.". Com a coluna do valor vazia, o resumo dá lugar a "Corrija a definição de leitura para continuar.", e "Avançar" continua desabilitado.
31. **Arquivo que a API recusa**: na Leitura, a mensagem da API ("O arquivo não tem transações.") aparece no lugar do resumo, e "Avançar" fica desabilitado até a definição ser corrigida ou, em "Voltar", outro arquivo ser escolhido.
32. **Voltar sem perder nada**: na Conferência, com uma linha desmarcada, a pessoa volta ao Arquivo e troca a conta para Itaú. A página lê o arquivo de novo com a conta nova (cenário 20); de volta à Conferência, por "Avançar" ou pelo nome do passo no alto, a linha continua desmarcada, e o alto da prévia diz "extrato.txt · Conta Itaú".
33. **Voltar com ajustes feitos**: com a categoria de uma linha trocada, o Arquivo e a Leitura mostram "Mudar o arquivo, o layout ou a definição descarta os ajustes da Conferência.". Sem nenhum ajuste, o aviso não aparece.
34. **Pular pelo alto**: com o Arquivo completo, mas sem ter aberto a Leitura, escolher "Conferência" no alto não muda o passo. Depois de passar pela Leitura, os três passos podem ser abertos pelo alto, até a pessoa escolher de novo um arquivo ou um layout.

**Casos-limite**
- Descartar as alterações (FR-036) de um layout sem conta ou sem categoria padrão esvazia esse campo, e a importação volta ao Arquivo, com a mensagem do FR-052 no campo.
- Uma falha ao recarregar os layouts depois de salvar um troca os passos pelo erro das listas (FR-026); "Tentar de novo" traz de volta o mesmo passo, com tudo o que estava escolhido.
- O "Voltar" do navegador sai da importação, com a confirmação do FR-044, e não volta um passo.
- Trocar de passo durante a pausa ou a leitura da definição não a interrompe: ela segue e vale ao terminar.

### Requisitos

- **FR-051**: A importação DEVE ser um passo a passo horizontal com "Arquivo", "Leitura" e "Conferência", nesta ordem, que começa no Arquivo e mostra só o conteúdo do passo aberto:
  - **Arquivo**: a escolha do arquivo, com o nome ou a recusa dele, e os campos "Layout", "Conta" e "Categoria padrão", com as dicas do FR-030;
  - **Leitura**: o início do arquivo (FR-029), a definição de leitura (FR-027 e FR-028), as ações do layout (FR-035 e FR-036) e o estado da leitura (FR-055);
  - **Conferência**: o arquivo e a conta, só para leitura ("extrato.txt · Conta Nubank"), a prévia, com o filtro, o total e o andamento ou a falha da verificação das duplicadas (FR-032), e "Importar N transações".

  Os estados das listas (carregando, falha e sem conta ou categoria cadastrada) aparecem no lugar dos passos.
- **FR-052**: O Arquivo e a Leitura DEVEM ter "Avançar", e a Leitura e a Conferência, "Voltar". O Arquivo está concluído com um arquivo aceito, um layout ou "Nova definição", a conta e a categoria padrão. Tentar sair dele antes disso, por "Avançar" ou pelo alto, NÃO DEVE mudar de passo e DEVE mostrar o que falta no próprio campo: "Escolha um arquivo.", "Informe o layout.", "Informe a conta." e "Informe a categoria padrão.". A Leitura está concluída com a definição válida e a leitura dela terminada, sem falha, mesmo sem nenhuma linha válida (os motivos aparecem na Conferência); a leitura pela conta (FR-032) não a desfaz. Enquanto a Leitura não está concluída, o "Avançar" dela DEVE ficar desabilitado, com o motivo ao lado (FR-055).
- **FR-053**: O nome de um passo, no alto, DEVE abri-lo quando todos os passos antes dele estão concluídos, e a Conferência só depois de a Leitura ter sido aberta com o arquivo e o layout em uso: escolher um arquivo, mesmo o já escolhido, um layout ou "Nova definição" pede passar por ela de novo; salvar um layout (FR-037), não. Um passo com outro não concluído antes dele NÃO DEVE abrir.
- **FR-054**: Trocar de passo NÃO DEVE ler o arquivo nem mudar nada do que foi escolhido: o arquivo, o layout, a definição e o painel dela aberto ou fechado, a conta, a categoria, as marcações, as categorias das linhas, o filtro e a página da prévia. Se descartar as alterações do layout deixar a conta ou a categoria vazia, a importação DEVE voltar ao Arquivo.
- **FR-055**: A Leitura DEVE mostrar, num só lugar, junto de "Avançar", o estado da leitura: "Lendo o arquivo…", com o indicador; "N linhas lidas." ("1 linha lida."), com ", M inválidas" (", 1 inválida") quando houver; "Corrija a definição de leitura para continuar.", com a definição inválida; ou a mensagem da recusa ou da falha (FR-033), com "Tentar de novo" na falha. Da mudança na definição até a leitura nova começar, o estado anterior continua, e, sem um anterior, aparece "Lendo o arquivo…". As quantidades contam todas as linhas de dados e seguem o formato pt-BR ("2.000 linhas lidas."). O Arquivo não mostra o estado da leitura, que já pode ter começado.
- **FR-056**: O cabeçalho da página DEVE ter só "Layouts". "Importar N transações" DEVE ficar na Conferência, nas condições do FR-018. Enquanto a API responde à importação, "Voltar" e os nomes dos passos DEVEM ficar sem efeito (FR-019).
- **FR-057**: "Alterações não salvas" (FR-036) DEVE dizer o que difere do layout, entre a definição, a conta e a categoria, como em "Alterações não salvas: conta" ou "Alterações não salvas: definição, conta e categoria", porque a conta e a categoria não estão à vista na Leitura.
- **FR-058**: Depois que a pessoa marca ou desmarca uma linha ou troca a categoria de uma, o Arquivo e a Leitura DEVEM mostrar "Mudar o arquivo, o layout ou a definição descarta os ajustes da Conferência.", até uma leitura que os descarte. O aviso não pede resposta.
- **FR-059**: As ações do passo ("Voltar", "Avançar" e "Importar N transações"), o estado da leitura e os nomes dos passos DEVEM ficar à vista: só o conteúdo do passo rola. Na Conferência, rolam só as linhas; o filtro, o total e o paginador também ficam à vista (`docs/design.md`, "Layout"). Numa janela baixa, em que não caibam cinco linhas, a página toda rola.
- **FR-060**: Ao trocar de passo, o foco do teclado DEVE ir ao nome do passo aberto, e os textos que os leitores de tela anunciam sobre os passos DEVEM estar em português. O conteúdo dos passos fechados NÃO DEVE receber foco nem ser lido. Com a Leitura aberta, o texto do FR-055 DEVE ser anunciado ao abrir o passo e a cada mudança, no lugar dos anúncios de hoje ("Leitura concluída." e "Não foi possível ler o arquivo."); com outro passo aberto, o andamento da leitura não é anunciado.

### Critérios de sucesso

- **SC-011**: Com um layout salvo que tem conta e categoria padrão, importar um extrato leva seis ações: escolher o arquivo, escolher o layout, "Avançar", "Avançar", "Importar N transações" e confirmar.
- **SC-012**: Trocar de passo não faz nenhuma requisição, e as contagens do SC-006 não mudam.

### Fora de escopo

- O passo no endereço da página, para voltar a ele pelo navegador ou por um link: o arquivo não fica guardado, e um link para a Leitura ou a Conferência não teria o que mostrar.
- Mostrar linhas já interpretadas na Leitura: elas ficam na Conferência.
- Telas estreitas, com os passos na vertical.
- A página de layouts e o back.

## Alteração de 2026-12-25: coluna da descrição obrigatória

A API passou a exigir a descrição de toda transação: um layout novo ou editado precisa da coluna da descrição, a leitura de um arquivo também, e uma linha com a descrição em branco é inválida ([`back/docs/api.md`](../../../../back/docs/api.md), contratos de importação e de lotes 2.0.0). Os layouts salvos antes disso sem a coluna, os **layouts antigos** desta alteração, continuam na lista, e a API só os aceita depois de completados. A importação passa a pedir a coluna e ajuda a completar esses layouts.

Esta alteração substitui: no cenário 6, "(ou "Possível duplicada de uma transação sem descrição")"; no 15 e no 30, o exemplo do valor na coluna 2 (cenário 35); no FR-009, "vazia, a transação fica sem descrição" (cenário 39); no FR-027, a opção "Nenhuma" da descrição e o número de colunas "de 1 a 100" (FR-061 e FR-067); no FR-028, a descrição que passa a "Nenhuma" (FR-061). E, só para os layouts antigos: no FR-027, a definição "fechada" (FR-062); no FR-036 e no SC-006, a leitura depois de "Descartar alterações" (FR-063); e o FR-043 (FR-064). O resto continua valendo.

### Cenários

35. **Coluna tomada por outro campo**: na Leitura do `extrato.txt` do cenário 14, a pessoa põe o valor na coluna 2, que era a da descrição. A coluna da descrição fica vazia, com "Informe a coluna da descrição.", o resumo dá lugar a "Corrija a definição de leitura para continuar.", e "Avançar" fica desabilitado. Com a descrição na coluna 3, a página lê o arquivo: "300 linhas lidas, 300 inválidas.".
36. **Usar um layout antigo**: o layout "Extrato antigo", com conta e categoria padrão, foi salvo sem a coluna da descrição. Com o Arquivo completo, "Avançar" abre a Leitura com a definição já aberta, a coluna da descrição vazia, com "Informe a coluna da descrição.", e "Avançar" desabilitado. Nada foi mudado, então "Alterações não salvas" não aparece. A pessoa escolhe a coluna 2: a página lê o arquivo e mostra "Alterações não salvas: definição". "Salvar alterações" completa o layout; importar sem salvar também vale, com o aviso do FR-039.
37. **Editar um layout antigo**: na página de layouts, "Editar" abre "Editar layout" com a coluna da descrição vazia e a mensagem no campo. "Salvar" não envia nada até a coluna ser escolhida e leva o foco ao primeiro campo com erro, que pode estar fora da vista.
38. **Excluir um layout antigo**: "Excluir" pergunta "Excluir o layout Extrato antigo?", com "Esta ação não pode ser desfeita.", o motivo, "Um layout sem a coluna da descrição não pode ser restaurado.", "Cancelar" e "Excluir". Confirmado, ele é excluído, e a página mostra "Layout excluído.", sem "Desfazer".
39. **Linha sem descrição**: a linha `05/11/2026;;-42,90` aparece como inválida, com o motivo da API, "A descrição da transação é obrigatória.".

**Casos-limite**
- Um extrato que só tem data e valor não pode ser importado. É consequência da regra da API, e a página não oferece um texto fixo como descrição.
- Um layout antigo desse extrato, com 2 colunas, abre com dois erros: o do número de colunas (FR-067), que diz quais são as três, e o da coluna da descrição. Subir o número para 3 deixa as linhas do arquivo com "Linha incompleta.".
- Um layout antigo sem conta ou categoria padrão segue o FR-036 e o FR-054: a conta escolhida no Arquivo aparece como "Alterações não salvas: conta", e descartá-la volta ao Arquivo.
- "Descartar alterações" num layout antigo volta à coluna vazia: a prévia e a leitura saem, e a Leitura fica como no cenário 36.
- Vale o que a página carregou: um layout antigo completado noutra aba continua sem a coluna nesta, e a exclusão dele ainda pede confirmação, até a lista ser carregada de novo.

### Requisitos

- **FR-061**: A definição de leitura DEVE exigir a coluna da descrição, na importação e em "Editar layout", sem a opção "Nenhuma". Vazia, ela deixa a definição inválida, com "Informe a coluna da descrição." no campo; dar a coluna dela à data ou ao valor a deixa vazia, como já acontece com esses dois (FR-028).
- **FR-062**: Escolher um layout antigo na importação DEVE trazer o que ele tem, com a coluna da descrição vazia e a definição aberta, sem ler o arquivo. A comparação do FR-036 vale também com a coluna vazia: sem mudança, "Alterações não salvas" NÃO DEVE citar a definição; mudado outro campo, cita, e desfazer a mudança à mão a tira. Escolhida a coluna, valem os FR-031 e FR-039.
- **FR-063**: "Descartar alterações" num layout antigo DEVE voltar a definição a como foi salva, aberta, e tirar a prévia e a leitura em andamento, como numa definição inválida (FR-031).
- **FR-064**: Excluir um layout antigo DEVE pedir confirmação, com os textos do cenário 38, porque a API não aceita criá-lo de novo. O diálogo DEVE seguir o padrão das ações que apagam dados (`docs/design.md`, "Confirmação"): "Cancelar" com o foco inicial; Esc e um clique fora fecham sem excluir; ele espera a resposta da API e, numa falha, continua aberto para tentar de novo, com a mensagem do FR-043. Excluído, a página mostra "Layout excluído." por 3 segundos, sem "Desfazer". Os outros layouts seguem o FR-043.
- **FR-065**: O aviso de uma possível duplicada DEVE ser sempre "Possível duplicada de: <descrição>".
- **FR-066**: A data de cada linha importada DEVE ir à API só como o dia exibido na prévia (FR-034).
- **FR-067**: O número de colunas DEVE ser de 3 a 100, uma para cada campo obrigatório. Fora disso, a definição fica inválida, com "Informe de 3 a 100 colunas: data, valor e descrição." no campo.

### Critérios de sucesso

- **SC-013**: 100% das leituras e dos layouts enviados à API pela página têm a coluna da descrição.
- **SC-014**: Completar um layout antigo de 3 ou mais colunas, com o arquivo já na Leitura, leva três ações: escolher a coluna, "Salvar alterações" e "Salvar" no diálogo.

### Fora de escopo

Marcar os layouts antigos na lista de layouts; completá-los todos de uma vez; explicar na Leitura que o layout foi salvo antes da regra (a mensagem do campo diz o que fazer); uma descrição fixa para arquivos sem essa coluna; e mudanças no back.
