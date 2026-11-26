import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import bcrypt from 'bcryptjs' //HASH算法
import { cors } from 'hono/cors'

import auth from './routes/auth.js'
import sel from './routes/select.js'
import pf from './routes/profile.js'
import sys from './routes/system.js'

const app = new Hono()

app.use(
	'*',
	cors({
		origin: ['https://cardspot.mtf.lgbt', 'http://localhost:5173'],
		allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
		allowHeaders: ['Content-Type', 'Authorization'],
		maxAge: 86400,
		credentials: true,
	}),
)

app.get('/', (c) => {
	return c.text('Hello Hono!')
})

app.route('/auth', auth)
app.route('/sel', sel)
app.route('/profile', pf)
app.route('/sys', sys)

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
