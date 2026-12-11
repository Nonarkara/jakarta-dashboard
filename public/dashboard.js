'use strict';
const DASHBOARD_BUILD = 'jakarta-atlas-20261211-1796991849-69733d4';
const DASHBOARD_VERSION = '1.0.0';
const CRM_MONTHLY_URL = 'https://datastudio.google.com/embed/reporting/d7d87175-bfa2-4067-bf4d-42e8b996da11/page/27A2C';
let crmViewerOpened = false;
const $ = id => document.getElementById(id);
let lang = 'id', weatherData=null, airData=null, alertsData=null, quakeData=null, floodData=null, transit=null, civic=null, ispuData=null;
let exploreAreas=[], exploreAreasState='loading', buildingView=null, requestedBuildingFilter=null;
let transitLoad=null, routeRequest=0;
let chosenRoute=null, routeDetail=null, civicData={}, civicLoading=new Set(), selectedOverlay=null, mapReady=false, refreshId=0;
try {const q=new URLSearchParams(location.search).get('lang');lang=['id','en'].includes(q)?q:(localStorage.getItem('jakarta-dashboard-lang')||localStorage.getItem('jakarta-atlas-language'))==='en'?'en':'id';}catch{} // axiom-audit-ignore honesty -- Optional local preference persistence; current controls and source values remain available with explicit defaults.
const t=(id,en)=>lang==='id'?id:en;
// Only http(s) links leave the page; anything else (javascript:, data:) renders as text.
const safeHref=u=>{const s=String(u??'').trim();return /^https?:\/\/[^\s<>"']+$/i.test(s)?s:null;};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(n,d=0)=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString(lang==='id'?'id-ID':'en-GB',{maximumFractionDigits:d}):'—';
const date=(v)=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString(lang==='id'?'id-ID':'en-GB',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'})+' WIB':t('Waktu tidak tersedia','Time unavailable');
const stale=(v,age,now=Date.now())=>!v||!Number.isFinite(Date.parse(v))||now-Date.parse(v)>age||Date.parse(v)>now+300000;
const unavailable=(endpoint)=>'<p class="note">'+esc((endpoint&&feedRefusals.has(endpoint)&&refusalModule?refusalModule.refusalMessage(feedRefusals.get(endpoint),(en,id)=>t(id,en)):null)||outageNote(endpoint)||t('Data tidak tersedia atau tidak lolos pemeriksaan.','Data unavailable or did not pass validation.'))+'</p>';
// An outage names its feed and since when, so "Data 4/5" can be traced to the one that is down.
const failedSince=new Map();
function outageNote(endpoint){const path=String(endpoint||'').split('?')[0];const s=path&&SOURCE_DESCRIPTORS.find(x=>x.endpoint===path);if(!s)return null;const since=failedSince.get(path);return t(s.name[0]+(since?': belum menjawab halaman ini sejak '+clockTime(since):': tidak tersedia')+'.',s.name[1]+(since?': no answer to this page since '+clockTime(since):': unavailable')+'.');}
const alertsUrl=()=>'/api/jakarta/alerts';
const evidence=(source,tier,stamp,label)=>'<p class="meta">'+esc(source)+' · '+esc(tier)+'<br>'+esc(label||t('Berlaku','Valid'))+': '+esc(date(stamp))+'</p>';
const pendingMapMessages=[];
function send(message){
 if(!mapReady){
  if(!['atlas:setLanguage','atlas:setTheme'].includes(message.type)){
   const previous=pendingMapMessages.findIndex(m=>m.type===message.type);
   if(previous>=0)pendingMapMessages.splice(previous,1);
   pendingMapMessages.push(message);
  }
  return;
 }
 $('city-map').contentWindow?.postMessage(message,location.origin);
}
function showOverlay(data, label, warningKey = null) {
 document.querySelector('dialog[open]')?.close();
 selectedOverlay = warningKey ? { data, label, warningKey } : { data, label };
 $('selection-status').hidden = false;
 $('selection-status').textContent = label;
 send({ type: 'atlas:dashboardOverlay', data });
}
function clearOverlay(label) {
 selectedOverlay = null;
 $('selection-status').hidden = false;
 $('selection-status').textContent = label;
 send({ type: 'atlas:dashboardOverlay', data: { type: 'FeatureCollection', features: [] } });
}
// A refused request (HTTP 429) is not a broken source and not an empty one.
// The dashboard is a classic script, so the shared reader arrives as a module —
// the same file the atlas lenses import, so there is one rule for both pages.
let refusalModule=null,refusalModulePromise=null;
function loadRefusalModule(){return refusalModulePromise||=import('/refusal.js').then(m=>(refusalModule=m)).catch(e=>{refusalModulePromise=null;throw e;});}
// Used only if the shared reader cannot be loaded at all. It fails closed: a
// response that is not OK is an error, never a payload.
async function fallbackRead(response){if(response.ok)return await response.json();throw new Error('source '+response.status);}
const feedRefusals=new Map(),feedRequestIds=new Map();
let sourceCheckedAt=null,sourceChecking=true;
async function get(path){
 let mod=null;
 // Keyed by path, not by URL: the alerts feed carries the language in its
 // query, and a language switch must still find the refusal it was told.
 const key=path.split('?')[0],token=Symbol();feedRequestIds.set(key,token);
 try{
  mod=await loadRefusalModule().catch(()=>null);
  const r=await fetch(path,{signal:AbortSignal.timeout(25000)});
  const d = key === alertsUrl() && r.status === 503 ? await r.json()
   : mod ? await mod.readJson(r) : await fallbackRead(r);
  if(feedRequestIds.get(key)===token)feedRefusals.delete(key);
  if (key === alertsUrl() && r.status === 503 && !['partial', 'stale', 'unavailable'].includes(d?.state)) return null;
  if(d===null||d===undefined)return null;
  return d;
 }catch(e){
  // A refused request is remembered with its retry window, so the panel that
  // asked can say what happened instead of reporting a broken source.
  if(feedRequestIds.get(key)===token){feedRefusals.delete(key);if(mod&&mod.isRefusalError(e))feedRefusals.set(key,e.retryAfterSeconds);}
  return null;
 }
}
function applyLanguage(){
 document.documentElement.lang=lang;
 document.querySelectorAll('[data-en]').forEach(el=>{if(!el.dataset.id)el.dataset.id=el.textContent;el.textContent=lang==='en'?el.dataset.en:el.dataset.id;});
 for(const attribute of ['aria-label','title','placeholder'])document.querySelectorAll('[data-en-'+attribute+']').forEach(el=>{const key='data-id-'+attribute;if(!el.hasAttribute(key))el.setAttribute(key,el.getAttribute(attribute)||'');el.setAttribute(attribute,lang==='en'?el.getAttribute('data-en-'+attribute):el.getAttribute(key));});
 document.querySelectorAll('[data-language-switch]').forEach(button=>{button.innerHTML='<span lang="'+(lang==='id'?'en':'id')+'">'+(button.id==='language-toggle'?(lang==='id'?'EN':'ID'):(lang==='id'?'English':'Bahasa Indonesia'))+'</span>';button.title=lang==='id'?'English':'Bahasa Indonesia';button.lang=lang;button.setAttribute('aria-label',t('Ganti bahasa ke Inggris','Switch to Bahasa Indonesia'));});
 document.querySelector('.city-brand').setAttribute('aria-label',t('JKTx · Pantau Jakarta','JKTx · Jakarta city watch'));
 document.querySelectorAll('a[href^="/atlas"]').forEach(a=>{const u=new URL(a.href,location.origin);u.searchParams.set('lang',lang);a.href=u.pathname+u.search+u.hash;});
 if(selectedOverlay)$('selection-status').textContent=window.CivicLanguage.status(selectedOverlay.label,lang);
 $('map-status').textContent=mapReady?t('Atlas siap','Atlas ready'):t('Memuat atlas','Loading atlas');
 document.title=t('Pantau Jakarta','Jakarta city watch');
 $('city-map').title=t('Atlas 3D Jakarta','Jakarta 3D atlas');
 document.querySelector('.sections').setAttribute('aria-label',t('Navigasi bagian','Section navigation'));
 send({type:'atlas:setLanguage',language:lang});renderWeather();renderAir();renderIspu();renderAlerts();renderQuake();renderFlood();renderTransit();renderCivic();renderSources();renderSourceStatus();renderCrmViewerStatus();renderExplorePlaces();renderBuildingView();clockZones();document.dispatchEvent(new Event('dashboard:language'));
 $('release').textContent='v'+DASHBOARD_VERSION+' · '+DASHBOARD_BUILD;
}
function renderWeather(){
 const points=weatherPoints(weatherData);
 // Stations that share one forecast hour and issue time state them once, above
 // the readings; a station that differs keeps its own envelope.
 const rows=points.map(p=>({p,row:nextWeatherPoint(p,Date.now())||p.forecast.at(-1)}));
 const shared=rows.every(r=>r.row.validAt===rows[0].row.validAt&&r.row.issuedAt===rows[0].row.issuedAt);
 const envelope=row=>evidence('BMKG',t('prakiraan resmi','official forecast'),row.validAt)+'<p class="meta">'+t('Terbit','Issued')+': '+esc(date(row.issuedAt))+'</p>';
 $('weather-summary').innerHTML=points.length?(shared?envelope(rows[0].row):'')+rows.map(({p,row})=>'<div class="reading"><div class="reading-top"><strong>'+esc(p.name)+'</strong><strong>'+num(row.temperatureC)+' °C</strong></div><p>'+esc(window.CivicLanguage.admin(p.kota,lang))+' · '+esc(lang==='id'?row.conditionId:row.conditionEn)+'</p>'+(shared?'':envelope(row))+'</div>').join(''):unavailable('/api/jakarta/weather');
 const value=$('forecast-location').value;
 $('forecast-location').innerHTML=points.map(p=>'<option value="'+esc(p.code)+'">'+esc(p.name+' · '+window.CivicLanguage.admin(p.kota,lang))+'</option>').join('');
 if(points.some(p=>p.code===value))$('forecast-location').value=value;
 renderForecast();
}
function renderForecast(){
 const p=weatherPoints(weatherData).find(p=>p.code===$('forecast-location').value);
 if(!p){$('forecast-chart').innerHTML=unavailable('/api/jakarta/weather');$('forecast-table').innerHTML='';return;}
 const rows=p.forecast;
 $('forecast-caption').textContent='BMKG · '+p.name+' · '+t('terbit','issued')+' '+date(p.issuedAt);
 $('forecast-chart').innerHTML='<p class="chart-title">'+t('Suhu prakiraan 24 jam ke depan · °C · sumbu 0–50 °C','Forecast temperature for the next 24 hours · °C · axis 0–50 °C')+'</p><div class="forecast-bars" role="img" aria-label="'+esc(t('Grafik suhu prakiraan; rincian lengkap pada tabel di bawah','Forecast temperature chart; full details in the table below'))+'">'+rows.filter(r=>Date.parse(r.validAt)>=Date.now()).slice(0,8).map(r=>'<div class="forecast-bar"><span>'+num(r.temperatureC)+'°</span><i style="--height:'+(Number.isFinite(r.temperatureC)?Math.max(0,r.temperatureC*2):0)+'px"></i><span>'+esc(new Date(r.validAt).toLocaleTimeString('en-GB',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit'}))+'</span></div>').join('')+'</div>';
 $('forecast-table').innerHTML=rows.map(r=>'<tr><td>'+esc(date(r.validAt))+'</td><td>'+esc(lang==='id'?r.conditionId:r.conditionEn)+'</td><td>'+num(r.temperatureC)+' °C</td><td>'+num(r.humidityPct)+'%</td><td>'+num(r.windKph,1)+' km/h '+esc(r.windDirection||'')+'</td><td>'+num(r.cloudPct)+'%</td></tr>').join('');
}
function renderAir(){
 const rows=airSamples(airData);
 $('air-summary').innerHTML=rows.length?rows.map(p=>'<div class="reading"><div class="reading-top"><span>'+esc(lang==='id'?p.label_id:p.label)+'</span><strong>'+num(p.aqi)+' US AQI</strong></div><p>PM2.5 '+num(p.pm25,1)+' µg/m³ · '+esc(stale(p.observedAt,SOURCE_RULES.air.maxAgeMs)?t('kedaluwarsa','stale'):t('perkiraan model','model estimate'))+'</p>'+evidence('CAMS / Open-Meteo',t('model','modeled'),p.observedAt)+'</div>').join(''):unavailable('/api/atlas/air-quality');
}
function renderIspu(){
 const d=ispuData;
 if(!d||d.tier!=='official-monitoring-reference'){$('ispu-summary').innerHTML=unavailable();return;}
 const kat=k=>({BAIK:['BAIK','Good'],SEDANG:['SEDANG','Moderate'],'TIDAK SEHAT':['TIDAK SEHAT','Unhealthy'],'SANGAT TIDAK SEHAT':['SANGAT TIDAK SEHAT','Very unhealthy'],'BERBAHAYA':['BERBAHAYA','Hazardous']}[k]||[k,k]);
 $('ispu-summary').innerHTML=d.stations.map(s=>{
  const w=s.latest.worstDay;
  return '<div class="reading"><div class="reading-top"><strong>'+esc(s.code+' · '+s.name)+'</strong><strong>'+num(s.latest.meanDailyMax,1)+' ISPU</strong></div><p>'+t('rata-rata maks harian','daily-max mean')+' '+esc(s.latest.period)+' · '+t('terburuk','worst')+': '+num(w.ispu)+' ('+esc(w.date)+' · '+esc(lang==='id'?kat(w.kategori)[0]:kat(w.kategori)[1])+(w.criticalPollutant?', '+esc(w.criticalPollutant):'')+')</p>'+evidence('Satu Data Jakarta / DLH DKI',t('referensi pemantauan resmi','official monitoring reference'),d.retrievedAt,t('diperiksa','checked'))+'</div>';
 }).join('')+'<p class="note">'+t('Pengukuran SPKU resmi yang diterbitkan dalam batch bulanan; batch terakhir bertanggal','Official SPKU measurements published in monthly batches; the latest batch is dated')+' '+esc(d.observedAt.latestPeriod)+'. '+t('Bukan umpan langsung; hari tanpa data tidak diisi.','Not a live feed; no-data days are never filled in.')+'</p>';
}
// A BMKG bulletin can list every affected kelurahan: 665px of unbroken text
// pushed the earthquake card and the ISPU reference off the first screen. The
// full text stays in the page (and is read in full by screen readers); four
// lines show until the reader asks for the rest.
function warningText(a){const d=String(a.description||'');if(!d.trim())return '';return '<p class="warning-text">'+esc(d)+'</p>'+(d.length>240?'<button type="button" class="warning-more" aria-expanded="false">'+t('Baca lengkap','Read in full')+'</button>':'');}
function warningStatusText(state, data) {
 if (state === 'loading') return t('Memeriksa peringatan BMKG…','Checking BMKG warnings…');
 if (state === 'stale') return t('Buletin BMKG melewati batas usia 3 jam.','BMKG bulletin is past its 3-hour freshness limit.');
 if (state === 'partial') {
  const missing = Number.isInteger(data?.missing) && data.missing > 0 ? data.missing : 0;
  const omitted = Number.isInteger(data?.omitted) && data.omitted > 0 ? data.omitted : 0;
  return [
   t('Buletin BMKG belum lengkap.','BMKG bulletin is incomplete.'),
   missing ? t(num(missing)+' rincian tidak terbaca.',num(missing)+(missing===1?' detail unreadable.':' details unreadable.')) : '',
   omitted ? t(num(omitted)+' rincian belum diperiksa.',num(omitted)+(omitted===1?' detail unchecked.':' details unchecked.')) : '',
  ].filter(Boolean).join(' ');
 }
 if (state === 'ok') return t('Tidak ada peringatan aktif yang dikembalikan untuk DKI, Jawa Barat dan Banten.','No active warnings returned for DKI, West Java and Banten.');
 return null;
}
function renderAlerts() {
 const d = alertsData;
 const now = Date.now();
 const state = warningState(d, now);
 const active = activeWarnings(d, now);
 const status = warningStatusText(state, d);
 const note = state === 'ok' && active.length ? '' : status ? '<p class="note">'+esc(status)+'</p>' : unavailable(alertsUrl());
 const cards = active.map(a => {
  const severity = [a.severity, a.urgency, a.certainty].filter(Boolean).map(value => window.CivicLanguage.alert(value, lang)).join(' · ');
  const mapping = hasWarningGeometry(a)
   ? '<button class="alert-map" data-alert="'+esc(warningKeyFor(a))+'">'+t('Lihat wilayah','Show affected area')+'</button>'
   : '<p class="note">'+t('Peta wilayah tidak tersedia.','Affected area map unavailable.')+'</p>';
  return '<article class="warning"><h3>'+esc(a.headline)+'</h3>'+warningText(a)
   +(String(a.instruction||'').trim()?'<p>'+esc(a.instruction)+'</p>':'')
   +'<p class="meta">'+esc(severity)+'<br>'+t('Berakhir','Expires')+': '+esc(date(a.expires))+'</p>'
   +(safeHref(a.sourceUrl)?'<a href="'+esc(safeHref(a.sourceUrl))+'" target="_blank" rel="noopener">BMKG CAP ↗</a>':'')+mapping+'</article>';
 }).join('');
 const stamp = d?.publishedAt ? evidence('BMKG', t('buletin resmi','official bulletin'), d.publishedAt, t('Buletin','Bulletin')) : '';
 const html = note+cards+stamp+'<a href="https://www.bmkg.go.id/cuaca/peringatan-dini-cuaca" target="_blank" rel="noopener">'+t('Periksa BMKG ↗','Check BMKG ↗')+'</a>';
 if ($('alerts').dataset.rendered !== html) {
  $('alerts').innerHTML = html;
  $('alerts').dataset.rendered = html;
 }
 reconcileWarningOverlay(active);
}
function renderFlood(){
 const d=floodData;
 $('flood-reports').innerHTML=hasFloodReports(d)?'<strong>'+num(d.reportCount)+' '+(stale(d.fetchedAt,SOURCE_RULES.flood.maxAgeMs)?t('laporan pada jendela satu jam saat pengambilan · kedaluwarsa','reports in the one-hour window at retrieval · stale'):t('laporan dalam satu jam terakhir','reports in the last hour'))+'</strong><p class="note">'+t('Tidak ada laporan bukan berarti jalan kering. Cakupan laporan warga tidak merata.','No reports does not mean dry streets. Citizen-report coverage is uneven.')+'</p>'+evidence('PetaBencana',t('laporan warga','crowdsourced'),d.fetchedAt,t('Diambil','Retrieved'))+'<a href="https://petabencana.id/" target="_blank" rel="noopener">PetaBencana ↗</a>':unavailable('/api/jakarta/flood-reports');
}
// BMKG strings are shown verbatim under their label; an empty or "-" field is no row at all.
function sourceRow(label,value){const v=String(value??'').trim();return v&&v!=='-'?'<p>'+esc(label)+': '+esc(v)+'</p>':'';}
function renderQuake(){
 const d=quakeData,q=d?.event;
 $('earthquake').innerHTML=q?'<strong>M '+num(q.magnitude,1)+' · '+num(q.depthKm)+' km</strong>'+sourceRow('BMKG',q.region)+sourceRow(t('Dirasakan (MMI)','Felt (MMI)'),q.felt)+evidence('BMKG',t('kejadian resmi · Indonesia','official event · Indonesia'),q.observedAt,t('Pengamatan','Observed'))+'<p class="note">'+t('Kejadian terakhir di Indonesia; belum tentu dekat Jakarta.','Latest event in Indonesia; may be far from Jakarta.')+'</p>':unavailable('/api/jakarta/earthquake');
}
async function loadTransit() {
 if (transit) return transit;
 if (transitLoad) return transitLoad;
 transitLoad = get('/data/jakarta-v1/transit.json?v='+DASHBOARD_BUILD).then(data => {
  transit = Array.isArray(data?.routes) ? data : null;
  transitLoad = null;
  renderTransit();
  return transit;
 });
 renderTransit();
 return transitLoad;
}
function renderTransit(){
 if (!transit) {
  $('route-results').innerHTML = transitLoad ? '<p>'+t('Memuat rute…','Loading routes…')+'</p>' : unavailable();
  return;
 }
 $('transit-count').textContent=num(transit.routeCount)+' '+t('rute','routes');
 $('transit-evidence').textContent='PT Transportasi Jakarta · CC BY 4.0 · '+t('diambil','retrieved')+' '+date(transit.retrievedAt)+' · '+t('rentang kalender arsip','archive calendar range')+' '+transit.calendarFrom+'–'+transit.calendarTo;
 const q=$('route-search').value.trim().toLocaleLowerCase(),rows=transit.routes.filter(r=>(r.short+' '+r.name).toLocaleLowerCase().includes(q));
 $('route-results-status').textContent=num(rows.length)+' '+t('rute ditemukan; menampilkan hingga 30','matching routes; showing up to 30');
 $('route-results').innerHTML=rows.slice(0,30).map(r=>'<button class="result route-result" data-route="'+esc(r.id)+'" aria-pressed="'+(r.id===chosenRoute)+'"><strong>'+esc(r.short)+' · '+esc(r.name)+'</strong><span>'+num(r.stopCount)+' '+t('halte dalam perjalanan perwakilan','stops in representative trips')+'</span></button>').join('')||'<p>'+t('Tidak ditemukan. Coba nomor rute atau tujuan lain.','No matches. Try another route number or destination.')+'</p>';
 renderRouteDetail();
}
function renderRouteDetail(){
 if(!routeDetail){$('route-detail').innerHTML='';return;}
 $('route-detail').innerHTML='<h3>'+esc(routeDetail.short+' · '+routeDetail.name)+'</h3>'+routeDetail.directions.map((d,i)=>'<details'+(i===0?' open':'')+'><summary>'+esc(d.headsign||t('Arah','Direction')+' '+(i+1))+'</summary><p class="note">'+(d.frequencies.length?d.frequencies.map(f=>esc(f.start+'–'+f.end)+' · '+num(f.seconds/60,1)+' '+t('menit selang terjadwal','minutes scheduled headway')).join('<br>'):t('Selang waktu tidak tersedia untuk perjalanan ini.','No frequency record for this representative trip.'))+'</p><ol class="stop-list">'+d.stops.map(s=>'<li><button class="stop-result" data-lng="'+Number(s.lng)+'" data-lat="'+Number(s.lat)+'" data-name="'+esc(s.name)+'">'+esc(s.name)+'</button></li>').join('')+'</ol></details>').join('');
}
async function selectRoute(id){
 const r=transit?.routes.find(r=>r.id===id);if(!r)return;
 const request=++routeRequest;
 chosenRoute=id;routeDetail=null;$('route-detail').innerHTML='<p>'+t('Memuat rute…','Loading route…')+'</p>';
 const data=await get(r.detail+'?v='+DASHBOARD_BUILD);if(request!==routeRequest || !$('mobility-dialog').open)return;
 if(!data?.geometry){$('route-detail').innerHTML=unavailable();return;}
 routeDetail=data;renderTransit();showOverlay(data.geometry,'TransJakarta '+r.short+' · '+r.name+' · '+t('jalur terjadwal','scheduled alignment'));
}
async function loadCivic(){
 const kind=$('civic-kind').value;
 if(!civicData[kind]){if(civicLoading.has(kind)){renderCivic();return;}civicLoading.add(kind);renderCivic();civicData[kind]=await get('/data/jakarta-v1/'+kind+'.geojson?v='+DASHBOARD_BUILD);civicLoading.delete(kind);}
 renderCivic();
}
function renderCivic(){
 const kind=$('civic-kind').value,d=civicData[kind];
 if(!d?.features){const pending=civicLoading.has(kind);$('civic-results').innerHTML=pending?'<p>'+t('Memuat referensi…','Loading reference…')+'</p>':unavailable();$('civic-results-status').textContent=pending?t('Memuat lapisan terpilih…','Loading selected layer…'):t('Lapisan tidak tersedia.','Layer unavailable.');$('civic-evidence').textContent='';return;}
 const q=$('civic-search').value.toLocaleLowerCase().trim();
 const rows=d.features.filter(f=>[f.properties.name,f.properties.kelurahan,f.properties.kecamatan,f.properties.kota].join(' ').toLocaleLowerCase().includes(q));
 $('civic-results-status').textContent=num(rows.length)+' '+t('rekaman cocok; menampilkan hingga 30','matching records; showing up to 30');
 $('civic-results').innerHTML=rows.slice(0,30).map(f=>{const p=f.properties;const kindLabel=window.CivicLanguage.kind(p.kind,lang);if(f.geometry.type!=='Point')return '<button class="result green-result" data-green="'+d.features.indexOf(f)+'"><strong>'+esc(p.name)+'</strong><span>'+esc([kindLabel,p.kelurahan,p.kecamatan].filter(Boolean).join(' · '))+'</span></button>';const [lng,lat]=f.geometry.coordinates;return '<button class="result civic-result" data-lng="'+Number(lng)+'" data-lat="'+Number(lat)+'" data-name="'+esc(p.name)+'"><strong>'+esc(p.name)+'</strong><span>'+esc([kindLabel,p.kelurahan,p.kecamatan].filter(Boolean).join(' · '))+'</span></button>';}).join('')||'<p>'+t('Tidak ditemukan. Coba kelurahan lain.','No matches. Try another kelurahan.')+'</p>';
 $('civic-evidence').textContent=(kind==='green'?num(d.count)+'/'+num(d.sourceRecordCount)+' '+t('poligon valid; ','valid polygons; ')+num(d.excludedOutOfRegion)+' '+t('di luar wilayah dan ','out of region and ')+num(d.excludedMissingGeometry)+' '+t('geometri kosong/tidak valid dikeluarkan. Inventaris termasuk pemakaman dan jalur hijau; bukan jaminan akses publik. ','empty/invalid geometries excluded. Inventory includes cemeteries and green strips; not a guarantee of public access. '):'')+d.publisher+' · '+t('referensi publik; tanggal pengamatan tidak diterbitkan','public reference; observation date not published')+' · '+t('diambil','retrieved')+' '+date(d.retrievedAt);
}
function renderCrmViewerStatus() {
 $('crm-viewer').title=t('Laporan bulanan resmi CRM Jakarta','Official CRM Jakarta monthly report');
 $('crm-viewer-status').textContent=$('crm-viewer-shell').hidden?'':crmViewerOpened
   ?t('Tampilan penerbit dibuka. Periksa periode dan waktu pembaruan di dalam laporan; jika kosong, gunakan tautan langsung di atas.','Publisher viewer opened. Check its period and update time inside the report; if blank, use the direct link above.')
   :t('Membuka tampilan resmi penerbit. Tautan langsung tetap tersedia jika laporan tidak dimuat.','Opening the official publisher viewer. The direct link remains available if the report does not load.');
}
$('crm-load').addEventListener('click',()=>{
 $('crm-viewer-shell').hidden=false;
 $('crm-load').setAttribute('aria-expanded','true');
 if(!$('crm-viewer').getAttribute('src'))$('crm-viewer').src=CRM_MONTHLY_URL;
 renderCrmViewerStatus();
 $('crm-viewer-shell').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
});
$('crm-close').addEventListener('click',()=>{
 $('crm-viewer-shell').hidden=true;
 $('crm-viewer').removeAttribute('src');crmViewerOpened=false;
 $('crm-load').setAttribute('aria-expanded','false');$('crm-load').focus();renderCrmViewerStatus();
});
$('crm-viewer').addEventListener('load',()=>{if(!$('crm-viewer-shell').hidden){crmViewerOpened=true;renderCrmViewerStatus();}});
const ledger=[
 ['Satu Data Jakarta','https://satudata.jakarta.go.id/home','Referensi tahunan','Annual reference','154 rekaman rawan banjir · 2024; koordinat tidak dipakai','154 flood-prone reference rows · 2024; coordinates withheld','Terbuka; atribusi; lisensi penggunaan spesifik belum dinyatakan','Open; attribution; specific reuse license not stated'],
 ['Pantau Banjir','https://pantaubanjir.jakarta.go.id','Akses belum tersedia','Access unavailable','Portal tidak merespons pada pemeriksaan 11 Oktober 2026; bukan tidak ada banjir','Portal did not respond on 11 October 2026; not a no-flood reading','Tautan resmi; sensor terkini belum diimpor','Official link; current sensors not imported'],
 ['Jakarta Smart City','https://smartcity.jakarta.go.id/en/dokumen/','Laporan & rencana','Reports & plans','Laporan 2023; 5 dokumen rencana 2024/2026','2023 annual report; 5 planning documents from 2024/2026','Fakta terpilih; dokumen pada penerbit','Selected facts; publisher-hosted documents'],
 ['Bappeda','https://bappeda.jakarta.go.id/kota-global','Sasaran perencanaan','Planning target','20 besar kota global pada 2045; bukan peringkat saat ini','Top 20 global cities by 2045; not current rank','Kepgub 294 Tahun 2025','Governor decision 294 of 2025'],
 ['Jakarta Investment Centre','https://invest.jakarta.go.id/potential-projects','Usulan penerbit','Publisher proposals','Proyek menurut sektor; biaya dan tanggal mulai berupa rencana','Projects by sector; costs and start dates are proposed','Snapshot bertanggal; bukan konfirmasi konstruksi','Dated snapshot; not construction confirmation'],
 ['Jakarta Smart City / CRM','https://crm.jakarta.go.id/data-bulanan','Laporan penerbit & layanan warga','Publisher report & citizen services','Harian, bulanan, kelurahan dan peta pada situs resmi; periode diatur penerbit','Daily, monthly, kelurahan and map views on the official site; publisher controls periods','Tampilan resmi; tidak ada API aduan privat','Official viewer; no private complaint API'],
 ['BMKG','https://data.bmkg.go.id/','Prakiraan & peringatan resmi','Official forecasts & warnings','Kelurahan; CAP DKI/Jawa Barat/Banten; gempa Indonesia','Kelurahan forecasts; CAP DKI/West Java/Banten; Indonesia earthquakes','Terbuka; atribusi BMKG','Open; BMKG attribution'],
 ['TransJakarta','https://ppid.transjakarta.co.id/informasi/berkala','Jadwal statis','Static schedule','240 rute; bukan posisi bus atau kemacetan','240 routes; no observed bus positions or congestion','CC BY 4.0','CC BY 4.0'],
 ['Jakarta Satu','https://jakartasatu.jakarta.go.id/geoportal/','Referensi publik','Public reference','Referensi kesehatan, sekolah dan ruang hijau; bukan kapasitas tersedia','Health, schools and green-space references; no live capacity','Atribusi penerbit; lisensi dataset tidak dinyatakan','Publisher attribution; dataset license not stated'],
 ['Jakarta Satu · jaringan banjir','https://jakartasatu.jakarta.go.id/geoportal/','Referensi publik','Public reference','Pos AWLR/ARR dengan ambang siaga resmi; pompa, pintu air, situ, poligon risiko; penduduk 2023 S2','AWLR/ARR stations with official alert thresholds; pumps, floodgates, lakes, risk polygons; 2023 S2 population','Atribusi penerbit; tanggal pengamatan tidak diterbitkan','Publisher attribution; observation dates not published'],
 ['BIG pasut','https://srgi.big.go.id/tides/panj','Tautan resmi','Official link','Stasiun pasang surut Indonesia; umpan mesin belum terverifikasi','Indonesian tide stations; machine feed not verified','Rujukan pihak ketiga','Third-party reference'],
 ['PetaBencana','https://docs.petabencana.id/informasi-lisensi-data','Laporan warga','Crowdsourced reports','Jumlah laporan satu jam; bukan survei banjir','One-hour report count; not a flood survey','CC BY-NC 4.0; perjanjian untuk komersial','CC BY-NC 4.0; commercial agreement'],
 ['Open-Meteo / CAMS','https://open-meteo.com/en/docs/air-quality-api','Perkiraan model','Model estimate','Lima sampel; US AQI bukan ISPU','Five samples; US AQI is not ISPU','Atribusi; layanan gratis nonkomersial','Attribution; non-commercial free service'],
 ['Satu Data · ISPU','https://satudata.jakarta.go.id/open-data/detail/data-indeks-standar-pencemar-udara-ispu-di-provinsi-dki-jakarta','Referensi pemantauan resmi','Official monitoring reference','Pengukuran harian 5 SPKU dalam batch bulanan; periode terakhir dicantumkan di panel; bukan umpan langsung','Daily measurements from 5 stations in monthly batches; the latest period is stated in the panel; not a live feed','Atribusi penerbit; lisensi dataset tidak dinyatakan','Publisher attribution; dataset license not stated'],
 ['Overture / OSM / Google / GHSL','/atlas#atlas-data','Snapshot geospasial','Geospatial snapshot','3,38 juta fitur dalam persegi panjang; tinggi dari berbagai sumber/tahun','3.38 million features in a rectangle; mixed-source and mixed-epoch heights','ODbL / CC BY; lihat atlas','ODbL / CC BY; see atlas'],
 ['NASA / JMA / RainViewer / GDACS','/atlas#atlas-environment','Satelit, radar & kejadian','Satellite, radar & events','Air permukaan, awan, aerosol dan badai regional; resolusi terbatas','Surface water, clouds, aerosols and regional storms; limited resolution','Ketentuan tiap penyedia','Provider-specific terms'],
 ['Udara Jakarta / BPS / BIG','https://udara.jakarta.go.id/','Sumber lanjutan','Further sources','Statistik kota belum terhubung; prakiraan pasang surut BMKG Priok kini di panel air; ISPU resmi sebagai referensi bulanan','City statistics are not yet connected; BMKG Priok tide forecasts now ship in the water panel; official ISPU ships as a monthly reference','Akses atau izin tambahan','Additional access or permission']
];
function renderSources(){ $('source-ledger').innerHTML=ledger.map(r=>'<tr><td><a href="'+r[1]+'" target="_blank" rel="noopener">'+esc(r[0])+' ↗</a></td><td>'+esc(lang==='id'?r[2]:r[3])+'</td><td>'+esc(lang==='id'?r[4]:r[5])+'</td><td>'+esc(lang==='id'?r[6]:r[7])+'</td></tr>').join(''); }

// ── the source status ─────────────────────────────────────────────────────
//
// One line per source: the publisher, the tier the publisher stamped, the
// time the publisher stamped, how old that is, and — where the product
// already has a rule for that kind of source — whether it is inside that
// rule.
//
// Every value here is the value the panel already shows. A status view that
// disagreed with the panel it describes would be a second opinion, and a
// second opinion is not evidence — so the freshness limits live in
// SOURCE_RULES and the panels read the same numbers.
const SOURCE_RULES = {
  // The model's observation window: the same three hours the air panel has
  // always used before it calls a model sample stale.
  air: { maxAgeMs: 3 * 3600000, limit: ['batas 3 jam', '3-hour limit'] },
  flood: { maxAgeMs: 3600000, limit: ['jendela 1 jam', '1-hour window'] },
  alerts: { maxAgeMs: 3 * 3600000, warningMaxAgeMs: 12 * 3600000, limit: ['batas buletin 3 jam', '3-hour bulletin limit'] },
};
// Forecast points are discrete publisher values: show the next published time,
// never invent a validity interval between samples.
const weatherPoints=d=>Array.isArray(d?.points)?d.points.flatMap(p=>{
 const forecast=Array.isArray(p?.forecast)?p.forecast.filter(f=>Number.isFinite(Date.parse(f?.validAt))):[];
 return p?.available===true&&forecast.length?[{...p,forecast}]:[];
}):[];
const hasFloodReports=d=>d?.available===true&&Number.isInteger(d.reportCount)&&d.reportCount>=0&&Number.isFinite(Date.parse(d.fetchedAt));
const nextWeatherPoint=(p,now)=>p?.available===true?(p.forecast||[]).filter(f=>Number.isFinite(Date.parse(f.validAt))&&Date.parse(f.validAt)>=now).sort((a,b)=>Date.parse(a.validAt)-Date.parse(b.validAt))[0]||null:null;
function warningState(data, now) {
 if (feedRefusals.has('/api/jakarta/alerts')) return 'refused';
 if (!data) return sourceChecking ? 'loading' : 'none';
 if (data.state === 'stale') return 'stale';
 if (!Array.isArray(data.alerts) || !Number.isFinite(Date.parse(data.publishedAt))) return 'unavailable';
 if (stale(data.publishedAt, SOURCE_RULES.alerts.maxAgeMs, now)) return 'stale';
 if (data.state === 'partial' || data.available === false && (data.missing > 0 || data.omitted > 0)) return 'partial';
 return data.available === true ? 'ok' : 'unavailable';
}
function activeWarnings(data, now) {
 const state = warningState(data, now);
 if (state !== 'ok' && state !== 'partial') return [];
 return data.alerts.filter(a => a && typeof a.headline === 'string' && a.headline.trim()
  && !stale(a.sent, SOURCE_RULES.alerts.warningMaxAgeMs, now)
  && Date.parse(a.effective || a.sent) <= now && Date.parse(a.expires) > now);
}
function hasWarningGeometry(warning) {
 const collection = warning?.geometry;
 return collection?.type === 'FeatureCollection' && Array.isArray(collection.features) && collection.features.length > 0;
}
const warningKeyFor = warning => JSON.stringify([warning.id, warning.sent, warning.effective, warning.expires, warning.infoIndex ?? 0]);
function reconcileWarningOverlay(active) {
 if (!selectedOverlay?.warningKey) return;
 const warning = active.find(a => hasWarningGeometry(a) && warningKeyFor(a) === selectedOverlay.warningKey);
 if (!warning) {
  clearOverlay(t('Lapisan peringatan sudah tidak aktif.','Warning overlay is no longer active.'));
 } else {
  const geometryChanged = JSON.stringify(warning.geometry) !== JSON.stringify(selectedOverlay.data);
  selectedOverlay.data = warning.geometry;
  selectedOverlay.label = 'BMKG · '+warning.headline;
  $('selection-status').textContent = selectedOverlay.label;
  if (geometryChanged) send({ type: 'atlas:dashboardOverlay', data: warning.geometry });
 }
}
const airSamples=d=>Array.isArray(d)?d.filter(p=>Number.isFinite(p?.aqi)&&p.aqi>=0&&Number.isFinite(Date.parse(p.observedAt))):[];
const airVerdict=(d,now)=>{const rows=airSamples(d),old=rows.filter(p=>stale(p.observedAt,SOURCE_RULES.air.maxAgeMs,now)).length;return old===0?'fresh':old===rows.length?'stale':'mixed';};
const sourceAge=(stamp,now)=>stamp&&Number.isFinite(Date.parse(stamp))?now-Date.parse(stamp):null;
const ago=(ms)=>ms===null?'—':ms<0?t('dalam ','in ')+Math.ceil(-ms/60000)+' '+t('menit','minutes'):ms<60000?t('baru saja','just now'):ms<3600000?Math.floor(ms/60000)+' '+t('menit lalu','minutes ago'):ms<86400000?Math.floor(ms/3600000)+' '+t('jam lalu','hours ago'):Math.floor(ms/86400000)+' '+t('hari lalu','days ago');
const clockTime=(at)=>new Date(at).toLocaleTimeString(lang==='id'?'id-ID':'en-GB',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit'})+' WIB';
const verdictWord={fresh:['segar','fresh'],stale:['kedaluwarsa','stale'],mixed:['sebagian kedaluwarsa','partly stale'],upcoming:['prakiraan mendatang','upcoming forecast'],expired:['tanpa prakiraan mendatang','no upcoming forecast']};
const SOURCE_DESCRIPTORS=[
  {id:'weather',endpoint:'/api/jakarta/weather',name:['BMKG cuaca','BMKG weather'],tier:['prakiraan resmi','official forecast'],label:['Prakiraan berikutnya','Next forecast'],
   read:()=>weatherData,hasData:d=>weatherPoints(d).length>0,
   stamp:(d,now)=>weatherPoints(d).map(p=>nextWeatherPoint(p,now)).filter(Boolean).sort((a,b)=>Date.parse(a.validAt)-Date.parse(b.validAt))[0]?.validAt||null,
   verdict:(d,now)=>weatherPoints(d).some(p=>nextWeatherPoint(p,now))?'upcoming':'expired'},
  {id:'air',endpoint:'/api/atlas/air-quality',name:['CAMS / Open-Meteo','CAMS / Open-Meteo'],tier:['perkiraan model','model estimate'],label:['Pembacaan tertua','Oldest reading'],
   read:()=>airData,hasData:d=>airSamples(d).length>0,
   stamp:d=>airSamples(d).map(p=>p.observedAt).sort((a,b)=>Date.parse(a)-Date.parse(b))[0]||null,
   verdict:airVerdict,rule:'air'},
  {id:'alerts',endpoint:'/api/jakarta/alerts',name:['BMKG peringatan','BMKG warnings'],tier:['buletin resmi','official bulletin'],label:['Buletin','Bulletin'],
   read:()=>alertsData,hasData:d=>Array.isArray(d?.alerts)&&Number.isFinite(Date.parse(d.publishedAt)),
   stamp:d=>d.publishedAt||null,
   verdict:(d,now)=>stale(d.publishedAt,SOURCE_RULES.alerts.maxAgeMs,now)?'stale':'fresh',rule:'alerts'},
  {id:'quake',endpoint:'/api/jakarta/earthquake',name:['BMKG gempa','BMKG earthquakes'],tier:['kejadian resmi','official event'],label:['Pengamatan','Observed'],
   read:()=>quakeData,hasData:d=>d?.available===true&&!!d.event&&Number.isFinite(Date.parse(d.event.observedAt)),
   stamp:d=>d.event.observedAt,verdict:()=>null,scope:['kejadian Indonesia terakhir',"Indonesia's latest event"]},
  {id:'flood',endpoint:'/api/jakarta/flood-reports',name:['PetaBencana','PetaBencana'],tier:['laporan warga','crowdsourced reports'],label:['Diambil','Retrieved'],
   read:()=>floodData,hasData:hasFloodReports,
   stamp:d=>d.fetchedAt,verdict:(d,now)=>stale(d.fetchedAt,SOURCE_RULES.flood.maxAgeMs,now)?'stale':'fresh',rule:'flood',scope:['jendela laporan satu jam; lihat usia pengambilan','one-hour report window; check retrieval age']},
];
function sourceStatusRows(now){
 return SOURCE_DESCRIPTORS.map(descriptor=>{
  const data=descriptor.read(),refused=feedRefusals.has(descriptor.endpoint);
  const state = descriptor.id === 'alerts' ? warningState(data, now)
   : refused ? 'refused' : descriptor.hasData(data) ? 'ok' : sourceChecking ? 'loading' : data ? 'unavailable' : 'none';
  const stamp = ['ok', 'partial', 'stale'].includes(state) ? descriptor.stamp(data, now) : null;
  const verdict = state === 'stale' ? 'stale' : state === 'ok' ? descriptor.verdict(data,now) : null;
  return {id:descriptor.id,name:descriptor.name,tier:descriptor.tier,label:descriptor.label,scope:descriptor.scope||null,endpoint:descriptor.endpoint,state,stamp,age:sourceAge(stamp,now),verdict,rule:descriptor.rule||null,retry:refused?feedRefusals.get(descriptor.endpoint):null};
 });
}
let sourceAnnouncement=null;
function renderSourceStatus(){
  const now=Date.now(),rows=sourceStatusRows(now);
  const answered=rows.filter(r=>r.state==='ok').length,refused=rows.filter(r=>r.state==='refused').length,staleCount=rows.filter(r=>r.verdict==='stale'||r.verdict==='mixed'||r.verdict==='expired').length;
  const partial=rows.filter(r=>r.state==='partial').length;
  const parts=[answered+'/'+rows.length+' '+t('sumber mengembalikan data','sources returned data')];
  if(partial)parts.push(partial+' '+t('belum lengkap','incomplete'));
  if(refused)parts.push(refused+' '+t('ditolak','refused'));
  if(staleCount)parts.push(staleCount+' '+t('di luar batas','outside their limit'));
  const summary=(t('Data ','Data ')+answered+'/'+rows.length+(partial?' · '+partial+' '+t('belum lengkap','incomplete'):'')+(refused?' · '+refused+' '+t('ditolak','refused'):'')+(staleCount?' · '+staleCount+' '+t('di luar batas','outside limit'):''))+(sourceChecking?' · '+t('memperbarui','refreshing'):sourceCheckedAt?' · '+t('diperiksa','checked')+' '+clockTime(sourceCheckedAt):'');
  const attention=partial>0||refused>0||staleCount>0||(!sourceChecking&&answered<rows.length);
  $('source-status-line').textContent='Data '+(sourceChecking&&sourceCheckedAt===null?'…':answered)+'/'+rows.length+(attention?' !':'');
  $('source-status').querySelector('summary').setAttribute('aria-label',summary);
  $('source-status').querySelector('summary').title=summary;
  $('source-status-overview').textContent=summary;
  const announcement=lang+'|'+rows.map(r=>r.id+':'+r.state+':'+r.verdict).join('|');
  if(announcement!==sourceAnnouncement){$('source-status-live').textContent=parts.join(' · ');sourceAnnouncement=announcement;}
  $('source-status').classList.toggle('source-status--attention',attention);
  $('source-status-rows').innerHTML=rows.map(r=>{
    const state=r.state==='ok'||r.state==='stale'?null:r.state==='partial'?t('buletin belum lengkap','incomplete bulletin'):r.state==='refused'?t('ditolak','refused'):r.state==='unavailable'?t('data tidak tersedia','data unavailable'):r.state==='loading'?t('memuat','loading'):t('tidak menjawab','no answer');
    const rule=r.rule?esc(lang==='id'?SOURCE_RULES[r.rule].limit[0]:SOURCE_RULES[r.rule].limit[1]):null;
    const verdict=r.verdict?esc(lang==='id'?verdictWord[r.verdict][0]:verdictWord[r.verdict][1]):null;
    const scope=r.scope?esc(lang==='id'?r.scope[0]:r.scope[1]):null;
    const refusal=r.state==='refused'&&r.retry?esc(t('jeda coba ulang server','server retry interval')+' '+r.retry+' '+t('detik','seconds')):null;
    return '<li data-source="'+r.id+'" class="source-status-row'+(r.verdict==='stale'||r.verdict==='mixed'||r.verdict==='expired'||(r.state!=='ok'&&r.state!=='loading')?' source-status-row--attention':'')+'"><span>'+
      '<strong>'+esc(lang==='id'?r.name[0]:r.name[1])+'</strong> '+
      '<span>'+esc(lang==='id'?r.tier[0]:r.tier[1])+'</span> '+
      '<span>'+esc(lang==='id'?r.label[0]:r.label[1])+': '+(r.stamp?esc(date(r.stamp)):'—')+'</span> '+
      '<span>'+esc(ago(r.age))+'</span> '+
      (verdict?'<span class="source-status-verdict">'+verdict+'</span> ':'')+
      (rule?'<span class="source-status-rule">'+rule+'</span> ':'')+
      (scope?'<span>'+scope+'</span> ':'')+
      (state?'<span class="source-status-verdict">'+esc(state)+'</span> ':'')+
      (refusal?'<span>'+refusal+'</span> ':'')+
      '</span></li>';
  }).join('');
  $('feed-status').textContent=summary;
  scheduleTemporalDeadline();
}

function zoneClock(tz,at){
 const parts=new Intl.DateTimeFormat(tz==='Pacific/Auckland'?'en-NZ':'en-AU',{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'short'}).formatToParts(at);
 return {time:parts.filter(p=>p.type==='hour'||p.type==='minute').map(p=>p.value).join(':'),zone:({'Asia/Kolkata':'IST','Asia/Jakarta':'WIB','Asia/Singapore':'SGT','Asia/Tokyo':'JST'})[tz]||parts.find(p=>p.type==='timeZoneName')?.value||tz};
}
function clockZones(){
 const now=Date.now(),provenance=t('Jam perangkat · zona IANA','Device clock · IANA time zones');
 document.querySelectorAll('.masthead-clock').forEach(el=>{el.setAttribute('aria-label',provenance);el.title=provenance;});
 document.querySelectorAll('.tz[data-tz]').forEach(el=>{
  const tz=el.getAttribute('data-tz'),value=zoneClock(tz,now),time=el.querySelector('.tz-time'),zone=el.querySelector('.tz-zone');
  if(time&&time.textContent!==value.time)time.textContent=value.time;
  if(zone&&zone.textContent!==value.zone)zone.textContent=value.zone;
  el.title=new Date(now).toLocaleDateString(lang==='id'?'id-ID':'en-GB',{timeZone:tz,dateStyle:'medium'})+' · '+provenance;
 });
}
let temporalSignature=null,temporalDeadline=null;
function scheduleTemporalDeadline(){
 clearTimeout(temporalDeadline);temporalDeadline=null;if(document.hidden)return;
 const now=Date.now(),deadlines=[];
 for(const p of weatherPoints(weatherData))for(const row of p.forecast)deadlines.push(Date.parse(row.validAt)+1);
 for(const p of airSamples(airData))deadlines.push(Date.parse(p.observedAt)+SOURCE_RULES.air.maxAgeMs+1);
 for(const a of activeWarnings(alertsData,now))deadlines.push(Date.parse(a.expires),Date.parse(a.sent)+SOURCE_RULES.alerts.warningMaxAgeMs+1);
 deadlines.push(Date.parse(alertsData?.publishedAt)+SOURCE_RULES.alerts.maxAgeMs+1);
 deadlines.push(Date.parse(floodData?.fetchedAt)+SOURCE_RULES.flood.maxAgeMs+1);
 const next=deadlines.filter(at=>Number.isFinite(at)&&at>now).sort((a,b)=>a-b)[0];
 if(next)temporalDeadline=setTimeout(refreshTemporalStatus,Math.min(next-now,2147483647));
}
function refreshTemporalStatus(){
 if(document.hidden)return;
 const now=Date.now(),signature=JSON.stringify([weatherPoints(weatherData).map(p=>nextWeatherPoint(p,now)?.validAt||null),sourceStatusRows(now).map(r=>[r.id,r.state,r.verdict]),activeWarnings(alertsData,now).map(a=>a.id)]);
 if(signature!==temporalSignature){temporalSignature=signature;renderWeather();renderAir();renderAlerts();renderFlood();document.dispatchEvent(new Event('dashboard:feeds'));}
 renderSourceStatus();
}
async function refresh(){
 const id=++refreshId;sourceChecking=true;renderSourceStatus();$('refresh').disabled=true;$('feed-status').textContent=t('Memeriksa data terbitan…','Checking published feeds…');
 const jobs=[['/api/jakarta/weather',d=>{weatherData=d;renderWeather();}],['/api/atlas/air-quality',d=>{airData=d;renderAir();}],['/api/jakarta/alerts?lang='+lang,d=>{alertsData=d||{state:'unavailable'};renderAlerts();}],['/api/jakarta/earthquake',d=>{quakeData=d;renderQuake();}],['/api/jakarta/flood-reports',d=>{floodData=d;renderFlood();}]];
 await Promise.all(jobs.map(async ([url, render]) => {
  const data = await get(url);
  if (id !== refreshId) return;
  const path = url.split('?')[0];
  const source = SOURCE_DESCRIPTORS.find(descriptor => descriptor.endpoint === path);
  if (data && source.hasData(data)) failedSince.delete(path);
  else if (!feedRefusals.has(path) && !failedSince.has(path)) failedSince.set(path, Date.now());
  render(data);
  temporalSignature = null;
  renderSourceStatus();
  document.dispatchEvent(new Event('dashboard:feeds'));
 }));
 if(id!==refreshId)return;
 sourceChecking=false;sourceCheckedAt=Date.now();
 renderAlerts();
 document.dispatchEvent(new Event('dashboard:feeds'));
 $('refresh').disabled=false;
 renderSourceStatus();
}
clockZones();
function scheduleClockTick(){
 setTimeout(()=>{if(!document.hidden)clockZones();scheduleClockTick();},60000-Date.now()%60000+10);
}
scheduleClockTick();
setInterval(refreshTemporalStatus,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){clockZones();refreshTemporalStatus();if(!sourceChecking&&(sourceCheckedAt===null||Date.now()-sourceCheckedAt>=5*60000))void refresh();}});
document.addEventListener('click',event=>{const more=event.target.closest('.warning-more');if(more){const open=more.closest('.warning').classList.toggle('open');more.setAttribute('aria-expanded',String(open));more.textContent=open?t('Ringkas','Show less'):t('Baca lengkap','Read in full');return;}});
document.addEventListener('click',event=>{if(event.target.closest('[data-language-switch]')){document.querySelector('.city-controls').open=false;changeLanguage(lang==='id'?'en':'id');}});
function changeLanguage(value){lang=value;try{localStorage.setItem('jakarta-dashboard-lang',lang);localStorage.setItem('jakarta-atlas-language',lang);}catch{}const u=new URL(location.href);u.searchParams.set('lang',lang);history.replaceState(null,'',u);applyLanguage();refresh();}
$('basemap').addEventListener('change',()=>send({type:'atlas:setBasemap',bas:$('basemap').value}));
$('refresh').addEventListener('click',refresh);$('forecast-location').addEventListener('change',renderForecast);$('route-search').addEventListener('input',renderTransit);$('civic-search').addEventListener('input',renderCivic);$('civic-kind').addEventListener('change',loadCivic);
$('route-results').addEventListener('click',e=>{const b=e.target.closest('[data-route]');if(b)selectRoute(b.dataset.route);});
$('civic-results').addEventListener('click',e=>{const b=e.target.closest('[data-green]');if(!b)return;const kind=$('civic-kind').value;const d=civicData[kind],f=d?.features[Number(b.dataset.green)];const overlayLabels={green:['referensi ruang hijau','green-space reference'],risk:['referensi risiko banjir','flood-risk reference'],situ:['referensi situ','lake reference']};if(f)showOverlay({type:'FeatureCollection',features:[f]},f.properties.name+' · '+t(...(overlayLabels[kind]||['referensi publik','public reference']))+' · '+date(d.retrievedAt));});
function locate(e){const b=e.target.closest('[data-lng]');if(!b)return;showOverlay({type:'FeatureCollection',features:[{type:'Feature',properties:{name:b.dataset.name},geometry:{type:'Point',coordinates:[Number(b.dataset.lng),Number(b.dataset.lat)]}}]},b.dataset.name+' · '+t('titik referensi','reference point'));}
$('civic-results').addEventListener('click',locate);$('route-detail').addEventListener('click',locate);
$('alerts').addEventListener('click',e=>{const b=e.target.closest('[data-alert]');if(!b)return;const a=activeWarnings(alertsData,Date.now()).find(warning=>warningKeyFor(warning)===b.dataset.alert);if(hasWarningGeometry(a))showOverlay(a.geometry,'BMKG · '+a.headline,warningKeyFor(a));});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-view]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));send({type:'atlas:setView',view:b.dataset.view});}));
$('clear-overlay').addEventListener('click',()=>{clearOverlay(t('Lapisan pilihan dihapus.','Selected overlay cleared.'));});
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==$('city-map').contentWindow)return;const d=e.data;if(d?.type==='jakarta-atlas'&&d.event==='ready'||d?.type==='atlas:ready'){mapReady=true;$('map-status').textContent=t('Atlas siap','Atlas ready');send({type:'atlas:setLanguage',language:lang});send({type:'atlas:setTheme',theme:document.documentElement.dataset.theme});pendingMapMessages.splice(0).forEach(send);reconcileWarningOverlay(activeWarnings(alertsData,Date.now()));if(selectedOverlay)send({type:'atlas:dashboardOverlay',data:selectedOverlay.data});if(requestedBuildingFilter)send({type:'atlas:setBuildingFilter',filter:requestedBuildingFilter});}});
window.addEventListener('message',e=>{const d=e.data;if(e.origin===location.origin&&e.source===$('city-map').contentWindow&&d?.type==='jakarta-atlas'&&d.event==='language'&&['id','en'].includes(d.language)&&d.language!==lang)changeLanguage(d.language);});
window.addEventListener('atlas:theme',e=>send({type:'atlas:setTheme',theme:e.detail}));
$('export').addEventListener('click',async()=>{
 const button=$('export');
 button.disabled=true;
 try {
  await Promise.all([
   loadTransit(),
   civic ? Promise.resolve() : get('/data/jakarta-v1/civic.json?v='+DASHBOARD_BUILD).then(data=>{civic=data;}),
  ]);
 } finally {
  button.disabled=false;
 }
 const now=Date.now(), active=activeWarnings(alertsData,now);reconcileWarningOverlay(active);const blob=new Blob([JSON.stringify({build:DASHBOARD_BUILD,exportedAt:new Date().toISOString(),weather:weatherData,air:airData,alerts:alertsData,warningStatus:{state:warningState(alertsData,now),activeCount:active.length|| (warningState(alertsData,now)==='ok'?0:null)},earthquake:quakeData,floodReports:floodData,transit:transit?{...transit,routes:undefined}:null,selectedRoute:routeDetail,civic,selectedOverlay,buildingView,officialCityData:window.officialCityEvidence||null,floodDesk:window.floodDeskEvidence||null,crm:{sourceUrl:'https://crm.jakarta.go.id/data-bulanan',viewerUrl:CRM_MONTHLY_URL,tier:'publisher-hosted-report',dataImported:false}},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='jakarta-evidence-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});

// Jakarta Satu's separate search/filter/legend jobs, adapted to a bounded popup.
function renderExplorePlaces(){
 if(exploreAreasState!=='ready'){$('explore-places').textContent=exploreAreasState==='loading'?t('Memuat sudut kota…','Loading city views…'):t('Sudut kota tidak tersedia.','City views unavailable.');return;}
 const q=$('explore-search').value.trim().toLocaleLowerCase();
 const rows=exploreAreas.filter(a=>[a.name,a.indonesian,a.category,a.chapter,a.description,...(a.tags||[])].join(' ').toLocaleLowerCase().includes(q));
 $('explore-places').innerHTML=rows.map(a=>'<button class="result" data-area="'+esc(a.id)+'"><strong>'+esc(lang==='id'?a.indonesian||a.name:a.name)+'</strong><span>'+esc(a.category)+'</span></button>').join('')||'<p>'+t('Tidak ada sudut kota yang cocok.','No matching city view.')+'</p>';
}
function renderBuildingView(){
 const d=buildingView;
 if(!d){$('building-filter-status').textContent=t('Menunggu peta.','Waiting for map.');return;}
 const f=d.filter;
 const scope=d.state==='ready'?num(d.count)+' '+t('tapak terender pada tampilan ini','rendered footprints in this view'):d.state==='unavailable'?t('Jumlah tampilan tidak tersedia; sebagian data peta gagal dimuat.','Viewport count unavailable; some map data failed to load.'):d.state==='loading'?t('Ubin bangunan sedang dimuat.','Building tiles are loading.'):t('Bangunan tidak terlihat: periksa mode 3D, zoom dan Lapisan.','Buildings are not visible: check 3D mode, zoom and Layers.');
 $('building-filter-status').textContent=scope+' · '+f.min+'–'+f.max+' m · '+(Array.from($('building-kind').options).find(o=>o.value===f.kind)?.textContent||f.kind)+' · '+(Array.from($('building-source').options).find(o=>o.value===f.source)?.textContent||f.source)+' · '+t('bukan jumlah seluruh kota','not a city-wide total')+' · '+t('snapshot','snapshot')+' '+d.datasetDate+' · '+t('diperiksa','checked')+' '+date(d.checkedAt);
 if(Array.isArray(d.colors)&&d.colors.length===4&&d.colors.every(c=>/^#[0-9a-f]{6}$/i.test(c))){
  $('explore-height-legend').replaceChildren();
  d.colors.forEach((color,i)=>{const row=document.createElement('span'),swatch=document.createElement('i');swatch.style.backgroundColor=color;row.append(swatch,document.createTextNode([6,20,60,150][i]+' m'));$('explore-height-legend').append(row);});
 }
}
get('/jakarta-areas.json').then(d=>{if(Array.isArray(d?.areas)){exploreAreas=d.areas;exploreAreasState='ready';}else exploreAreasState='unavailable';renderExplorePlaces();});
$('explore-search').addEventListener('input',renderExplorePlaces);
$('explore-places').addEventListener('click',e=>{const b=e.target.closest('[data-area]');if(!b || !exploreAreas.some(a=>a.id===b.dataset.area))return;send({type:'atlas:flyTo',areaId:b.dataset.area});$('explore-dialog').close();});
$('explore-home').addEventListener('click',()=>{send({type:'atlas:resetCityView'});$('explore-dialog').close();});
$('building-filter').addEventListener('submit',e=>{
 e.preventDefault();
 const min=Number($('building-min').value),max=Number($('building-max').value);
 if(!Number.isFinite(min)||!Number.isFinite(max)||min<0||max>500||min>max){$('building-filter-status').textContent=t('Tinggi harus 0–500 m; minimum tidak boleh melebihi maksimum.','Heights must be 0–500 m; minimum cannot exceed maximum.');return;}
 requestedBuildingFilter={min,max,kind:$('building-kind').value,source:$('building-source').value,unknown:$('building-unknown').checked};
 if(mapReady)send({type:'atlas:setBuildingFilter',filter:requestedBuildingFilter});
 $('building-filter-status').textContent=t('Menerapkan filter…','Applying filter…');
});
$('building-reset').addEventListener('click',()=>{requestedBuildingFilter=null;$('building-filter').reset();send({type:'atlas:setBuildingFilter',filter:{min:0,max:500,kind:'all',source:'all',unknown:true}});});
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==$('city-map').contentWindow)return;
 const d=e.data;
 if(d?.type==='jakarta-atlas'&&d.event==='view'&&['2d','3d'].includes(d.view)){document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===d.view)));if(['esri','osm'].includes(d.basemap))$('basemap').value=d.basemap;}
 if(d?.type==='jakarta-atlas'&&d.event==='building-view'&&d.filter&&['ready','loading','hidden','unavailable'].includes(d.state)&&(d.count===null||Number.isSafeInteger(d.count)&&d.count>=0)) {buildingView=d;renderBuildingView();}
 if(d?.type==='jakarta-atlas'&&d.event==='building-filter-error')$('building-filter-status').textContent=t('Filter ditolak; periksa tinggi dan jenis.','Filter rejected; check height and type.');
});
// Detailed content is opened deliberately; the hero never grows into a long page.
function initDetailDialogs() {
 const returnFocus = new WeakMap();
 document.querySelectorAll('.dashboard-modal').forEach(dialog=>{
  dialog.addEventListener('close',()=>{
   if (dialog.id === 'mobility-dialog') {
    routeRequest++;
    if (!routeDetail && chosenRoute) {
     chosenRoute = null;
     renderTransit();
    }
   }
   if(dialog.id==='crm-dialog' && !$('crm-viewer-shell').hidden) $('crm-close').click();
   dockPanels();
   const opener = returnFocus.get(dialog);
   if (opener && opener.checkVisibility?.() !== false) opener.focus();
   else dialogOpener(dialog)?.focus();
  });
 });
 document.addEventListener('click',event=>{
  const trigger=event.target.closest('[data-open],a[href^="#"]');
  if(!trigger) return;
  const target=trigger.dataset.open || trigger.getAttribute('href').slice(1)+'-dialog';
  const dialog=$(target);
  if(!dialog || dialog.tagName!=='DIALOG') return;
  event.preventDefault();
  document.querySelector('.city-controls').open=false;
  const opener = trigger.closest('.city-controls') ? document.querySelector('.city-controls > summary')
   : trigger.closest('#city-navigation') && phone.matches ? document.querySelector('#city-navigation > summary') : trigger;
  if (opener === document.querySelector('#city-navigation > summary') && opener) opener.parentElement.open = false;
  openDialog(dialog, opener);
 });
 function dialogOpener(dialog) {
  return phone.matches ? document.querySelector('#city-navigation > summary')
   : document.querySelector('[data-open="'+dialog.id+'"]') || document.querySelector('.city-brand');
 }
 function openDialog(dialog, opener) {
  returnFocus.set(dialog, opener);
  if (dialog.id === 'warnings-dialog') warningBody.append(warnings);
  dialog.showModal();
  if (dialog.id === 'explore-dialog') send({type:'atlas:requestBuildingView'});
  if (dialog.id === 'civic-dialog') void loadCivic();
  if (dialog.id === 'mobility-dialog') void loadTransit();
 }
 const phone=matchMedia('(max-width:1199px)');
 const observations=document.querySelector('.observations');
 const warnings=$('alerts-panel');
 const workspace=$('workspace');
 const weather=$('weather-detail-dialog').querySelector('.modal-content');
 const warningBody=$('warnings-dialog').querySelector('.modal-content');
 function dockPanels(){
  if(phone.matches){weather.prepend(observations);warningBody.append(warnings);}
  else {workspace.prepend(observations);if($('warnings-dialog').open) warningBody.append(warnings);else workspace.append(warnings);}
 }
 dockPanels();phone.addEventListener('change',dockPanels);
 const deepLink=location.hash.slice(1);
 const initial=$(deepLink+'-dialog');
 if (initial?.tagName === 'DIALOG') {
  openDialog(initial, dialogOpener(initial));
 }
}
initDetailDialogs();
applyLanguage();refresh();setInterval(()=>{if(!document.hidden)void refresh();},5*60000);
const ispuReference = $('ispu-summary').closest('details');
let ispuLoad = null;
function loadIspuReference() {
 if (!ispuReference.open || ispuData || ispuLoad) return;
 $('ispu-summary').textContent=t('Memuat referensi…','Loading reference…');
 ispuLoad = get('/data/jakarta-v1/ispu-reference.json?v='+DASHBOARD_BUILD).then(data=>{
  ispuData=data;
  ispuLoad=null;
  renderIspu();
 });
}
ispuReference.addEventListener('toggle',loadIspuReference);
loadIspuReference();

