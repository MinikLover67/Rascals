// The Blood core ships as a fetched Wasm asset: Vite copies the file and keeps
// it out of the JS bundle. Tests in Node (no fetch/location) read the same
// artifact from disk, so this loader stays browser-only.
const files = import.meta.glob<string>('../blood-*.wasm', {
  eager: true, query: '?url', import: 'default',
})

async function loadDelivery() {
  if (import.meta.env.VITE_BLOOD !== '1' || typeof window === 'undefined') return undefined
  const url = files['../blood-core.wasm']
  if (!url) throw new Error('Missing Blood core asset')
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Blood core fetch failed: ${response.status}`)
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {})
  if (typeof instance.exports.__wasm_call_ctors === 'function') instance.exports.__wasm_call_ctors()
  if (typeof instance.exports.delivery_action !== 'function') throw new Error('Invalid Blood ABI')
  return instance.exports.delivery_action as (state: number, attempts: number, elapsed: number, reconnect: number) => number
}

export const bloodDelivery = loadDelivery()
