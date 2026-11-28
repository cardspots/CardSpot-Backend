// src/utils/auth.js

import { verify } from 'hono/jwt'
import { getCookie } from 'hono/cookie'

export const authMiddleware = async (c, next) => {
	// 获取 Cookie 中的 JWT
	const token = getCookie(c, 'auth_token')

	console.log('token:' + token)

	if (!token) {
		return c.json({ error: '请先登录' + token }, 401)
	}

	try {
		// 验证 JWT
		const payload = await verify(token, c.env.JWT_SECRET, 'HS256')

		// 将用户信息存入 Context
		c.set('user', payload)

		await next()
	} catch (err) {
		return c.json({ error: '登录状态已失效，请重新登录' }, 401)
	}
}
