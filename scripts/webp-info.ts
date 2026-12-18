/** Read dimensions/alpha from WebP's published RIFF headers; no image-service dependency. */
export function webpInfo(b:Buffer){
 if(b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP')throw Error('Not a WebP file')
 for(let at=12;at+8<=b.length;){
  const kind=b.toString('ascii',at,at+4),length=b.readUInt32LE(at+4),d=at+8
  if(d+length>b.length)throw Error('Truncated WebP chunk')
  if(kind==='VP8X')return {width:b.readUIntLE(d+4,3)+1,height:b.readUIntLE(d+7,3)+1,alpha:Boolean(b[d]&16)}
  if(kind==='VP8 ')return {width:b.readUInt16LE(d+6)&16383,height:b.readUInt16LE(d+8)&16383,alpha:false}
  if(kind==='VP8L'){const n=b.readUInt32LE(d+1);return {width:(n&16383)+1,height:((n>>>14)&16383)+1,alpha:Boolean(n&(1<<28))}}
  at=d+length+(length%2)
 }
 throw Error('WebP image chunk missing')
}
