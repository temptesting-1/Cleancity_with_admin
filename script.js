/* CleanCity Municipal Sanitation Portal: Citizen + BBMP Worker + BBMP Supervisor */
let points = 0;
let reports = [];
let cloudReady = false;
const supabaseClient = (window.supabase && window.CLEANCITY_SUPABASE_URL && window.CLEANCITY_SUPABASE_KEY && !window.CLEANCITY_SUPABASE_KEY.includes('PASTE_')) ? window.supabase.createClient(window.CLEANCITY_SUPABASE_URL, window.CLEANCITY_SUPABASE_KEY) : null;
let currentUser = null;
let selectedPhoto = '';
let selectedLat = null, selectedLng = null;
let locationSearchTimer = null;
let selectedLocationText = '';

let map = null, userMarker = null, reportLayer = null;
let workerMap = null, workerMapLayer = null, workerMapFilter = 'All';
let adminMap = null, adminMapLayer = null;
let workerFilter = 'Mine';
let adminFilter = 'All';
let communityFilter = 'All';

/* Official Registered BBMP Field Workers (Unique ID + Exact Name required to log in) */
const DEFAULT_WORKERS = [
  { id: '101', name: 'Sidda', zone: 'Ward 1 - North' },
  { id: '102', name: 'Charli', zone: 'Ward 2 - East' },
  { id: '103', name: 'Shreyas gowda ss', zone: 'Ward 3 - Central' }
];
const ADMIN_SUPERVISOR_ID = 'BBMP-ADMIN-01';

function getRegisteredWorkers(){
  try{
    const saved = JSON.parse(localStorage.getItem('cc_official_workers_v1') || 'null');
    if(Array.isArray(saved) && saved.length) return saved;
  }catch(e){}
  return [...DEFAULT_WORKERS];
}

function saveRegisteredWorkers(list){
  localStorage.setItem('cc_official_workers_v1', JSON.stringify(list));
}

function formatWorkerLabel(w){
  return `${w.id} — ${w.name}${w.zone ? ' (' + w.zone + ')' : ''}`;
}

const helpTopics={
 about:{eyebrow:'MUNICIPAL INITIATIVE',title:'🌿 About CleanCity',body:`<p>CleanCity is an official civic sanitation and grievance redressal portal enabling citizens to report waste issues and helping BBMP supervisors dispatch field workers transparently.</p><p>Every complaint is tracked from submission to verified after-cleaning photo resolution.</p>`},
 how:{eyebrow:'STANDARD OPERATING PROCEDURE',title:'📖 How CleanCity Works',body:`<ol><li><strong>Citizen Report:</strong> Citizens submit geotagged sanitation complaints with photographs.</li><li><strong>Supervisor Dispatch:</strong> The BBMP Head Supervisor reviews incoming complaints and assigns them to registered field workers.</li><li><strong>Field Resolution:</strong> The assigned worker updates status to <em>In Progress</em>, cleans the site, and uploads an after-cleaning photo to mark it <em>Resolved</em>.</li><li><strong>Public Verification:</strong> Citizens can filter reports by status in the Community Feed or inspect pins on the Ward GIS Map.</li></ol>`},
 citizen:{eyebrow:'CITIZEN GUIDELINES',title:'🧑 Citizen Instructions',body:`<ol><li>Select <strong>Citizen Portal</strong> and sign in with your name and 10-digit mobile number.</li><li>Open <strong>Report</strong>, choose the issue category, and capture GPS coordinates or select a street/landmark.</li><li>Attach a clear photo and submit your report to earn 20 civic eco-points.</li><li>Track progress in the <strong>Community</strong> tab by tapping Pending, Under Progress, or Resolved.</li></ol>`},
 worker:{eyebrow:'FIELD STAFF PROTOCOL',title:'👷 BBMP Worker Instructions',body:`<ol><li>Select <strong>BBMP Worker Portal</strong> and enter your registered Full Name and official Worker ID (e.g., <code>101</code>).</li><li>Only tasks officially assigned to you by the BBMP Head Supervisor can be updated.</li><li>Tap <strong>Start work</strong> when arriving at the site, complete cleaning, upload an after-photo, and tap <strong>Mark resolved</strong>.</li></ol>`},
 admin:{eyebrow:'SUPERVISOR PROTOCOL',title:'🏛️ BBMP Head Supervisor Instructions',body:`<ol><li>Select <strong>BBMP Admin Portal</strong> and sign in with your name and official Supervisor ID (<code>BBMP-ADMIN-01</code>).</li><li>Use <strong>Manage Workers</strong> to register official field workers with unique Worker IDs.</li><li>Select an official worker from the dropdown on any complaint card and tap <strong>Assign ✓</strong>.</li></ol>`},
 points:{eyebrow:'CIVIC RECOGNITION',title:'🏆 Civic Points Policy',body:`<ul><li>Each verified sanitation report submitted awards 20 civic eco-points.</li><li>Submit accurate, non-duplicate reports with clear photographic evidence.</li></ul>`},
 contact:{eyebrow:'MUNICIPAL HELPDESK',title:'✉️ Contact & Administration',body:`<p><strong>BBMP Solid Waste Management Control Room</strong></p><div class="contact-details"><p><strong>Administration:</strong> CleanCity Civic Operations</p><p><strong>Helpline:</strong> 1533 (BBMP Control Room)</p></div>`},
 feedback:{eyebrow:'PORTAL FEEDBACK',title:'💬 Feedback & Suggestions',body:`<p>Share suggestions to improve civic sanitation reporting.</p><form id="feedbackForm" class="feedback-form"><label for="feedbackName">Name (optional)</label><input id="feedbackName" placeholder="Your name"><label for="feedbackType">Category</label><select id="feedbackType"><option>Suggestion</option><option>Technical issue</option><option>General feedback</option></select><label for="feedbackMessage">Message</label><textarea id="feedbackMessage" rows="4" placeholder="Write your message here..." required></textarea><button class="primary full" type="submit">Submit Feedback</button></form>`}
};

