import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { cors } from 'hono/cors'

import auth from './routes/auth.js'
import data from './routes/data.js'
import pf from './routes/profile.js'
import sys from './routes/system.js'

const app = new Hono()

app.use(
	'*',
	cors({
		origin: [
			'https://cardspot.mtf.lgbt',
			'https://preview.cardspot.mtf.lgbt',
			'http://localhost:5173',
			'http://localhost:8787',
			'http://localhost:8788',
			'https://dev.cardspot-frontend.pages.dev',
		],
		allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
		allowHeaders: ['Content-Type', 'Authorization'],
		maxAge: 86400,
		credentials: true,
	}),
)

app.get('/', (c) => {
	return c.text('操你妈你个臭傻逼🤣')
})

app.route('/auth', auth)
app.route('/data', data)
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
