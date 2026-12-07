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
9. **Importar**: "Importar 297 transações" abre a confirmação "Importar 297 transações na conta Nubank?", com o total de entradas e o de saídas. Confirmada, a página registra as selecionadas num só lote, vai para `/transactions?accountId=<conta>` e mostra "297 transações importadas.".
10. **Recusa da API**: se a API recusar o lote por itens inválidos, nada é registrado, a prévia continua como estava e cada linha recusada mostra, como aviso, o motivo que a API deu (por exemplo, "Categoria não encontrada.", se ela foi excluída noutra aba).
11. **Falha**: se a API falhar ou não responder, a página mostra a mensagem da API ou "Não foi possível importar as transações." com "Fechar", a prévia continua, e a página verifica as duplicadas de novo antes de deixar importar outra vez: se o lote tiver sido registrado apesar da falha, as linhas aparecem como possíveis duplicadas, desmarcadas.
12. **Sair**: "Cancelar", o menu ou o "Voltar" do navegador com uma prévia na tela pergunta "Descartar a importação?" antes de sair; fechar ou recarregar a aba usa o aviso do próprio navegador.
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
- **FR-019**: Enquanto a API responde à importação, a página NÃO DEVE permitir mudar nada (arquivo, cabeçalho, colunas, formato, conta, categorias, marcações) nem importar de novo, e DEVE mostrar que está importando.
- **FR-020**: Com o lote registrado, a página DEVE ir para `/transactions?accountId=<conta>` e mostrar "N transações importadas." ("1 transação importada.").
- **FR-021**: Se a API recusar o lote com erros por item (`items[i]`, a i-ésima linha enviada), a página DEVE mostrar cada motivo, como aviso, na linha correspondente e manter a prévia como estava. O aviso sai na próxima importação, ao trocar a categoria da linha (inclusive pela categoria padrão) ou ao trocar a conta. Uma linha recusada pode continuar marcada.
- **FR-022**: Em qualquer outra falha da importação (outros 400, 413, 500 ou sem resposta), a página DEVE mostrar a mensagem da API ou "Não foi possível importar as transações." com "Fechar" e refazer a verificação (FR-016 e FR-017) antes de permitir importar de novo.

### Saída, acessibilidade e privacidade

- **FR-023**: Sair da página com uma prévia na tela, por "Cancelar", pelo menu ou pelo "Voltar" do navegador, DEVE pedir confirmação ("Descartar a importação?"); fechar ou recarregar a aba DEVE acionar o aviso do navegador. Depois de uma importação registrada, a saída não pede confirmação. "Cancelar" volta a `/transactions`.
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