function toggleHelpMenu(){const m=document.getElementById('helpMenu');m.hidden=!m.hidden}
function openHelp(topic){const data=helpTopics[topic];if(!data)return;document.getElementById('helpMenu').hidden=true;document.getElementById('helpContent').innerHTML=`<p class="help-eyebrow">${data.eyebrow}</p><h2 id="helpTitle">${data.title}</h2>${data.body}`;document.getElementById('helpModal').hidden=false;if(topic==='feedback'){document.getElementById('feedbackForm').addEventListener('submit',submitFeedback)}}
function submitFeedback(e){e.preventDefault();const item={name:document.getElementById('feedbackName').value.trim(),type:document.getElementById('feedbackType').value,message:document.getElementById('feedbackMessage').value.trim(),date:new Date().toISOString()};if(!item.message){showToast('Please enter your feedback');return}try{const saved=JSON.parse(localStorage.getItem('cc_feedback_v1')||'[]');saved.push(item);localStorage.setItem('cc_feedback_v1',JSON.stringify(saved));closeHelp();showToast('Thank you. Feedback recorded.')}catch(err){showToast('Unable to save feedback')}}
function closeHelp(){document.getElementById('helpModal').hidden=true}
document.addEventListener('click',e=>{const menu=document.getElementById('helpMenu'),trigger=document.getElementById('helpMenuTrigger');if(trigger&&!menu.hidden&&!menu.contains(e.target)&&!trigger.contains(e.target))menu.hidden=true});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){document.getElementById('helpMenu').hidden=true;closeHelp()}});

function getUserPointsKey(){return currentUser&&currentUser.mobile?'cc_points_'+currentUser.mobile:'cc_points_guest'}
function saveData(){try{if(currentUser&&currentUser.role==='citizen'){localStorage.setItem(getUserPointsKey(),String(points))}return true}catch(e){return false}}

function fromDatabase(row){
  return {
    id:row.id,
    type:row.category,
    location:row.location,
    description:row.description,
    photo:row.image_url||'',
    date:row.created_at?new Date(row.created_at).toLocaleString():'',
    status:row.status||'Pending',
    lat:row.latitude,
    lng:row.longitude,
    reportedBy:row.citizen_name||'Citizen',
    reporterMobile:row.phone||'',
    assignedWorker:row.assigned_worker||'',
    workerName:row.worker_name||row.assigned_worker||'',
    afterPhoto:row.after_photo_url||'',
    resolutionNote:row.resolution_note||'',
    resolvedDate:row.resolved_at?new Date(row.resolved_at).toLocaleString():''
  };
}

function isMyAssignedTask(report){
  if(!currentUser||currentUser.role!=='worker')return false;
  const assigned=(report.assignedWorker||'').trim().toLowerCase();
  if(!assigned)return false;
  const myId=(currentUser.workerId||'').trim().toLowerCase();
  const me=(currentUser.name||'').trim().toLowerCase();
  if(myId && (assigned === myId || assigned.startsWith(myId + ' ') || assigned.startsWith(myId + '—') || assigned.startsWith(myId + '-'))) return true;
  return me && assigned === me;
}

async function refreshReportsFromCloud(){
  if(!supabaseClient){showToast('Database not connected. Check supabase-config.js');return false}
  const columns='id,created_at,citizen_name,category,description,location,area,latitude,longitude,image_url,status,assigned_worker,worker_name,after_photo_url,resolution_note,resolved_at';
  const {data,error}=await supabaseClient.from('complaints').select(columns).order('created_at',{ascending:false});
  if(error){console.error(error);showToast('Could not load reports: '+error.message);return false}
  reports=(data||[]).map(fromDatabase);
  cloudReady=true;
  renderFeed();
  renderHomeRecent();
  updateStats();
  renderBadges();
  renderWorkerReports();
  updateWorkerStats();
  renderAdminReports();
  updateAdminStats();
  if(map)refreshMarkers();
  if(workerMap)refreshWorkerMap();
  if(adminMap)refreshAdminMap();
  return true;
}

async function uploadPhoto(dataUrl,prefix){if(!dataUrl)return null;const blob=await (await fetch(dataUrl)).blob();const ext='jpg';const path=`${prefix}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.${ext}`;const {error}=await supabaseClient.storage.from('complaint-images').upload(path,blob,{contentType:'image/jpeg',upsert:false});if(error)throw error;const {data}=supabaseClient.storage.from('complaint-images').getPublicUrl(path);return data.publicUrl}
function showToast(message){const t=document.getElementById('toast');t.textContent=message;t.classList.add('show');clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>t.classList.remove('show'),2800)}
function showLogin(role){
  const panel=document.getElementById('loginPanel');
  panel.hidden=false;
  document.getElementById('loginHeading').textContent=role==='citizen'?'Citizen Portal Sign In':role==='worker'?'BBMP Field Staff Sign In':'BBMP Supervisor Sign In';
  document.getElementById('loginDescription').textContent=role==='citizen'?'Enter your full name and 10-digit mobile number.':role==='worker'?'Enter your registered BBMP name and unique Worker ID.':'Enter supervisor name and official BBMP Admin ID.';
  document.getElementById('citizenLoginFields').hidden=role!=='citizen';
  document.getElementById('workerLoginFields').hidden=role!=='worker';
  document.getElementById('adminLoginFields').hidden=role!=='admin';
  document.getElementById('loginMobile').required=role==='citizen';
  document.getElementById('loginWorkerId').required=role==='worker';
  document.getElementById('loginAdminId').required=role==='admin';
  document.getElementById('loginForm').dataset.role=role;
  panel.scrollIntoView({behavior:'smooth',block:'center'});
  document.getElementById('loginName').focus();
}

function backToPortals(){document.getElementById('loginPanel').hidden=true;document.getElementById('loginForm').reset()}

