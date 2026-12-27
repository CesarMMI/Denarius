---
name: feature
description: Use when a change alters application behavior, the API contract, data or security (anything beyond a trivial change, a refactoring that keeps the behavior, or a bug). Runs the Denarius feature flow: spec, missing scenarios, plan, tasks, gates, implementation, usage test and review.
---

# Fluxo de feature

Este fluxo vale para o `back/` ou o `front/`, um projeto por vez. Os `AGENTS.md` (raiz e do projeto) são a constituição: leia os dois antes de começar. Artefatos novos são escritos em português (pt-BR) e ficam enxutos: cite `arquivo:linha`, nome de teste e hash de commit em vez de copiar código, diffs ou saída de comandos, e apague as seções do template que não se aplicam.

Você conduz o fluxo: conversa com o usuário, escreve os artefatos e aplica os portões. Os agentes de `.claude/agents/` fazem partes do trabalho e devolvem um relatório; as dúvidas deles chegam a você, e você as leva ao usuário.

## 1. Preparar

1. **Projeto**: onde a feature acontece. Trabalho nos dois projetos faz o ciclo completo no back e depois no front, com uma spec em cada. O front só consome o que `back/docs/api.md` e o OpenAPI já oferecem: se faltar algo, a spec diz isso e o usuário aprova antes de o back mudar.
2. **Feature existente**: leia os nomes e as specs em `<projeto>/docs/features/`. Se uma cobre claramente o assunto, trabalhe nela e **não crie pasta**: no `spec.md`, edite no lugar o que muda, tire o que deixa de valer e numere em sequência o que é novo, sem seção de alteração (se ele ainda tem alguma, reescreva-o antes só com o que vale hoje); no `plan.md`, tire as tarefas já concluídas (um resultado ou medição que só esteja numa delas vai antes para as decisões) e acrescente uma seção com a mudança, o motivo e as tarefas, seguindo a numeração; e atualize o `research.md` e o `contracts/`, se for o caso. Só crie uma feature nova se o usuário pedir explicitamente ou se você avaliar que o assunto merece uma; nesse caso, confirme com o usuário antes de criar a pasta.
3. **Número e nome** (só para uma feature nova): o próximo `NNN` é o maior número em `<projeto>/docs/features/` mais 1, com o nome em kebab-case e sem acentos (`005-metas-de-orcamento`). Crie a branch `feat/<nome>`.
4. **Tamanho**, confirmado com o usuário:
   - **Pequena**: um só projeto, sem mudar contrato, dados nem segurança, e cabe numa tela, num endpoint ou numa regra.
   - **Grande**: o resto (contrato, dados, segurança ou mais de um projeto). Na dúvida, grande, ou pergunte.

## 2. Spec

Numa feature nova, copie `<projeto>/.claude/templates/spec.md` para `<projeto>/docs/features/NNN-nome/spec.md` e preencha. A spec diz o quê e por quê, sem implementação, com requisitos testáveis (`FR-001`) e critérios de sucesso mensuráveis (`SC-001`), incluindo metas de desempenho que importam ao usuário.

Com a spec escrita, chame o agente `scenario-finder` (prompt com projeto, pasta e decisões do usuário). Para cada cenário que ele devolver, decida: vira requisito ou critério, se a resposta já está clara na spec e nos documentos vivos; vira `[NEEDS CLARIFICATION: …]`, se muda escopo, comportamento, contrato, dados ou segurança; ou fica de fora, com o motivo no resumo do portão.

Cada ambiguidade que muda escopo, comportamento, contrato, dados ou segurança vira `[NEEDS CLARIFICATION: …]` e vai ao usuário (no máximo 5 perguntas por vez, cada uma com as opções, as consequências e uma recomendação). Não decida sozinho. Apague o marcador ao resolver.

## 3. Plan e tarefas

Numa feature nova, copie `<projeto>/.claude/templates/plan.md` para `plan.md` na mesma pasta. Antes, leia os documentos vivos do projeto (`docs/dominio/` e `docs/api.md` no back, `docs/design.md` no front). O plan faz a conferência com as regras do projeto, registra as decisões e inclui as tarefas (`T001`):

- Os testes vêm antes da implementação que eles cobrem.
- A última tarefa atualiza os documentos vivos com o que mudou de permanente (obrigatória).
- Contrato novo ou alterado vai em `contracts/` na pasta da feature.
- `research.md` só se a pesquisa for longa demais para as decisões do plan.
- Numa feature grande, agrupe as tarefas em lotes (`### Lote N: <parte>` dentro de `## Tarefas`) que o `implementer` consiga fazer sozinho: cada lote cobre uma parte coesa (uma camada, um endpoint, uma tela), começa pelos testes e termina com a suíte verde.

## 4. Portões

