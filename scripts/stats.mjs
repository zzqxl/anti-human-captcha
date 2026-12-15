import { readFile } from 'node:fs/promises'

const args=process.argv.slice(2)
const days=args.find(s=>!s.startsWith('--')) ?? '7'
if(!/^[1-9]\d?$/.test(days) || +days>90 ||
   args.filter(s=>!s.startsWith('--')).length>1 || args.some(s=>s.startsWith('--') && !['--https','--json'].includes(s))) {
  console.error('用法 npm run stats -- [1-90] [--https] [--json]')
  process.exit(1)
}

const token=process.env.HC_STATS_TOKEN || (await readFile('/etc/humantest/stats.key','utf8').catch(()=>'')).trim()
if(!token) {
  console.error('请使用部署用户运行，或通过环境变量 HC_STATS_TOKEN 提供只读密钥。')
  process.exit(1)
}
const root=args.includes('--https') ? 'https://www.ideas.zzqxl.top/humantest/' : 'http://127.0.0.1:14319/'
const res=await fetch(new URL('api/stats?days='+days,root),{
  headers:{authorization:'Bearer '+token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
})
if(!res.ok) throw new Error('查询失败 HTTP '+res.status)
const data=await res.json()
if(args.includes('--json')) console.log(JSON.stringify(data,null,2))
else {
  const pct=n=>n==null ? '—':(n*100).toFixed(2)+'%'
  const line=(time,item)=>({
    日期:time,访问:item.pageViews,估算访客:item.visitors,开始:item.starts,完成:item.completed,
    通关:item.passed,通关率:pct(item.passRate),练习:item.practiceAttempts,报告弹窗:item.posterOpens,分享弹窗:item.shareOpens,
  })
  console.log('HumanCheck　北京时间　'+data.period.from+' 至 '+data.period.to)
  console.log('累计已有 '+data.passedBrowsers+' 位「人机」通过测试。以下通关数按轮次计算。')
  console.table([...data.daily.map(d=>line(d.date,d)),line('区间合计',data.period),line('自统计上线',data.total)])
  console.log('所选区间的正式关卡成绩，包含重试')
  const names={reaction:'反应速度',math:'计算能力',precision:'精准控制'}
  console.table(Object.entries(data.period.levels).map(([key,value])=>({
    关卡:names[key],尝试:value.attempts,通过:value.passed,通过率:pct(value.passRate),
  })))
}