document.getElementById('loginForm').addEventListener('submit',function(e){
  e.preventDefault();
  const role=this.dataset.role;
  const name=document.getElementById('loginName').value.trim();
  if(!name){showToast('Enter your full name');return}

  if(role==='citizen'){
    const mobile=document.getElementById('loginMobile').value.trim();
    if(!/^\d{10}$/.test(mobile)){showToast('Enter a valid 10-digit mobile number');return}
    currentUser={role:'citizen',name,mobile};
  }else if(role==='worker'){
    const workerId=document.getElementById('loginWorkerId').value.trim();
    if(!workerId){showToast('Enter your official Worker ID');return}
    const roster=getRegisteredWorkers();
    const matched=roster.find(w=>w.id.toLowerCase()===workerId.toLowerCase());
    if(!matched){
      showToast('Invalid Worker ID. Contact BBMP Head Supervisor.');
      return;
    }
    if(matched.name.trim().toLowerCase()!==name.toLowerCase()){
      showToast(`ID ${matched.id} is registered to ${matched.name}, not "${name}".`);
      return;
    }
    currentUser={role:'worker',name:matched.name,workerId:matched.id,zone:matched.zone||'Assigned Ward'};
  }else{
    const adminId=document.getElementById('loginAdminId').value.trim();
    if(!adminId){showToast('Enter official Supervisor ID');return}
    if(adminId.toUpperCase()!==ADMIN_SUPERVISOR_ID){
      showToast('Invalid Supervisor Access Code.');
      return;
    }
    currentUser={role:'admin',name,adminId:adminId.toUpperCase(),zone:document.getElementById('loginAdminZone').value.trim()||'All City Wards'};
  }

  localStorage.setItem('cc_user_v2',JSON.stringify(currentUser));
  enterApp();
});

async function enterApp(){
  if(!currentUser)return;
  points=currentUser.role==='citizen'?(Number(localStorage.getItem(getUserPointsKey()))||0):0;
  document.getElementById('loginPage').hidden=true;
  document.getElementById('mainApp').hidden=false;
  document.getElementById('userDisplay').textContent=currentUser.name;
  document.getElementById('roleDisplay').textContent=currentUser.role==='citizen'?'Verified Citizen':currentUser.role==='worker'?'Worker ID: '+currentUser.workerId:'Supervisor • '+currentUser.adminId;
  document.getElementById('headerSubBrand').textContent=currentUser.role==='citizen'?'Citizen Grievance Portal':currentUser.role==='worker'?'BBMP Field Operations':'BBMP Supervisory Command';
  document.getElementById('userAvatar').textContent=currentUser.role==='citizen'?'🌱':currentUser.role==='worker'?'👷':'🏛️';
  document.getElementById('citizenApp').hidden=currentUser.role!=='citizen';
  document.getElementById('workerApp').hidden=currentUser.role!=='worker';
  document.getElementById('adminApp').hidden=currentUser.role!=='admin';

  await refreshReportsFromCloud();

  if(currentUser.role==='citizen'){
    document.getElementById('citizenName').textContent=currentUser.name.split(' ')[0];
    updateGreeting();
    updateStats();
    renderHomeRecent();
    renderFeed();
    renderBadges();
    navigate('home');
  }else if(currentUser.role==='worker'){
    document.getElementById('workerWelcome').textContent=`Officer ${currentUser.name} (ID: ${currentUser.workerId}) — Only tasks assigned to your ID can be updated.`;
    document.getElementById('workerZoneDisplay').textContent=currentUser.zone;
    workerFilter='Mine';
    document.querySelectorAll('#workerApp .filter-btn').forEach(b=>{
      b.classList.toggle('active',b.textContent.trim()==='My Assigned Tasks');
    });
    renderWorkerReports();
    updateWorkerStats();
    setTimeout(initializeWorkerMap,300);
  }else{
    document.getElementById('adminWelcome').textContent=`Supervisor ${currentUser.name} — Assign complaints to registered BBMP field workers.`;
    document.getElementById('adminZoneDisplay').textContent=currentUser.zone;
    renderRegisteredWorkers();
    renderAdminReports();
    updateAdminStats();
    setTimeout(initializeAdminMap,300);
  }
}

function logout(){
  currentUser=null;
  points=0;
  localStorage.removeItem('cc_user_v2');
  localStorage.removeItem('cc_points_v2');
  document.getElementById('mainApp').hidden=true;
  document.getElementById('loginPage').hidden=false;
  backToPortals();
  showToast('Signed out securely');
}

function updateGreeting(){const h=new Date().getHours();document.getElementById('greeting').textContent=h<12?'GOOD MORNING ☀️':h<17?'GOOD AFTERNOON ☀️':'GOOD EVENING 🌙'}

function navigate(page){
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  const el=document.getElementById(page+'Page');
  if(!el)return;
  el.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('selected'));
  const nav=document.querySelector(`.nav-item[onclick*="navigate('${page}')"]`);
  if(nav)nav.classList.add('selected');
  if(page==='map')setTimeout(()=>{initializeMap();map.invalidateSize();refreshMarkers()},250);
  if(page==='community')refreshReportsFromCloud();
  if(page==='home')renderHomeRecent();
  if(page==='rewards'){updateStats();renderBadges();}
  window.scrollTo({top:0,behavior:'smooth'});
}

function getMyReports(){if(!currentUser||currentUser.role!=='citizen')return [];return reports.filter(r=>(r.reportedBy||'').trim().toLowerCase()===currentUser.name.trim().toLowerCase())}

function updateStats(){
  if(!currentUser||currentUser.role!=='citizen'){points=0;return}
  const myReports=getMyReports();
  const savedPoints=Number(localStorage.getItem(getUserPointsKey()))||0;
  points=savedPoints;
  const resolved=reports.filter(r=>r.status==='Resolved').length;
  document.getElementById('points').textContent=points;
  document.getElementById('rewardPoints').textContent=points;
  document.getElementById('reportsCount').textContent=reports.length;
  document.getElementById('resolvedCount').textContent=resolved;
  document.getElementById('ecoCount').textContent=myReports.length;
  let level=1,name='Eco Explorer',next=250,prev=0;
  if(points>=2000){level=5;name='Earth Champion';next=2500;prev=2000}
  else if(points>=1000){level=4;name='Nature Guardian';next=2000;prev=1000}
  else if(points>=500){level=3;name='Green Hero';next=1000;prev=500}
  else if(points>=250){level=2;name='Eco Explorer';next=500;prev=250}
  const pct=Math.min(100,Math.max(0,(points-prev)/(next-prev)*100));
  document.getElementById('level').textContent='LEVEL '+level;
  document.getElementById('levelName').textContent=name;
  document.getElementById('progressText').textContent=points+' / '+next;
  document.getElementById('progressFill').style.width=pct+'%';
  document.getElementById('progressBottom').textContent=points>=2500?'You are an Earth Champion! 🌍':(next-points)+' points to next civic milestone 🏆';
}

