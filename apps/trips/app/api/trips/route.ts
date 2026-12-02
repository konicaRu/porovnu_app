import {env} from 'cloudflare:workers';
import {newTrip,readBody,json,failure} from '@/lib/trip-store';
export const dynamic='force-dynamic';
export async function POST(request:Request){try{if(!env.DB)throw new Error('Missing DB');return json(await newTrip(env.DB,await readBody(request)),201);}catch(error){return failure(error);}}
