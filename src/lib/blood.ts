// The trial build must fail loudly if the compiler output wasn't bundled.
const files = import.meta.glob<string>('../blood-*.wasm', {
  eager: true, query: '?inline', import: 'default',
})

function loadDelivery() {
  if (import.meta.env.VITE_BLOOD !== '1') return undefined
  const url = files['../blood-core.wasm']
  if (!url?.includes(';base64,')) throw new Error('Missing inline Blood core')
  const bytes = Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0))
  const { exports } = new WebAssembly.Instance(new WebAssembly.Module(bytes), {})
  if (typeof exports.__wasm_call_ctors === 'function') exports.__wasm_call_ctors()
  if (typeof exports.delivery_action !== 'function') throw new Error('Invalid Blood ABI')
  return exports.delivery_action as (state: number, attempts: number, elapsed: number, reconnect: number) => number
}

export const bloodDelivery = loadDelivery()
