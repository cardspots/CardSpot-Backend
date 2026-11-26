// src/routes/system.js

import { Hono } from 'hono'

import rn from './system/routesName'

const sys = new Hono()

sys.route('/routesName', rn)

export default sys
