//src/routes/data.js
import { Hono } from 'hono'

import sel from './data/select.js'
import ins from './data/insert.js'

const data = new Hono()

data.route('/sel', sel)
data.route('/ins', ins)

export default data
