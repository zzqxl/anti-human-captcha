import { describe, expect, it } from 'vitest'
import { judgeReaction, randomTarget } from '../src/core/reaction'
import { judgeMath, newQuestion, product } from '../src/core/math'
import { judgePrecision, raster, type Board } from '../src/core/precision'
import { allPassed, initial, reduce, type Result, type State } from '../src/core/round'

const board: Board = {width: 460, height: 220, a: { x: 35, y: 148 }, b: { x: 425, y: 65 }}
const question = newQuestion()
const finish = (state: State, result: Result) => reduce(state,{type:'finish', result, now: 123})
const start = () => reduce(reduce(initial(), {type:'start'}),{type:'ready'})
function run(mask: number) {
  const samples = raster(board.a,board.b).map((p,t)=>({...p,t}))
  if (!(mask & 4)) samples[9].y++
  const results = [
    judgeReaction(randomTarget(),mask & 1 ? 31.2 : 346),
    judgeMath(question,mask & 2 ? product(question) : '123',83),
    judgePrecision({board,samples}),
  ]
  let state = start()
  for (const r of results) {
    state = finish(state,r)
    expect(state.phase).toBe('result')
    state = reduce(state,{type:'next'})
  }
  expect(state.phase).toBe('analysis')
  return reduce(state,{type:'report'})
}

describe('round state', () => {
  it.each([0,1,2,3,4,5,6,7])('all combinations of three real judgements (mask %i)', mask => {
    const state = run(mask)
    expect(state.phase).toBe('report')
    expect(allPassed(state.round)).toBe(mask === 7)
    expect(reduce(state,{ type:'enter' }).phase).toBe(mask === 7 ? 'world' : 'report')
  })
  it('rejects wrong stage and duplicate actions', () => {
    const state = start()
    expect(finish(state,judgeMath(question,product(question),400))).toBe(state)
    expect(reduce(state,{ type:'enter' })).toBe(state)
    expect(reduce(state,{ type:'report' })).toBe(state)
    expect(reduce(state,{ type:'next' })).toBe(state)
    const done = finish(state,judgeReaction(randomTarget(),61))
    expect(finish(done,judgeReaction(randomTarget(),40))).toBe(done)
    expect(allPassed({})).toBe(false)
  })
  it('scores the last attempt, retains the best and resets only the current round', () => {
    const first = finish(start(),judgeReaction(randomTarget(),41))
    const second = finish(reduce(first,{type:'retry'}),judgeReaction(randomTarget(),349))
    expect(second.round.reaction).toMatchObject({attempts:2, best:41, latest:{ok:false,ms:349}})
    const back = reduce(second,{type:'reset'})
    expect(back.round).toEqual({})
    expect(back.history.challenge.reaction).toMatchObject({attempts:2, best:41, passed:1})
    expect(reduce(back,{type:'clear'})).toEqual(initial())
  })
  it('keeps practice separate and never issues a report from practice',()=>{
    const practice = reduce(initial(), {type:'practice',level:'math'})
    const done = finish(practice,judgeMath(question,product(question),99))
    expect(done.history.challenge).toEqual({})
    expect(done.history.practice.math).toMatchObject({attempts:1,passed:1,best:99})
    expect(reduce(done,{type:'next'})).toBe(done)
    expect(reduce(done,{type:'report'})).toBe(done)
  })
})