function compressImage(file,max=850,quality=.58){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>{const img=new Image();img.onerror=reject;img.onload=()=>{let w=img.width,h=img.height;if(w>max||h>max){const ratio=Math.min(max/w,max/h);w=Math.round(w*ratio);h=Math.round(h*ratio)}const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);resolve(c.toDataURL('image/jpeg',quality))};img.src=reader.result};reader.readAsDataURL(file)})}
function previewPhoto(){const file=document.getElementById('issuePhoto').files[0];if(!file){selectedPhoto='';document.getElementById('photoPreview').innerHTML='';return}if(!file.type.startsWith('image/')){showToast('Choose an image file');return}compressImage(file).then(data=>{selectedPhoto=data;document.getElementById('photoPreview').innerHTML=`<div class="photo-preview-card"><img src="${data}" alt="Issue photo"><p>✓ Photo evidence attached</p></div>`}).catch(()=>showToast('Could not read this image'))}
function getReportLocation(){if(!navigator.geolocation){showToast('GPS not supported by this browser');return}document.getElementById('locationStatus').textContent='Acquiring GPS coordinates...';navigator.geolocation.getCurrentPosition(pos=>{selectedLat=pos.coords.latitude;selectedLng=pos.coords.longitude;const val=`GPS: ${selectedLat.toFixed(5)}, ${selectedLng.toFixed(5)}`;document.getElementById('issueLocation').value=val;selectedLocationText=val;document.getElementById('locationSuggestions').innerHTML='';document.getElementById('locationStatus').textContent='✓ GPS coordinates captured';showToast('Location captured 📍')},()=>{document.getElementById('locationStatus').textContent='GPS unavailable. Enter street or landmark manually.';showToast('GPS permission unavailable')},{enableHighAccuracy:true,timeout:15000,maximumAge:0})}
async function geocodePlace(query){try{const url='https://photon.komoot.io/api/?q='+encodeURIComponent(query)+'&limit=1&lang=en';const res=await fetch(url);if(!res.ok)return null;const json=await res.json();const f=json.features?.[0];if(!f)return null;return {lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0],label:formatPlace(f.properties)}}catch(err){return null}}
function formatPlace(p){return [p.name,p.street,p.city||p.town||p.village,p.state,p.country].filter((v,i,a)=>v&&a.indexOf(v)===i).join(', ')}
async function searchLocationSuggestions(query){const box=document.getElementById('locationSuggestions');if(query.length<3){box.innerHTML='';return}box.innerHTML='<div class="location-suggestion loading">Searching locations…</div>';try{const res=await fetch('https://photon.komoot.io/api/?q='+encodeURIComponent(query)+'&limit=5&lang=en');if(!res.ok)throw new Error('Location search unavailable');const data=await res.json();box.innerHTML='';(data.features||[]).forEach(f=>{const p=f.properties,coords=f.geometry.coordinates,label=formatPlace(p);if(!label)return;const btn=document.createElement('button');btn.type='button';btn.className='location-suggestion';btn.textContent=label;btn.addEventListener('click',()=>{document.getElementById('issueLocation').value=label;selectedLocationText=label;selectedLat=coords[1];selectedLng=coords[0];box.innerHTML='';document.getElementById('locationStatus').textContent='✓ Location verified with map coordinates.'});box.appendChild(btn)});if(!box.children.length)box.innerHTML='<div class="location-suggestion loading">No matching places found.</div>'}catch(e){box.innerHTML='<div class="location-suggestion loading">Search unavailable. Enter location manually.</div>'}}
document.getElementById('issueLocation').addEventListener('input',function(){if(this.value!==selectedLocationText){selectedLat=null;selectedLng=null;selectedLocationText='';document.getElementById('locationStatus').textContent='';clearTimeout(locationSearchTimer);locationSearchTimer=setTimeout(()=>searchLocationSuggestions(this.value.trim()),500)}})

document.getElementById('reportForm').addEventListener('submit',async e=>{
  e.preventDefault();
  if(!currentUser||currentUser.role!=='citizen')return;
  if(!supabaseClient){showToast('Database config missing');return}
  const location=document.getElementById('issueLocation').value.trim(),description=document.getElementById('issueDescription').value.trim();
  if(!location||!description){showToast('Enter location and description');return}
  showToast('Submitting official report...');
  try{
    if((selectedLat===null||selectedLng===null)&&!/^GPS:/i.test(location)){
      const coords=await geocodePlace(location);
      if(coords){selectedLat=coords.lat;selectedLng=coords.lng}
    }
    const photoUrl=selectedPhoto?await uploadPhoto(selectedPhoto,'citizen-reports'):null;
    const payload={category:document.getElementById('issueType').value,location,description,citizen_name:currentUser.name,phone:currentUser.mobile,latitude:selectedLat,longitude:selectedLng,image_url:photoUrl,status:'Pending'};
    const {error}=await supabaseClient.from('complaints').insert(payload);
    if(error)throw error;
    points+=20;
    saveData();
    e.target.reset();
    selectedPhoto='';selectedLat=null;selectedLng=null;selectedLocationText='';
    document.getElementById('photoPreview').innerHTML='';
    document.getElementById('locationSuggestions').innerHTML='';
    document.getElementById('locationStatus').textContent='';
    const refreshed=await refreshReportsFromCloud();
    showToast(refreshed?'Grievance registered! +20 civic points 🌱':'Report saved. Open Community to refresh.');
  }catch(err){console.error(err);showToast('Submission failed: '+(err.message||'Database error'))}
});
/* Community Feed & Clickable Status Counters */
function filterCommunityFeed(status,btn){
  communityFilter=status;
  document.querySelectorAll('.comm-stat-btn').forEach(b=>b.classList.remove('active'));
  if(btn)btn.classList.add('active');
  renderFeed();
}

