# Plano: Navegação

**Spec**: [spec.md](./spec.md). Entrega o R62 e o R63 do `ROADMAP.md`. O R63 muda a [006](../006-importacao-de-transacoes/spec.md) (cenário 12, casos-limite de "Saída", FR-023, FR-072 e SC-018), e o plano dele fica aqui, porque as duas mudanças passam pela mesma configuração do Router.

**Por que uma feature nova:** nenhuma cobria o que vale para todas as páginas, e a regra ficaria perdida na spec de Transações. Aprovada pelo usuário em 2026-12-28.

**Spec e plan aprovados pelo usuário em 2026-12-28**, num portão só, com duas decisões: o título usa o nome do cabeçalho, e não o do menu; e o endereço errado abre Transações sem mensagem.

## Conferência com as regras

- Organização (F1): `core/`, que já guarda a configuração do app, e as rotas de cada feature. Só em `transaction-import/` muda um comportamento da feature.
- Contrato (F2 e IV): nenhum endpoint.
- Rotas (F2): nenhuma renomeada; `/transactions/import` continua redirecionando para `/import`. Entra a rota final `**`.
- Banco (F3): nada.
- Material (F4): `MatDialog`, já usado, com a opção `closeOnNavigation`.
- Segurança (II): o título vem de textos fixos do código, e nada do endereço vai para ele.
- Performance (III): nenhuma requisição a mais. Bundle inicial de 663,93 kB para 664,50 kB, com aviso em 700 kB.
- Dependência nova: nenhuma.

## Mudanças

- **`core/providers/navigation.providers.ts`** (novo): `provideNavigation(routes)`, ao lado de `provideLocale` e `provideMaterial`. Reúne o `provideRouter`, a opção `canceledNavigationResolution: 'computed'` (FR-072) e o título (FR-001). O `app.config.ts` passa a usá-lo.
- **`core/injectables/page-title.ts`** (novo): uma `TitleStrategy` que junta o `title` da rota e "Denarius".
- **Rotas**: `title` em cada página, e `**` no fim de `app.routes.ts`, que redireciona para `transactions` (FR-002).
- **`transaction-import/leave-import.guard.ts`**: a pergunta não fecha mais por uma mudança de endereço, e sim quando a navegação que a abriu é cancelada por outra (FR-072).
- **`docs/design.md`**: o título da aba, em "Layout".
- **Skills do front**: o `title` da rota e a posição da rota final (`scaffold-feature`), e `provideNavigation` nos testes com as rotas reais (`write-front-tests`).

## Decisões

- **O histórico volta à posição da página, em vez de ser reescrito.** No padrão do Angular (`replace`), recusar o "Voltar" grava `/import` por cima da entrada a que o navegador chegou: medido no app, com Relatórios, Transações, Contas e Importação no histórico, o segundo "Voltar" vai a Transações e pula Contas. Com `computed`, o Router volta as posições que o navegador andou. Vale para o app inteiro, mas só a importação tem um guard de saída.
- **O guard muda junto, porque a opção sozinha criaria outro defeito.** O `MatDialog` fecha com a mudança de endereço, e o guard lê isso como recusa. Medido na cópia: com dois "Voltar" seguidos, a opção desfazia a volta, e "Descartar" deixava a pessoa na importação. Hoje esse caso funciona.
- **Escutar o `NavigationCancel`, e não o `NavigationStart`:** "Avançar" de volta à importação é uma navegação que o Router ignora, sem início. A pergunta ficava aberta, sem efeito.
- **Título pelo `title` da rota**, o recurso do próprio Angular, e não por cada página: a rota já é o lugar do nome, e uma página nova sem ele mostra "Denarius".
- **O nome no título é o do cabeçalho**, e não o do menu ("Importar transações", e não "Importação"): é o que a pessoa lê na página.
- **Descartado, uma página de "não encontrado":** decisão do usuário em 2026-12-28.

## Testes previstos

Provados numa cópia do front: dos 23 testes novos, 17 falham no código de hoje, e os outros 6 protegem o que já funciona. Dois desses 6 falham com a opção do Router e o guard de hoje. Nenhum teste atual muda de expectativa; os de `app.routes.spec.ts` passam a usar `provideNavigation`. A suíte completa da cópia passa, com 1.869 testes, lint, build e Prettier limpos.

