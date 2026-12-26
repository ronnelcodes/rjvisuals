import { randomBytes } from 'node:crypto';
import { json, supabase, requireAdmin, hashPassword, storageSignedUrl , setEnv, env } from './_shared.mjs';

const validStatus = status => ['draft', 'published', 'archived'].includes(status);
const validSlug = slug => /^[a-z0-9-]+$/.test(slug || '');

async function uploadPhoto(request) {
  await requireAdmin({headers:request.headers});
  const params=new URL(request.url).searchParams;
  const galleryId=params.get('galleryId')||'', filename=params.get('filename')||'';
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(galleryId)||!filename||filename.length>200||!/[.]webp$/i.test(filename)||request.headers.get('content-type')!=='image/webp')return json(400,{error:'Choose a valid gallery and prepared WebP image.'});
  const max=32*1024*1024;
  if(Number(request.headers.get('content-length')||0)>max)return json(413,{error:'The gallery copy exceeds 32 MB. Enable compression.'});
  const galleries=await supabase('/rest/v1/galleries?id=eq.'+encodeURIComponent(galleryId)+'&select=id&limit=1');
  if(!galleries.length)return json(404,{error:'Gallery no longer exists.'});
  const blob=await request.arrayBuffer(), bytes=new Uint8Array(blob);
  if(blob.byteLength>max)return json(413,{error:'The gallery copy exceeds 32 MB. Enable compression.'});
  if(bytes.length<12||String.fromCharCode(...bytes.slice(0,4))!=='RIFF'||String.fromCharCode(...bytes.slice(8,12))!=='WEBP')return json(400,{error:'Invalid WebP image.'});
  const storagePath=galleryId+'/'+randomBytes(16).toString('hex')+'-'+filename.toLowerCase().replace(/[^a-z0-9._-]/g,'-');
  await supabase('/storage/v1/object/private-galleries/'+storagePath,{method:'POST',headers:{'content-type':'image/webp','x-upsert':'false'},body:blob});
  try { await supabase('/rest/v1/gallery_photos',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({gallery_id:galleryId,storage_path:storagePath,filename})}); } catch(error) {
    try {await supabase('/storage/v1/object/private-galleries',{method:'DELETE',body:JSON.stringify({prefixes:[storagePath]})});}catch(cleanup){console.error('Photo rollback failed',cleanup.message);}
    throw error;
  }
  return json(201,{ok:true});
}
export const onRequest = async context => { setEnv(context.env);
  if(context.request.method==='POST'&&new URL(context.request.url).searchParams.get('action')==='upload-photo'){
    try{return await uploadPhoto(context.request);}catch(error){console.error('Photo upload failed',error.message);return json(error.message==='Unauthorized'?401:500,{error:error.message==='Unauthorized'?'Unauthorized':'The server could not store the gallery copy. Please try again.'});}
  }
  const event={httpMethod:context.request.method,headers:context.request.headers,body:context.request.method==='GET'?null:await context.request.text()};
  try {
    await requireAdmin(event);
    if (event.httpMethod === 'GET') {
      const galleries = await supabase('/rest/v1/galleries?select=id,title,slug,client_name,status,gallery_photos(count)&order=created_at.desc');
      return json(200, { galleries: galleries.map(gallery => ({ ...gallery, photo_count: gallery.gallery_photos?.[0]?.count || 0, gallery_photos: undefined })) });
    }
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    const body = JSON.parse(event.body || '{}');

    if (body.action === 'create') {
      if (!body.title || !validSlug(body.slug) || !body.clientName || !body.password || !validStatus(body.status)) return json(400, { error: 'Complete every field and use a lowercase gallery address with only letters, numbers, and hyphens.' });
      if (body.password.length < 10) return json(400, { error: 'Use a password with at least 10 characters.' });
      const salt = randomBytes(16).toString('hex');
      await supabase('/rest/v1/galleries', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ title: body.title, slug: body.slug, client_name: body.clientName, status: body.status, password_salt: salt, password_hash: hashPassword(body.password, salt) }) });
      return json(201, { ok: true });
    }

    if (body.action === 'update') {
      if (!body.galleryId || !body.title || !validSlug(body.slug) || !body.clientName || !validStatus(body.status)) return json(400, { error: 'Complete every field and use a valid gallery address.' });
      const updates = { title: body.title, slug: body.slug, client_name: body.clientName, status: body.status, updated_at: new Date().toISOString() };
      if (body.password) {
        if (body.password.length < 10) return json(400, { error: 'Use a password with at least 10 characters.' });
        const salt = randomBytes(16).toString('hex');
        updates.password_salt = salt;
        updates.password_hash = hashPassword(body.password, salt);
      }
      await supabase(`/rest/v1/galleries?id=eq.${encodeURIComponent(body.galleryId)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(updates) });
      return json(200, { ok: true });
    }

    if (body.action === 'prepare-upload') {
      const galleryId = String(body.galleryId || '');
      const filename = String(body.filename || '');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(galleryId) || !filename || filename.length > 200 || !/\.(?:jpe?g|png|webp)$/i.test(filename)) {
        return json(400, { error: 'Choose a valid gallery and image filename.' });
      }
      const galleries = await supabase(`/rest/v1/galleries?id=eq.${encodeURIComponent(galleryId)}&select=id&limit=1`);
      if (!galleries.length) return json(404, { error: 'Gallery no longer exists.' });
      const safeName = filename.toLowerCase().replace(/[^a-z0-9._-]/g, '-');
      const storagePath = `${galleryId}/${randomBytes(16).toString('hex')}-${safeName}`;
      const grant = await supabase(`/storage/v1/object/upload/sign/private-galleries/${storagePath}`, { method: 'POST', headers: { 'x-upsert': 'false' } });
      const uploadUrl = storageSignedUrl(grant.url || grant.signedURL);
      const signed = new URL(uploadUrl);
      if (signed.protocol !== 'https:' || signed.origin !== new URL(env().url).origin || !signed.searchParams.has('token') || signed.pathname !== `/storage/v1/object/upload/sign/private-galleries/${storagePath}`) throw new Error('Invalid upload authorization');
      return json(200, { storagePath, uploadUrl });
    }

    if (body.action === 'add-photo') {
      if (!body.galleryId || !body.storagePath || !body.filename) return json(400, { error: 'Photo information is incomplete.' });
      await supabase('/rest/v1/gallery_photos', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ gallery_id: body.galleryId, storage_path: body.storagePath, filename: body.filename }) });
      return json(201, { ok: true });
    }
    if (body.action === 'list-photos') {
      if (!body.galleryId) return json(400, { error: 'Choose a gallery.' });
      const photos = await supabase(`/rest/v1/gallery_photos?gallery_id=eq.${encodeURIComponent(body.galleryId)}&select=id,filename,storage_path,sort_order,created_at&order=sort_order.asc,created_at.asc`);
      const signed = await Promise.all(photos.map(async photo => {
        const result = await supabase(`/storage/v1/object/sign/private-galleries/${photo.storage_path}`, { method: 'POST', body: JSON.stringify({ expiresIn: 900 }) });
        return { id: photo.id, filename: photo.filename, url: storageSignedUrl(result.signedURL) };
      }));
      return json(200, { photos: signed });
    }
    if (body.action === 'delete-photos') {
      const photoIds = [...new Set(Array.isArray(body.photoIds) ? body.photoIds : [])];
      if (!photoIds.length || photoIds.length > 250 || photoIds.some(id => !/^[0-9a-f-]{36}$/i.test(id))) return json(400, { error: 'Choose valid photographs to delete.' });
      const filter = photoIds.join(',');
      const photos = await supabase(`/rest/v1/gallery_photos?id=in.(${filter})&select=id,storage_path`);
      if (!photos.length) return json(404, { error: 'Those photographs no longer exist.' });
      await supabase('/storage/v1/object/private-galleries', { method: 'DELETE', body: JSON.stringify({ prefixes: photos.map(photo => photo.storage_path) }) });
      await supabase(`/rest/v1/gallery_photos?id=in.(${photos.map(photo => photo.id).join(',')})`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return json(200, { ok: true, deleted: photos.length });
    }
    return json(400, { error: 'Unknown action' });
  } catch (error) {
    console.error(error);
    return json(error.message === 'Unauthorized' ? 401 : 500, { error: error.message === 'Unauthorized' ? 'Unauthorized' : 'The admin request failed.' });
  }
};

