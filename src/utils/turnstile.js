const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export async function verifyTurnstile(token, secret, ip, allowedHostnames) {
	if (typeof token !== 'string' || !token || !secret) {
		return false
	}

	try {
		const response = await fetch(VERIFY_URL, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/x-www-form-urlencoded',
			},
			body: new URLSearchParams({
				secret,
				response: token,
				...(ip ? { remoteip: ip } : {}),
			}),
		})

		if (!response.ok) return false

		const result = await response.json()

		console.log('Success:', result.success)
		console.log('Action:', JSON.stringify(result.action))
		console.log('Hostname:', result.hostname)
		console.log('Action match:', result.action === 'register')

		return (
			result.success === true &&
			result.action === 'register' &&
			allowedHostnames.includes(result.hostname)
		)
	} catch (err) {
		console.error('Turnstile verification error:', err)
		return false
	}
}
