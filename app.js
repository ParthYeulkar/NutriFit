(() => {
  'use strict';
  const KEY = 'nutrifit-browser-v1';
  const THEME_KEY = 'nutrifit-theme-v1';
  const defaults = { foods: [], favorites: [], workouts: [], measurements: [], water: {}, steps: {}, settings: { calories: 2000, protein: 120, water: 8, steps: 0, name: '' } };
  let data = loadData();
  let toastTimer;
  let motionActive = false, motionBaseline = null, lastStepAt = 0, stepArmed = true, stepPersistTimer = null;
  let supabaseClient = null, leaderboardUser = null, leaderboardProfile = null, remoteStepTimer = null;
  let pythonApiConnected = false, pythonSaveTimer = null, localChangesDuringStartup = false;
  let darkModeSaved = false;
  try { darkModeSaved = localStorage.getItem(THEME_KEY) === 'dark'; } catch {}
  document.body.classList.toggle('dark-mode', darkModeSaved);
  function syncThemeButton() { const button=document.getElementById('theme-toggle-button'),dark=document.body.classList.contains('dark-mode');if(!button)return;const icon=button.querySelector('.theme-icon'),label=document.getElementById('theme-label');if(icon)icon.textContent=dark?'☀':'☾';else button.textContent=dark?'☀':'☾';if(label)label.textContent=dark?'Light':'Dark';button.setAttribute('aria-label',`Switch to ${dark?'light':'dark'} mode`);button.title=`Switch to ${dark?'light':'dark'} mode`; }
  function setDarkMode(enabled) { document.body.classList.toggle('dark-mode', enabled); try { localStorage.setItem(THEME_KEY, enabled ? 'dark' : 'light'); } catch {} syncThemeButton(); renderCharts(); }
  syncThemeButton();
  document.addEventListener('click',event=>{
    if(event.target.closest('#theme-toggle-button')){setDarkMode(!document.body.classList.contains('dark-mode'));return;}
    if(event.target.closest('#settings-button')){const dialog=document.getElementById('profile-dialog');document.getElementById('profile-name').value=data.settings.name||'';if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
  });

  function loadData() {
    try { const saved = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...structuredClone(defaults), ...saved, settings: { ...defaults.settings, ...(saved.settings || {}) }, foods: saved.foods || [], favorites: saved.favorites || [], workouts: saved.workouts || [], measurements: saved.measurements || [], water: saved.water || {}, steps: saved.steps || {} }; }
    catch { return structuredClone(defaults); }
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(data)); if(window.NUTRIFIT_PYTHON&&!pythonApiConnected)localChangesDuringStartup=true; render(); queuePythonSave(); }
  function queuePythonSave() {
    if(!pythonApiConnected)return;
    clearTimeout(pythonSaveTimer);
    pythonSaveTimer=setTimeout(()=>{fetch('/api/state',{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive:document.hidden}).then(response=>{if(response.ok){refreshPythonSummary();if(document.getElementById('page-leaderboard').classList.contains('active'))refreshLeaderboard();}}).catch(()=>{});},400);
  }
  async function refreshPythonSummary() {
    if(!pythonApiConnected)return;
    try {
      const response=await fetch(`/api/summary?date=${encodeURIComponent(localDay())}`,{credentials:'same-origin'});
      if(!response.ok)return;
      const summary=await response.json();
      document.getElementById('calories-total').textContent=Math.round(summary.calories).toLocaleString();
      document.getElementById('protein-total').textContent=Math.round(summary.protein).toLocaleString();
      document.getElementById('water-total').textContent=summary.water.toLocaleString();
      document.getElementById('steps-total').textContent=summary.steps.toLocaleString();
      document.getElementById('calories-remaining').textContent=`${Math.max(0,Number(data.settings.calories)-Math.round(summary.calories)).toLocaleString()} kcal remaining`;
    } catch {}
  }
  async function initializePythonBackend() {
    try {
      if(window.NUTRIFIT_PYTHON!==true)return false;
      const health=await fetch('/api/health',{headers:{Accept:'application/json'},credentials:'same-origin'});
      if(!health.ok||(await health.json()).backend!=='python')return false;
      const response=await fetch('/api/state',{headers:{Accept:'application/json'},credentials:'same-origin'});
      if(!response.ok)return false;
      const result=await response.json();if(result.backend!=='python')return false;
      pythonApiConnected=true;
      document.getElementById('storage-note').textContent='Saved privately in the Python app’s SQLite database for this browser.';
      document.getElementById('profile-data-note').textContent='This browser uses an anonymous session. The Python app saves its data in SQLite; it does not collect an email or password.';
      if(result.state&&typeof result.state==='object'&&!localChangesDuringStartup){
        const saved=result.state;
        data={...structuredClone(defaults),...saved,settings:{...defaults.settings,...(saved.settings||{})},foods:Array.isArray(saved.foods)?saved.foods:[],favorites:Array.isArray(saved.favorites)?saved.favorites:[],workouts:Array.isArray(saved.workouts)?saved.workouts:[],measurements:Array.isArray(saved.measurements)?saved.measurements:[],water:saved.water||{},steps:saved.steps||{}};
        localStorage.setItem(KEY,JSON.stringify(data));render();await refreshPythonSummary();
      } else {
        await fetch('/api/state',{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        await refreshPythonSummary();
      }
      return true;
    } catch { return false; }
  }
  function localDay(date = new Date()) { const y = date.getFullYear(), m = String(date.getMonth()+1).padStart(2,'0'), d=String(date.getDate()).padStart(2,'0'); return `${y}-${m}-${d}`; }
  function dayOffset(n) { const d=new Date(); d.setDate(d.getDate()+n); return localDay(d); }
  function prettyDate(iso, options={weekday:'short',month:'short',day:'numeric'}) { return new Date(`${iso}T12:00:00`).toLocaleDateString(undefined,options); }
  function esc(s='') { return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function todayFoods() { return data.foods.filter(x=>x.date===localDay()); }
  function todayWorkouts() { return data.workouts.filter(x=>x.date===localDay()); }
  function sum(list,key) { return list.reduce((n,x)=>n+(Number(x[key])||0),0); }
  function foodKey(food) { return String(food.name||'').trim().toLocaleLowerCase(); }
  function isFavorite(food) { return data.favorites.some(item=>foodKey(item)===foodKey(food)); }
  function asFoodTemplate(food) { return {name:String(food.name||'Food').slice(0,100),meal:food.meal||'Snack',calories:Number(food.calories)||0,protein:Number(food.protein)||0,carbs:Number(food.carbs)||0,fat:Number(food.fat)||0}; }
  function newId() { return globalThis.crypto?.randomUUID ? crypto.randomUUID() : `nf-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
  function currentSteps() { return Number(data.steps[localDay()]||0); }
  function updateStepView() { const goal=Number(data.settings.steps)||0; document.getElementById('steps-total').textContent=currentSteps().toLocaleString(); document.getElementById('step-goal').textContent=goal?goal.toLocaleString():'optional'; progressBar('step-progress',currentSteps(),goal); document.getElementById('step-start').disabled=motionActive; document.getElementById('step-stop').disabled=!motionActive; }
  function persistStepData() { clearTimeout(stepPersistTimer); stepPersistTimer=null; localStorage.setItem(KEY,JSON.stringify(data)); if(window.NUTRIFIT_PYTHON&&!pythonApiConnected)localChangesDuringStartup=true; queuePythonSave(); scheduleRemoteStepSync(); }
  function scheduleStepSave() { clearTimeout(stepPersistTimer); stepPersistTimer=setTimeout(persistStepData,1500); }
  function recordSteps(amount) { if(!Number.isFinite(amount)||amount<=0)return; const next=currentSteps()+Math.floor(amount); if(next>100000){notify('Daily step total reached the 100,000 demo limit');return;} data.steps[localDay()]=next; updateStepView(); scheduleStepSave(); }
  function motionStep(event) { const clean=event.acceleration, raw=event.accelerationIncludingGravity, vector=clean&&[clean.x,clean.y,clean.z].every(Number.isFinite)?clean:raw; if(!vector||![vector.x,vector.y,vector.z].every(Number.isFinite))return; const magnitude=Math.hypot(vector.x,vector.y,vector.z), threshold=vector===clean?.75:1.15; if(motionBaseline===null)motionBaseline=magnitude; motionBaseline+=.08*(magnitude-motionBaseline); const movement=Math.abs(magnitude-motionBaseline),now=Date.now(); if(movement>threshold&&stepArmed&&now-lastStepAt>300){recordSteps(1);lastStepAt=now;stepArmed=false;}else if(movement<.35&&now-lastStepAt>180)stepArmed=true; }
  async function startStepSensor() { if(!window.isSecureContext){notify('Sensor access needs a secure website. Try GitHub Pages over HTTPS.');return;} if(!('DeviceMotionEvent' in window)){document.getElementById('step-status').textContent='This browser has no motion sensor access. Add steps manually.';notify('Motion sensing is unavailable here');return;} try{if(typeof DeviceMotionEvent.requestPermission==='function'){const permission=await DeviceMotionEvent.requestPermission();if(permission!=='granted'){document.getElementById('step-status').textContent='Motion permission was not granted. You can still add steps manually.';return;}}motionBaseline=null;stepArmed=true;motionActive=true;window.addEventListener('devicemotion',motionStep,{passive:true});document.getElementById('step-status').textContent='Sensor is on. Keep this page open in the foreground while walking.';updateStepView();notify('Step counter started');}catch{document.getElementById('step-status').textContent='Could not access the motion sensor. You can still add steps manually.';notify('Could not start the step sensor');} }
  function stopStepSensor(showMessage=true) { if(motionActive)window.removeEventListener('devicemotion',motionStep);motionActive=false;persistStepData();updateStepView();if(showMessage)document.getElementById('step-status').textContent=pythonApiConnected?'Sensor stopped. Today’s total is saved in the Python app.':'Sensor stopped. Today’s total is saved on this device.'; }
  function leaderboardConfigured() {
    const config=window.NUTRIFIT_SUPABASE||{};
    return Boolean(config.url&&config.publishableKey);
  }
  function setLeaderboardMessage(message,isError=false) {
    const el=document.getElementById('leaderboard-status');
    if(el){el.textContent=message;el.classList.toggle('error',isError);}
  }
  function setLeaderboardJoinMessage(message,isError=false) {
    const el=document.getElementById('leaderboard-join-status');
    if(el){el.textContent=message;el.classList.toggle('error',isError);}
  }
  function weekStartLocal() {
    const date=new Date();date.setHours(12,0,0,0);date.setDate(date.getDate()-(date.getDay()+6)%7);return localDay(date);
  }
  function weekLabel() {
    const start=new Date(`${weekStartLocal()}T12:00:00`),end=new Date(start);end.setDate(end.getDate()+6);
    return `${start.toLocaleDateString(undefined,{month:'short',day:'numeric'})} – ${end.toLocaleDateString(undefined,{month:'short',day:'numeric'})}`;
  }
  function showLeaderboardOnboarding(message='Join with a nickname to see this week’s scores.') {
    document.getElementById('leaderboard-connection').hidden=true;document.getElementById('leaderboard-board').hidden=true;document.getElementById('leaderboard-onboarding').hidden=false;document.getElementById('leaderboard-refresh').hidden=true;document.getElementById('leaderboard-week-label').textContent=weekLabel();document.querySelector('#leaderboard-onboarding .panel-heading p').textContent=message;
  }
  async function initializeLeaderboard() {
    if(window.NUTRIFIT_PYTHON===true&&!pythonApiConnected){document.getElementById('leaderboard-connection').hidden=false;document.getElementById('leaderboard-connection-message').textContent='The Python server is not responding. Restart it, then reload NutriFit.';return;}
    if(pythonApiConnected){
      document.getElementById('leaderboard-connection').hidden=true;
      try{const response=await fetch('/api/leaderboard/me',{credentials:'same-origin'});if(!response.ok)throw new Error();const profile=await response.json();if(profile.joined){leaderboardUser={id:'python-session'};leaderboardProfile={display_name:profile.display_name};await showLeaderboard();}else showLeaderboardOnboarding('Choose a nickname and opt in to join this shared weekly board.');}
      catch{document.getElementById('leaderboard-connection').hidden=false;document.getElementById('leaderboard-connection-message').textContent='Could not connect to the Python leaderboard. Refresh and try again.';}
      return;
    }
    if(!leaderboardConfigured()){document.getElementById('leaderboard-connection').hidden=false;document.getElementById('leaderboard-connection-message').textContent='Shared scores are not connected yet. Follow the Supabase setup steps in the project README to enable this option.';return;}
    if(!window.supabase?.createClient){document.getElementById('leaderboard-connection').hidden=false;document.getElementById('leaderboard-connection-message').textContent='The leaderboard service did not load. Check your internet connection and refresh the page.';return;}
    try {
      if(!supabaseClient)supabaseClient=window.supabase.createClient(window.NUTRIFIT_SUPABASE.url,window.NUTRIFIT_SUPABASE.publishableKey);
      const {data:sessionData,error}=await supabaseClient.auth.getSession();if(error)throw error;leaderboardUser=sessionData.session?.user||null;
      if(leaderboardUser){const {data:profile,error:profileError}=await supabaseClient.from('leaderboard_profiles').select('display_name').eq('user_id',leaderboardUser.id).maybeSingle();if(profileError)throw profileError;if(profile){leaderboardProfile=profile;await syncWeeklySteps();await showLeaderboard();}else showLeaderboardOnboarding('Choose a nickname and opt in to join the weekly board.');}
      else showLeaderboardOnboarding();
    } catch { document.getElementById('leaderboard-connection').hidden=false;document.getElementById('leaderboard-connection-message').textContent='Could not connect to the leaderboard. Check its setup and try again.'; }
  }
  async function prepareLeaderboard() {
    if(pythonApiConnected){if(leaderboardUser&&leaderboardProfile)await showLeaderboard();else await initializeLeaderboard();return;}
    if(!leaderboardConfigured()||!supabaseClient){await initializeLeaderboard();return;}
    if(leaderboardUser&&leaderboardProfile){await showLeaderboard();return;}
    showLeaderboardOnboarding();
  }
  async function joinLeaderboard(event) {
    event.preventDefault();
    const form=event.currentTarget,nickname=String(new FormData(form).get('nickname')||'').trim();if(!form.elements.consent.checked)return;setLeaderboardJoinMessage('Joining…');
    try {
      if(pythonApiConnected){const response=await fetch('/api/leaderboard/join',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({display_name:nickname,consent:true})});const result=await response.json();if(!response.ok)throw new Error(result.error||'Could not join the leaderboard.');leaderboardUser={id:'python-session'};leaderboardProfile={display_name:result.display_name};await showLeaderboard();notify('You joined the weekly leaderboard');return;}
      if(!supabaseClient){setLeaderboardJoinMessage('The leaderboard service is not connected.',true);return;}
      if(!leaderboardUser){const {data,error}=await supabaseClient.auth.signInAnonymously();if(error)throw error;leaderboardUser=data.user;}
      const {error}=await supabaseClient.from('leaderboard_profiles').insert({user_id:leaderboardUser.id,display_name:nickname});
      if(error?.code==='23505')throw new Error('That nickname is taken. Try another one.');if(error)throw error;
      leaderboardProfile={display_name:nickname};await syncWeeklySteps();await showLeaderboard();notify('You joined the weekly leaderboard');
    } catch(error) { setLeaderboardJoinMessage(error.message?.includes('nickname')?error.message:'Could not join. Check the nickname and leaderboard setup.',true); }
  }
  async function syncWeeklySteps() {
    if(!supabaseClient||!leaderboardUser||!leaderboardProfile)return;
    const start=weekStartLocal(),end=new Date(`${start}T12:00:00`);end.setDate(end.getDate()+7);const endKey=localDay(end);
    const rows=Object.entries(data.steps).filter(([date,count])=>date>=start&&date<endKey&&Number(count)>0).map(([step_date,count])=>({user_id:leaderboardUser.id,step_date,step_count:Math.min(100000,Math.floor(Number(count))),updated_at:new Date().toISOString()}));
    if(!rows.length)return;const {error}=await supabaseClient.from('step_entries').upsert(rows,{onConflict:'user_id,step_date'});if(error)throw error;
  }
  function scheduleRemoteStepSync() {
    if(pythonApiConnected)return;
    if(!leaderboardUser||!leaderboardProfile)return;clearTimeout(remoteStepTimer);remoteStepTimer=setTimeout(()=>{syncWeeklySteps().then(()=>{if(document.getElementById('page-leaderboard').classList.contains('active'))refreshLeaderboard();}).catch(()=>setLeaderboardMessage('Your steps are saved here, but could not sync yet.',true));},5000);
  }
  async function showLeaderboard() {
    document.getElementById('leaderboard-connection').hidden=true;document.getElementById('leaderboard-onboarding').hidden=true;document.getElementById('leaderboard-board').hidden=false;document.getElementById('leaderboard-refresh').hidden=false;document.getElementById('leaderboard-week-label').textContent=weekLabel();document.getElementById('leaderboard-current-user').textContent=`Joined as ${leaderboardProfile.display_name}`;await refreshLeaderboard();
  }
  async function refreshLeaderboard() {
    if(pythonApiConnected){
      if(!leaderboardUser){showLeaderboardOnboarding();return;}
      setLeaderboardMessage('Loading this week’s scores…');document.getElementById('leaderboard-list').innerHTML='';
      try{const response=await fetch(`/api/leaderboard?week_start=${encodeURIComponent(weekStartLocal())}`,{credentials:'same-origin'});const result=await response.json();if(!response.ok)throw new Error(result.error||'Could not load scores');const rows=result.rows||[];if(!rows.length){setLeaderboardMessage('No step scores yet this week. Your steps will appear after you log some.');return;}document.getElementById('leaderboard-list').innerHTML=rows.map(row=>`<li class="leaderboard-row ${row.is_you?'is-you':''}"><span class="leaderboard-rank">${row.place}</span><span class="leaderboard-name">${esc(row.display_name)}${row.is_you?' <em>You</em>':''}</span><strong>${Number(row.step_total).toLocaleString()} <small>steps</small></strong></li>`).join('');setLeaderboardMessage('Scores update as members sync their step logs.');}
      catch{setLeaderboardMessage('Could not load the Python leaderboard. Try refresh.',true);}
      return;
    }
    if(!supabaseClient||!leaderboardUser){showLeaderboardOnboarding();return;}setLeaderboardMessage('Loading this week’s scores…');document.getElementById('leaderboard-list').innerHTML='';
    try { const {data:rows,error}=await supabaseClient.rpc('get_weekly_leaderboard',{week_start:weekStartLocal()});if(error)throw error;const list=document.getElementById('leaderboard-list');if(!rows?.length){setLeaderboardMessage('No step scores yet this week. Your steps will appear after you log some.');return;}list.innerHTML=rows.map(row=>`<li class="leaderboard-row ${row.is_you?'is-you':''}"><span class="leaderboard-rank">${row.place}</span><span class="leaderboard-name">${esc(row.display_name)}${row.is_you?' <em>You</em>':''}</span><strong>${Number(row.step_total).toLocaleString()} <small>steps</small></strong></li>`).join('');setLeaderboardMessage('Scores update as members sync their step logs.'); }
    catch { setLeaderboardMessage('Could not load scores. Try refresh or check the database setup.',true); }
  }
  async function leaveLeaderboard() {
    if(!leaderboardUser||(!pythonApiConnected&&!supabaseClient)||!confirm('Leave the leaderboard? Your nickname and synced step scores will be removed.'))return;
    try { if(motionActive){window.removeEventListener('devicemotion',motionStep);motionActive=false;updateStepView();}clearTimeout(stepPersistTimer);stepPersistTimer=null;localStorage.setItem(KEY,JSON.stringify(data));clearTimeout(pythonSaveTimer);clearTimeout(remoteStepTimer);remoteStepTimer=null;if(pythonApiConnected){const response=await fetch('/api/leaderboard/me',{method:'DELETE',credentials:'same-origin'});if(!response.ok)throw new Error();}else{const {error:stepsError}=await supabaseClient.from('step_entries').delete().eq('user_id',leaderboardUser.id);if(stepsError)throw stepsError;const {error:profileError}=await supabaseClient.from('leaderboard_profiles').delete().eq('user_id',leaderboardUser.id);if(profileError)throw profileError;const {error:signOutError}=await supabaseClient.auth.signOut();if(signOutError)throw signOutError;}leaderboardProfile=null;leaderboardUser=null;showLeaderboardOnboarding('You left the board. Your local NutriFit step history is unchanged.');notify('You left the leaderboard'); }
    catch { setLeaderboardMessage('Could not leave the leaderboard. Try again.',true); }
  }
  function notify(message) { const el=document.getElementById('toast'); el.textContent=message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),2500); }
  function go(page) { document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id===`page-${page}`)); document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x.dataset.page===page)); const labels={dashboard:'Dashboard',food:'Food diary',workouts:'Workouts',progress:'Progress',goals:'Goals',leaderboard:'Leaderboard'}; document.getElementById('page-label').textContent=labels[page]||'Dashboard'; document.getElementById('sidebar').classList.remove('open'); if(page==='progress') renderCharts(); if(page==='leaderboard')void prepareLeaderboard(); }
  function updateHeader() { const now=new Date(); document.getElementById('top-date').textContent=now.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}); document.getElementById('today-short').textContent=now.toLocaleDateString(undefined,{month:'short',day:'numeric'}); document.getElementById('welcome-date').textContent=now.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}).toUpperCase(); document.getElementById('food-date-label').textContent=prettyDate(localDay(),{weekday:'long',month:'long',day:'numeric'}); document.querySelector('.profile strong').textContent=data.settings.name||'Your profile'; }
  function progressBar(id,value,goal) { document.getElementById(id).style.width=`${Math.min(100,goal?value/goal*100:0)}%`; }
  function render() {
    updateHeader(); const foods=todayFoods(), calories=Math.round(sum(foods,'calories')), protein=Math.round(sum(foods,'protein')), carbs=Math.round(sum(foods,'carbs')), fat=Math.round(sum(foods,'fat')), water=Number(data.water[localDay()]||0), cgoal=Number(data.settings.calories), pgoal=Number(data.settings.protein), wgoal=Number(data.settings.water);
    document.getElementById('calories-total').textContent=calories.toLocaleString(); document.getElementById('calorie-goal').textContent=cgoal.toLocaleString(); document.getElementById('protein-total').textContent=protein; document.getElementById('protein-goal').textContent=pgoal; document.getElementById('water-total').textContent=water; document.getElementById('water-goal').textContent=wgoal; document.getElementById('calories-remaining').textContent=calories>=cgoal?'Daily target reached':`${(cgoal-calories).toLocaleString()} kcal to target`; progressBar('calorie-progress',calories,cgoal); progressBar('protein-progress',protein,pgoal); progressBar('water-progress',water,wgoal); updateStepView();
    document.getElementById('legend-protein').textContent=`${protein} g`; document.getElementById('legend-carbs').textContent=`${Math.round(carbs)} g`; document.getElementById('legend-fat').textContent=`${Math.round(fat)} g`; document.getElementById('meal-count').textContent=foods.length?`${foods.length} item${foods.length===1?'':'s'} logged today`:'Your food diary';
    renderFoodList('dashboard-meals',foods.slice(-4).reverse(),true); renderFoodList('food-diary-list',foods.slice().reverse(),false); renderQuickFoods(); renderWorkoutList(); renderMeasurementList(); renderWorkoutStats(); renderProgressStats(); renderWeeklyInsight(); renderGoals(); renderCharts();
  }
  function renderFoodList(id,foods,compact) { const root=document.getElementById(id); if(!foods.length){root.innerHTML='<div class="empty-state"><div><span>◌</span>No food logged yet. Add your first meal when you’re ready.</div></div>';return;} root.innerHTML=foods.map(f=>compact?`<div class="meal-row"><div class="meal-emoji">${mealEmoji(f.meal)}</div><div class="meal-meta"><strong>${esc(f.name)}</strong><small>${esc(f.meal||'Meal')} · ${Math.round(f.calories)} kcal</small></div><span class="meal-kcal">${Math.round(f.calories)} kcal</span></div>`:`<div class="diary-entry"><div class="entry-icon">${mealEmoji(f.meal)}</div><div class="entry-info"><strong>${esc(f.name)}</strong><small>${esc(f.meal||'Meal')} · ${prettyDate(f.date,{month:'short',day:'numeric'})}</small></div><div class="entry-nutrients"><strong>${Math.round(f.calories)} kcal</strong>P ${Number(f.protein)||0} · C ${Number(f.carbs)||0} · F ${Number(f.fat)||0} g</div><button class="favorite-toggle ${isFavorite(f)?'saved':''}" data-favorite-id="${esc(f.id)}" aria-label="${isFavorite(f)?'Remove':'Save'} ${esc(f.name)} ${isFavorite(f)?'from':'to'} favorites">${isFavorite(f)?'★':'☆'}</button><button class="delete-entry" data-delete-food="${esc(f.id)}" aria-label="Delete ${esc(f.name)}">×</button></div>`).join(''); }
  function renderQuickFoods() {
    const root=document.getElementById('quick-food-list');
    const recent=data.foods.slice().reverse().filter((food,index,list)=>list.findIndex(item=>foodKey(item)===foodKey(food))===index&&!isFavorite(food)).slice(0,4).map(asFoodTemplate);
    const card=(food,kind)=>`<article class="quick-food-card"><div class="quick-food-meta"><strong>${esc(food.name)}</strong><small>${Math.round(food.calories)} kcal · P ${Number(food.protein)||0} · C ${Number(food.carbs)||0} · F ${Number(food.fat)||0} g</small></div><button type="button" class="quick-add-button" data-quick-food="${encodeURIComponent(JSON.stringify(food))}">＋ Add</button>${kind==='favorite'?`<button type="button" class="quick-remove" data-remove-favorite="${encodeURIComponent(foodKey(food))}" aria-label="Remove ${esc(food.name)} from favorites">★</button>`:''}</article>`;
    const favorites=data.favorites.map(asFoodTemplate);
    root.innerHTML=`${favorites.length?`<div class="quick-food-group"><h4>Favorites</h4>${favorites.map(food=>card(food,'favorite')).join('')}</div>`:''}${recent.length?`<div class="quick-food-group"><h4>Recently logged</h4>${recent.map(food=>card(food,'recent')).join('')}</div>`:''}${!favorites.length&&!recent.length?'<div class="empty-state">Star foods in your diary and they’ll appear here for quick logging.</div>':''}`;
  }
  function mealEmoji(meal='') { return ({Breakfast:'🥣',Lunch:'🥗',Snack:'🍎',Dinner:'🍲'})[meal]||'🍽️'; }
  function renderWorkoutList() { const root=document.getElementById('workout-list'); if(!data.workouts.length){root.innerHTML='<div class="empty-state"><div><span>↗</span>No workouts logged yet. Any movement you choose to do counts.</div></div>';return;} root.innerHTML=data.workouts.slice().reverse().slice(0,30).map(w=>`<div class="diary-entry"><div class="entry-icon">🏃</div><div class="entry-info"><strong>${esc(w.name)}</strong><small>${prettyDate(w.date,{month:'short',day:'numeric'})}${w.notes?` · ${esc(w.notes)}`:''}</small></div><div class="entry-nutrients"><strong>${Number(w.minutes)} min</strong>movement</div><button class="delete-entry" data-delete-workout="${esc(w.id)}" aria-label="Delete workout">×</button></div>`).join(''); }
  function renderWorkoutStats() { const week=data.workouts.filter(w=>w.date>=dayOffset(-6)&&w.date<=localDay()); document.getElementById('workout-stats').innerHTML=statCard('Movement this week',`${sum(week,'minutes')}`, 'minutes logged','↗','green')+statCard('Sessions',`${week.length}`,'workouts logged','✦','lilac')+statCard('Today',`${sum(todayWorkouts(),'minutes')}`,'minutes of movement','◷','blue'); }
  function statCard(label,value,note,symbol,color='peach'){return `<article class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon ${color}">${symbol}</span></div><div class="stat-value"><strong>${value}</strong></div><div class="stat-foot">${note}</div></article>`;}
  function renderProgressStats() { const last=data.measurements[data.measurements.length-1]; const foods=data.foods.filter(f=>f.date>=dayOffset(-6)&&f.date<=localDay()); const active=new Set([...data.workouts.filter(w=>w.date>=dayOffset(-6)).map(w=>w.date)]).size; document.getElementById('progress-stats').innerHTML=statCard('Food entries this week',`${foods.length}`,'items added to your diary','◉')+statCard('Active days',`${active}`,'days with movement','↗','green')+statCard('Latest weight',last?.weight?`${last.weight} kg`:'—','log a measurement to track','⌁','lilac'); }
  function renderWeeklyInsight() { const start=dayOffset(-6),foods=data.foods.filter(f=>f.date>=start&&f.date<=localDay()),workouts=data.workouts.filter(w=>w.date>=start&&w.date<=localDay()),foodDays=new Set(foods.map(f=>f.date)).size,moveDays=new Set(workouts.map(w=>w.date)).size,minutes=sum(workouts,'minutes'); document.getElementById('weekly-insight-content').innerHTML=`<div class="insight-grid"><div class="insight-item"><strong>${foodDays} / 7</strong><span>days with food logs</span></div><div class="insight-item"><strong>${foods.length}</strong><span>food entries</span></div><div class="insight-item"><strong>${moveDays} / 7</strong><span>days with movement</span></div><div class="insight-item"><strong>${minutes} min</strong><span>movement logged</span></div></div>`; }
  function renderMeasurementList() { const root=document.getElementById('measurement-list'); if(!data.measurements.length){root.innerHTML='<div class="empty-state"><div><span>⌁</span>No measurements saved yet. Add one if you want to track a trend.</div></div>';return;} root.innerHTML=data.measurements.slice().reverse().slice(0,20).map(m=>`<div class="diary-entry"><div class="entry-icon">⌁</div><div class="entry-info"><strong>${prettyDate(m.date,{weekday:'short',month:'short',day:'numeric',year:'numeric'})}</strong><small>${esc(m.note||'Progress check-in')}${m.waist?` · Waist ${m.waist} cm`:''}</small></div><div class="entry-nutrients"><strong>${m.weight} kg</strong>weight</div><button class="delete-entry" data-delete-measurement="${esc(m.id)}" aria-label="Delete measurement">×</button></div>`).join(''); }
  function streak() { const foodDates=new Set(data.foods.map(f=>f.date)); let n=0,d=new Date(); if(!foodDates.has(localDay()))d.setDate(d.getDate()-1); while(foodDates.has(localDay(d))&&n<365){n++;d.setDate(d.getDate()-1);} return n; }
  function renderGoals() { document.querySelector('#calorie-goal-form [name=calories]').value=data.settings.calories; document.querySelector('#protein-goal-form [name=protein]').value=data.settings.protein; document.querySelector('#water-goal-form [name=glasses]').value=data.settings.water; document.querySelector('#step-goal-form [name=steps]').value=data.settings.steps||''; document.getElementById('streak-value').textContent=streak(); const days=Array.from({length:7},(_,i)=>dayOffset(i-6)); document.getElementById('streak-dots').innerHTML=days.map(d=>`<span class="${data.foods.some(f=>f.date===d)?'done':''}" title="${prettyDate(d)}"></span>`).join(''); }
  function drawPlot(id,traces,layout) { if(!window.Plotly)return; const el=document.getElementById(id); if(!el)return; const chartInk=document.body.classList.contains('dark-mode')?'#d0d9d3':'#526259'; Plotly.react(el,traces,{...layout,autosize:true,paper_bgcolor:'transparent',plot_bgcolor:'transparent',font:{family:'DM Sans, sans-serif',size:12,color:chartInk},margin:layout.margin||{l:44,r:18,t:8,b:36}}, {displayModeBar:false,responsive:true}); }
  function renderCharts() { if(!window.Plotly)return; const foods=todayFoods(), sums={p:sum(foods,'protein'),c:sum(foods,'carbs'),f:sum(foods,'fat')}, hasMacros=sums.p+sums.c+sums.f>0;
    drawPlot('macro-chart',[{type:'pie',labels:hasMacros?['Protein','Carbs','Fat']:['No entries yet'],values:hasMacros?[sums.p,sums.c,sums.f]:[1],hole:.76,sort:false,marker:{colors:hasMacros?['#9b8aca','#e5ae77','#86b69a']:['#edf1ec'],line:{color:'#fff',width:2}},textinfo:'none',hovertemplate:hasMacros?'%{label}: %{value:.1f} g<extra></extra>':'<extra></extra>'}],{showlegend:false,margin:{l:0,r:0,t:0,b:0},annotations:[{text:`${Math.round(sum(foods,'calories'))}<br><span style="font-size:11px;color:#526259">kcal</span>`,showarrow:false,font:{family:'Manrope, sans-serif',size:17,color:'#25332e'}}]});
    const days=Array.from({length:7},(_,i)=>dayOffset(i-6)), labels=days.map(d=>prettyDate(d,{weekday:'short'})), kcals=days.map(d=>Math.round(sum(data.foods.filter(f=>f.date===d),'calories'))), mins=days.map(d=>sum(data.workouts.filter(w=>w.date===d),'minutes'));
    const axisStyle={showgrid:true,gridcolor:'#e8eee7',zeroline:false,tickfont:{size:11,color:'#526259'}};
    drawPlot('weekly-chart',[{type:'scatter',mode:'lines+markers',name:'Calories',x:labels,y:kcals,line:{color:'#e4a470',width:2,shape:'spline'},marker:{size:5},fill:'tozeroy',fillcolor:'rgba(228,164,112,.12)',hovertemplate:'%{y} kcal<extra>Calories</extra>'},{type:'scatter',mode:'lines+markers',name:'Workout minutes',x:labels,y:mins,yaxis:'y2',line:{color:'#76a985',width:2,shape:'spline'},marker:{size:5},hovertemplate:'%{y} min<extra>Movement</extra>'}],{showlegend:true,legend:{orientation:'h',y:-.27,x:0,font:{size:11}},xaxis:{...axisStyle,showgrid:false},yaxis:{...axisStyle,title:{text:'kcal',font:{size:11}},rangemode:'tozero'},yaxis2:{...axisStyle,title:{text:'min',font:{size:11}},overlaying:'y',side:'right',rangemode:'tozero',showgrid:false}});
    drawPlot('calorie-history-chart',[{type:'bar',name:'Calories',x:labels,y:kcals,marker:{color:days.map(d=>d===localDay()?'#418b68':'#b7d3bc'),cornerradius:5},hovertemplate:'%{y} kcal<extra></extra>'}],{showlegend:false,xaxis:{...axisStyle,showgrid:false},yaxis:{...axisStyle,title:{text:'kcal',font:{size:11}},rangemode:'tozero'}});
    const ms=data.measurements.slice(-10), ml=ms.map(m=>prettyDate(m.date,{month:'short',day:'numeric'}));
    drawPlot('weight-chart',[{type:'scatter',mode:'lines+markers',x:ml,y:ms.map(m=>m.weight),line:{color:'#9b8aca',width:2,shape:'spline'},marker:{size:6,color:'#9b8aca'},fill:'tozeroy',fillcolor:'rgba(155,138,202,.12)',hovertemplate:'%{y} kg<extra>Weight</extra>'}],{showlegend:false,xaxis:{...axisStyle,showgrid:false},yaxis:{...axisStyle,title:{text:'kg',font:{size:11}},rangemode:'normal'}});
  }
  function addFood(food) { data.foods.push({id:newId(),date:localDay(),...asFoodTemplate(food)}); save(); notify('Added to your food diary'); }
  function toggleFavorite(food) { const key=foodKey(food),index=data.favorites.findIndex(item=>foodKey(item)===key); if(index>=0){data.favorites.splice(index,1);notify('Removed from favorites');}else{data.favorites.push(asFoodTemplate(food));notify('Saved to favorites');} save(); }
  document.addEventListener('click',async e=>{const nav=e.target.closest('[data-page]');if(nav){go(nav.dataset.page);return;}const action=e.target.closest('[data-action]')?.dataset.action;if(action==='add-food'){go('food');document.getElementById('food-search').focus();}if(action==='add-workout'){go('workouts');document.querySelector('#workout-form [name=name]').focus();}if(action==='add-measurement'){go('progress');document.querySelector('#measurement-form [name=weight]').focus();}if(action==='water-add'){data.water[localDay()]=(Number(data.water[localDay()])||0)+1;save();notify('Water logged');}if(action==='water-remove'){data.water[localDay()]=Math.max(0,(Number(data.water[localDay()])||0)-1);save();}
    const df=e.target.closest('[data-delete-food]');if(df){data.foods=data.foods.filter(x=>x.id!==df.dataset.deleteFood);save();notify('Food entry removed');}const dw=e.target.closest('[data-delete-workout]');if(dw){data.workouts=data.workouts.filter(x=>x.id!==dw.dataset.deleteWorkout);save();notify('Workout removed');}const dm=e.target.closest('[data-delete-measurement]');if(dm){data.measurements=data.measurements.filter(x=>x.id!==dm.dataset.deleteMeasurement);save();notify('Measurement removed');}
    const sug=e.target.closest('[data-workout]');if(sug){const [name,minutes]=sug.dataset.workout.split('|');document.querySelector('#workout-form [name=name]').value=name;document.querySelector('#workout-form [name=minutes]').value=minutes;document.querySelector('#workout-form [name=name]').focus();}
    const result=e.target.closest('[data-add-result]');if(result){const meal=prompt('Which meal? Enter Breakfast, Lunch, Snack or Dinner.','Snack');if(!meal)return;addFood({...JSON.parse(decodeURIComponent(result.dataset.addResult)),meal});}
  });
  document.addEventListener('click',e=>{
    const favorite=e.target.closest('[data-favorite-id]');
    if(favorite){const item=data.foods.find(food=>food.id===favorite.dataset.favoriteId);if(item)toggleFavorite(item);return;}
    const searchFavorite=e.target.closest('[data-save-favorite]');
    if(searchFavorite){const item=JSON.parse(decodeURIComponent(searchFavorite.dataset.saveFavorite));toggleFavorite(item);searchFavorite.textContent=isFavorite(item)?'★':'☆';searchFavorite.classList.toggle('saved',isFavorite(item));searchFavorite.setAttribute('aria-label',`${isFavorite(item)?'Remove':'Save'} ${item.name} ${isFavorite(item)?'from':'to'} favorites`);return;}
    const quick=e.target.closest('[data-quick-food]');
    if(quick){addFood(JSON.parse(decodeURIComponent(quick.dataset.quickFood)));return;}
    const remove=e.target.closest('[data-remove-favorite]');
    if(remove){data.favorites=data.favorites.filter(food=>foodKey(food)!==decodeURIComponent(remove.dataset.removeFavorite));save();notify('Removed from favorites');return;}
    if(e.target.closest('#copy-yesterday')){const prev=data.foods.filter(food=>food.date===dayOffset(-1));if(!prev.length){notify('No meals were logged yesterday');return;}if(todayFoods().length&&!confirm(`Copy ${prev.length} meal entries into today as well?`))return;data.foods.push(...prev.map(food=>({...food,id:newId(),date:localDay()})));save();notify(`Copied ${prev.length} meals from yesterday`);}
  });
  document.getElementById('step-start').addEventListener('click',()=>{void startStepSensor();});
  document.getElementById('step-stop').addEventListener('click',()=>stopStepSensor());
  document.getElementById('leaderboard-join-form').addEventListener('submit',joinLeaderboard);
  document.getElementById('leaderboard-refresh').addEventListener('click',refreshLeaderboard);
  document.getElementById('leaderboard-retry').addEventListener('click',()=>{supabaseClient=null;void initializeLeaderboard();});
  document.getElementById('leaderboard-leave').addEventListener('click',leaveLeaderboard);
  document.getElementById('manual-step-add').addEventListener('click',()=>{const input=document.getElementById('manual-step-input'),amount=Number(input.value);if(!Number.isInteger(amount)||amount<1){notify('Enter a positive whole number of steps');return;}recordSteps(amount);input.value='';notify(`${amount.toLocaleString()} steps added`);});
  document.getElementById('manual-step-input').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();document.getElementById('manual-step-add').click();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&motionActive)stopStepSensor();});
  window.addEventListener('pagehide',persistStepData);
  document.getElementById('mobile-menu').addEventListener('click',()=>document.getElementById('sidebar').classList.toggle('open'));
  document.getElementById('food-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget);addFood({name:f.get('name'),meal:f.get('meal'),calories:f.get('calories'),protein:f.get('protein'),carbs:f.get('carbs'),fat:f.get('fat')});e.currentTarget.reset();e.currentTarget.querySelector('[name=protein]').value=0;e.currentTarget.querySelector('[name=carbs]').value=0;e.currentTarget.querySelector('[name=fat]').value=0;});
  document.getElementById('workout-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget);data.workouts.push({id:newId(),date:localDay(),name:String(f.get('name')).slice(0,100),minutes:Number(f.get('minutes')),notes:String(f.get('notes')||'').slice(0,100)});save();e.currentTarget.reset();notify('Workout saved — nice work');});
  document.getElementById('measurement-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget);data.measurements.push({id:newId(),date:localDay(),weight:Number(f.get('weight')),waist:Number(f.get('waist'))||null,note:String(f.get('note')||'').slice(0,100)});save();e.currentTarget.reset();notify('Measurement saved');});
  [['calorie-goal-form','calories','calories'],['protein-goal-form','protein','protein'],['water-goal-form','glasses','water'],['step-goal-form','steps','steps']].forEach(([id,field,key])=>document.getElementById(id).addEventListener('submit',e=>{e.preventDefault();const value=Number(new FormData(e.currentTarget).get(field));if(value>0){data.settings[key]=value;save();notify('Goal updated');}}));
  const profileDialog=document.getElementById('profile-dialog');document.getElementById('save-profile').addEventListener('click',e=>{e.preventDefault();data.settings.name=document.getElementById('profile-name').value.trim();profileDialog.close();save();notify('Profile saved');});
  async function searchFood(){const query=document.getElementById('food-search').value.trim(), status=document.getElementById('search-status'), results=document.getElementById('search-results');if(!query){status.textContent='Type a food name to search.';return;}status.textContent='Searching Open Food Facts…';results.innerHTML='';try{const url=pythonApiConnected?`/api/foods/search?q=${encodeURIComponent(query)}`:`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=8`;const response=await fetch(url);if(!response.ok)throw Error('Food search is unavailable right now.');const json=await response.json();const products=(json.products||[]).filter(p=>p.product_name&&p.nutriments);if(!products.length){status.textContent='No foods found. Try another search or add nutrition values manually.';return;}status.textContent='Nutrition shown per 100 g where available. Check product labels for accuracy.';results.innerHTML=products.map(p=>{const n=p.nutriments, item={name:p.product_name,calories:Math.round(n['energy-kcal_100g']||((n['energy-kj_100g']||0)/4.184)),protein:Number(n.proteins_100g)||0,carbs:Number(n.carbohydrates_100g)||0,fat:Number(n.fat_100g)||0};return `<div class="search-result"><div><strong>${esc(item.name)}</strong><small>${item.calories} kcal · P ${item.protein} g · C ${item.carbs} g · F ${item.fat} g per 100 g</small></div><button data-add-result="${encodeURIComponent(JSON.stringify(item))}">Add to diary</button><button type="button" class="search-favorite" data-save-favorite="${encodeURIComponent(JSON.stringify(item))}" aria-label="Save ${esc(item.name)} to favorites">☆</button></div>`;}).join('');}catch(err){status.textContent='Could not reach Open Food Facts. You can still add food manually.';}}
  document.getElementById('search-food-button').addEventListener('click',searchFood);document.getElementById('food-search').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();searchFood();}});
  document.getElementById('export-data').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`nutrifit-data-${localDay()}.json`;a.click();URL.revokeObjectURL(url);});
  document.getElementById('import-data').addEventListener('click',()=>document.getElementById('import-file').click());
  document.getElementById('import-file').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const imported=JSON.parse(await file.text());if(!imported||!Array.isArray(imported.foods)||!Array.isArray(imported.workouts)||!Array.isArray(imported.measurements)||typeof imported.water!=='object')throw new Error('invalid backup');if(!confirm('Restore this backup? It will replace the data currently saved in this browser.'))return;data={...structuredClone(defaults),...imported,settings:{...defaults.settings,...(imported.settings||{})},favorites:Array.isArray(imported.favorites)?imported.favorites:[],foods:imported.foods,workouts:imported.workouts,measurements:imported.measurements,water:imported.water||{}};save();notify('Backup restored');}catch{notify('That backup file could not be read');}finally{e.target.value='';}});
  document.getElementById('reset-data').addEventListener('click',()=>{if(confirm('Clear all NutriFit data saved in this browser? This cannot be undone.')){stopStepSensor(false);data=structuredClone(defaults);save();notify('All local data cleared');}});
  window.addEventListener('hashchange',()=>{const page=location.hash.replace('#','');if(['dashboard','food','workouts','progress','goals'].includes(page))go(page);});
  render(); void (async()=>{await initializePythonBackend();await initializeLeaderboard();if(location.hash)go(location.hash.slice(1));})();
})();
