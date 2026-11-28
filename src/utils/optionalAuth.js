import { verify } from 'hono/jwt'
import { getCookie } from 'hono/cookie'

export const optionalAuthMiddleware = async (c, next) => {
	// 获取 Cookie 中的 JWT
	const token = getCookie(c, 'auth_token')
	if (token) {
		try {
			// 验证 JWT
			const payload = await verify(token, c.env.JWT_SECRET, 'HS256')
			// 将用户信息存入 Context
			c.set('user', payload)
		} catch {}
	}
	await next()
}
