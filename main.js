import { Hono} from 'hono'
import bcrypt from 'bcryptjs'//HASH算法

import auth from './routes/auth.js'

const app = new Hono()

app.get('/', (c) => {
  return c.text('Hello Hono!')
})

app.route('/auth', auth)

console.log('open local database to: http://localhost:8787/cdn-cgi/local/explorer')

export default app