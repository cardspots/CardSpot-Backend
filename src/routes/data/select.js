import { Hono } from 'hono'

const sel = new Hono()

sel.post('/', async (c) => {
	const body = await c.req.json().catch(() => null) //调用用户post的元数据
	if (!body) return c.json({ error: '没有限定筛选条件' }, 400)

	const { city, district, verify } = body

	let sql = `
        SELECT
            merchant.*,
            added_user.name AS added_user_name,
            verify_merchant_user.name AS verify_merchant_user
        FROM merchant
        LEFT JOIN users AS added_user
            ON merchant.added_user_id = added_user.id
        LEFT JOIN users AS verify_merchant_user
            ON merchant.verify = verify_merchant_user.id
        WHERE merchant.city = ?
    `
	const params = [city]

	//以下是对于各种tag的if
	if (district) {
		sql += ' AND district = ?'
		params.push(district)
	}
	if (verify === 'true') {
		sql += 'AND verify IS NOT NULL'
	} else if (verify === 'false') {
		sql += 'AND verify IS NULL'
	}

	const merchant = await c.env.DB.prepare(sql)
		.bind(...params)
		.all()

	if (!merchant.results || merchant.results.length == 0) {
		//检查是否有用户
		return c.json({ error: '未查询到商家' }, 404)
	}

	return c.json({
		ok: true,
		merchant,
	})
})

sel.get('/company', async (c) => {
	try {
		const company = await c.env.DB.prepare('SELECT * FROM company').all()

		//如果没有公司，返回err
		if (!company.results || company.results == 0)
			return c.json({ error: '暂时没有连锁品牌' }, 404)
		return c.json({
			ok: true,
			company,
		})
	} catch {
		return c.json(
			{
				error: '伺服器內部錯誤',
			},
			500,
		)
	}
})

export default sel
