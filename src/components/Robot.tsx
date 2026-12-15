// "小检" — a porcelain shell, two floating hands and a status shield.
// Strokes, reflections and expressions stay crisp even on a 4K recording.
type Mood = 'normal' | 'scanning' | 'denied' | 'welcome'

export function Robot({ mood = 'normal' }: { mood?: Mood }) {
  const bad = mood === 'denied'
  const happy = mood === 'welcome'
  return <svg className={`robot robot-${mood}`} viewBox="0 0 260 242" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="steel" x2=".8" y2=".8">
        <stop stopColor="#7596cc"/><stop offset=".4" stopColor="#fbffff"/><stop offset="1" stopColor="#718ec1"/>
      </linearGradient>
      <radialGradient id="casing" cx=".42" cy=".24" r=".79">
        <stop stopColor="#fff"/><stop offset=".48" stopColor="#f9fcff"/>
        <stop offset=".7" stopColor="#e3efff"/><stop offset=".88" stopColor="#bacdf5"/>
        <stop offset=".955" stopColor="#99b2e1"/><stop offset="1" stopColor="#eff8ff"/>
      </radialGradient>
      <linearGradient id="rim" x1=".4" y1="0" x2=".6" y2="1">
        <stop stopColor="#98afce"/><stop offset=".56" stopColor="#bac9e6"/><stop offset=".87" stopColor="#fff"/>
      </linearGradient>
      <radialGradient id="glass" cx=".46" cy=".49" r=".66">
        <stop stopColor="#1a2b51"/><stop offset=".75" stopColor="#0b162e"/>
        <stop offset=".84" stopColor="#223d68"/><stop offset="1" stopColor="#6690d1"/>
      </radialGradient>
      <linearGradient id="sheen" x1="0" y1="0" x2=".24" y2=".9">
        <stop stopColor="#fff" stopOpacity=".34"/><stop offset=".8" stopColor="#b0dfff" stopOpacity=".01"/>
      </linearGradient>
      <radialGradient id="bead" cx=".36" cy=".23" r=".79">
        <stop stopColor="#b6edff"/><stop offset=".26" stopColor="#4b9aff"/>
        <stop offset=".64" stopColor="#1765ff"/><stop offset=".92" stopColor="#0f49ce"/><stop offset="1" stopColor="#83beff"/>
      </radialGradient>
      <linearGradient id="diode" x1=".3" y1="0" x2=".75" y2="1">
        <stop stopColor="#a8f9ff"/><stop offset=".4" stopColor="#5fe6ff"/><stop offset="1" stopColor="#2693ff"/>
      </linearGradient>
      <linearGradient id="chassis" x1=".46" y1=".06" x2=".51" y2=".98">
        <stop stopColor="#496599"/><stop offset=".22" stopColor="#aec6ed"/><stop offset=".55" stopColor="#fff"/>
        <stop offset=".73" stopColor="#f3f8ff"/><stop offset="1" stopColor="#bdcef0"/>
      </linearGradient>
      <linearGradient id="badge" x1=".3" y1="0" x2=".56" y2="1">
        <stop stopColor={bad ? '#ff8575' : happy ? '#36ddbc' : '#56abff'}/>
        <stop offset=".48" stopColor={bad ? '#f94a49' : happy ? '#0cb592' : '#2676ff'}/>
        <stop offset="1" stopColor={bad ? '#d12738' : happy ? '#058669' : '#114ddd'}/>
      </linearGradient>
      <filter id="blurLight" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4"/></filter>
      <filter id="badgeShade" x="-.5" width="2" height="2"><feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#2059be" floodOpacity=".3"/></filter>
    </defs>
    <ellipse cx="130" cy="228" rx="54" ry="4" fill="#346df1" opacity=".15" filter="url(#blurLight)"/>
    <g className="bot-body">
      <path d="M103 150h54v22h-54z" fill="#425b91"/>
      <path d="M130 211c-35 0-42-11-42-33 0-13 12-24 42-24s42 11 42 24c0 22-7 33-42 33Z" fill="url(#chassis)" stroke="#b3caef"/>
      {[-1,1].map(sign=><g key={sign} transform={sign === 1 ? undefined : 'translate(260 0) scale(-1 1)'}>
        <path d="m85 165 16 13-11 13-16-10z" fill="#4675cd"/>
        <path d="M89 162c-9-3-18 2-24 12-7 11-10 25-1 29 10 6 24-4 30-17 6-13 3-21-5-24Z" fill="url(#casing)" stroke="#b4cced"/>
        <path d="M64 183q5-14 17-18" stroke="#fff" strokeWidth="3.5" strokeLinecap="round"/>
      </g>)}
      <g className="bot-head">
        <path d="M130 46V23" stroke="url(#steel)" strokeWidth="7"/>
        <circle cx="130" cy="19" r="11.5" fill="url(#bead)" stroke="#fff" strokeWidth="1.5"/>
        <ellipse cx="127" cy="15" rx="3" ry="1.85" fill="#fff" opacity=".75" transform="rotate(-18 127 15)"/>
        {[-1,1].map(sign=><g key={sign} transform={sign === 1 ? undefined : 'translate(260 0) scale(-1 1)'}>
          <rect x="32" y="79" width="39" height="52" rx="18" fill="url(#casing)" stroke="#b4cbee"/>
          <rect x="36" y="81" width="30" height="47" rx="14" fill="url(#bead)"/>
          <path d="M40 104q-1-14 6-17" stroke="#92e0ff" strokeWidth="2.3" strokeLinecap="round"/>
        </g>)}
        <path d="M130 39C75 39 47 56 47 107c0 38 25 55 83 55s83-17 83-55c0-51-28-68-83-68Z" fill="url(#casing)" stroke="#b5cdef" strokeWidth="1.15"/>
        <path d="M56 84c6-33 35-41 74-41 29 0 54 4 68 24" stroke="#fff" strokeWidth="3.5" strokeLinecap="round"/>
        <path d="M130 62c-49 0-68 8-68 43 0 33 19 40 68 40s68-7 68-40c0-35-19-43-68-43Z" fill="url(#glass)" stroke="url(#rim)" strokeWidth="4.5"/>
        <path d="M72 105c-1-35 20-37 58-37 19 0 37 2 48 7-48 1-80 15-106 39Z" fill="url(#sheen)"/>
        <path d="M81 79q10-9 39-9" stroke="#effaff" opacity=".42" strokeWidth="2.5" strokeLinecap="round"/>
        <g className="bot-eyes">
          {[104,156].map(x => <g key={x} transform={`translate(${x} 104)`}>
            <ellipse rx="9" ry={bad ? 5 : 16} fill="#0085fa" opacity=".66" filter="url(#blurLight)"/>
            {happy ? <path d="M-10 3q10-17 20 0" stroke="url(#diode)" strokeLinecap="round" strokeWidth="7"/>
              : <rect x={bad ? -11 : -7} y={bad ? -3.5 : -14} width={bad ? 22 : 14} height={bad ? 7 : 28} rx="7" fill="url(#diode)"/>}
          </g>)}
        </g>
        {!bad && <path d="M123 116q7 7 14 0" stroke="#69dcff" strokeWidth="3.5" strokeLinecap="round"/>}
      </g>
      <g filter="url(#badgeShade)">
        <path d="m130 157 30 11v15c0 18-15 29-30 35-15-6-30-17-30-35v-15Z" fill="url(#badge)" stroke="#fff" strokeLinejoin="round" strokeWidth="3"/>
        <path d="m130 164 23 8v11c0 13-9 22-23 28-14-6-23-15-23-28v-11Z" stroke="white" strokeOpacity=".34" strokeWidth="1.3" strokeLinejoin="round"/>
        <path d={bad ? 'm122 178 16 16m0-16-16 16' : 'm119 185 8 8 15-16'} stroke="white" strokeLinecap="round" strokeLinejoin="round" strokeWidth="6"/>
      </g>
    </g>
  </svg>
}

export function Mascot({ mood = 'normal' }: { mood?: Mood }) {
  return <div className="mascot" aria-hidden="true">
    <svg className="constellation" viewBox="0 0 300 170" fill="none">
      <path d="M60 48q2 10 11 12-9 1-11 12-2-10-11-12 9-2 11-12Z" fill="#6da8ff"/>
      <path d="M236 18q3 14 14 16-12 2-14 16-2-14-14-16 12-2 14-16Z" fill="#4186ff"/>
      <path d="M260 52q1 6 7 7-6 1-7 8-1-7-7-8 6-1 7-7Z" fill="#85b8ff"/>
      <circle cx="85" cy="22" r="3" fill="#adceff"/>
      <circle cx="244" cy="99" r="3.5" fill="#c7dfff"/>
    </svg>
    <Robot mood={mood}/>
  </div>
}
