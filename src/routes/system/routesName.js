// src/routes/system/routesName.js
import { Hono } from 'hono'

const rn = new Hono()

rn.get('/', async (c) => {
	try {
		const userList = await c.env.DB.prepare(`SELECT name FROM users`).all()
		if (userList.results.length === 0)
			return c.json({ error: '没有用户' }, 200)
		return c.json(userList.results)
	} catch (e) {
		return c.json({ error: '服务器错误', detail: e.message }, 500)
	}
})

export default rn
