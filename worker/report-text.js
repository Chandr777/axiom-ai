import {escapeHtml} from './logic.js';
// Presentation only: the stored evidence is never changed.
export function cleanInline(value){
 return String(value).replace(/!\[([^\]]*)\]\([^\n)]*\)/g,'$1')
 .replace(/\[([^\]]+)\]\(([^\s)]+)\)/g,(_,label,url)=>label===url?url:`${label} (${url})`)
 .replace(/(\*\*|__)(.+?)\1/g,'$2').replace(/(?<!\w)(\*|_)([^\n]+?)\1(?!\w)/g,'$2')
 .replace(/`+([^`]+)`+/g,'$1');
}
const cells=line=>line.trim().replace(/^\|/,'').replace(/\|$/,'').split(/(?<!\\)\|/).map(s=>cleanInline(s.trim()).replace(/\\\|/g,'|'));
const divider=line=>/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
export function reportTextBlocks(value){
 const lines=String(value||'').replace(/\r\n?/g,'\n').split('\n'),out=[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i].trim();if(!line||/^\s*(```|~~~)/.test(line)||/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line))continue;
  if(line.includes('|')&&divider(lines[i+1]||'')){
   const headers=cells(line);i++;
   while(i+1<lines.length&&lines[i+1].includes('|')&&lines[i+1].trim()){
    const row=cells(lines[++i]);out.push({type:'row',fields:row.map((text,index)=>({label:headers[index]||'',text}))});
   }continue;
  }
  const heading=line.match(/^#{1,6}\s+(.+?)(?:\s+#+)?$/);
  if(heading){out.push({type:'heading',text:cleanInline(heading[1].replace(/^\d+[.)]\s+/,''))});continue;}
  const item=line.match(/^(?:[-+*]\s+|\d+[.)]\s+)(.*)/);
  out.push({type:item?'item':'paragraph',text:cleanInline((item?item[1]:line).replace(/^>\s?/,''))});
 }return out;
}
export function reportPlainText(value){return reportTextBlocks(value).map(b=>b.type==='row'?b.fields.map(f=>`${f.label?f.label+': ':''}${f.text}`).join('\n'):b.text).join('\n\n');}
export function reportHtml(value,render=escapeHtml){return reportTextBlocks(value).map(b=>{
 if(b.type==='row')return `<dl class="answer-facts">${b.fields.map(f=>`<dt>${render(f.label)}</dt><dd>${render(f.text)}</dd>`).join('')}</dl>`;
 if(b.type==='heading')return `<h4>${render(b.text)}</h4>`;
 return `<p${b.type==='item'?' class="answer-item"':''}>${render(b.text)}</p>`;
}).join('');}
