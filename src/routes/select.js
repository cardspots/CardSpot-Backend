import { Hono } from 'hono'

import all from './select/all'

const sel = new Hono()

sel.route('/all', all)

export default sel
