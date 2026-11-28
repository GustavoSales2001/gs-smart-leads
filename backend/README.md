# GS Smart Leads API

API REST independente em Node.js, Express, TypeScript e PostgreSQL, preparada para deploy no Railway. O backend não envia mensagens nem conecta serviços externos: mensagens de saída são registradas como `QUEUED`, sem entrega.

## Requisitos

- Node.js 20.19+, 22.12+ ou 24+
- npm
- PostgreSQL 14 ou superior

## Desenvolvimento local

```bash
cd backend
npm install
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copie o valor gerado para `JWT_SECRET` no `.env` e ajuste `DATABASE_URL` para seu PostgreSQL local. `CORS_ORIGIN` aceita uma lista de origens separadas por vírgula. Em seguida, aplique a migration e inicie a API:

```bash
npm run db:deploy
npm run dev
```

`npm run dev` gera o Prisma Client automaticamente antes de iniciar. Para desenvolver alterações no schema Prisma, use `npm run db:migrate -- --name nome_da_migration`. O comando cria uma migration e atualiza o Prisma Client.

## Build e produção

```bash
npm run build
npm start
```

Configure o diretório raiz do serviço Railway como `/backend`. O deploy usa `railway.json`: `npm run build`, aplica migrations com `npm run db:deploy` antes de iniciar e monitora `GET /api/health`. Configure no Railway `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN` e, opcionalmente, `LOG_LEVEL` e `NODE_ENV`. O Railway fornece `PORT`.

## Cadastro inicial e autenticação

`POST /api/auth/register` cria o primeiro administrador e retorna um JWT. O endpoint é limitado a 10 tentativas por IP a cada 15 minutos e, depois da primeira conta, bloqueia novos cadastros. O lock transacional do PostgreSQL impede que requisições simultâneas criem vários administradores.

```json
{
  "name": "Administrador",
  "email": "admin@exemplo.com",
  "password": "uma-senha-forte-com-12"
}
```

`POST /api/auth/login` recebe `email` e `password`. As rotas protegidas exigem `Authorization: Bearer <token>`; o JWT expira em 12 horas. Senhas são armazenadas com bcrypt e nunca retornadas pela API.

## Rotas

Todas as rotas abaixo, exceto health e autenticação, exigem JWT:

| Método | Rota | Ação |
|---|---|---|
| GET | `/api/health` | Verifica API e conexão com o banco |
| POST | `/api/auth/register` | Cadastro único do primeiro administrador |
| POST | `/api/auth/login` | Login |
| GET, POST | `/api/leads` | Listar e cadastrar leads |
| PATCH, DELETE | `/api/leads/:id` | Editar ou excluir lead |
| GET | `/api/leads/:id/history` | Histórico de alterações do lead |
| GET, POST | `/api/conversations` | Listar e cadastrar conversas |
| PATCH | `/api/conversations/:id` | Atualizar status da conversa |
| GET, POST | `/api/conversations/:id/messages` | Consultar histórico e registrar mensagem |
| GET | `/api/notifications` | Listar notificações (`unreadOnly=true` opcional) |
| PATCH | `/api/notifications/:id/read` | Marcar notificação como lida |
| PATCH | `/api/notifications/read-all` | Marcar todas como lidas |
| GET, POST | `/api/campaigns` | Listar e criar campanhas |
| PATCH | `/api/campaigns/:id` | Editar campanha ou agendamento |

Listagens aceitam `page` e `limit` (máximo 100); leads também aceitam `status` e `search`. A API valida bodies com Zod e responde erros no formato `{ "error": { "code": "...", "message": "..." } }`.

Ao cadastrar ou classificar um lead como `INTERESTED`, a API registra uma notificação interna e um item no histórico na mesma transação. As mensagens `OUTBOUND` são armazenadas com status `QUEUED`; nenhum transporte ou envio real está implementado.

## Estrutura

```text
backend/
├── prisma/
│   ├── migrations/
│   └── schema.prisma
├── src/
│   ├── config/
│   ├── controllers/
│   ├── middlewares/
│   ├── routes/
│   ├── schemas/
│   ├── services/
│   ├── types/
│   ├── generated/prisma/  # gerado pelo Prisma Client
│   ├── app.ts
│   └── server.ts
├── .env.example
├── package.json
├── prisma.config.ts
├── railway.json
└── tsconfig.json
```