function renderFeed(){
  const c=document.getElementById('feedContainer');
  if(!c)return;
  const pendingCount=reports.filter(r=>!r.status||r.status==='Pending').length;
  const progressCount=reports.filter(r=>r.status==='In Progress').length;
  const resolvedCount=reports.filter(r=>r.status==='Resolved').length;

  const allEl=document.getElementById('commAllCount');
  const penEl=document.getElementById('commPendingCount');
  const proEl=document.getElementById('commProgressCount');
  const resEl=document.getElementById('commResolvedCount');
  if(allEl)allEl.textContent=reports.length;
  if(penEl)penEl.textContent=pendingCount;
  if(proEl)proEl.textContent=progressCount;
  if(resEl)resEl.textContent=resolvedCount;

  const filtered=communityFilter==='All'?reports:reports.filter(r=>(r.status||'Pending')===communityFilter);
  const label=communityFilter==='All'?'reports':`${communityFilter.toLowerCase()} reports`;
  document.getElementById('feedCount').textContent=`Showing ${filtered.length} ${label}`;

  if(!reports.length){
    c.innerHTML='<div class="community-card"><h3>🌱 No grievances logged yet</h3><p class="community-description">Submit the first sanitation report for your ward.</p><button class="primary" onclick="navigate(\'report\')">Lodge a Complaint →</button></div>';
    return;
  }
  if(!filtered.length){
    c.innerHTML=`<div class="community-card"><h3>No ${escapeHTML(communityFilter.toLowerCase())} complaints</h3><p class="community-description">Select another status box above to view other reports.</p></div>`;
    return;
  }
  c.innerHTML=filtered.map(r=>reportCard(r)).join('');
}

function renderHomeRecent(){
  const c=document.getElementById('homeRecent');
  if(!reports.length){c.innerHTML='<div class="community-card"><p class="community-description">No grievances recorded yet.</p><button class="primary" onclick="navigate(\'report\')">Lodge First Complaint →</button></div>';return}
  c.innerHTML=reports.slice(0,2).map(r=>reportCard(r)).join('');
}

function reportCard(r){
  const status=r.status||'Pending';
  const cls=status==='Resolved'?'status-resolved':status==='In Progress'?'status-progress':'status-pending';
  const assignedBadge=r.assignedWorker?`<span class="assigned-pill">👷 ${escapeHTML(r.assignedWorker)}</span>`:'';
  return `<article class="feed-report"><span class="badge ${cls}">${escapeHTML(status)}</span>${assignedBadge}<h3>📍 ${escapeHTML(r.location)}</h3><p><strong>${escapeHTML(r.type)}</strong></p><p>${escapeHTML(r.description)}</p>${r.photo?`<img class="report-photo" src="${r.photo}" alt="Reported issue">`:''}<small>Reported by ${escapeHTML(r.reportedBy||'Citizen')} · ${escapeHTML(r.date||'')}</small>${status==='Resolved'&&r.afterPhoto?`<div class="resolved-proof"><strong>✓ Resolved${r.workerName?' by '+escapeHTML(r.workerName):''}</strong>${r.resolutionNote?`<p>${escapeHTML(r.resolutionNote)}</p>`:''}<img class="after-photo" src="${r.afterPhoto}" alt="After cleaning proof"><small>Completed ${escapeHTML(r.resolvedDate||'')}</small></div>`:''}</article>`;
}

function initializeMap(){if(typeof L==='undefined'){showToast('Map library unavailable.');return}if(map){map.invalidateSize();return}map=L.map('realMap').setView([13.0,76.25],11);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);reportLayer=L.layerGroup().addTo(map);refreshMarkers()}
function refreshMarkers(){if(!map||!reportLayer)return;reportLayer.clearLayers();reports.forEach(r=>{if(typeof r.lat!=='number'||typeof r.lng!=='number')return;const color=r.status==='Resolved'?'#25a45a':r.status==='In Progress'?'#3985e8':'#e64b4b';const marker=L.circleMarker([r.lat,r.lng],{radius:9,color,fillColor:color,fillOpacity:.85}).addTo(reportLayer);marker.bindPopup(`<b>${escapeHTML(r.type)}</b><br>${escapeHTML(r.location)}<br>Status: ${escapeHTML(r.status)}${r.assignedWorker?'<br>Assigned: '+escapeHTML(r.assignedWorker):''}`)})}
function locateMe(){if(!navigator.geolocation){showToast('GPS unavailable');return}navigator.geolocation.getCurrentPosition(pos=>{const lat=pos.coords.latitude,lng=pos.coords.longitude;if(!map)initializeMap();map.setView([lat,lng],16);if(userMarker)map.removeLayer(userMarker);userMarker=L.marker([lat,lng]).addTo(map).bindPopup('📍 Your Location').openPopup();showToast('Location found')},()=>showToast('Allow GPS permission'),{enableHighAccuracy:true,timeout:15000})}

/* Worker Map & Dashboard */
function initializeWorkerMap(){const el=document.getElementById('workerMap');if(!el||typeof L==='undefined')return;if(workerMap){workerMap.invalidateSize();refreshWorkerMap();return}workerMap=L.map('workerMap').setView([12.97,77.59],10);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(workerMap);workerMapLayer=L.layerGroup().addTo(workerMap);refreshWorkerMap()}
function filterWorkerMap(status,btn){workerMapFilter=status;document.querySelectorAll('.map-filter').forEach(b=>b.classList.remove('active'));if(btn)btn.classList.add('active');refreshWorkerMap()}
function refreshWorkerMap(){if(!workerMap||!workerMapLayer)return;workerMapLayer.clearLayers();const visible=reports.filter(r=>(workerMapFilter==='All'||(r.status||'Pending')===workerMapFilter)&&Number.isFinite(Number(r.lat))&&Number.isFinite(Number(r.lng))&&r.lat!==null&&r.lng!==null);const bounds=[];visible.forEach(r=>{const status=r.status||'Pending';const color=status==='Resolved'?'#20a35a':status==='In Progress'?'#f08a24':'#e44848';const marker=L.circleMarker([Number(r.lat),Number(r.lng)],{radius:9,color,fillColor:color,fillOpacity:.9,weight:2}).addTo(workerMapLayer);const directions=`https://www.google.com/maps/dir/?api=1&destination=${Number(r.lat)},${Number(r.lng)}`;const popup=`<div class="worker-map-popup"><strong>${escapeHTML(r.type||'Complaint')}</strong><p>${escapeHTML(r.location||'Location not specified')}</p><span class="map-popup-status">${escapeHTML(status)}</span>${r.assignedWorker?` · <small>Assigned: ${escapeHTML(r.assignedWorker)}</small>`:''}<br><small>Reported: ${escapeHTML(r.date||'')}</small><br><a href="${directions}" target="_blank" rel="noopener">Navigate ↗</a></div>`;marker.bindPopup(popup);bounds.push([Number(r.lat),Number(r.lng)])});const countEl=document.getElementById('workerMapCount');if(countEl)countEl.textContent=`Showing ${visible.length} mapped ${visible.length===1?'complaint':'complaints'}${workerMapFilter==='All'?'':' • '+workerMapFilter}`;if(bounds.length===1)workerMap.setView(bounds[0],15);else if(bounds.length>1)workerMap.fitBounds(bounds,{padding:[24,24],maxZoom:15});else workerMap.setView([12.97,77.59],10)}

