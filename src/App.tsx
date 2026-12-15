import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { Frame, Dialog, confirmAction } from './components/Frame'
import { About, Home } from './components/Home'
import { Practice } from './components/Practice'
import { Analysis } from './components/Analysis'
import { Report } from './components/Report'
import { MemberGate } from './components/MemberGate'
import { OnlineRound } from './lib/challenge'
import { track } from './lib/usage'
import { Stage, ResultPanel } from './components/Stage'
import { Arithmetic, MathDetails } from './levels/Arithmetic'
import { Reaction, ReactionDetails } from './levels/Reaction'
import { Precision, PrecisionDetails } from './levels/Precision'
import { allPassed, emptyHistory, initial, reduce, type Result } from './core/round'
import { loadRecords, saveRecords } from './lib/records'
import { sound } from './lib/audio'

export function Details({ result }: { result: Result }) {
  switch (result.kind) {
    case 'reaction': return <ReactionDetails result={result}/>
    case 'math': return <MathDetails result={result}/>
    case 'precision': return <PrecisionDetails result={result}/>
  }
}

type AppProps = { persistent?: boolean; caption?: string }
export function App({ persistent = true, caption }: AppProps) {
  const [state, dispatch] = useReducer(reduce, persistent, keep => initial(keep ? loadRecords() : emptyHistory()))
  const { phase, mode, level, round, history } = state
  const [saved, setSaved] = useState(true)
  const [modal, setModal] = useState<'practice'|'about'|'exit'>()
  const active = useRef<OnlineRound | undefined>(undefined)
  const online = mode==='challenge' ? active.current : undefined
  const lastHistory = useRef(history)
  // Commit the tiny aggregate before a newly visible result can be reloaded.
  useLayoutEffect(() => {
    if (persistent && lastHistory.current !== history) setSaved(saveRecords(history))
    lastHistory.current = history
  }, [history,persistent])
  useEffect(() => {
    if (phase !== 'checking') window.scrollTo(0,0)
  }, [phase,level])
  const ready = useCallback(() => dispatch({ type: 'ready' }), [])
  const report = useCallback(() => dispatch({ type: 'report' }), [])
  function start() {
    if (persistent && /^https?:$/.test(location.protocol)) {
      active.current=new OnlineRound()
      track('start')
    }
    dispatch({type:'start'})
  }
  const finish = useCallback((result: Result) => {
    if (persistent) {
      online?.finish(result)
      track(online ? `${result.kind}.${result.ok ? 'ok':'fail'}` : 'practice')
    }
    dispatch({ type: 'finish', result, now: Date.now() })
  }, [online,persistent])
  useEffect(()=>{
    if (online && phase==='report' && !allPassed(round)) track('denied')
  },[phase,online,round])
  const reportProps={round,time:state.completedAt!,caption,onUse:persistent ? track : undefined}
  const close = () => setModal(undefined)
  const practice = () => confirmAction(() => setModal('practice'))
  const reset = () => { close(); active.current=undefined; dispatch({ type: 'reset' }) }
  const home = phase === 'home' || phase === 'checking'
  const exit = () => {
    if (phase === 'report' || mode === 'practice') reset()
    else setModal('exit')
  }

  return <Frame onHome={home || phase === 'analysis' || phase === 'world' ? undefined : exit}
    onPractice={phase === 'home' ? practice : undefined}>
    {home && <Home checking={phase === 'checking'} onStart={start} onReady={ready} onAbout={() => setModal('about')}/>}
    {phase === 'level' && <Stage key={level} level={level} mode={mode}>
      {level === 'reaction' ? <Reaction finish={finish} online={online}/> : level === 'math'
        ? <Arithmetic finish={finish} online={online}/> : <Precision finish={finish} online={online}/>}
    </Stage>}
    {phase === 'result' && <ResultPanel mode={mode} entry={round[level]!}
      retry={() => confirmAction(() => dispatch({type:'retry'}))}
      next={mode === 'practice' ? practice : () => confirmAction(() => dispatch({type:'next'}))}>
      <Details result={round[level]!.latest}/>
    </ResultPanel>}
    {phase === 'analysis' && <Analysis onDone={report}/>}
    {(phase==='report' || phase==='world') && (allPassed(round)
      ? <MemberGate {...reportProps} reset={reset} online={online} world={phase==='world'}
          enter={() => dispatch({type:'enter'})} back={() => dispatch({type:'back'})}/>
      : <Report {...reportProps} reset={reset}/>)}
    {modal === 'about' && <Dialog title="为什么需要验证？" onClose={close}><About/></Dialog>}
    {modal === 'practice' && <Dialog title="单关练习" onClose={close}>
      <Practice history={history} saved={saved} clear={() => dispatch({type:'clear'})}
        choose={selected => { close(); sound('click'); dispatch({type:'practice',level:selected}) }}/>
    </Dialog>}
    {modal === 'exit' && <Dialog title="结束本轮验证？" onClose={close}>
      <div className="prose clear-records">
        <p>本轮进度将被清除，已记录的历史最佳成绩会保留。</p>
        <div className="actions">
          <button className="outline" onClick={close}>继续验证</button>
          <button className="primary" onClick={reset}>返回首页</button>
        </div>
      </div>
    </Dialog>}
  </Frame>
}
