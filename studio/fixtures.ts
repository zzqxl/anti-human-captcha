import { judgeReaction } from '../src/core/reaction'
import { judgeMath, product } from '../src/core/math'
import { judgePrecision, raster, type Board, type Trace } from '../src/core/precision'
import { initial, reduce, type Result, type Round } from '../src/core/round'

export const question = { a: 847293651, b: 392817465 }
export const target = { x: .72, y: .34, wait: 2100 }
export function sampleTrace(perfect = false): Trace {
  const mobile = window.innerWidth <= 680
  const board: Board = mobile
    ? {width:300,height:192,a:{x:32,y:132},b:{x:268,y:60}}
    : {width:546,height:228,a:{x:56,y:161},b:{x:490,y:67}}
  const ideal = raster(board.a,board.b)
  const samples = ideal.map(({x,y},index) => {
    const progress = index/(ideal.length-1)
    const bend = 2.8*Math.sin(5*Math.PI*progress)+6.5*Math.sin(2*Math.PI*progress)+1.1*Math.sin(16*Math.PI*progress)
    return {x,y:perfect ? y : y+Math.round(bend),t:progress*1950}
  })
  return { board,samples }
}

// A preview has labelled fixture inputs. Its report still goes through the
// production judges and state machine, without constructing a success flag.
export function fixtureRound(perfect: boolean): Round {
  let state = reduce(reduce(initial(),{type:'start'}),{type:'ready'})
  const results: Result[] = [
    judgeReaction(target,perfect ? 16.7 : 287.3),
    judgeMath(question,perfect ? product(question) : '',perfect ? 49.8 : 1000,perfect ? undefined : 'timeout'),
    judgePrecision(sampleTrace(perfect)),
  ]
  for (const result of results) {
    state = reduce(state,{type:'finish',result,now:Date.now()})
    state = reduce(state,{ type:'next' })
  }
  return state.round
}
