/* css-city — savegame persistence: serialize the store to IndexedDB and back,
 * with a debounced autosave that can be wired to reactive state. */

import type { SaveGame } from '@/catalogue'
import { useGame } from '@/composables/useGame'
import { watch } from 'vue'
import { dbGet, dbPut } from './db'

const SLOT = 'default'
const AUTOSAVE_DEBOUNCE_MS = 600

async function saveNow(): Promise<void> {
  const game = useGame()
  await dbPut<SaveGame>(SLOT, game.toSave())
}

export async function loadInto(): Promise<boolean> {
  const game = useGame()
  const save = await dbGet<SaveGame>(SLOT)
  if (!save) return false
  game.loadSave(save)
  return true
}

/** Wire autosave: debounced persist whenever objects/terrain/elapsed change. */
export function startAutosave(): () => void {
  const game = useGame()
  let timer: ReturnType<typeof setTimeout> | undefined

  const stop = watch(
    () => [game.state.objects, game.state.terrain, game.state.zones, game.state.elapsed],
    () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => void saveNow(), AUTOSAVE_DEBOUNCE_MS)
    },
    { deep: true },
  )

  return () => {
    stop()
    if (timer) clearTimeout(timer)
  }
}
