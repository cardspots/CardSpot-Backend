import { Hono } from 'hono'

const reg = new Hono()

import { verifyTurnstile } from '../../utils/turnstile.js'
import bcrypt from 'bcryptjs' //HASH算法

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

reg.post('/', async (c) => {
	try {
		const body = await c.req.json().catch(() => null)
		if (!body) return c.json({ error: '你发的JSON事滚木么？' }, 400)

		const { username, email, password, turnstileToken } = body

		if (!username || !email || !password) {
			return c.json({ error: '别人好歹填个错的，你不填事几个意思' }, 400)
		}
		if (typeof password !== 'string' || password.length < 8) {
			//密码不能小于八个字符
			return c.json({ error: '密码不能小于8个字符' }, 400)
		}
		if (typeof email !== 'string' || !EMAIL_RE.test(email.trim()))
			return c.json({ error: '邮箱格式错误' }, 400)
		if (!turnstileToken) return c.json({ error: '请证明你是人' }, 400)

		// Cloudflare Turnstile 验证
		const allowedHostnames =
			c.env.ENVIRONMENT === 'dev'
				? ['localhost', '127.0.0.1']
				: ['cardspot.mtf.lgbt']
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

		const name = String(username).trim()
		const mail = String(email).trim().toLowerCase()

		const hash = await bcrypt.hash(password, 10) //密码变hash

		try {
			await c.env.DB.prepare(
				'INSERT INTO users (name,email, passwd_hash, role_id, email_verify) VALUES (?,?,?,?,?)',
			)
				.bind(name, mail, hash, 3, 0)
				.run() //写入数据库
		} catch (e) {
			if (String(e).includes('UNIQUE')) {
				return c.json({ error: '此邮箱已被注册' }, 409)
			}
			throw e
		}

		return c.json({ ok: true }, 201)
	} catch (e) {
		console.error('Registration error:', e)

		return c.json(
			{
				error: '伺服器內部錯誤',
			},
			500,
		)
	}
})

export default reg
