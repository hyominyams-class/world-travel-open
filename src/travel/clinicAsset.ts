import pack from './clinic.generated.json';

// At the second warning there are five active seconds left to fetch the
// room. Leave parsing/GPU work until the running world has been suspended.
let pending:Promise<Uint8Array|undefined>|undefined;
export function warmClinic(){
  pending??=fetch(pack.kinigi.url).then(async response=>{
    if(!response.ok)return undefined;
    const bytes=new Uint8Array(await response.arrayBuffer());
    return bytes.byteLength===pack.kinigi.bytes?bytes:undefined;
  }).catch(()=>undefined);
}

export async function clinicSource(){
  const bytes=await pending;
  pending=undefined;
  return bytes??pack.kinigi.url;
}
