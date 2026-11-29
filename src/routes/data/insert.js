import { Hono } from 'hono'
import { authMiddleware } from '../../utils/auth.js'

const ins = new Hono()

ins.post('/', authMiddleware, async (c) => {
	const body = await c.req.json().catch(() => null) //调用用户post的元数据
	if (!body) return c.json({ error: '未发送表单' }, 400)
	const {
		name,
		company_id,
		address,
		prov,
		city,
		district,
		lng,
		lat,
		selfService,
		turnstileToken,
	} = body
	//if(!company_id)
	const user = c.get('user')

	try {
		if (!turnstileToken) return c.json({ error: '请证明你是人' }, 400)
		// Cloudflare Turnstile 验证
		const allowedHostnames = c.env.ENVIRONMENT
		const verified = await verifyTurnstile(
			body.turnstileToken,
			c.env.TURNSTILE_SECRET,
			c.req.header('CF-Connecting-IP'),
			allowedHostnames,
		)
		if (!verified.success) {
			console.error('Turnstile rejected:', verified)
			return c.json(
				{
					error: '人機驗證失敗',
					detail: verified, // 仅用于临时排查
				},
				403,
			)
		}

		return c.json(
			{
				ok: true,
				message: '投稿成功',
			},
			201,
		)
	} catch (e) {
		return c.json({
			message: '服务器内部错误',
			detail: e,
		})
	}
})

export default ins
