//src/routes/auth.js
import { Hono } from 'hono'

import login from './auth/login.js'
import reg from './auth/reg.js'

const auth = new Hono()

auth.route('/reg', reg)
auth.route('/login', login)

export default auth
