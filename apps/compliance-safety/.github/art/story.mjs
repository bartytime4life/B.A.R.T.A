// The sample register, opened in memory. Every number in the pictures comes from it.
import {openStore} from '../../store.mjs'
import {seed} from '../../demo.mjs'

export async function sample() {
  const store=openStore(':memory:')
  await seed(store)
  return store
}
