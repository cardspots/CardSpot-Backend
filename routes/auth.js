import { Hono} from 'hono'
import bcrypt from 'bcryptjs'//HASH算法

const auth = new Hono()

auth.post('/reg', async (c) => {
    const {
        username,
        email,
        password
    } = await c.req.json().catch(() => null)//传入注册请求

    if (!username || !email || !password) {
        return c.json({ error: 'username, email, password are required' }, 400)
    }
    if (typeof password !== 'string' || password.length < 8) {
        return c.json({ error: 'password too short' }, 400)
    }
    const name = String(username).trim()
    const mail = String(email).trim().toLowerCase()

    const hash = await bcrypt.hash(password, 10)//密码变hash

    try {
        await c.env.DB.prepare(
            'INSERT INTO users (name,email, passwd_hash) VALUES (?,?,?)'
        ).bind(name,mail, hash).run()//写入数据库
    }catch (e) {
        if (String(e).includes('UNIQUE')) {
            return c.json({ error: 'username or email already exists' }, 409)
        }
        throw e
    }

    return c.json({ ok: true },201)
})

auth.post('/login', async (c) => {
    const body = await c.req.json().catch(() => null)//调用用户post的元数据
    if (!body) return c.json({ error: 'Invalid JSON' }, 400)//丫的啥也没有
    
    const { email, password } = body
    if (!email || !password) {//妈的那几把玩意没输邮箱和密码
        return c.json({ error: 'email and password are required' }, 400)
    }
    const mail = String(email).trim().toLowerCase()//防止有啥子写抽象邮箱

    const user = await c.env.DB.prepare(//将用户数据调出来
        'SELECT id, name, passwd_hash FROM users WHERE email = ?'
    ).bind(mail).first()

    if (!user) {//检查是否有用户
        return c.json({ error: '邮箱或密码错误' }, 401)
    }
    const valid = await bcrypt.compare(password, user.passwd_hash)//检查密码是否正确
    if (!valid) {
        return c.json({ error: '邮箱或密码错误' }, 401)
    }

    return c.json({
        ok: true,
        user: { id: user.id, name: user.name }
    })
})

export default auth