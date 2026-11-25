import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import bcrypt from 'bcryptjs' //HASH算法
import { cors } from 'hono/cors'

import auth from './routes/auth.js'
import sel from './routes/select.js'

const app = new Hono()

app.use(
	'/auth/*',
	cors({
		origin: 'http://localhost:5173',
		allowMethods: ['POST', 'GET', 'OPTIONS'],
		allowHeaders: ['Content-Type', 'Authorization'],
		credentials: true,
	}),
)
app.use(
	'/sel/*',
	cors({
		origin: 'http://localhost:5173',
		allowMethods: ['POST', 'GET', 'OPTIONS'],
		allowHeaders: ['Content-Type', 'Authorization'],
	}),
)

app.get('/', (c) => {
	return c.text('Hello Hono!')
})

app.route('/auth', auth)
app.route('/sel', sel)

app.onError((err, c) => {
	if (err instanceof HTTPException) {
		return c.json({ error: err.message }, err.status)
	}
	console.error(err)
	return c.json({ error: 'Internal Server Error' }, 500)
})

console.log(
	'open local database to: http://localhost:8787/cdn-cgi/local/explorer',
)

export default app
