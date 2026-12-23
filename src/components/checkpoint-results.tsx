import './checkpoint-results.css'
/** Anonymous bar graph for one question. Counts only: it is never given a name, an id or a single student's answer. */
export function ResultBars({choices,counts,correct,responded,expected,label,large=false}:{choices:string[];counts:number[];correct:number|null;responded:number;expected:number;label:string;large?:boolean}){
 const share=(n:number)=>responded?Math.round(100*n/responded):0,missing=Math.max(0,expected-responded)
 return <figure className={'cr'+(large?' large':'')} aria-label={label}>
  {choices.map((c,i)=><div key={i} className={'cr-row'+(i===correct?' right':'')} role="group" aria-label={`${String.fromCharCode(65+i)}, ${c}: ${counts[i]} of ${responded} responses, ${share(counts[i])} percent${i===correct?', correct answer':''}`}>
   <span className="cr-letter" aria-hidden>{String.fromCharCode(65+i)}</span><span className="cr-text">{c}{i===correct&&<span className="cr-right">✓ Correct</span>}</span>
   <span className="cr-num"><b>{share(counts[i])}%</b><span>{counts[i]} {counts[i]===1?'answer':'answers'}</span></span>
   <span className="cr-track" aria-hidden><i style={{['--w' as string]:share(counts[i])+'%'}}/></span></div>)}
  <figcaption className="cr-foot"><span><strong>{responded}</strong> {responded===1?'response':'responses'}</span>{missing>0&&<span><strong>{missing}</strong> did not respond</span>}<span>Percentages are of the answers received.</span></figcaption>
 </figure>
}
