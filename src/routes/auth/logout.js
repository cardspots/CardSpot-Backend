import { Hono } from 'hono'
import { deleteCookie } from 'hono/cookie'

const logout = new Hono()

logout.post('/logout', (c) => {
	deleteCookie(c, 'auth_token', {
		path: '/',
	})
	return c.json({ ok: true })
})

export default logout
