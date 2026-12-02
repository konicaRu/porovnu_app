import {env} from 'cloudflare:workers';
import {loadTrip,updateTrip,readBody,json,failure} from '@/lib/trip-store';
export const dynamic='force-dynamic';
type Context={params:Promise<{id:string}>};
function key(request:Request){return request.headers.get('authorization')?.replace(/^Bearer /,'')||'';}
export async function GET(request:Request,context:Context){try{if(!env.DB)throw new Error('Missing DB');const{id}=await context.params;return json(await loadTrip(env.DB,id,key(request)));}catch(error){return failure(error);}}
export async function POST(request:Request,context:Context){try{if(!env.DB)throw new Error('Missing DB');const{id}=await context.params;const body=await readBody(request);return json(await updateTrip(env.DB,id,key(request),body.version,body.action));}catch(error){return failure(error);}}
