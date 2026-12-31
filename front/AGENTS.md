# Denarius — front

SPA em Angular 22 (componentes standalone, signals, signal forms e `httpResource`), com Angular Material e CDK, testada com Vitest via `@angular/build:unit-test`. A URL da API vem de `public/app-settings.json`, lido ao iniciar o app (`core/injectables/app-settings.ts`); os services pedem URLs relativas, e o `core/interceptors/app-settings.interceptor.ts` as resolve contra o `apiUrl` (que termina em `/`). Este arquivo acrescenta as regras específicas do front às do [`AGENTS.md`](../AGENTS.md) da raiz (TDD, segurança, performance, contrato com o back e fluxo de trabalho).

## Princípios

### F1. Organização das features

- Cada feature vive na sua pasta em `src/app/` (`categories/`, `transactions/`, `reports/`…), dividida em `pages/`, `components/`, `services/`, `types/` e `testing/`.
- URLs, parâmetros e chamadas HTTP ficam só nos `services/*.service.ts` da feature. As páginas guardam o estado e orquestram diálogos e snackbars: uma lista usa o `infiniteList` de `shared/paging/`, e uma leitura única, o `httpResource`. O estado que cresce demais vira uma classe ao lado da página, sem HTTP e com testes próprios, como o `ImportPreview`. Os componentes de `components/` (filtros, tabela, formulário) são de apresentação e não fazem HTTP.
- Uma feature não importa o interior de outra; o que serve a mais de uma vai para `shared/`.
- Uma feature nova segue o padrão existente (página, filtros, tabela, formulário em diálogo, service, types e rotas carregadas sob demanda a partir de `app.routes.ts`), usando só as partes de que precisa.

_Por quê:_ essas fronteiras mantêm cada feature testável isoladamente e concentram a superfície HTTP em um lugar auditável.

### F2. Contrato e rotas

- Os tipos em `types/` espelham o contrato do back (o OpenAPI da API, `back/docs/api.md` e `back/docs/features/*/contracts/`), sem campos supostos.
- As rotas do front são públicas (o usuário as salva e compartilha): renomear ou remover uma rota exige redirecionar o caminho antigo.

_Por quê:_ um link salvo que quebra é a primeira regressão que o usuário vê.

### F3. Sem banco de dados

- O front não tem banco. Se a feature depende de uma migration do back, o `plan.md` cita a migration e diz o que acontece com o front se ela for desfeita.

### F4. Componentes próprios sobre o CDK

- A interface usa componentes próprios, com o visual do `docs/design.md` e as cores só de `src/_tokens.scss`. Teclado, foco, leitores de tela e camadas não se escrevem à mão: use, nesta ordem, o elemento nativo do HTML, o Angular Aria e o Angular CDK. Comportamento próprio, só quando nenhum deles resolve, com o motivo no `plan.md`.
- Um componente próprio fica em `shared/`, não conhece nenhuma feature e só nasce quando uma tela precisa dele.
- O Angular Material sai um tipo de componente por vez, e cada troca alcança o app inteiro na mesma entrega. Um tipo ainda não trocado continua no Material; um já trocado não volta a ele.
- O alvo são navegadores desktop; layout responsivo ou mobile só quando a spec pedir.

_Por quê:_ o visual é do projeto, mas a acessibilidade é difícil de acertar e fácil de quebrar, e por isso vem de quem já a testou.

## Restrições técnicas

- **Performance**: rotas carregadas sob demanda (`loadChildren`); bibliotecas pesadas, como o Chart.js, só no chunk da rota que as usa; budgets do `angular.json` respeitados: bundle inicial com aviso em 700 kB e erro em 1 MB, estilos por componente com aviso em 4 kB e erro em 8 kB.
- **Segurança**: nada de `innerHTML` com conteúdo dinâmico nem de `bypassSecurityTrust*`. O `public/app-settings.json` é servido a qualquer visitante: só configuração pública, nunca segredos. O `apiDelay` (atraso artificial de cada resposta, em ms) serve só para ver os estados de carregamento no desenvolvimento e fica em `0` no arquivo versionado.
- **Qualidade**: o código passa no `ng lint` (angular-eslint) e segue o Prettier do projeto.

## Ambiente local (Docker)

De dentro de `front/`, `docker compose up` sobe o `ng serve` com hot reload em `http://localhost:4200`. O `node_modules` fica num volume e é reinstalado (`npm ci`) quando o `package-lock.json` muda, antes de qualquer comando do serviço `web`. A API não faz parte deste compose: suba o `back/` ou use o `compose.yaml` da raiz.

## Testes e verificação

De dentro de `front/`, cada comando roda no container, com o Node do projeto: `docker compose run --rm --no-deps web <comando>`. Depois de mudar o `package-lock.json`, reinicie o `web` se ele estiver rodando: o primeiro comando reinstala o `node_modules` que o `ng serve` está usando.

- `npx ng test --watch=false`: a suíte inteira passa, e cada arquivo novo ou alterado tem o seu `*.spec.ts` ao lado. A suíte completa roda sozinha, sem outra suíte, build ou ambiente no ar: juntos, eles esgotam a memória do Docker.
- `npm run lint`
- `npm run build`: sem erro de budget.
- Se o back também mudou, `docker compose run --rm test` em `back/` passa.
- Mudou a identidade visual ou um padrão de interface de forma permanente: atualize `docs/design.md` (tarefa obrigatória do `plan.md`).
