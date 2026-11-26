import { Hono } from 'hono'
import { authMiddleware } from '../utils/auth'

const pf = new Hono()

pf.get('/:username', authMiddleware, async (c) => {
	const username = c.req.param('username')
	const user = c.get('user')
	let myself = false
	if (username == user.name) {
		myself = true
	}

	try {
		const userProfile = await c.env.DB.prepare(
			`SELECT id,name,role_id,email_verify,banned FROM users WHERE name = ?`,
		)
			.bind(username)
			.first()
		if (!userProfile) return c.json({ error: '查无此人' }, 404)
		return c.json({
			ok: true,
			userProfile,
			myself: myself,
		})
	} catch {
		return c.json({ error: '服务器错误' }, 500)
	}
})

export default pf
