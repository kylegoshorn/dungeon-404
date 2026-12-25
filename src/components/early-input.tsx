/**
 * Keeps what a person types or chooses while the page is still loading.
 *
 * The server sends a finished-looking page before its code arrives. On slow Wi-Fi that gap can last seconds. React does
 * not learn about anything entered in the gap: a chosen filter stays on screen but does nothing, a class picker shows one
 * class above another class's page, and typed text is erased by the next key press elsewhere in the form.
 *
 * This small script is part of the page itself, so it runs before React. It remembers the latest value a person gave each
 * field React has not taken over yet, and hands it to that field's own onChange once React is in charge. It acts only
 * when React's value differs from the person's. Fields React does not control, such as the sign-in form, are not touched.
 * Values stay in memory, are never stored or sent, and are forgotten as soon as they are handed over.
 */
const KEEP_EARLY_INPUT = `(function(){
var early=new Map(),busy=false,until=Date.now()+120000
var props=function(el){for(var k in el)if(k.indexOf('__reactProps$')===0)return el[k];return null}
var toggle=function(el){return el.type==='checkbox'||el.type==='radio'}
var valueOf=function(el){return toggle(el)?el.checked:el.value}
var native=function(el,name){var P=el.tagName==='SELECT'?HTMLSelectElement:el.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement;return Object.getOwnPropertyDescriptor(P.prototype,name).set}
/* Runs send() and reports whether the field's own handler heard it. React names a field slightly before it listens to it;
   anything sent in that instant is dropped without a trace, so it has to be sent again. */
function heard(p,send){
 var own=p.onChange,hit=false
 if(typeof own!=='function'||Object.isFrozen(p)){send();return true}
 p.onChange=function(){hit=true;return own.apply(this,arguments)}
 try{send()}finally{p.onChange=own}
 return hit
}
/* true: finished with this field. false: try again shortly. */
function handOver(el,value){
 var p=props(el),name=toggle(el)?'checked':'value'
 if(!p||p[name]==null||el.disabled||el.readOnly)return true
 if(toggle(el)){if(p.checked===value||(el.type==='radio'&&!value))return true;return heard(p,function(){el.checked=!value;el.click()})}
 if(String(p.value)===value)return true
 var a=null,b=null;try{a=el.selectionStart;b=el.selectionEnd}catch(e){}
 if(el.tagName!=='SELECT')el.value=String(p.value)
 native(el,'value').call(el,value)
 if(el.value!==value)return true
 var done=heard(p,function(){el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))})
 if(a!==null&&document.activeElement===el)try{el.setSelectionRange(a,b)}catch(e){}
 return done
}
var sending=null
function step(){
 var next=null
 early.forEach(function(v,el){if(!el.isConnected)early.delete(el);else if(!next&&props(el))next=el})
 if(Date.now()>until)early.clear()
 if(!early.size){busy=false;return}
 if(!next){setTimeout(step,30);return}
 var v=early.get(next),done=true;sending=next
 try{done=handOver(next,v)}finally{sending=null;if(done)early.delete(next);setTimeout(step,done?0:30)}
}
function note(e){
 var el=e.target
 if(!el||!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)||/^(file|submit|button|hidden)$/.test(el.type))return
 if(el===sending||(!early.has(el)&&props(el)))return
 early.set(el,valueOf(el));if(!busy){busy=true;setTimeout(step,30)}
}
document.addEventListener('input',note,true);document.addEventListener('change',note,true)
setTimeout(function(){document.removeEventListener('input',note,true);document.removeEventListener('change',note,true)},120000)
})()`

export function KeepEarlyInput() {
  return <script dangerouslySetInnerHTML={{ __html: KEEP_EARLY_INPUT }} />
}
