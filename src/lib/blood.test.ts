import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Node has no fetch/location for a Vite asset URL, so the test instantiates
// the same compiled Blood module straight from the build output.
async function loadDelivery() {
  const bytes = readFileSync('src/blood-core.wasm')
  const { instance } = await WebAssembly.instantiate(bytes, {})
  const call = instance.exports.delivery_action
  expect(call).toBeTypeOf('function')
  return call as (state: number, attempts: number, elapsed: number, reconnect: number) => number
}

test.skipIf(import.meta.env.VITE_BLOOD !== '1')('Blood matches DM retry boundaries and stops on ack', async () => {
  const delivery = await loadDelivery()
  expect(delivery(1, 0, 0, 0)).toBe(1)
  for (let attempts = 0; attempts <= 20; attempts++) {
    const delay = Math.min(300000, 8000 * 2 ** Math.max(0, attempts - 1))
    expect(delivery(2, attempts, delay - 1, 0)).toBe(0)
    expect(delivery(2, attempts, delay, 0)).toBe(2)
    expect(delivery(2, attempts, 8000, 1)).toBe(1)
    expect(delivery(0, attempts, 300000, 0)).toBe(0)
  }
})