function renderBadges(){const myReports=getMyReports();const badges=[{i:'🌱',n:'Newcomer',d:'Registered Citizen',u:true},{i:'📢',n:'Voice of City',d:'1st grievance logged',u:myReports.length>=1},{i:'🧹',n:'Clean Hero',d:'10 grievances logged',u:myReports.length>=10},{i:'🌳',n:'Green Guardian',d:'500 civic points',u:points>=500},{i:'🌍',n:'Earth Protector',d:'5 grievances logged',u:myReports.length>=5},{i:'✨',n:'City Champion',d:'1st grievance resolved',u:myReports.some(r=>r.status==='Resolved')}];document.getElementById('badgesGrid').innerHTML=badges.map(b=>`<div class="badge-card ${b.u?'':'locked'}"><span>${b.i}</span><h3>${b.n}</h3><p>${b.d}</p><small>${b.u?'✓ Unlocked':'🔒 Locked'}</small></div>`).join('')}

function filterWorkerReports(filter,btn){workerFilter=filter;document.querySelectorAll('#workerApp .filter-btn').forEach(b=>b.classList.remove('active'));if(btn)btn.classList.add('active');renderWorkerReports()}
function renderWorkerReports(){
  const c=document.getElementById('workerReports');
  if(!c)return;
  let selected=reports;
  if(workerFilter==='Mine'){
    selected=reports.filter(r=>isMyAssignedTask(r));
  }else if(workerFilter!=='All'){
    selected=reports.filter(r=>(r.status||'Pending')===workerFilter);
  }
  if(!selected.length){
    c.innerHTML='<div class="community-card"><h3>No '+escapeHTML(workerFilter==='Mine'?'assigned':workerFilter.toLowerCase())+' tasks</h3><p class="community-description">'+(workerFilter==='Mine'?'No tasks are currently assigned to your Worker ID by the BBMP Head Supervisor.':'No complaints match this filter.')+'</p></div>';
    return;
  }
  c.innerHTML=selected.map(r=>{
    const status=r.status||'Pending';
    const cls=status==='Resolved'?'status-resolved':status==='In Progress'?'status-progress':'status-pending';
    const isMine=isMyAssignedTask(r);
    const assignTag=r.assignedWorker
      ?`<span class="assigned-pill">👷 ${isMine?'Assigned to You ('+escapeHTML(r.assignedWorker)+')':'Assigned: '+escapeHTML(r.assignedWorker)}</span>`
      :`<span class="unassigned-pill">⚠️ Unassigned</span>`;

    let actionArea='';
    if(status==='Resolved'){
      actionArea=`<div class="resolved-proof"><strong>✓ Resolved${r.workerName?' by '+escapeHTML(r.workerName):''}</strong>${r.resolutionNote?`<p>${escapeHTML(r.resolutionNote)}</p>`:''}${r.afterPhoto?`<img class="after-photo" src="${r.afterPhoto}" alt="Completion proof">`:''}</div>`;
    }else if(isMine){
      actionArea=`<div class="worker-actions">${status!=='In Progress'?`<button class="btn-progress" onclick="setReportStatus(${r.id},'In Progress')">▶ Start Work</button>`:''}<button class="btn-pending" onclick="setReportStatus(${r.id},'Pending')">Set Pending</button></div><label for="after-${r.id}">Upload After-Cleaning Photo (Required)</label><input id="after-${r.id}" type="file" accept="image/*" capture="environment"><textarea id="note-${r.id}" rows="2" placeholder="Field completion remarks (optional)"></textarea><div class="worker-actions"><button class="btn-resolved" onclick="resolveReport(${r.id})">✓ Mark Resolved</button></div>`;
    }else if(r.assignedWorker){
      actionArea=`<div class="resolved-proof" style="background:#f3f5f4;color:#5b6b62"><strong>🔒 Restricted — Assigned to ${escapeHTML(r.assignedWorker)}</strong><p>Only the assigned officer can update or resolve this task.</p></div>`;
    }else{
      actionArea=`<div class="resolved-proof" style="background:#fff6eb;color:#8a5314"><strong>⏳ Awaiting Supervisor Dispatch</strong><p>Tasks must be assigned by the BBMP Head Supervisor before work starts.</p></div>`;
    }

    return `<article class="worker-report"><span class="badge ${cls}">${escapeHTML(status)}</span>${assignTag}<h3>📍 ${escapeHTML(r.location)}</h3><p><strong>${escapeHTML(r.type)}</strong></p><p>${escapeHTML(r.description)}</p>${r.photo?`<img class="report-photo" src="${r.photo}" alt="Complaint photo">`:''}<small>Reported by ${escapeHTML(r.reportedBy||'Citizen')} · ${escapeHTML(r.date||'')}</small>${actionArea}</article>`;
  }).join('');
}

