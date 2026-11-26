import { Hono } from 'hono'
import { sign, verify, decode } from 'hono/jwt' //JWT鉴权
import { setCookie, deleteCookie, getCookie } from 'hono/cookie'
import bcrypt from 'bcryptjs'

const login = new Hono()

login.post('/', async (c) => {
	try{
		const body = await c.req.json().catch(() => null) //调用用户post的元数据
		if (!body) return c.json({ error: '你发的JSON事滚木么？' }, 400) //丫的啥也没有
		const { email, password } = body

		if (!email || !password) {
			//妈的那几把玩意没输邮箱和密码
			return c.json({ error: '别人好歹填个错的，你不填事几个意思' }, 400)
		}
		if (typeof password !== 'string') {
			//密码不能小于八个字符
			return c.json({ error: '什么玩意这是，发的还是字符串么' }, 400)
		}
		if (typeof email !== 'string') return c.json({ error: '邮箱格式错误' }, 400)

		const mail = String(email).trim().toLowerCase() //防止有啥子写抽象邮箱

		const user = await c.env.DB.prepare(
			//将用户数据调出来
			'SELECT id, name, passwd_hash FROM users WHERE email = ?',
		)
			.bind(mail)
			.first()

		if (!user) {
			//检查是否有用户
			return c.json({ error: '邮箱或密码错误' }, 401)
		}
		const valid = await bcrypt.compare(password, user.passwd_hash) //检查密码是否正确
		if (!valid) {
			return c.json({ error: '邮箱或密码错误' }, 401)
		}

		// 签发 JWT
		const payload = {
			sub: String(user.id), // 标准字段，存用户 ID
			name: user.name,
			exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24, // 24 小时后过期
		}
		const secret = c.env.JWT_SECRET // 密钥从环境变量读，别写死在代码里
		const token = await sign(payload, secret, 'HS256')

		setCookie(c, 'auth_token', token, {
			httpOnly: true,
			secure: c.env.ENVIRONMENT !== 'dev',
			sameSite: 'Lax',
			path: '/',
			maxAge: 60 * 60 * 24,
		})

		return c.json({
			ok: true,
			user: { id: user.id, name: user.name },
		})
	}catch(e){
		console.error('LOGIN ERROR:', e?.stack || e)
        return c.json({ error: 'Internal Server Error' }, 500)
	}
})

export default login
