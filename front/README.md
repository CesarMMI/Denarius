# Denarius

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.21.

Every command below runs from `front/` in Docker, with the project's Node: the `node_modules` lives in a volume and is reinstalled when `package-lock.json` changes. The project rules, including the checks a change must pass, are in [`AGENTS.md`](AGENTS.md).

## Development server

To start a local development server, run:

```bash
docker compose up
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files. The API is a separate project: start `back/` too, or use the `compose.yaml` at the repository root.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
docker compose run --rm --no-deps web npx ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
docker compose run --rm --no-deps web npx ng generate --help
```

## Building

To build the project run:

```bash
docker compose run --rm --no-deps web npm run build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests and lint

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, and then the linter, use the following commands:

```bash
docker compose run --rm --no-deps web npx ng test --watch=false
docker compose run --rm --no-deps web npm run lint
```

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
