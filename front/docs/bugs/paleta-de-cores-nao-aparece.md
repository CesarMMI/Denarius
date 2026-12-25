# paleta-de-cores-nao-aparece

## Sintoma

- **Esperado** (001 FR-009, que a 004 FR-004 herda): os diálogos de criar e editar categoria e conta oferecem as 11 cores da paleta padrão, e um item novo começa com a primeira.
- **Observado**: só a "Cor personalizada" aparece, e um item novo começa em preto (`#000000`). Reprodução: com a API no ar, abrir "Nova categoria" ou "Nova conta". O navegador registra `GET http://localhost:5276/api/data/default-colors.json` com 404, enquanto `http://localhost:4200/data/default-colors.json` responde 200.

## Causa raiz

Linhas em `ac70d56`, antes da correção.

- `core/interceptors/app-settings.interceptor.ts:15` resolve toda URL relativa contra o `apiUrl`. `shared/colors/colors.service.ts:4,10` pede a paleta com uma URL relativa, mas ela é um arquivo do próprio app (`public/data/default-colors.json`), e não da API.
- Desde `e06ef87` (2026-11-28), que criou o interceptor. Até ali, só os services da API montavam a URL com o endereço dela.
- **Por que passou despercebido**: a falha da paleta é silenciosa por decisão do usuário (001, Casos-limite e SC-007), e `colors.service.spec.ts`, `category-form.spec.ts` e `account-form.spec.ts` não registram o interceptor.
- **Alcance**: a paleta é o único arquivo do app pedido com o interceptor ligado. O `app-settings.json` já usa um `HttpClient` sem interceptors (`core/injectables/app-settings.ts:8`).

## Correção proposta

- O `ColorsService` pede a paleta com um `HttpClient` sem interceptors, como o `AppSettings`, num `rxResource`. A URL continua relativa, e a API pública do service (`resource` e `colors`) não muda.
- Teste em `colors.service.spec.ts`, com o interceptor real e um `apiUrl`: o pedido vai para `data/default-colors.json`, e não para a API.
- O comentário do interceptor passa a dizer que os arquivos do próprio app não podem passar por ele, e o `research.md` da 001 acompanha o service.
- **Alternativa descartada**: transformar a paleta numa constante no código. Acabaria com o pedido e com a falha, mas muda a spec (001 Casos-limite, FR-009 e SC-009), o que é uma mudança de comportamento, e não esta correção.
- **Fora da correção**: contas e categorias que ficaram pretas por causa do defeito continuam assim, até serem editadas.

## Correção aplicada

- **Aprovada pelo usuário em 2026-12-25**, como proposta (`f15c2de`). Teste que falhava antes: `should fetch the palette from the app, not from the API`, em `colors.service.spec.ts`. O `beforeEach` do arquivo passou a registrar o interceptor real, então os 3 testes que já existiam, com as mesmas verificações, também falhavam sem a correção.

## Verificação

- Suíte do front (1.530 testes), lint e build verdes. Revisor: aprovado, com um achado LOW (texto do `plan.md` da 001), já corrigido.
- Reprodução original no build de produção, com a API e um banco descartável: o `end-user` viu as 11 cores nos diálogos de conta e de categoria, com a primeira marcada num item novo, e trocou a cor de itens pretos. A paleta veio do app (200), e a API não recebeu nenhum pedido dela. A "Cor personalizada", que o `end-user` não conseguiu abrir, foi conferida à parte e é salva.
