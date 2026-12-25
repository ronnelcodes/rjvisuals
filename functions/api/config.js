import { json, env , setEnv } from './_shared.mjs';
export const onRequest = async context => { setEnv(context.env); const e=env(); return e.url&&e.anon ? json(200,{supabaseUrl:e.url,supabaseAnonKey:e.anon}) : json(503,{error:'Site configuration is incomplete.'}); };