function updateWorkerStats(){
  const pendingEl=document.getElementById('pendingWorker');
  const progressEl=document.getElementById('progressWorker');
  const resolvedEl=document.getElementById('resolvedWorker');
  if(!pendingEl||!progressEl||!resolvedEl)return;
  const myTasks=reports.filter(r=>isMyAssignedTask(r));
  pendingEl.textContent=myTasks.filter(r=>!r.status||r.status==='Pending').length;
  progressEl.textContent=myTasks.filter(r=>r.status==='In Progress').length;
  resolvedEl.textContent=myTasks.filter(r=>r.status==='Resolved').length;
                                                   }
    async function setReportStatus(id,status){
  const r=reports.find(x=>x.id===id);
  if(!r||!supabaseClient)return;
  if(!isMyAssignedTask(r)){showToast('Access denied: Assigned to '+(r.assignedWorker||'another worker'));return}
  const {error}=await supabaseClient.from('complaints').update({status}).eq('id',id);
  if(error){console.error(error);showToast('Update failed: '+error.message);return}
  await refreshReportsFromCloud();
  showToast('Task status updated to '+status);
}

async function resolveReport(id){
  const r=reports.find(x=>x.id===id);
  if(!r||!supabaseClient)return;
  if(!isMyAssignedTask(r)){showToast('Access denied: Only assigned officer can resolve');return}
  const file=document.getElementById('after-'+id)?.files?.[0];
  if(!file){showToast('Upload an after-cleaning photo first');return}
  if(!file.type.startsWith('image/')){showToast('Choose a valid image');return}
  showToast('Uploading verification photo...');
  try{
    const compressed=await compressImage(file,900,.62);
    const afterUrl=await uploadPhoto(compressed,'worker-completion');
    const payload={status:'Resolved',after_photo_url:afterUrl,worker_name:`${currentUser.workerId} — ${currentUser.name}`,resolution_note:document.getElementById('note-'+id)?.value.trim()||'',resolved_at:new Date().toISOString()};
    const {error}=await supabaseClient.from('complaints').update(payload).eq('id',id);
    if(error)throw error;
    await refreshReportsFromCloud();
    showToast('Task resolved with verification proof ✅');
  }catch(e){console.error(e);showToast('Resolve failed: '+(e.message||'Upload error'))}
}

/* BBMP Head Supervisor: Manage Official Workers & Assign via Dropdown */
function toggleRosterManager(){
  const card=document.getElementById('rosterManagerCard');
  if(!card)return;
  card.hidden=!card.hidden;
  if(!card.hidden)renderRegisteredWorkers();
}

function renderRegisteredWorkers(){
  const box=document.getElementById('registeredWorkersList');
  if(!box)return;
  const roster=getRegisteredWorkers();
  box.innerHTML=roster.map(w=>`<span class="roster-pill">👷 <strong>${escapeHTML(w.id)}</strong> · ${escapeHTML(w.name)}${w.zone?' ('+escapeHTML(w.zone)+')':''}<button type="button" onclick="removeRegisteredWorker('${escapeHTML(w.id)}')" title="Remove worker">×</button></span>`).join('');
}

document.getElementById('addWorkerForm')?.addEventListener('submit',function(e){
  e.preventDefault();
  const id=document.getElementById('newWorkerId').value.trim();
  const name=document.getElementById('newWorkerName').value.trim();
  const zone=document.getElementById('newWorkerZone').value.trim()||'General Ward';
  if(!id||!name){showToast('Enter both Worker ID and Full Name');return}
  const roster=getRegisteredWorkers();
  if(roster.some(w=>w.id.toLowerCase()===id.toLowerCase())){
    showToast(`Worker ID ${id} already exists!`);
    return;
  }
  roster.push({id,name,zone});
  saveRegisteredWorkers(roster);
  e.target.reset();
  renderRegisteredWorkers();
  renderAdminReports();
  showToast(`Registered ${name} (ID: ${id}) ✅`);
});

function removeRegisteredWorker(id){
  const roster=getRegisteredWorkers();
  if(roster.length<=1){showToast('At least one registered worker is required');return}
  const updated=roster.filter(w=>w.id!==id);
  saveRegisteredWorkers(updated);
  renderRegisteredWorkers();
  renderAdminReports();
  showToast('Worker removed from roster');
}

function initializeAdminMap(){
  const el=document.getElementById('adminMap');
  if(!el||typeof L==='undefined')return;
  if(adminMap){adminMap.invalidateSize();refreshAdminMap();return}
  adminMap=L.map('adminMap').setView([12.97,77.59],10);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(adminMap);
  adminMapLayer=L.layerGroup().addTo(adminMap);
  refreshAdminMap();
}

function refreshAdminMap(){
  if(!adminMap||!adminMapLayer)return;
  adminMapLayer.clearLayers();
  const visible=reports.filter(r=>Number.isFinite(Number(r.lat))&&Number.isFinite(Number(r.lng))&&r.lat!==null&&r.lng!==null);
  const bounds=[];
  visible.forEach(r=>{
    const status=r.status||'Pending';
    const color=status==='Resolved'?'#20a35a':status==='In Progress'?'#f08a24':'#e44848';
    const marker=L.circleMarker([Number(r.lat),Number(r.lng)],{radius:9,color,fillColor:color,fillOpacity:.9,weight:2}).addTo(adminMapLayer);
    const directions=`https://www.google.com/maps/dir/?api=1&destination=${Number(r.lat)},${Number(r.lng)}`;
    const popup=`<div class="worker-map-popup"><strong>${escapeHTML(r.type||'Complaint')}</strong><p>${escapeHTML(r.location||'Location not specified')}</p><span class="map-popup-status">${escapeHTML(status)}</span><br><small>Assigned: ${escapeHTML(r.assignedWorker||'Unassigned')}</small><br><a href="${directions}" target="_blank" rel="noopener">Directions ↗</a></div>`;
    marker.bindPopup(popup);
    bounds.push([Number(r.lat),Number(r.lng)]);
  });
  const countEl=document.getElementById('adminMapCount');
  if(countEl)countEl.textContent=`Showing ${visible.length} mapped ${visible.length===1?'complaint':'complaints'} across wards`;
  if(bounds.length===1)adminMap.setView(bounds[0],15);
  else if(bounds.length>1)adminMap.fitBounds(bounds,{padding:[24,24],maxZoom:15});
  else adminMap.setView([12.97,77.59],10);
}

