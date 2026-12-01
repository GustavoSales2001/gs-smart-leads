# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
# GS Smart Leads — Frontend

React + Vite interface for the GS Smart Leads API.

## Environment

Copy `.env.example` to `.env.local` and set `VITE_API_URL` to the deployed API origin (without `/api`), for example `https://gs-smart-leads-production.up.railway.app`. Vite embeds this public URL at build time; do not put secrets in `VITE_*` variables.

The interface authenticates with `/api/auth/login` and stores the short-lived bearer token in browser local storage. On first setup, use “Primeiro acesso?” once to register the administrator; the backend only permits the first registration. Leads, conversations, message history, campaigns, and notifications are fetched from the API. Outgoing messages are recorded as queued by the backend; a WhatsApp or email delivery provider is not configured by this application.

## Run

```sh
npm install
cp .env.example .env.local
npm run dev
```

`npm run build` type-checks and builds the frontend.
