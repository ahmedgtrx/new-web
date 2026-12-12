// Use a normal same-tab route, independently of the student's account.
const returnLink = document.getElementById('go-back')
if (new URLSearchParams(location.search).get('from') === 'library') {
  const library = new URL('library.html',location.href)
  const previous = document.referrer ? new URL(document.referrer) : null
  const cameFromLibrary = previous && previous.origin === library.origin && previous.pathname === library.pathname
  if (cameFromLibrary) library.search = previous.search
  returnLink.href = library.href
  returnLink.classList.add('from-library')
  returnLink.querySelector('span').textContent = 'Back to Library'
  if (cameFromLibrary && history.length > 1) {
    returnLink.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
      event.preventDefault()
      history.back()
    })
  }
}
// Jump to sections without adding extra stops to the return journey.
for (const link of document.querySelectorAll('a[href^="#"]')) {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    const destination = document.getElementById(link.hash.slice(1))
    if (!destination) return
    event.preventDefault()
    if(!destination.hasAttribute('tabindex')) destination.tabIndex = -1
    destination.focus({preventScroll:true})
    destination.scrollIntoView({block:'start'})
    try { history.replaceState(history.state, '', link.hash) } catch {}
  })
}
const q = selector => document.querySelector(selector)
const nav=q('#nav'), menu=q('.hamb')
function setMenu(open){
  nav.classList.toggle('open',open)
  menu.setAttribute('aria-expanded',String(open))
  menu.setAttribute('aria-label', open?'Close navigation':'Open navigation')
}
menu.onclick=()=>setMenu(!nav.classList.contains('open'))
document.addEventListener('click',e=>{if(!menu.contains(e.target))setMenu(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape' && nav.classList.contains('open')) { setMenu(false);menu.focus() }})
const links=[...nav.children], panels=links.map(a=>q(a.hash))
function active(){
  const at=panels.filter(x=>x.getBoundingClientRect().top<window.innerHeight*.4).length-1
  links.forEach((a,i)=>{ if(i===Math.max(0,at))a.setAttribute('aria-current','location');else a.removeAttribute('aria-current') })
}
window.addEventListener('scroll',active,{passive:true})
const slider=q('.reviews'), prev=q('.prev'),next=q('.next'),bar=q('.position span')
function locate(){
  const end=slider.scrollWidth-slider.clientWidth
  prev.disabled=slider.scrollLeft<2;next.disabled=slider.scrollLeft>end-2
  bar.style.width=slider.clientWidth/slider.scrollWidth*100+'%'
  bar.style.transform='translateX('+(slider.scrollLeft/slider.clientWidth)*100+'%)'
}
function shift(step){
  const width=slider.children[1].offsetLeft-slider.children[0].offsetLeft
  slider.scrollBy({left:step*width})
}
prev.onclick=()=>shift(-1);next.onclick=()=>shift(1)
slider.addEventListener('scroll',locate,{passive:true})
window.addEventListener('resize',()=>{locate();active();setMenu(false)})
locate();active()
const viewer=q('#viewer'), media=q('#media'), extra=q('#extra')
function present(title,child,isReview=false){
  viewer.classList.toggle('review',isReview)
  q('#view-title').textContent=title
  media.replaceChildren(child)
  extra.replaceChildren()
  viewer.showModal()
}
q('#close-btn').onclick=()=>viewer.close()
viewer.addEventListener('click',e=>{if(e.target!==viewer)return
  const b=viewer.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)viewer.close()
})
viewer.onclose=()=>{media.replaceChildren();extra.replaceChildren()}
document.querySelectorAll('.reviews button').forEach(button=>button.onclick=()=>{
  const img=button.querySelector('img').cloneNode()
  img.loading='eager'
  present('Student feedback',img,true)
  extra.textContent=button.nextElementSibling.textContent
})
q('[data-demo]').onclick=()=>{
  const video=q('#rx-player').content.firstElementChild.cloneNode(true)
  present('RxFlow in 45 seconds',video)
  video.play().catch(()=>{})
}
document.querySelectorAll('[data-id]').forEach(button=>{
  button.onclick=()=>{
    const frame=document.createElement('iframe')
    frame.src='https://www.youtube-nocookie.com/embed/'+button.dataset.id+'?autoplay=1&playsinline=1&rel=0'
    frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
    frame.allowFullscreen=true
    frame.title=button.textContent.trim()
    frame.referrerPolicy='strict-origin-when-cross-origin'
    present(frame.title,frame)
    const link=document.createElement('a')
    link.href='https://www.youtube.com/shorts/'+button.dataset.id
    link.textContent='Watch on YouTube'
    link.target='_blank';link.rel='noopener'
    extra.append(link)
  }
  const img=button.querySelector('img')
  img.onerror=()=>{img.hidden=true;img.style.display='none'}
})
