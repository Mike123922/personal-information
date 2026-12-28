import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const port = Number(process.env.PORT || 8787)
const app = Fastify({ logger: false })

if (existsSync(dist)) {
  await app.register(fastifyStatic, { root: dist, wildcard: false })
}

app.get('/api/health', async () => ({
  ok: true,
  module: 'module-1-input-and-3d-preview',
}))

app.setNotFoundHandler((request, reply) => {
  if (request.url.startsWith('/api/')) return reply.code(404).send({ error: '接口不存在' })
  if (existsSync(path.join(dist, 'index.html'))) return reply.sendFile('index.html')
  return reply.code(404).send({ error: '前端尚未构建，请先执行 npm run build。' })
})

try {
  await app.listen({ port, host: '127.0.0.1' })
  console.log(`MUSE module 1 ready at http://127.0.0.1:${port}`)
} catch (error) {
  console.error(error)
  process.exit(1)
}
