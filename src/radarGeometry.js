export const RADAR_PLATFORM_ANGLES = [[77,19],[81,73],[19,76]].map(([x,y])=>Math.atan2(y-49,x-50)*180/Math.PI);
export const RADAR_REVOLUTION_MS = 18000;
export function radarHighlight(angle, target) {
  const delta = ((angle - target + 540) % 360) - 180;
  return Math.exp(-0.5 * ((delta - 12) / 18) ** 2) * 0.82;
}
export function radarTextColor(angle, target) {
  const weight=radarHighlight(angle,target)/0.82;
  const normal=[119,143,125], dark=[31,68,43];
  return `rgb(${normal.map((value,i)=>Math.round(value+(dark[i]-value)*weight)).join(', ')})`;
}
export function applyRadarFrame(rotor, labels, angle) {
  rotor?.setAttribute('transform',`rotate(${angle} 300 294)`);
  labels.forEach((label,i)=>{
    const name=label.querySelector('.radar-network-name');
    if(name)name.style.color=radarTextColor(angle,RADAR_PLATFORM_ANGLES[i]);
  });
}
