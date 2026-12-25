# Plano: <Nome da feature>

<!-- Como a spec será entregue. Cite arquivo:linha e nomes de teste em vez de copiar código. Apague as seções que não se aplicam. -->

**Spec**: `docs/features/NNN-nome/spec.md`

## Conferência com as regras

<!-- Uma linha por item; só o que a feature toca. Exceção a uma regra exige aprovação do usuário, registrada aqui. -->

- Camadas (B1):
- Compatibilidade da API (B2): aditiva ou incompatível? Se incompatível, versionamento e migração:
- Migrations (B3): rollback verificado:
- Segurança (II): validação de entrada, erros, dados fora dos logs:
- Performance (III): meta da spec e como será cumprida (filtro e agregação no banco):
- Dependência nova: motivo, manutenção, vulnerabilidades:

## Mudanças

- **Domínio**: entidades, value objects e regras que mudam.
- **Aplicação**: casos de uso, com os `Input` e `Output`.
- **Infraestrutura**: repositórios, consultas e migrations.
- **API**: endpoints e contrato (adições e o que fica como está). O contrato de uma feature vai em `contracts/` na pasta da feature, e o `docs/api.md` só ganha o que for convenção ou regra nova.

## Decisões

<!-- O que foi escolhido, as alternativas descartadas e o porquê. Pesquisa longa vai para research.md. -->

## Testes previstos

<!-- Por camada (Domain, Application, Infrastructure, WebAPI.Tests). Cada requisito da spec tem ao menos um teste. -->

## Riscos

## Tarefas

<!-- Os testes vêm antes da implementação que eles cobrem (princípio I). [P] marca tarefa que pode rodar em paralelo. As tarefas de teste citam os requisitos que cobrem (FR-0NN, SC-0NN).
Feature grande: agrupe as tarefas em lotes que o `implementer` faça sozinho. Cada lote cobre uma parte coesa (uma camada, um endpoint), começa pelos testes e termina com a suíte verde.
Feature pequena: apague os títulos dos lotes e deixe só a lista de tarefas. -->

### Lote 1: <parte>

- [ ] T001 Teste: ... (FR-001)
- [ ] T002 Implementar: ...
- [ ] T003 Suíte verde (`docker compose run --rm test`)

### Depois dos lotes (agente principal)

- [ ] T0NN Atualizar `docs/dominio/` (só o que vale sempre para a entidade ou o value object) e `docs/api.md` com o que mudou de permanente (obrigatória)
