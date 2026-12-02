import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import test from 'node:test'
import express, { type RequestHandler } from 'express'

process.env.NODE_ENV ??= 'test'
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test'
process.env.JWT_SECRET ??= 'route-integration-tests-only-secret-32-chars'

async function listen(app: express.Express) {
  const server: Server = createServer(app)
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve())
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Servidor de teste não abriu uma porta TCP.')
  return { server, url: `http://127.0.0.1:${address.port}` }
}

test('rotas de prospecção estão montadas, protegidas e validam antes do controller', async (t) => {
  const [{ app }, { createProspectingRouter }, { UserRole }, { errorHandler }, { createSearchController }] = await Promise.all([
    import('../app.js'), import('./prospecting.routes.js'), import('../generated/prisma/client.js'),
    import('../middlewares/error.middleware.js'), import('../controllers/prospecting.controller.js'),
  ])
  const productionApi = await listen(app)
  t.after(() => new Promise<void>((resolve, reject) => productionApi.server.close((error) => error ? reject(error) : resolve())))

  const searchPath = '/api/prospecting/search'
  const unauthedPost = await fetch(`${productionApi.url}${searchPath}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  assert.equal(unauthedPost.status, 401, 'POST search deve existir e exigir autenticação')
  assert.equal((await unauthedPost.json()).error.code, 'AUTH_REQUIRED')
  const unauthedUsage = await fetch(`${productionApi.url}/api/prospecting/usage`)
  assert.equal(unauthedUsage.status, 401, 'GET usage deve existir e exigir autenticação')
  assert.equal((await fetch(`${productionApi.url}/api/leads`)).status, 401, 'rotas de leads continuam montadas e protegidas')
  const unauthedConversationDelete = await fetch(`${productionApi.url}/api/conversations/00000000-0000-4000-8000-000000000004`, { method: 'DELETE' })
  assert.equal(unauthedConversationDelete.status, 401, 'DELETE de conversas deve existir e exigir autenticação')
  const invalidLogin = await fetch(`${productionApi.url}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  assert.equal(invalidLogin.status, 400, 'rota de autenticação e validação existentes continuam ativas')

  const reached: string[] = []
  const testAuth: RequestHandler = (req, res, next) => {
    if (req.header('authorization') !== 'Bearer integration-test') {
      res.status(401).json({ error: { code: 'AUTH_REQUIRED', message: 'Autenticação obrigatória.' } })
      return
    }
    req.user = { id: '00000000-0000-4000-8000-000000000001', email: 'route-test@example.invalid', role: UserRole.ADMIN }
    next()
  }
  const testRouter = createProspectingRouter({
    authenticate: testAuth,
    usage: (_req, res) => { reached.push('usage'); res.status(200).json({ reached: 'usage' }) },
    search: createSearchController(async (_input, userId) => { reached.push(`search:${userId}`); return { reached: 'search' } }),
    enrich: (_req, res) => { reached.push('enrich'); res.status(200).json({ reached: 'enrich' }) },
    importAsLead: (_req, res) => { reached.push('lead'); res.status(201).json({ reached: 'lead' }) },
  })
  const testApp = express()
  testApp.use(express.json())
  testApp.use('/api/prospecting', testRouter)
  testApp.use(errorHandler)
  const testApi = await listen(testApp)
  t.after(() => new Promise<void>((resolve, reject) => testApi.server.close((error) => error ? reject(error) : resolve())))

  const invalidSearch = await fetch(`${testApi.url}${searchPath}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer integration-test' },
    body: JSON.stringify({ city: '', state: 'SP', segment: 'not-a-segment' }),
  })
  assert.equal(invalidSearch.status, 400)
  assert.equal((await invalidSearch.json()).error.code, 'VALIDATION_ERROR')
  assert.equal(reached.length, 0, 'payload inválido deve ser barrado antes do controller')

  const validSearch = await fetch(`${testApi.url}${searchPath}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer integration-test' },
    body: JSON.stringify({ city: 'Campinas', state: 'SP', segment: 'restaurants' }),
  })
  assert.equal(validSearch.status, 200)
  assert.deepEqual(await validSearch.json(), { reached: 'search' })
  assert.deepEqual(reached, ['search:00000000-0000-4000-8000-000000000001'], 'usuário autenticado com payload válido alcança o controller e o serviço recebe o userId')

  const headers = { Authorization: 'Bearer integration-test', 'Content-Type': 'application/json' }
  const usage = await fetch(`${testApi.url}/api/prospecting/usage`, { headers })
  assert.equal(usage.status, 200)
  assert.deepEqual(await usage.json(), { reached: 'usage' })
  const searchId = '00000000-0000-4000-8000-000000000002'
  const businessId = '00000000-0000-4000-8000-000000000003'
  const enrich = await fetch(`${testApi.url}/api/prospecting/searches/${searchId}/businesses/${businessId}/enrich`, { method: 'POST', headers, body: '{}' })
  assert.equal(enrich.status, 200)
  assert.deepEqual(await enrich.json(), { reached: 'enrich' })
  const lead = await fetch(`${testApi.url}/api/prospecting/searches/${searchId}/businesses/${businessId}/lead`, { method: 'POST', headers, body: JSON.stringify({ notes: 'teste de integração' }) })
  assert.equal(lead.status, 201)
  assert.deepEqual(await lead.json(), { reached: 'lead' })
  assert.deepEqual(reached, ['search:00000000-0000-4000-8000-000000000001', 'usage', 'enrich', 'lead'])
})
