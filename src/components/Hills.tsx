export function Hills() {
  return <svg aria-hidden="true" className="hills" viewBox="0 0 1100 240" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="sky" x2="1" y2=".15">
        <stop stopColor="#20372f"/><stop offset=".35" stopColor="#38594e"/><stop offset=".64" stopColor="#cf986f"/><stop offset="1" stopColor="#496455"/>
      </linearGradient>
      <radialGradient id="light"><stop stopColor="#ffe2a9" stopOpacity=".85"/><stop offset="1" stopColor="#ffc183" stopOpacity="0"/></radialGradient>
      <linearGradient id="shade"><stop stopColor="#192e27"/><stop offset=".57" stopColor="#192e27" stopOpacity="0"/><stop offset="1" stopColor="#192e27" stopOpacity=".54"/></linearGradient>
      <path id="pine" d="M0 0l-5 14 3-1-7 12 5-1-8 13 10-2v5h4v-5l10 2-8-13 5 1-7-12 3 1Z"/>
    </defs>
    <path fill="url(#sky)" d="M0 0H1100V240H0Z"/>
    <circle cx="641" cy="100" r="164" fill="url(#light)"/>
    <circle cx="641" cy="100" r="39" fill="#ffdfaa"/>
    <path d="M389 122L490 80 536 105 567 100 630 132 708 95 734 99 835 45 940 129 1100 76V240H0Z" fill="#877e62"/>
    <path d="M0 54L358 117 443 91 497 129 520 127 623 165 717 132 754 134 875 82 932 101 1100 32V240H0Z" fill="#536c5f"/>
    <path d="M0 118L349 78 476 153 530 159 614 184 776 140 820 146 1100 79V240H0Z" fill="#34544b"/>
    <path d="M455 185Q650 177 774 184L822 240H428Z" fill="#849781"/>
    <path d="M613 186h68l-47 3 28 4-53 3 35-5Z" fill="#ffdd99" opacity=".7"/>
    <path d="M0 103L354 116 512 173 600 198 503 204 686 240H0ZM1100 55L876 115 679 206 745 214 595 240H1100Z" fill="#203d35"/>
    {Array.from({length:42},(_,i)=><use key={i} href="#pine" fill="#203d35" transform={'translate('+(i<21?325+i*12:737+(i-21)*13)+' '+((i<21?82+i*3.5:148-(i-21)*5)+Math.sin(i*23)*11)+') scale('+(1+Math.cos(i*13)*.35)+')'}/>)}
    <path d="M536 53q9-3 14 6 4-10 13-12M571 38q6-2 10 4 3-7 9-8M506 72q6-3 10 3 2-6 9-8" fill="none" stroke="#253d34" strokeWidth="2"/>
    <path fill="url(#shade)" d="M0 0H1100V240H0Z"/>
  </svg>;
}
