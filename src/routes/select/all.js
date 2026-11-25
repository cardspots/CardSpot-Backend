import { Hono } from 'hono'

const all = new Hono()

all.post('/', async (c) => {
	const merchant = await c.env.DB.prepare(
		//全部调出来
		'SELECT * FROM merchant',
	).all()
	if (!merchant || merchant.length === 0) {
		//检查是否有用户
		return c.json({ error: '暂时没有商家' }, 404)
	}

	return c.json({
		ok: true,
		merchant,
	})
})

export default all
