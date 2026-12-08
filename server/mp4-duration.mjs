import {open} from 'node:fs/promises';

// Read only box headers and the movie header, including files with moov after mdat.
export async function movieDuration(path){
 const file=await open(path,'r');
 try{
  const size=(await file.stat()).size;
  async function boxAt(offset,end){
   const header=Buffer.alloc(16);const {bytesRead}=await file.read(header,0,16,offset);
   if(bytesRead<8)return null;
   const first=header.readUInt32BE(0),headerSize=first===1?16:8;
   const length=first===1?Number(header.readBigUInt64BE(8)):first||end-offset;
   if(length<headerSize||offset+length>end)return null;
   return {name:header.toString('ascii',4,8),start:offset+headerSize,end:offset+length};
  }
  for(let pos=0;pos<size;){
   const box=await boxAt(pos,size);if(!box)break;pos=box.end;if(box.name!=='moov')continue;
   for(let inner=box.start;inner<box.end;){
    const child=await boxAt(inner,box.end);if(!child)break;inner=child.end;if(child.name!=='mvhd')continue;
    const bytes=Buffer.alloc(32);const read=await file.read(bytes,0,32,child.start);
    if(read.bytesRead<32)break;
    const long=bytes[0]===1,scale=bytes.readUInt32BE(long?20:12);
    const ticks=long?Number(bytes.readBigUInt64BE(24)):bytes.readUInt32BE(16);
    if(scale&&ticks)return ticks/scale;
   }
  }
  return null;
 }finally{await file.close()}
}
