import { DAY_MS,dayNumber,usageEvents } from '../shared/protocol.mjs'
import { fields } from './guard.mjs'

export const MAX_DAYS = 90
const dateOf = d=>new Date(d*DAY_MS).toISOString().slice(0,10)
const rate = (n,d)=>d ? Number((n/d).toFixed(4)) : null

// For a requested interval, a visit counts as a unique browser when the
// preceding visit was before the interval. Only a daily histogram is kept.
// No persistent visitor ID or exact visit timestamps are needed.
function summarize(rows,first) {
  let pageViews=0, visitors=0, withoutStorage=0, newVisitors=0
  const sums=new Map()
  for(const {day,event,n} of rows) {
    if(event.startsWith('view:')) {
      pageViews+=n
      const gap=Number(event.slice(5))
      if (gap===-1) withoutStorage+=n
      if (gap===-2) newVisitors+=n
      if (gap===-2 || (first!==null && gap>day-first)) visitors+=n
    } else sums.set(event,(sums.get(event)??0)+n)
  }
  const get=key=>sums.get(key)??0
  const stage=key=>{
    const passed=get(key+'.ok')
    const attempts=passed+get(key+'.fail')
    return {attempts,passed,passRate:rate(passed,attempts)}
  }
  const passed=get('passed'), denied=get('denied'), completed=passed+denied
  return {
    pageViews,visitors,newVisitors,withoutStorage,
    starts:get('start'),completed,passed,denied,passRate:rate(passed,completed),
    levels:{reaction:stage('reaction'),math:stage('math'),precision:stage('precision')},
    practiceAttempts:get('practice'),posterOpens:get('poster'),shareOpens:get('share'),
  }
}

export function usageLedger(db,clock) {
  db.exec(`CREATE TABLE IF NOT EXISTS usage_daily (
      day INTEGER NOT NULL, event TEXT NOT NULL, n INTEGER NOT NULL,
      PRIMARY KEY(day,event)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS usage_start (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1), started INTEGER NOT NULL
    );`)
  db.prepare('INSERT OR IGNORE INTO usage_start VALUES(1,?)').run(clock())
  const startedAt=new Date(db.prepare('SELECT started FROM usage_start').get().started).toISOString()
  const add=db.prepare('INSERT INTO usage_daily VALUES(?,?,1) ON CONFLICT(day,event) DO UPDATE SET n=n+1')
  const all=db.prepare('SELECT day,event,n FROM usage_daily ORDER BY day')
  const increment = event=>add.run(dayNumber(clock()),event)
  return {
    record(body) {
      if (fields(body,'event') && usageEvents.includes(body.event)) increment(body.event)
      else if (fields(body,'event','gap') && body.event==='view' && Number.isInteger(body.gap)
          && body.gap>=-2 && body.gap<=MAX_DAYS) increment('view:'+body.gap)
      else return false
      return true
    },
    recordPass() { increment('passed') },
    report(days,passedBrowsers) {
      if (!Number.isInteger(days) || days<1 || days>MAX_DAYS) throw new RangeError('Days out of range')
      const now=clock(), last=dayNumber(now), first=last-days+1
      const rows=all.all()
      const period=rows.filter(row=>row.day>=first && row.day<=last)
      const daily=Array.from({length:days},(_,index)=>{
        const day=first+index
        return {date:dateOf(day),...summarize(period.filter(row=>row.day===day),day)}
      })
      return {
        timeZone:'Asia/Shanghai',startedAt,asOf:new Date(now).toISOString(),passedBrowsers,
        total:summarize(rows,null),today:daily.at(-1),
        period:{days,from:dateOf(first),to:dateOf(last),...summarize(period,first)},daily,
      }
    },
  }
}

