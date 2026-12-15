import { ArrowRight } from 'lucide-react'
import { Report, type ReportProps } from '../components/Report'
import { World } from '../components/World'
import { PassCount } from '../components/PassCount'
import { allPassed } from '../core/round'

const text = { title: '欢迎回来，机器人。', tag: '验证通过', code: '200 ACCESS GRANTED', note: '您已被确认为可信任的机器用户。', review: '硬件状态良好，未检测到人类特征。' }

export function Member({ world,enter,back,count,...report }: ReportProps & {
  world:boolean; enter:()=>void; back:()=>void; count?:number
}) {
  if (!allPassed(report.round)) return null
  if (world) return <World logout={report.reset} back={back} count={count}/>
  return <Report {...report} success={{
    text, counter:<PassCount initial={count}/>,
    details:['机器人','已授予','未检测到','正常','允许访问机器人专属互联网。','人类特征','系统状态'],
    action:<button className="primary" onClick={enter}>进入机器人互联网<ArrowRight/></button>,
  }}/>
}
