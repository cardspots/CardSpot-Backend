const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export async function verifyTurnstile(token, secret, ip, allowedHostnames) {
	console.log('verifyTurnstile called:', {
		allowedHostnames,
		hasToken: Boolean(token),
	})
    if (typeof token !== 'string' || !token || !secret) {
        return {
            success: false,
            reason: 'missing-token-or-secret',
        }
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

        if (!response.ok) {
            return {
                success: false,
                reason: 'siteverify-http-error',
                status: response.status,
            }
        }

        const result = await response.json()

        console.log('Turnstile result:', {
            success: result.success,
            hostname: result.hostname,
            errorCodes: result['error-codes'],
        })

        if (result.success !== true) {
            return {
                success: false,
                reason: 'turnstile-failed',
                errorCodes: result['error-codes'],
            }
        }

        if (!allowedHostnames.includes(result.hostname)) {
            return {
                success: false,
                reason: 'hostname-mismatch',
                hostname: result.hostname,
            }
        }

        return { success: true }
    } catch (err) {
        console.error('Turnstile verification error:', err)

        return {
            success: false,
            reason: 'verification-exception',
        }
    }
}