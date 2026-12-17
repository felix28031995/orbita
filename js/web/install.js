let pending=null, installed=false;
const mode=matchMedia('(display-mode: standalone)');
let section=null;
function refresh(){
  if(!section?.isConnected)return;
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const android=/Android/.test(navigator.userAgent);
  const active=installed||mode.matches||navigator.standalone===true;
  const help=section.querySelector('[data-install-help]');
  section.querySelector('[data-install-app]').hidden=active||!pending;
  help.textContent=active?'Орбита уже открыта или установлена как приложение.':
    ios?'В Safari нажмите «Поделиться» → «На экран “Домой”».':
    android?'В Chrome нажмите ⋮ → «Добавить на главный экран» → «Установить», если Chrome предложит.':
      'Откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран».';
}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();pending=e;refresh();});
addEventListener('appinstalled',()=>{installed=true;pending=null;refresh();});
mode.addEventListener('change',refresh);

export function mountInstall(root){
  if(!window.ORBITA_WEB)return;
  section=document.createElement('section');
  section.className='panel app-install';
  section.innerHTML='<h2>Орбита как приложение</h2><p class="muted" data-install-help></p><button class="btn primary" type="button" data-install-app hidden>Установить Орбиту</button><p class="muted small">На этом устройстве откроется та же коллекция в том же профиле Chrome. Закрытый сайт по-прежнему требует вход. Для чтения на внешних сайтах нужен интернет.</p>';
  const button=section.querySelector('[data-install-app]');
  button.onclick=async()=>{
    if(!pending)return;
    const event=pending;pending=null;button.disabled=true;
    try{
      await event.prompt();
      if((await event.userChoice).outcome==='accepted')installed=true;
    } catch { /* use browser menu below */ }
    finally{button.disabled=false;refresh();}
  };
  (root.querySelector('.module-picker')||root.querySelector('h1'))?.after(section);
  refresh();
}

