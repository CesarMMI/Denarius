# Changelog

As mudanças entregues no Denarius a partir de 2026-12-25; as anteriores estão no histórico do git. O que falta fazer está no [ROADMAP.md](ROADMAP.md).

Cada entrada diz o que mudou para quem usa ou mantém o sistema, com o projeto (`back` ou `front`), o item do roadmap e o hash do commit. As seções possíveis são **Adicionado**, **Alterado**, **Corrigido** e **Removido**; uma mudança incompatível da API leva a marca **Incompatível**.

## Não lançado

### Alterado

- **Pastas por contexto no `Domain` e no `Application`** (`back`, R21, `bb74065`): o que é de um assunto fica junto (`Accounts`, `Categories`, `Transactions`, `Imports` e `Reports`), e o que vários usam fica em `Shared`. No `Application`, cada operação tem a sua pasta, com o caso de uso e os tipos de entrada e saída dela. Só mudam as pastas e os namespaces: a API, o banco e as regras são os mesmos.
