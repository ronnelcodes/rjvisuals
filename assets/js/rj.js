// Menu, photo viewer, and small helpers for the public site.
const head=document.querySelector('.head'),toggle=document.querySelector('.head-toggle');
if(toggle)toggle.addEventListener('click',()=>{const open=head.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open));toggle.textContent=open?'Close':'Menu';});
document.querySelectorAll('[data-year]').forEach(el=>{el.textContent=new Date().getFullYear();});

const viewer=document.querySelector('.viewer');
if(viewer){
  const tiles=[...document.querySelectorAll('.wall button')],photo=viewer.querySelector('img');let at=0;
  const show=i=>{at=(i+tiles.length)%tiles.length;const t=tiles[at].querySelector('img');photo.src=tiles[at].dataset.full;photo.alt=t.alt;};
  tiles.forEach((t,i)=>t.addEventListener('click',()=>{show(i);viewer.showModal();}));
  viewer.querySelector('.x').addEventListener('click',()=>viewer.close());
  viewer.querySelector('.p').addEventListener('click',()=>show(at-1));
  viewer.querySelector('.n').addEventListener('click',()=>show(at+1));
  viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close();});
  viewer.addEventListener('close',()=>tiles[at].focus());
  viewer.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')show(at-1);if(e.key==='ArrowRight')show(at+1);});
}
// A pricing link such as /booking.html?session=legacy picks that session on the form.
const session=document.getElementById('session'),wanted=new URLSearchParams(location.search).get('session');
if(session&&wanted&&[...session.options].some(o=>o.value===wanted))session.value=wanted;
