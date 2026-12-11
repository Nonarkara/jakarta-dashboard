import { XMLParser, XMLValidator } from 'fast-xml-parser';
const parser = new XMLParser({removeNSPrefix:true,parseTagValue:false,ignoreAttributes:true,processEntities:false});
const list = value => value == null ? [] : Array.isArray(value) ? value : [value];
const number = (value,min,max) => typeof value==='number' && Number.isFinite(value) && value>=min && value<=max ? value : null;
export function utc(value) {
  if(typeof value!=='string')return null;
  const v=value.trim().replace(' ','T');
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(v))return null;
  const time=Date.parse(/[Z]|[+-]\d{2}:\d{2}$/.test(v)?v:v+'Z');
  return Number.isFinite(time)?new Date(time).toISOString():null;
}
const fresh = (stamp,age) => stamp && Date.now()-Date.parse(stamp)<=age && Date.parse(stamp)<=Date.now()+300000;
// A 200 that admits it is incomplete (available:false) is not cached: the
// missing part should be retried on the next request, not two minutes later.
function json(body,status=200){return Response.json(body,{status,headers:{'cache-control':status===200&&body?.available!==false?'public, max-age=120':'no-store','access-control-allow-origin':'*'}});}

// Minimal single-flight cache (inline, no relative import).
const inFlight = new Map();
async function singleFlight(key, fetcher) {
  const existing = inFlight.get(key);
  if (existing) return existing;
  const promise = fetcher().finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}

// Read at most 2 MB and stop there, instead of reading everything and then
// measuring it: a huge or endless body must not be held in memory.
const MAX_PROVIDER_BYTES=2000000;
async function boundedText(r){
  if(Number(r.headers.get('content-length'))>MAX_PROVIDER_BYTES)throw Error('provider body oversized');
  if(!r.body)return '';
  const reader=r.body.getReader(),chunks=[];let size=0;
  try{while(true){const c=await reader.read();if(c.done)break;size+=c.value.byteLength;if(size>MAX_PROVIDER_BYTES)throw Error('provider body oversized');chunks.push(c.value);}}
  catch(e){await reader.cancel().catch(()=>{});throw e;}
  const bytes=new Uint8Array(size);let o=0;for(const c of chunks){bytes.set(c,o);o+=c.byteLength;}
  return new TextDecoder().decode(bytes);
}
async function provider(url,ttl,xml=false){
  const key=new Request(url);const cache=globalThis.caches?.default;
  try{const hit=await cache?.match(key);if(hit)return await hit.json();}catch{}

  // Single-flight for the upstream fetch + parse. Concurrent callers
  // await the same promise, preventing a stampede on cache miss.
  return singleFlight(url, async () => {
    try{
     const r=await fetch(url,{headers:{'User-Agent':'JakartaDashboard/1.0 (jakarta.nonarkara.org)'},signal:AbortSignal.timeout(12000)});
     if(!r.ok)return {available:false,error:'HTTP '+r.status,fetchedAt:new Date().toISOString()};
     const text=await boundedText(r);if (xml && (/<!DOCTYPE|<!ENTITY/i.test(text) || XMLValidator.validate(text) !== true)) throw Error('invalid provider XML');
     const result={available:true,body:xml?parser.parse(text):JSON.parse(text),fetchedAt:new Date().toISOString()};
     try{await cache?.put(key,Response.json(result,{headers:{'cache-control':`public, max-age=${ttl}`}}));}catch{}
     return result;
    }catch{return {available:false,error:'Provider unavailable or invalid',fetchedAt:new Date().toISOString()};}
  });
}
export function normalizeForecast(body,code){
  const location=body?.lokasi;const rows=list(body?.data).flatMap(d=>list(d?.cuaca).flat());
  if(location?.adm4!==code||!Number.isFinite(location?.lat)||!Number.isFinite(location?.lon)||location.lat< -7||location.lat> -5||location.lon<106||location.lon>108)return null;
  const forecast=rows.flatMap(row=>{
   const validAt=utc(row?.utc_datetime||row?.datetime),issuedAt=utc(row?.analysis_date);
   if(!validAt||!fresh(issuedAt,36*3600000))return [];
   return [{validAt,issuedAt,temperatureC:number(row.t,-10,55),humidityPct:number(row.hu,0,100),windKph:number(row.ws,0,300),windDirection:typeof row.wd==='string'?row.wd:null,cloudPct:number(row.tcc,0,100),conditionId:String(row.weather_desc||''),conditionEn:String(row.weather_desc_en||row.weather_desc||'')}];
  }).filter(r=>Date.parse(r.validAt)>=Date.now()-3*3600000).sort((a,b)=>Date.parse(a.validAt)-Date.parse(b.validAt));
  if(!forecast.length)return null;
  return {code,name:location.desa,kecamatan:location.kecamatan,kota:location.kotkab,lat:location.lat,lng:location.lon,timezone:location.timezone,issuedAt:forecast[0].issuedAt,forecast};
}
const codes=['31.71.03.1001','31.72.01.1001','31.73.01.1001','31.74.01.1001','31.75.01.1001'];
async function weather(){
  const rows=await Promise.all(codes.map(async code=>{
   const url='https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4='+code;const p=await provider(url,1800);
   const data=p.available?normalizeForecast(p.body,code):null;
   return {code,available:!!data,...data,sourceUrl:url,source:'BMKG',tier:'official-forecast',fetchedAt:p.fetchedAt,error:data?null:p.error||'Invalid or outdated forecast'};
  }));
  return json({points:rows,source:'BMKG',tier:'official-forecast',fetchedAt:new Date().toISOString()},rows.some(p=>p.available)?200:503);
}
const BULLETIN_MAX_AGE = 3 * 3600000;
const WARNING_MAX_AGE = 12 * 3600000;
const MAX_WARNING_DETAILS = 6;
const CAP_STATUS = new Set(['Actual', 'Exercise', 'System', 'Test', 'Draft']);
const CAP_MESSAGE = new Set(['Alert', 'Update', 'Cancel', 'Ack', 'Error']);

