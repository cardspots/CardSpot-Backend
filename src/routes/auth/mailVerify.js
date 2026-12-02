import { Resend } from 'resend'
import { Hono } from 'hono'

import { verifyTurnstile } from '../../utils/turnstile.js'
import { authMiddleware } from '../../utils/auth.js'

const mail = new Hono()

// 对验证码进行HMAC加密或验证
async function HMAChash(code, secret) {
	const key = await crypto.subtle.importKey(
		//导入HMAC密钥
		'raw',
		new TextEncoder().encode(secret),
		{
			name: 'HMAC',
			hash: 'SHA-256',
		},
		false,
		['sign'],
	)
	const signature = await crypto.subtle.sign(
		//计算HMAC签名
		'HMAC',
		key,
		new TextEncoder().encode(code),
	)
	return Array.from(new Uint8Array(signature)) //返回结果
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('')
}

mail.post('/send', authMiddleware, async (c) => {
	const resend = new Resend(c.env.RESEND_API_KEY)
	const body = await c.req.json().catch(() => null)
	if (!body) return c.json({ error: '没有机器人验证或者不通过' }, 400)
	const user = c.get('user')

	console.log('用户' + user.name + '请求发送邮箱验证邮件')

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
		return c.json({ error: '人機驗證失敗' }, 403)
	}

	// 生成随机验证码
	let value
	do {
		const random = crypto.getRandomValues(new Uint32Array(1))
		value = random[0]
	} while (value >= 4294000000)
	const code = String(value % 1000000).padStart(6, '0')

	try {
		const userSelect = await c.env.DB.prepare(
			`SELECT id,name,email_verify,banned,email FROM users WHERE id = ?`,
		)
			.bind(user.sub)
			.first()
		if (!userSelect) return c.json({ error: '查无此人' }, 404)
		if (userSelect.email_verify) return c.json({ error: '邮箱已验证' }, 400)
		if (userSelect.banned == 1)
			return c.json({ error: '用户已被封禁' }, 403)

		// 检查是否有发送过验证码的记录，并判断是否超过50秒
		const codeSelect = await c.env.DB.prepare(
			`
				SELECT created_at
				FROM email_verify
				WHERE user_id = ?
				ORDER BY created_at DESC, id DESC
				LIMIT 1
			`,
		)
			.bind(userSelect.id)
			.first()
		if (
			codeSelect &&
			Date.now() - new Date(codeSelect.created_at).getTime() < 50 * 1000
		) {
			//50s是因为给网络波动流出余量
			return c.json({ error: '验证码发送过于频繁，请稍后再试' }, 429)
		}

		//对验证码进行HMAC加密
		const code_hash = await HMAChash(code, c.env.OTP_SECRET)

		// 发送验证码
		const result = await resend.emails.send({
			from: 'CardSpot <noreply@mtf.lgbt>',
			to: [userSelect.email],
			subject: 'CardSpot - 邮箱验证',
			html: `
            <h1>${userSelect.name}，请对您的邮箱进行验证</h1>
            <p>您的验证码是：<strong>${code}</strong></p>
            <p>请在 10 分钟内使用此验证码完成验证。</p>
            <p>如果您没有请求此操作，或者你从没有注册过CardSpot，请忽略此邮件。</p>
			<p>SITE OWNER：星野·ヤスコ<br>晚安</p>
            `,
		})

		//RESEND报错返回
		if (result.error) {
			console.error('Resend error:', result.error)
			return c.json({ error: '邮件发送失败' }, 500)
		}

		// 删除超过10分钟的验证码记录
		await c.env.DB.prepare(`DELETE FROM email_verify WHERE created_at < ?`)
			.bind(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
			.run()

		// 将验证码存入数据库
		await c.env.DB.prepare(
			`INSERT INTO email_verify (user_id,email,code_hash) VALUES (?, ?, ?)`,
		)
			.bind(userSelect.id, userSelect.email, code_hash)
			.run()

		return c.json({
			ok: true,
			message: '邮件发送成功，请检查您的邮箱',
			result: result,
		})
	} catch (e) {
		console.error('邮件发送失败', e)

		return c.json({ error: '邮件发送失败' }, 500)
	}
})

mail.post('/verify', authMiddleware, async (c) => {
	const body = await c.req.json().catch(() => null)
	const code = body
	if (!code) return c.json({ error: '没有提供验证码' }, 400)
	const user = c.get('user')

	try {
		// 提取用户信息并验证是否存在且未验证邮箱
		const userSelect = await c.env.DB.prepare(
			`SELECT id,name,email_verify,banned,email FROM users WHERE id = ?`,
		)
			.bind(user.sub)
			.first()
		if (!userSelect) return c.json({ error: '查无此人' }, 404)
		if (userSelect.email_verify) return c.json({ error: '邮箱已验证' }, 400)
		if (userSelect.banned == 1)
			return c.json({ error: '用户已被封禁' }, 403)

		// 对验证码进行HMAC加密
		const code_hash = await HMAChash(code, c.env.OTP_SECRET)
		// 查询数据库中是否存在对应的验证码记录
		const codeSelect = await c.env.DB.prepare(
			`
			SELECT id, code_hash, created_at
			FROM email_verify
			WHERE user_id = ?
			AND code_hash = ?
			ORDER BY created_at DESC
			LIMIT 1
		`,
		)
			.bind(userSelect.id, code_hash)
			.first()

		if (
			Date.now() - new Date(codeSelect.created_at).getTime() >
			10 * 60 * 1000
		) {
			//50s是因为给网络波动流出余量
			return c.json({ error: '验证码已过期' }, 429)
		}

		//验证码与数据库中的哈希值进行比较
		if (code_hash !== codeSelect.code_hash) {
			return c.json({ error: '验证码错误' }, 400)
		}

		// 更新用户邮箱验证状态
		await c.env.DB.prepare(`UPDATE users SET email_verify = 1 WHERE id = ?`)
			.bind(userSelect.id)
			.run()
		// 删除验证码记录
		await c.env.DB.prepare(`DELETE FROM email_verify WHERE user_id = ?`)
			.bind(userSelect.id)
			.run()

		return c.json({ ok: true, message: '邮箱验证成功' })
	} catch (e) {
		console.error('邮箱验证失败', e)
		return c.json({ error: '邮箱验证失败' }, 500)
	}
})

export default mail
