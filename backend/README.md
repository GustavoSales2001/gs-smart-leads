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

Configure o diretório raiz do serviço Railway como `/backend` e o **Config-as-Code File Path** como `/backend/railway.json` (o caminho de configuração é relativo à raiz do repositório, não ao Root Directory). Confirme em cada deployment que a configuração efetiva contém `preDeployCommand: npm run db:deploy`; o pre-deploy precisa terminar com sucesso antes do rollout. Como proteção adicional, `npm start` também executa `npm run db:deploy` antes de abrir a API. O Prisma CLI está em `dependencies` para estar disponível no container de produção. Configure `DATABASE_URL` como referência à variável do serviço PostgreSQL do mesmo projeto (neste projeto, `${{Postgres.DATABASE_URL}}`), `JWT_SECRET` (32+ caracteres aleatórios) e `CORS_ORIGIN` com a origem exata do frontend publicado; se houver mais de uma origem, separe-as por vírgula. Não inclua `/api` na origem. Configure `NODE_ENV=production` e, opcionalmente, `LOG_LEVEL=info` (ou `warn` para reduzir volume). O Railway fornece `PORT`; o Pino emite JSON em stdout em todos os ambientes.

Para conferir a migration em produção, abra os logs do deployment e procure por `prisma migrate deploy` e `All migrations have been successfully applied`. O comando roda somente migrations pendentes, sem reset ou recriação do banco. Em seguida, consulte o deployment ativo e confirme o health check `/api/health`. Se `preDeployCommand` aparecer vazio no manifesto, revise o Config-as-Code File Path acima antes do próximo deploy.

## Observabilidade e logs no Railway

Os logs são escritos como JSON em stdout pelo Pino. `pino-http` registra método, rota (sem query string ou URL desconhecida), status HTTP, ID de requisição e tempo de resposta. Os serviços registram operações de leads, conversas, mensagens, campanhas e notificações usando IDs, status e contagens, sem conteúdo de mensagens. Login registra sucesso pelo ID do usuário e falha sem e-mail, senha ou token.

A inicialização só abre a porta depois de `prisma.$connect()`; os logs indicam início da conexão, sucesso ou falha. `GET /api/health` verifica `SELECT 1` e responde somente com estado geral do banco. Eventos do Prisma e erros HTTP registram códigos e metadados seguros, sem mensagens de erro SQL. SIGTERM/SIGINT fecham o servidor e desconectam o Prisma.

Para consultar: Railway → serviço backend → **Deployments** → deployment ativo → **View logs**. Filtre por `Conexão PostgreSQL estabelecida`, `GS Smart Leads API iniciada`, `request completed`, ou pelos campos JSON `operation` e `event`. Erros aparecem com nível `error` ou `fatal`; use `LOG_LEVEL=debug` temporariamente para aumentar detalhes sem ativar payloads.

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
| DELETE | `/api/conversations/:id` | Excluir conversa e mensagens associadas |
| GET, POST | `/api/conversations/:id/messages` | Consultar histórico e registrar mensagem |
| GET | `/api/notifications` | Listar notificações (`unreadOnly=true` opcional) |
| PATCH | `/api/notifications/:id/read` | Marcar notificação como lida |
| PATCH | `/api/notifications/read-all` | Marcar todas como lidas |
| GET, POST | `/api/campaigns` | Listar e criar campanhas |
| PATCH | `/api/campaigns/:id` | Editar campanha ou agendamento |
| DELETE | `/api/campaigns/:id` | Excluir campanha do administrador autenticado |
| GET | `/api/prospecting/usage` | Consumo de pesquisas, resultados e enriquecimentos do dia |
| POST | `/api/prospecting/search` | Pesquisa autenticada por cidade, estado, segmento e palavra-chave |
| POST | `/api/prospecting/searches/:searchId/businesses/:businessId/enrich` | Consultar CNPJ explicitamente conhecido no openCNPJ |
| POST | `/api/prospecting/searches/:searchId/businesses/:businessId/lead` | Adicionar estabelecimento pesquisado aos leads |

Listagens aceitam `page` e `limit` (máximo 100); leads também aceitam `status` e `search`. A API valida bodies com Zod e responde erros no formato `{ "error": { "code": "...", "message": "..." } }`.

Ao cadastrar ou classificar um lead como `INTERESTED`, a API registra uma notificação interna e um item no histórico na mesma transação. As mensagens `OUTBOUND` são armazenadas com status `QUEUED`; nenhum transporte ou envio real está implementado.

## Prospecção pública

A busca de estabelecimentos usa a [Overpass API](https://overpass-api.de/) (com fallback regional quando a instância primária responde com erro ou falha de rede) e geocodifica cidade/estado pelo [Nominatim](https://nominatim.openstreetmap.org/), tentando [Photon](https://photon.komoot.io/) uma vez quando Nominatim está indisponível. Respeita HTTP 429 sem tentar contornar o limite por outra fonte. A busca só começa por ação do usuário, limita resultados a 20, usa cache local, coalesce geocodificações simultâneas da mesma localidade, serializa chamadas à Overpass e respeita o intervalo de pelo menos 1,1 segundo do Nominatim. Configure `OVERPASS_API_URL`, `OVERPASS_FALLBACK_API_URL`, `NOMINATIM_API_URL`, `PHOTON_API_URL` e um `PROSPECTING_USER_AGENT` identificável para trocar endpoints sem alterar código. Os serviços públicos podem ficar lentos, limitar ou bloquear consultas; a API devolve erro recuperável e não substitui fontes próprias para alto volume.

Cada busca e seus resultados são persistidos no PostgreSQL, associados ao usuário, com IDs OSM únicos e deduplicação por identificador, telefone, e-mail ou nome/endereço. Existe no máximo uma busca ativa por usuário. A API limita a cinco tentativas de enriquecimento por busca e aplica rate limit à rota. CNPJ nunca é inferido: só é consultado se vier explicitamente nas tags do OSM e passar validação de dígitos ou se o usuário informar o número confirmado. O resultado resumido e a data da consulta são armazenados; respostas de CNPJ inválido, não encontrado, limite excedido e indisponibilidade são tratados sem apagar resultados da pesquisa.

As mensagens de atribuição exibem `© OpenStreetMap contributors · ODbL`. Os dados OSM estão sob [Open Database License (ODbL)](https://www.openstreetmap.org/copyright); a redistribuição de bases derivadas pode exigir atribuição e compartilhamento sob os termos da licença. Os dados do openCNPJ vêm de bases públicas, podem estar defasados e não substituem certidões nem consulta oficial da Receita Federal. Nenhuma mensagem é enviada automaticamente.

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