// Phone navigation uses one masthead row; native details keeps keyboard focus.
{
 const navigation=document.getElementById('city-navigation');
 // The navigation moves into the Menu disclosure below 1200px, because that
// is the width at which the masthead's first row can still carry it (see
// the masthead rules in jakarta-design.css). The drawer is closed there, so
// the masthead stays one compact row.
const narrow=matchMedia('(max-width:1199px)');
 const dockNavigation=()=>{if(navigation)navigation.open=!narrow.matches;};
 dockNavigation();narrow.addEventListener?.('change',dockNavigation);
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&navigation?.open&&narrow.matches&&!document.querySelector('dialog[open]')){navigation.open=false;navigation.querySelector('summary')?.focus();}});
}

// Source details stay beside their trigger; ordinary map interaction retires the popup.
document.addEventListener('pointerdown',event=>{const status=$('source-status');if(status.open&&!status.contains(event.target))status.open=false;});
document.addEventListener('keydown',event=>{const status=$('source-status');if(event.key==='Escape'&&status.open){status.open=false;status.querySelector('summary').focus();}});

{
 const status=$('source-status'),header=document.querySelector('.masthead');
 const place=()=>{
  const popup=status.querySelector('.source-status-popover'),width=popup.getBoundingClientRect().width,anchor=status.querySelector('summary').getBoundingClientRect();
  document.documentElement.style.setProperty('--source-popup-top',(header.getBoundingClientRect().bottom+4)+'px');
  document.documentElement.style.setProperty('--source-popup-left',Math.max(8,Math.min(anchor.right-width,innerWidth-width-8))+'px');
 };
 status.addEventListener('toggle',()=>{if(status.open)place();});
 new ResizeObserver(()=>{if(status.open)place();}).observe(header);
}
