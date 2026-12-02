// src/routes/profile.js

import { Hono } from 'hono'
import { authMiddleware } from '../utils/auth.js'
import { optionalAuthMiddleware } from '../utils/optionalAuth.js'

const pf = new Hono()

// 获取指定用户名的个人资料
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

		// 如果是自己查看自己的资料，则返回所有添加的商户，否则为保护隐私防止被开盒，不显示任何资料
		const userAddedMerchantResults = myself ? userAddedMerchant.results : []

		return c.json({
			ok: true,
			userProfile,
			userAddedMerchant: userAddedMerchantResults,
			myself: myself,
		})
	} catch {
		return c.json({ error: '服务器错误' }, 500)
	}
})

// 获取当前登录用户的个人资料
pf.get('/', authMiddleware, async (c) => {
	const user = c.get('user')

	try {
		const userProfile = await c.env.DB.prepare(
			`SELECT id,name,role_id,email_verify,email_verify,banned FROM users WHERE name = ?`,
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