| Arquivo | Cobre |
| --- | --- |
| `core/providers/navigation.providers.spec.ts` (5) | o "Voltar" recusado uma e várias vezes, o "Avançar" depois dele, o título com e sem o nome da página (FR-072, SC-018, FR-001) |
| `app.routes.spec.ts` (13) | o título das seis páginas, cinco endereços que não existem, o que vem depois de `?` e o "Voltar" depois de um deles (FR-001, FR-002, SC-001) |
| `transaction-import/leave-import.guard.spec.ts` (8) | a pergunta também no "Avançar" (FR-023); "Voltar" e "Avançar" com a pergunta aberta, vinda do "Voltar" ou do menu; a visita anterior à importação; e a recusa da API (FR-072) |

**Conferido no navegador**, na cópia, com um banco em memória: os casos acima, `history.go(-2)` (segurar o "Voltar"), depois de recarregar a página, com um filtro no endereço errado, e o envio com a API pausada, até a resposta chegar com a pergunta aberta. Também que voltar a uma importação registrada ou descartada abre uma vazia. O aviso do navegador ao sair do app é o de fechar a aba, já coberto em `import-page.spec.ts` (`beforeunload`), e não foi refeito com o "Voltar".

**Execução**: os 17 testes previstos falharam antes do código. Suíte com 81 arquivos e 1.872 testes, com os três que a revisão pediu, lint, build (inicial 664,50 kB) e Prettier limpos.

**Teste de uso** (`end-user`, 2026-12-28, no banco em memória, já removido): os dez passos funcionaram, com "Voltar" recusado três vezes, dois "Voltar" seguidos, "Avançar" com a pergunta aberta, os seis títulos e quatro endereços errados. O que ele estranhou:

- **A aba e o endereço mudam antes da resposta à pergunta.** É do navegador: o título do documento continua o da importação, e a aba mostra o nome guardado na entrada do histórico. O texto das specs dizia o contrário e foi corrigido.
- **O endereço errado sem aviso e o nome do menu diferente do título** são as duas decisões da aprovação.
- **O "Voltar" com "Nova transação" aberta perde o que foi digitado.** Já era assim, e a [001](../001-categorias/spec.md) o aceita ("Casos-limite"). Foi para o `ROADMAP.md`, com os filtros que não voltam.

**Revisão final** (`reviewer`, 2026-12-28): aprovada, com dois achados médios e um baixo, corrigidos depois sem uma nova rodada: três testes que faltavam (o que vem depois de `?`, o "Voltar" depois de um endereço errado e a pergunta no "Avançar") e a frase da spec sobre o título entre duas páginas, que contradizia a 006.

## Riscos

- **Um redirecionamento esquecido fica escondido.** Se uma rota for renomeada sem o redirecionamento que a F2 exige, o endereço antigo passa a abrir Transações em vez de uma tela vazia. A F2 continua valendo, e o redirecionamento da importação tem teste.
- **O foco se perde** quando a pessoa usa "Voltar" duas vezes sem responder e depois fica na importação: a segunda pergunta não tem mais para onde devolvê-lo. É raro e só afeta quem usa o teclado.
- **Outro diálogo aberto** na importação ("Novo layout", a confirmação) fecha com o "Voltar", como hoje, e recusar a saída não o reabre. A confirmação fechada assim não envia nada.
- **Aba aberta antes da atualização:** as entradas antigas do histórico não têm a posição, e nelas recusar o "Voltar" pode deixar o endereço errado na barra até a próxima navegação. Ainda não há versão publicada.
- **Hospedagem:** quem publicar o app precisa entregar o `index.html` em qualquer endereço, ou a rota final nem é alcançada. É assunto da feature das imagens de produção.

## Tarefas

- [X] T001 Testes que falham: títulos e endereços que não existem, em `app.routes.spec.ts` e `navigation.providers.spec.ts` (FR-001, FR-002, SC-001)
- [X] T002 Testes que falham: o histórico depois da recusa, em `navigation.providers.spec.ts` e `leave-import.guard.spec.ts` (006: FR-072, SC-018)
- [X] T003 `provideNavigation`, `PageTitle`, o `title` das rotas e a rota final
- [X] T004 O guard da importação
- [X] T005 Suíte, lint, build e Prettier
- [X] T006 Teste de uso com o `end-user`, no banco em memória; o envio com a API pausada é conferido à parte
- [X] T007 `docs/design.md`, skills, `ROADMAP.md` e `CHANGELOG.md`
- [X] T008 Revisão final do `reviewer`