function updateAdminStats(){
  const set=(id,val)=>{const el=document.getElementById(id);if(el)el.textContent=val};
  set('adminTotalCount',reports.length);
  set('adminUnassignedCount',reports.filter(r=>!r.assignedWorker&&r.status!=='Resolved').length);
  set('adminPendingCount',reports.filter(r=>!r.status||r.status==='Pending').length);
  set('adminProgressCount',reports.filter(r=>r.status==='In Progress').length);
  set('adminResolvedCount',reports.filter(r=>r.status==='Resolved').length);
}

function filterAdminReports(filter,btn){
  adminFilter=filter;
  document.querySelectorAll('#adminFilters .filter-btn').forEach(b=>b.classList.remove('active'));
  if(btn)btn.classList.add('active');
  renderAdminReports();
}

function renderAdminReports(){
  const c=document.getElementById('adminReports');
  if(!c)return;
  let selected=reports;
  if(adminFilter==='Unassigned'){
    selected=reports.filter(r=>!r.assignedWorker&&r.status!=='Resolved');
  }else if(adminFilter!=='All'){
    selected=reports.filter(r=>(r.status||'Pending')===adminFilter);
  }
  if(!selected.length){
    c.innerHTML=`<div class="community-card"><h3>No ${escapeHTML(adminFilter.toLowerCase())} complaints</h3><p class="community-description">Select another filter tab above.</p></div>`;
    return;
  }
  const roster=getRegisteredWorkers();
  c.innerHTML=selected.map(r=>{
    const status=r.status||'Pending';
    const cls=status==='Resolved'?'status-resolved':status==='In Progress'?'status-progress':'status-pending';
    const assignTag=r.assignedWorker?`<span class="assigned-pill">👷 Assigned: ${escapeHTML(r.assignedWorker)}</span>`:`<span class="unassigned-pill">⚠️ Unassigned</span>`;
    const optionsHtml=roster.map(w=>{
      const label=formatWorkerLabel(w);
      const isSelected=r.assignedWorker && (r.assignedWorker===label || r.assignedWorker.startsWith(w.id+' ') || r.assignedWorker.toLowerCase()===w.name.toLowerCase());
      return `<option value="${escapeHTML(label)}" ${isSelected?'selected':''}>${escapeHTML(label)}</option>`;
    }).join('');

    return `<article class="worker-report">
      <span class="badge ${cls}">${escapeHTML(status)}</span>${assignTag}
      <h3>📍 ${escapeHTML(r.location)}</h3>
      <p><strong>${escapeHTML(r.type)}</strong></p>
      <p>${escapeHTML(r.description)}</p>
      ${r.photo?`<img class="report-photo" src="${r.photo}" alt="Complaint photo">`:''}
      <small>Reported by ${escapeHTML(r.reportedBy||'Citizen')} ${r.reporterMobile?'('+escapeHTML(r.reporterMobile)+')':''} · ${escapeHTML(r.date||'')}</small>
      ${status==='Resolved'?`<div class="resolved-proof"><strong>✓ Resolved${r.workerName?' by '+escapeHTML(r.workerName):''}</strong>${r.resolutionNote?`<p>${escapeHTML(r.resolutionNote)}</p>`:''}${r.afterPhoto?`<img class="after-photo" src="${r.afterPhoto}" alt="Completion proof">`:''}</div>`:`
      <div class="assign-box">
        <label for="assign-select-${r.id}">Dispatch Official BBMP Worker</label>
        <div class="assign-row">
          <select id="assign-select-${r.id}" class="assign-select">
            <option value="">-- Select Registered BBMP Worker --</option>
            ${optionsHtml}
          </select>
          <button type="button" class="btn-assign" onclick="assignWorkerToReport(${r.id})">Assign ✓</button>
        </div>
      </div>`}
    </article>`;
  }).join('');
}

async function assignWorkerToReport(id){
  if(!supabaseClient){showToast('Database not connected');return}
  const select=document.getElementById('assign-select-'+id);
  const workerLabel=(select?.value||'').trim();
  if(!workerLabel){showToast('Select a registered BBMP worker from the list');return}
  showToast('Dispatching task...');
  const {error}=await supabaseClient.from('complaints').update({assigned_worker:workerLabel}).eq('id',id);
  if(error){console.error(error);showToast('Assignment failed: '+error.message);return}
  await refreshReportsFromCloud();
  showToast('Dispatched to '+workerLabel+' ✅');
}

function escapeHTML(str){return String(str??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}

// Restore authenticated session on this browser.
try{const saved=JSON.parse(localStorage.getItem('cc_user_v2')||'null');if(saved&&saved.role&&saved.name)currentUser=saved;else currentUser=null}catch(e){currentUser=null}
if(currentUser)enterApp();
/* 1. Fix Assign Dropdown & Button Overflow on Mobile */
.assign-box {
  box-sizing: border-box;
  width: 100%;
  overflow: hidden;
}

.assign-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.assign-select {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  text-overflow: ellipsis;
}

.btn-assign {
  width: 100%;
  justify-content: center;
  padding: 11px 14px;
  white-space: nowrap;
}

/* 2. Wrap Filter Tabs Cleanly Instead of Cutting Off */
#adminFilters,
.filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  overflow-x: visible;
}

#adminFilters .filter-btn,
.filter-row .filter-btn {
  padding: 7px 11px;
  font-size: 0.78rem;
  white-space: nowrap;
}

/* 3. Compact Top Municipal Header on Small Phones */
@media (max-width: 480px) {
  .top-bar,
  header {
    padding: 8px 10px;
    gap: 6px;
  }

  .brand-text h1 {
    font-size: 1.05rem;
  }

  #headerSubBrand {
    font-size: 0.68rem;
    line-height: 1.2;
  }

  .user-pill {
    padding: 4px 8px;
    max-width: 135px;
  }

  #userDisplay {
    font-size: 0.78rem;
  }

  #roleDisplay {
    font-size: 0.64rem;
    line-height: 1.15;
    word-break: break-word;
  }

  .logout-btn,
  .signout-btn {
    padding: 6px 9px;
    font-size: 0.75rem;
    white-space: nowrap;
  }
  }
    
    