Antes de cada portão, faça a revisão: se a feature toca contrato, dados ou segurança, chame o agente `reviewer` (prompt com projeto, pasta, momento e decisões do usuário); nos demais casos, releia os artefatos contra os `AGENTS.md`. Corrija os achados CRITICAL e HIGH. Depois de 2 rodadas com achados desses níveis, o usuário decide.

Em cada portão, apresente um resumo do que foi produzido, os cenários do `scenario-finder` que ficaram de fora, os achados da revisão (resolvidos e pendentes), as decisões tomadas e os riscos, e **espere a aprovação**.

| Tamanho | Portões |
| --- | --- |
| Pequena | 1: spec e plan aprovados juntos |
| Grande | 2: primeiro a spec; depois o plan com as tarefas. Se a mudança só remove ou corrige algo que já existe, sem migration, proponha ao usuário um só, com os dois juntos |

Numa feature grande, com o plan aprovado, proponha ao usuário seguir a implementação numa sessão nova (com um pedido curto: a pasta da feature, a spec e o plan aprovados e seguir do passo 5) ou compactar a conversa: daqui em diante bastam os `AGENTS.md`, a spec e o plan. Não leia o código que é de um lote (isso é do `implementer`) e edite os artefatos com `Edit`, sem reescrevê-los inteiros.

## 5. Implementar

Só depois da aprovação. TDD: teste que falha, o mínimo de código para passar, refatoração com os testes verdes. Marque cada tarefa `[X]` ao concluí-la. Nenhum teste existente é apagado, ignorado ou enfraquecido para a suíte passar.

- **Pequena**: implemente você mesmo.
- **Grande**: entregue um lote por vez ao agente `implementer`, com o pedido abaixo. Leia o relatório, marque `[X]` nas tarefas feitas e leve as dúvidas ao usuário. Ajustes do mesmo lote voltam ao mesmo implementador (`SendMessage`, com o id que a chamada devolveu); cada lote novo vai para um implementador novo, para a conversa dele ficar curta. Um implementador por vez: não chame nem retome dois em paralelo, porque duas suítes rodando com o ambiente do teste de uso no ar esgotam a memória do Docker. Se um lote parar duas vezes pelo mesmo problema, assuma-o você.

O pedido ao `implementer` traz:

- o projeto e a pasta da feature;
- as tarefas do lote (`T0NN`) e os ids dos requisitos que elas cobrem (`FR-0NN`, `SC-0NN`), sem parafraseá-los: o `implementer` lê o texto deles na spec;
- as referências: o `arquivo:linha` do código a seguir e as skills do projeto a ler (`<projeto>/.claude/skills/<nome>/SKILL.md`);
- o comando dos testes, do `AGENTS.md` do projeto;
- o que não tocar: outros lotes, o outro projeto, arquivos fora do lote;
- as decisões do usuário que afetam o lote.

Dúvida que surgir (conflito entre regras, teste que quebra fora do escopo, necessidade de mexer no outro projeto) volta ao usuário antes de seguir, com opções e uma recomendação.

## 6. Teste de uso (só feature com tela)

1. Suba o app com o banco descartável, na raiz: `docker compose -f compose.uso.yaml up -d`. Nunca use o `docker compose up` comum: o banco dele tem dados reais. Se uma porta estiver ocupada, é o ambiente de desenvolvimento que está no ar: peça ao usuário para pará-lo. O banco sobe vazio, então crie pela API (`http://localhost:5276/api/`) os dados inventados de que os cenários precisam.
2. Chame o agente `end-user` com o endereço do app (`http://localhost:4200`), a feature e os cenários de uso da spec. Ele não consegue escolher arquivos (o seletor do sistema não abre no navegador do app): se um cenário pede um, abra a tela, injete o arquivo no `input[type=file]` com o `javascript_tool` do navegador (um `File` num `DataTransfer`, atribuído a `files`, e um evento `change`) e diga ao `end-user` para continuar na aba aberta, sem navegar.
3. Terminado o uso, `docker compose -f compose.uso.yaml down` para o app e apaga os dados.
4. Para cada observação, decida: bug da própria feature volta ao passo 5, com um teste que o reproduz; ideia nova ou mudança de escopo vai ao usuário; o resto entra no resumo da entrega.

## 7. Revisão final e entrega

1. Rode a suíte do projeto (no front, também o lint e o build), com os comandos do `AGENTS.md` dele.
2. Chame o agente `reviewer` para o fim do implement, com os relatórios do `implementer` e as observações do `end-user` no prompt. Corrija os CRITICAL e HIGH e repita, com o mesmo limite de 2 rodadas.
3. Confirme que os documentos vivos foram atualizados (ou que nada permanente mudou).
4. Entregue um resumo ao usuário. Não faça commit sem ele pedir.
