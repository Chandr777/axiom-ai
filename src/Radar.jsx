import {useEffect, useId, useRef, useState} from 'react';
import {MotionScene, useMotion} from './Motion';
import {RADAR_PLATFORM_ANGLES} from './radarGeometry';

const platforms=['ChatGPT','Gemini','Perplexity'];
export function EngravedSphere() {
  const id=useId().replace(/[^a-z0-9]/gi,'');
  return <svg className="engraved-sphere" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id={'sphere-fill-'+id} cx="28%" cy="22%" r="80%"><stop offset="0" stopColor="#fafbf9"/><stop offset=".4" stopColor="#eef3e9"/><stop offset=".8" stopColor="#a6bea0"/><stop offset="1" stopColor="#51734e"/></radialGradient>
      <clipPath id={'sphere-clip-'+id}><circle cx="50" cy="50" r="46"/></clipPath>
    </defs>
    <circle cx="50" cy="50" r="46" fill={`url(#sphere-fill-${id})`} stroke="#34553b" strokeWidth="1"/>
    <g clipPath={`url(#sphere-clip-${id})`} fill="none" stroke="#264b30" strokeWidth=".65">
      {Array.from({length:33},(_,i)=>{const y=-43+i*2.7;return <ellipse key={'h'+i} cx="50" cy={50+y} rx={Math.sqrt(46**2-y**2)} ry={Math.max(1.2,(46-Math.abs(y))*.23)} opacity={y< -15?.4:.8}/>;})}
      {Array.from({length:17},(_,i)=>{const x=-40+i*5;return <ellipse key={'v'+i} cx={50+x} cy="50" rx={Math.max(1,(46-Math.abs(x))*.15)} ry={Math.sqrt(46**2-x**2)} opacity=".32"/>;})}
    </g>
  </svg>;
}
export default function Radar() {
  const {enabled}=useMotion(),root=useRef(null);
  const [playing,setPlaying]=useState(true),[visible,setVisible]=useState(false),[foreground,setForeground]=useState(true),[selected,setSelected]=useState(null);
  const id=useId().replace(/[^a-z0-9]/gi,'');
  const running=enabled&&playing&&visible&&foreground;
  useEffect(()=>{
    const el=root.current;
    const sync=()=>setForeground(!document.hidden);sync();
    document.addEventListener('visibilitychange',sync);
    let observer;
    if('IntersectionObserver' in window){observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{threshold:.1});observer.observe(el);}else setVisible(true);
    return ()=>{observer?.disconnect();document.removeEventListener('visibilitychange',sync);};
  },[]);
  function select(i){setPlaying(false);setSelected(i);}
  return <div className="radar-display radar-continuous" ref={root} data-running={running} data-selected={selected??'auto'}>
    <MotionScene interactive>
      <div className="orbit orbit-1"/><div className="orbit orbit-2"/><div className="orbit orbit-3"/>
      <svg className="radar-sweep" viewBox="0 0 600 600" aria-hidden="true" focusable="false">
        <defs><radialGradient id={'radar-fill-'+id}><stop offset="0" stopColor="#9fbe96" stopOpacity=".03"/><stop offset="1" stopColor="#9fbe96" stopOpacity=".31"/></radialGradient></defs>
        <g className="radar-beam-rotor" transform={`rotate(${selected===null?-36:RADAR_PLATFORM_ANGLES[selected]+12} 300 294)`}><path d="M300 294L540 294A240 240 0 0 0 507.85 174Z" fill={`url(#radar-fill-${id})`}/><path d="M300 294L540 294" fill="none" stroke="#a2bea0" strokeOpacity=".42" strokeWidth=".8"/></g>
      </svg>
      <div className="orbit-center"><EngravedSphere/><span>ВАШ БРЕНД</span></div>
      {platforms.map((name,i)=><button key={name} type="button" className={`orbit-label label-${i+1} radar-label`} aria-pressed={selected===i} onClick={()=>select(i)}><span aria-hidden="true">{['✳','✧','⌘'][i]}</span><span className="radar-network-name">{name}</span></button>)}
      <div className="art-caption">СХЕМА РАБОТЫ · НЕ ЖИВОЙ ЗАМЕР</div>
    </MotionScene>
    <div className="radar-control-row"><span>Плавное сканирование</span><button type="button" aria-pressed={enabled&&playing} disabled={!enabled} onClick={()=>{setPlaying(v=>!v);setSelected(null);}}>{!enabled?'Движение отключено':playing?'Ⅱ Пауза радара':'▷ Продолжить'}</button></div>
  </div>;
}
