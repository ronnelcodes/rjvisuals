import { scryptSync, timingSafeEqual } from 'node:crypto';

export const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store' } });
let ENV={}; export const setEnv=e=>{ENV=e};
export const env = () => ({ url: ENV.SUPABASE_URL, anon: ENV.SUPABASE_PUBLISHABLE_KEY || ENV.SUPABASE_ANON_KEY, service: ENV.SUPABASE_SECRET_KEY || ENV.SUPABASE_SERVICE_ROLE_KEY, adminEmail: ENV.ADMIN_EMAIL?.toLowerCase() });
export function requireEnv(){ const e=env(); if(!e.url||!e.anon||!e.service||!e.adminEmail) throw new Error('Server configuration is incomplete'); return e; }
export async function supabase(path, options={}) { const e=requireEnv(); const r=await fetch(`${e.url}${path}`,{...options,headers:{apikey:e.service,...(e.service.startsWith('sb_secret_')?{}:{authorization:`Bearer ${e.service}`}),'content-type':'application/json',...(options.headers||{})}});const text=await r.text();const data=text?JSON.parse(text):null;if(!r.ok)throw new Error(data?.message||data?.error||'Database request failed');return data; }
export function storageSignedUrl(value){if(/^https?:\/\//i.test(value||''))return value;const e=requireEnv();const path=String(value||'');return `${e.url}/storage/v1${path.startsWith('/')?'':'/'}${path}`;}
export async function requireAdmin(event){ const e=requireEnv();const token=(event.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');if(!token)throw new Error('Unauthorized');const r=await fetch(`${e.url}/auth/v1/user`,{headers:{apikey:e.anon,authorization:`Bearer ${token}`}});const user=await r.json();if(!r.ok||user.email?.toLowerCase()!==e.adminEmail)throw new Error('Unauthorized');return user; }
export function hashPassword(password,salt){return scryptSync(password,salt,64).toString('hex');}
export function verifyPassword(password,salt,hash){const actual=Buffer.from(hashPassword(password,salt),'hex');const expected=Buffer.from(hash,'hex');return actual.length===expected.length&&timingSafeEqual(actual,expected);}

