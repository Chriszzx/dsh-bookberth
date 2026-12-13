import assert from 'node:assert/strict'
import test from 'node:test'
import { createRouteHandler, exactRoute } from '../host/routes.js'
import { inject } from '../index.js'

test('bookshelf admits the DSH operator before dispatch, including asset and preflight requests', async () => {
  assert.ok(inject.includes('connection'))
  const requests = []
  let calls = 0
  const handler = createRouteHandler({
    connection: {
      admit(request) {
        requests.push(request)
        return request.admission
      },
    },
    http: { baseHeaders: () => ({}) },
    routes: [exactRoute(['/bookshelf/api/books', '/bookshelf/assets/fixture.mjs'], {
      GET(_req, res) { calls++; res.writeHead(200); res.end() },
      POST(_req, res) { calls++; res.writeHead(201); res.end() },
    })],
  })
  async function send(method, url, admission) {
    const request = { method, url, admission }
    const result = {}
    await handler(request, {
      writeHead(status, headers) { Object.assign(result, { status, headers }) },
      end() { result.ended = true },
    })
    assert.equal(requests.at(-1), request)
    assert.equal(result.ended, true)
    return result
  }
  assert.deepEqual(await send('POST', '/bookshelf/api/books', { rejection: 401 }), {
    status: 401, headers: { 'Cache-Control': 'no-store' }, ended: true,
  })
  assert.equal((await send('GET', '/bookshelf/assets/fixture.mjs', { rejection: 403 })).status, 403)
  assert.equal((await send('OPTIONS', '/bookshelf/api/books', { rejection: 403 })).status, 403)
  assert.equal((await send('GET', '/bookshelf/api/books', { peer: { principal: { kind: 'guest' } } })).status, 403)
  assert.equal((await send('GET', '/bookshelf/api/books', {})).status, 403)
  assert.equal(calls, 0)

  const owner = { peer: { principal: { kind: 'owner' } } }
  assert.equal((await send('GET', '/bookshelf/assets/fixture.mjs', owner)).status, 200)
  assert.equal((await send('OPTIONS', '/bookshelf/api/books', owner)).status, 204)
  assert.equal((await send('POST', '/bookshelf/api/books', { peer: {} })).status, 201)
  assert.equal(calls, 2)
})

test('an already-admitted DSH 0.3.0 Peer dispatches without a second admission', async () => {
  let admittances = 0
  let calls = 0
  const handler = createRouteHandler({
    connection: {
      admit() {
        admittances += 1
        return { rejection: 401 }
      },
    },
    http: { baseHeaders: () => ({}) },
    routes: [exactRoute(['/bookshelf/api/books'], {
      GET(_req, res) { calls += 1; res.writeHead(200); res.end() },
    })],
  })
  const response = () => ({
    status: 0,
    ended: false,
    writeHead(status) { this.status = status },
    end() { this.ended = true },
  })
  const owner = { principal: { kind: 'owner' } }
  const first = response()
  await handler({ method: 'GET', url: '/bookshelf/api/books' }, first, owner)
  assert.equal(first.status, 200)
  assert.equal(first.ended, true)
  assert.equal(calls, 1)
  assert.equal(admittances, 0, 'the 0.3.0 carrier already admitted this request')

  const guest = response()
  await handler({ method: 'GET', url: '/bookshelf/api/books' }, guest, { principal: { kind: 'guest' } })
  assert.equal(guest.status, 403)
  assert.equal(calls, 1, 'a refused Peer must not reach the route table')
})
