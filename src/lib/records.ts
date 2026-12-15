import { clearVisitDay } from './usage'
import { clearPassId } from './pass-count'
import { emptyHistory, type RecordBook } from '../core/round'
import { levels } from '../core/rules'

const key = 'humancheck.scores.1'

// Persist aggregate scores only. Inputs, pointer samples and individual
// attempts stay in the live round and disappear on refresh or reset.
export function loadRecords(): RecordBook {
  const history = emptyHistory()
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}')
    for (const mode of ['practice','challenge'] as const) {
      for (const level of levels) {
        const row = data?.[mode]?.[level]
        if (!row) continue
        const { attempts, passed, best } = row
        if (Number.isSafeInteger(attempts) && attempts > 0 && Number.isSafeInteger(passed) && passed >= 0 && passed <= attempts
            && (best === null || (Number.isFinite(best) && best >= 0))) {
          history[mode][level] = { attempts, passed, best }
        }
      }
    }
  } catch { /* Private mode and invalid JSON start with an empty history. */ }
  return history
}

export function saveRecords(history: RecordBook) {
  try {
    if (levels.some(level => history.challenge[level] || history.practice[level])) {
      localStorage.setItem(key, JSON.stringify(history))
    } else {
      localStorage.removeItem(key)
      clearPassId()
      clearVisitDay()
    }
    return true
  } catch { return false }
}
