import {esc as e,icon,art,pip} from './art.js';
import {catalog,tiers,floors,level,notices} from './catalog.js';
export {e,icon,art,pip};
export const btn=(label,action,value='',cls='')=>'<button type="button" class="'+cls+'" data-act="'+e(action)+'" data-val="'+e(value)+'">'+label+'</button>';
export const nav=(label,id,ic,on)=>btn(icon(ic)+' '+e(label),'nav',id,'nav '+(on===id?'on':''));
export const opts=(pairs,v)=>pairs.map(x=>{const [id,name]=Array.isArray(x)?x:[x,x];return '<option value="'+e(id)+'" '+(String(id)===String(v)?'selected':'')+'>'+e(name)+'</option>'}).join('');
export const field=(label,name,v='',type='text',extra='')=>'<label>'+e(label)+'<input name="'+e(name)+'" type="'+type+'" value="'+e(v)+'" '+extra+' required></label>';
export const sel=(label,name,pairs,v)=>'<label>'+e(label)+'<select name="'+e(name)+'">'+opts(pairs,v)+'</select></label>';
export const ck=(label,name,v)=>'<label class="check"><input type="checkbox" name="'+name+'" '+(v?'checked':'')+'>'+e(label)+'</label>';
export const form=(action,fields,submit)=>'<form class="form" data-form="'+action+'">'+fields+'<button class="primary">'+e(submit)+'</button></form>';
export const panel=(title,body)=>'<section class="panel"><h2>'+e(title)+'</h2>'+body+'</section>';
export const head=(k,title,right='')=>'<div class="head"><div><div class="eyebrow">'+e(k)+'</div><h1>'+e(title)+'</h1></div>'+right+'</div>';
export const meter=(v,max)=>'<div class="meter" role="meter" aria-label="Progress" aria-valuemin="0" aria-valuemax="'+max+'" aria-valuenow="'+Math.min(v,max)+'"><span style="width:'+Math.min(100,Math.max(0,100*v/Math.max(1,max)))+'%"></span></div>';
export const rarity=(item)=>'<small class="rare" style="--tier:'+['#c2c6bf','#a7dda5','#9ccaf7','#ceb2ff','#ffc775','#ffa0c2'][tiers.indexOf(item.rarity)]+'">'+e(item.rarity)+'</small>';
export const card=(item,hidden=false)=>'<button class="tile '+(hidden?'locked':'')+'" data-act="detail" data-val="'+e(item.id)+'">'+art(item)+'<span class="cardbody">'+rarity(item)+'<strong>'+e(item.name)+'</strong><span class="sub">'+e(hidden?'Undiscovered':item.type)+'</span></span></button>';
export const entry=(title,detail,lead='',tail='')=>'<div class="entry">'+lead+'<div><strong>'+e(title)+'</strong><p>'+e(detail)+'</p></div><span class="spacer"></span>'+tail+'</div>';
export function portrait(s,lib,big=false){const get=id=>lib.find(x=>x.id===id),acc=s.equipped.Accessories||s.equipped.Headwear;let frame=get(s.equipped.Frames),bg=get(s.equipped.Backgrounds);const color=({mint:'#9ee4ba',violet:'#ba9ae9',blue:'#9ed4ed',amber:'#f7ae51'})[s.color];return '<div class="portrait '+(big?'bigportrait':'')+'" style="--accent:'+color+';border-style:'+['solid','double','dashed'][((frame?.i??0)%3)]+';box-shadow:0 0 0 3px '+['#28382d','#423051','#34364c','#213f34','#574932','#2d4059'][(bg?.i??0)%6]+'">'+art(get(s.race))+(s.job?art(get(s.job),'crest'):'')+(acc?art(get(acc),'wear'):'')+'</div>'}
export function dispatch(text){return '<div class="dispatch">'+pip()+'<div><div class="eyebrow">PIP/9 · System broadcast</div><p>'+e(text)+'</p></div></div>'}
export const stamp=()=>'<span class="tag">Fictional demo</span>';
