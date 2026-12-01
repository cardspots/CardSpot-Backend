// src/routes/profile.js

import { Hono } from 'hono'
import { authMiddleware } from '../utils/auth.js'
import { optionalAuthMiddleware } from '../utils/optionalAuth.js'

const pf = new Hono()

pf.get('/:username', optionalAuthMiddleware, async (c) => {
	const username = c.req.param('username')
	const user = c.get('user')
	const myself = user ? username === user.name : false

	try {
		const userProfile = await c.env.DB.prepare(
			`SELECT id,name,role_id,email_verify,banned FROM users WHERE name = ?`,
		)
			.bind(username)
			.first()
		if (!userProfile) return c.json({ error: '查无此人' }, 404)
		
		const userAddedMerchant = await c.env.DB.prepare(
			`SELECT id,name,city,address FROM merchant WHERE added_user_id = ?`,
		)
			.bind(userProfile.id)
			.all()

		return c.json({
			ok: true,
			userProfile,
			userAddedMerchant: userAddedMerchant.results,
			myself: myself,
		})
	} catch {
		return c.json({ error: '服务器错误' }, 500)
	}
})

pf.get('/', authMiddleware, async (c) => {
	const user = c.get('user')
	console.log(user)

	try {
		const userProfile = await c.env.DB.prepare(
			`SELECT id,name,role_id,email_verify,banned FROM users WHERE name = ?`,
		)
			.bind(user.name)
			.first()

		if (!userProfile) return c.json({ error: '查无此人' }, 404)

		const userAddedMerchant = await c.env.DB.prepare(
			`SELECT id,name,city,address FROM merchant WHERE added_user_id = ?`,
		)
			.bind(userProfile.id)
			.all()

		return c.json({
			ok: true,
			userProfile: userProfile,
			userAddedMerchant: userAddedMerchant.results,
			myself: true,
		})
	} catch {
		return c.json({ error: '服务器错误' }, 500)
	}
})

export default pf
