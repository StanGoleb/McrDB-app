#!/usr/bin/env node
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const key = crypto.randomBytes(24).toString('hex')
const p = path.resolve(process.cwd(), 'data', 'api_keys.json')
let arr = []
if (fs.existsSync(p)) {
  try { arr = JSON.parse(fs.readFileSync(p, 'utf8')) } catch(e) { arr = [] }
}
arr = Array.isArray(arr) ? arr : []
arr.push(key)
fs.mkdirSync(path.dirname(p), { recursive: true })
fs.writeFileSync(p, JSON.stringify(arr, null, 2))
console.log('New API key:', key)
console.log('Stored in', p)