function capRing(polygon) {
  if (typeof polygon !== 'string') return null;
  const pairs = polygon.trim().split(/\s+/);
  if (pairs.length < 3 || pairs.length > 20000) return null;
  const ring = [];
  for (const pair of pairs) {
    const parts = pair.split(',');
    if (parts.length !== 2 || parts.some(value => !/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value))) return null;
    const [lat, lng] = parts.map(Number);
    if (lat < -8 || lat > -5 || lng < 105 || lng > 108) return null;
    if (lng !== ring.at(-1)?.[0] || lat !== ring.at(-1)?.[1]) ring.push([lng, lat]);
  }
  const [lng, lat] = ring[0];
  if (lng !== ring.at(-1)[0] || lat !== ring.at(-1)[1]) ring.push(ring[0]);
  if (ring.length < 4) return null;
  let twiceArea = 0;
  for (let i = 1; i < ring.length; i++) {
    twiceArea += (ring[i - 1][0] - lng) * (ring[i][1] - lat) - (ring[i][0] - lng) * (ring[i - 1][1] - lat);
  }
  return Math.abs(twiceArea) > 1e-14 ? ring : null;
}

export function normalizeCap(body, sourceUrl) {
  const cap = body?.alert;
  const sent = utc(cap?.sent);
  if (!sent || typeof cap.identifier !== 'string' || !cap.identifier.trim()
      || !CAP_STATUS.has(cap.status) || !CAP_MESSAGE.has(cap.msgType)) return null;
  if (cap.status !== 'Actual' || !['Alert', 'Update'].includes(cap.msgType)) return { complete: true, alerts: [] };
  const infoBlocks = list(cap.info);
  let complete = infoBlocks.length > 0;
  const alerts = [];
  const now = Date.now();
  for (const [infoIndex, info] of infoBlocks.entries()) {
    const effective = utc(info?.effective || info?.onset || sent);
    const expires = utc(info?.expires);
    const headline = info?.headline || info?.event;
    if (!effective || !expires || Date.parse(expires) <= Date.parse(effective) || typeof headline !== 'string' || !headline.trim()) {
      complete = false;
      continue;
    }
    if (!fresh(sent, WARNING_MAX_AGE) || Date.parse(expires) <= now || Date.parse(effective) > now) continue;
    const areas = list(info.area);
    const polygons = [];
    const rawPolygons = areas.flatMap(area => list(area?.polygon));
    for (const polygon of rawPolygons) {
      const ring = capRing(polygon);
      if (ring) polygons.push({ type: 'Feature', properties: { name: headline, source: 'BMKG' }, geometry: { type: 'Polygon', coordinates: [ring] } });
    }
    // Keep the warning text when its published outline is missing or incomplete.
    const mappedPoints = polygons.reduce((sum, feature) => sum + feature.geometry.coordinates[0].length, 0);
    const features = polygons.length === rawPolygons.length && polygons.length <= 2000 && mappedPoints <= 20000 ? polygons : [];
    alerts.push({
      id: cap.identifier, infoIndex, headline, description: String(info.description || ''), instruction: String(info.instruction || ''),
      sent, effective, expires, severity: info.severity, certainty: info.certainty, urgency: info.urgency, sourceUrl,
      areas: areas.map(area => String(area?.areaDesc || '')), geometry: { type: 'FeatureCollection', features },
    });
  }
  return { complete, alerts };
}
async function alerts(lang){
  const sourceUrl='https://www.bmkg.go.id/alerts/nowcast/'+lang;const p=await provider(sourceUrl,180,true);
  const channel = p.body?.rss?.channel;
  const base = { scope: 'DKI Jakarta, Jawa Barat, Banten', source: 'BMKG', sourceUrl, tier: 'official-warning', fetchedAt: p.fetchedAt };
  const buildTime = Date.parse(channel?.lastBuildDate);
  const publishedAt = Number.isFinite(buildTime) ? new Date(buildTime).toISOString() : null;
  if (!p.available || !publishedAt || Date.parse(publishedAt) > Date.now() + 300000) {
    return json({ ...base, state: 'unavailable', available: false, alerts: [], publishedAt: null, error: p.error || 'Invalid RSS' }, 503);
  }
  const matching = list(channel.item).filter(item => /Jakarta|Jawa Barat|West Java|Banten/i.test(String(item?.title)));
  const selected = matching.slice(0, MAX_WARNING_DETAILS);
  const results = await Promise.all(selected.map(async item => {
    let url;
    try { url = new URL(String(item.link)); } catch { return null; }
    if (url.origin !== 'https://www.bmkg.go.id' || !new RegExp('^/alerts/nowcast/' + lang + '/[a-zA-Z0-9_-]+\\.xml$').test(url.pathname)) return null;
    const detail = await provider(url.href, 180, true);
    return detail.available ? normalizeCap(detail.body, url.href) : null;
  }));
  const missing = results.filter(result => !result?.complete).length;
  const omitted = matching.length - selected.length;
  const found = results.flatMap(result => result?.alerts || []);
  const state = !fresh(publishedAt, BULLETIN_MAX_AGE) ? 'stale' : missing || omitted ? 'partial' : 'complete';
  const available = state === 'complete';
  const status = available || (state === 'partial' && found.length) ? 200 : 503;
  const error = available ? null : state === 'stale' ? 'Stale bulletin' : 'Incomplete alert details';
  return json({ ...base, state, available, alerts: found, missing, omitted, publishedAt, error }, status);
}
export function normalizeQuake(body){
  const d=body?.Infogempa?.gempa;if(!d)return null;
  const coords=String(d.Coordinates).split(',').map(Number),observedAt=utc(d.DateTime);
  if(coords.length!==2||!Number.isFinite(coords[0])||!Number.isFinite(coords[1])||Math.abs(coords[0])>90||Math.abs(coords[1])>180||!observedAt||Date.parse(observedAt)>Date.now()+300000)return null;
  const m=Number(d.Magnitude),depth=Number.parseFloat(d.Kedalaman);
  if(!Number.isFinite(m)||m<0||m>10||!Number.isFinite(depth)||depth<0||depth>1000)return null;
  return {lat:coords[0],lng:coords[1],magnitude:m,depthKm:depth,observedAt,region:String(d.Wilayah||''),felt:String(d.Dirasakan||''),potential:String(d.Potensi||'')};
}
async function earthquake(){
  const sourceUrl='https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json';const p=await provider(sourceUrl,300),event=p.available?normalizeQuake(p.body):null;
  return json({available:!!event,event,source:'BMKG',sourceUrl,tier:'official-event',scope:'Latest Indonesia event; may be outside Jakarta',fetchedAt:p.fetchedAt},event?200:503);
}
async function floods(){
  const sourceUrl='https://api.petabencana.id/reports?admin=ID-JK&geoformat=geojson&disaster=flood';const p=await provider(sourceUrl,300);
  const result=p.body?.result;const valid=p.available&&result?.type==='FeatureCollection'&&Array.isArray(result.features);
  const reports=valid?result.features.flatMap(f=>{
   const stamp=utc(f?.properties?.created_at),coords=f?.geometry?.coordinates;
   if(!fresh(stamp,3600000)||f.geometry?.type!=='Point'||!Array.isArray(coords)||coords.length<2||!coords.every(Number.isFinite)||coords[0]<106||coords[0]>108||coords[1]< -7||coords[1]> -5)return [];
   // Display aggregate counts only; resident text/photos/household coordinates are not redistributed.
   return [{observedAt:stamp}];
  }):[];
  return json({available:!!valid,reportCount:valid?reports.length:null,windowSeconds:3600,state:!valid?'unavailable':reports.length?'reports-returned':'no-reports-returned',source:'PetaBencana',sourceUrl,tier:'crowdsourced-report',fetchedAt:p.fetchedAt,license:'CC BY-NC 4.0; commercial agreement required',note:'No reports returned does not establish that streets are dry.'},valid?200:503);
}
/**
 * @param {Request} request
 * @returns {Promise<Response>}
 */
export async function handleJakarta(request) {
  const url=new URL(request.url),lang=url.searchParams.get('lang')==='en'?'en':'id';
  switch(url.pathname){
  case '/api/jakarta/weather':return weather();
  case '/api/jakarta/alerts':return alerts(lang);
  case '/api/jakarta/earthquake':return earthquake();
  case '/api/jakarta/flood-reports':return floods();
  default:return json({error:'not_found'},404);
  }
}