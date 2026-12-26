import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RADAR_PLATFORM_ANGLES, radarHighlight, applyRadarFrame} from '../src/radarGeometry.js';
test('Radar light peaks at the same measured direction as each label',()=>{
  const centers=[[77,19],[81,73],[19,76]];
  centers.forEach(([x,y],i)=>{
    const angle=Math.atan2(y-49,x-50)*180/Math.PI;
    assert.ok(Math.abs(angle-RADAR_PLATFORM_ANGLES[i])<.1);
    assert.ok(radarHighlight(angle+12,RADAR_PLATFORM_ANGLES[i])>.819);
    assert.ok(radarHighlight(angle+150,RADAR_PLATFORM_ANGLES[i])<.001);
  });
});
test('Animation frame changes the actual name color, darkens on contact, and restores it after the beam passes',()=>{
  let transform='';const rotor={setAttribute(key,value){assert.equal(key,'transform');transform=value;}};
  const names=RADAR_PLATFORM_ANGLES.map(()=>({style:{}}));
  const labels=names.map(name=>({querySelector(selector){assert.equal(selector,'.radar-network-name');return name;}}));
  const luminance=color=>color.match(/\d+/g).map(Number).reduce((a,b)=>a+b,0);
  RADAR_PLATFORM_ANGLES.forEach((target,i)=>{
    applyRadarFrame(rotor,labels,target-100);const before=names[i].style.color;
    applyRadarFrame(rotor,labels,target+12);assert.equal(names[i].style.color,'rgb(31, 68, 43)');assert.ok(luminance(names[i].style.color)<luminance(before));
    assert.equal(transform,`rotate(${target+12} 300 294)`);
    applyRadarFrame(rotor,labels,target+130);assert.equal(names[i].style.color,'rgb(119, 143, 125)');
  });
});
test('Radar highlight remains smooth and continuous across the revolution boundary',()=>{
  for(const target of RADAR_PLATFORM_ANGLES){
    assert.ok(Math.abs(radarHighlight(0,target)-radarHighlight(360,target))<1e-10);
    for(let a=0;a<360;a+=.25){const h=radarHighlight(a,target);assert.ok(h>=0&&h<=.82);assert.ok(Math.abs(h-radarHighlight(a+.25,target))<.01);}
  }
});
test('Production sweep and dark text layers use one CSS clock with geometrically aligned phase offsets',()=>{
  const css=readFileSync(new URL('../src/interactive-motion.css',import.meta.url),'utf8');
  const jsx=readFileSync(new URL('../src/Radar.jsx',import.meta.url),'utf8');
  assert.match(css,/radar-clock-sweep 18s linear infinite/);
  assert.match(css,/radar-clock-name 18s linear infinite/);
  assert.match(css,/\.radar-name-highlight \{position:absolute;inset:0;display:block;color:#163c26;opacity:0/);
  const delays=[...css.matchAll(/\.label-(\d) \.radar-name-highlight \{animation-delay:([\d.-]+)s;/g)].map(m=>({i:Number(m[1])-1,s:Number(m[2])}));
  assert.equal(delays.length,3);
  for(const {i,s} of delays){const beamTime=(RADAR_PLATFORM_ANGLES[i]+48)/20;const phase=((beamTime-s)%18+18)%18;assert.ok(Math.min(phase,18-phase)<.001);}
  assert.match(css,/data-running="false".*radar-beam-rotor,\.radar-name-highlight.*animation-play-state:paused/);
  assert.match(jsx,/className="radar-name-highlight" aria-hidden="true"/);
  assert.doesNotMatch(jsx,/requestAnimationFrame|\.style\.color/);
});
