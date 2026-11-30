import { Hono } from 'hono'
import { authMiddleware } from '../../utils/auth.js'
import { verifyTurnstile } from '../../utils/turnstile.js'

import { pca } from 'cn-division'

const ins = new Hono()

//这是我见过最几把抽象的玩意，后端代码量比前端少2.4倍的东西，你看到这玩意你是不知道这b前端要写多少东西，
//幸亏这b有一些const事一个量一行，不然还能在短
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

		cardScheme,
		//digitalWallet,//暂时不用这个
		entryMode,

		turnstileToken, //机器人验证前后端验证
	} = body

	//将非必填项填充为NULL
	const company_id_ins = company_id ? company_id : null
	const district_ins = district ? district : null
	const selfService_ins = selfService ? selfService : null

	//用户偷懒每天的让它补上
	if (!name || !address || !prov || !city || !lat || !lng) {
		return c.json(
			{
				error: '未填必填项目',
			},
			400,
		)
	}

	//用户输错了行政区划
	const provVerified = Object.hasOwn(pca, prov)
	const cityVerified = provVerified && Object.hasOwn(pca[prov], city)
	const districtVerified = cityVerified && pca[prov][city].includes(district)

	if (!provVerified || !cityVerified || !districtVerified) {
		return c.json(
			{
				errcode: 400,
				error: '行政区划信息无效',
			},
			400,
		)
	}
	//检查卡组织和刷卡方式是否为数组
	if (!Array.isArray(cardScheme) || !Array.isArray(entryMode)) {
		return c.json(
			{
				error: '卡组织和刷卡方式必须为数组',
			},
			400,
		)
	}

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

		try {
			//console.log(name,company_id,address,prov,city,district,lng,lat,user.sub,selfService)
			const resultMerchant = await c.env.DB.prepare(
				`INSERT INTO merchant (
					name,
					company_id,
					address,
					prov,
					city,
					district,
					lng,lat,
					added_user_id,
					selfService
				) VALUES(?,?,?,?,?,?,?,?,?,?)`,
			)
				.bind(
					name,
					company_id_ins,
					address,
					prov,
					city,
					district_ins,
					lng,
					lat,
					user.sub,
					selfService_ins,
				)
				.run()
			const merchant_id = resultMerchant.meta.last_row_id

			const cardSchemeStatements = cardScheme.map((scheme) =>
				c.env.DB.prepare(
					`
					INSERT INTO cardScheme(name, merchant_id)
					VALUES (?, ?)
				`,
				).bind(scheme, merchant_id),
			)

			const entryModeStatements = entryMode.map((mode) =>
				c.env.DB.prepare(
					`
					INSERT INTO entryMode(mode, merchant_id)
					VALUES (?, ?)
				`,
				).bind(mode, merchant_id),
			)

			try {
				await c.env.DB.batch([
					...cardSchemeStatements,
					...entryModeStatements,
				])
			} catch (e) {
				return c.json(
					{
						error: '写入支持卡组织和刷卡方式内容失败，但是商家基本信息已经写入',
					},
					500,
				)
			}
		} catch (e) {
			if (String(e).includes('UNIQUE')) {
				return c.json(
					{ error: '似乎已经有这家店了，去查一下吧。' },
					409,
				)
			}
			throw e
		}

		return c.json(
			{
				ok: true,
				message: '投稿成功',
			},
			201,
		)
	} catch (e) {
		console.error('Merchant API ERROR:', e)
		return c.json(
			{
				message: '服务器内部错误',
				detail: e,
			},
			500,
		)
	}
})

export default ins
