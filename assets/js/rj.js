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

// Booking: carry the request to the thank-you page, in this tab only, then forget it.
const booking=document.querySelector('form[name="booking"]');
booking?.addEventListener('submit',()=>{const v=n=>booking.elements[n].value.trim();try{sessionStorage.setItem('rj-sent',JSON.stringify({first:v('first-name').split(/\s+/)[0],email:v('email'),session:booking.elements.session.selectedOptions[0].text.replace(/, \$[\d,]+$/,''),date:v('date'),time:v('time'),place:v('location')}))}catch{}});
const recap=document.getElementById('sent-recap');
if(recap){let v=null;try{v=JSON.parse(sessionStorage.getItem('rj-sent'));sessionStorage.removeItem('rj-sent')}catch{}
  if(v){document.querySelector('[data-first]').textContent=v.first?', '+v.first:'';document.querySelector('[data-email]').textContent=v.email;document.querySelector('[data-email-wrap]').hidden=!v.email;
    const when=v.date?new Date(v.date+'T'+(v.time||'12:00')):null;
    for(const[t,d]of[['Session',v.session],['Preferred date',when?when.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}):''],['Preferred time',when&&v.time?when.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):''],['Location',v.place]]){if(!d)continue;const row=document.createElement('div'),a=document.createElement('dt'),b=document.createElement('dd');a.textContent=t;b.textContent=d;row.append(a,b);recap.append(row)}
    recap.hidden=false}}
