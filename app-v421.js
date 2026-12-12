(()=>{'use strict';
const VERSION='V4.65', SHARE_URL='https://jkharris27.github.io/Verse-Study/';
const $=id=>document.getElementById(id);
const SAFE_STORAGE={getItem:k=>{try{return localStorage.getItem(k)}catch{return null}},setItem:(k,v)=>{try{localStorage.setItem(k,v)}catch{}},removeItem:k=>{try{localStorage.removeItem(k)}catch{}}};
const names=['Genesis','Exodus','Leviticus','Numbers','Deuteronomy','Joshua','Judges','Ruth','1 Samuel','2 Samuel','1 Kings','2 Kings','1 Chronicles','2 Chronicles','Ezra','Nehemiah','Esther','Job','Psalms','Proverbs','Ecclesiastes','Song of Solomon','Isaiah','Jeremiah','Lamentations','Ezekiel','Daniel','Hosea','Joel','Amos','Obadiah','Jonah','Micah','Nahum','Habakkuk','Zephaniah','Haggai','Zechariah','Malachi','Matthew','Mark','Luke','John','Acts','Romans','1 Corinthians','2 Corinthians','Galatians','Ephesians','Philippians','Colossians','1 Thessalonians','2 Thessalonians','1 Timothy','2 Timothy','Titus','Philemon','Hebrews','James','1 Peter','2 Peter','1 John','2 John','3 John','Jude','Revelation'];
const chapters=[50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22];
const BOOKS=names.map((name,i)=>({id:i+1,name,chapters:chapters[i]})), bookById=id=>BOOKS.find(b=>b.id===Number(id));
const VERSION_OPTIONS={precise:[{code:'ESV',name:'English Standard Version'},{code:'KJV',name:'King James Version'},{code:'ASV',name:'American Standard Version'},{code:'YLT',name:"Young's Literal Translation"},{code:'GNV',name:'Geneva Bible'}],loose:[{code:'NLT',name:'New Living Translation'},{code:'NIV2011',name:'New International Version'},{code:'CSB',name:'Christian Standard Bible'},{code:'CEB',name:'Common English Bible'},{code:'GNT',name:'Good News Bible'},{code:'ERV',name:'Easy-to-Read Version'}],paraphrase:[{code:'MSG',name:'The Message'}]};
const DEFAULT_SETTINGS={precise:'ESV',loose:'NLT',paraphrase:'MSG',showHenry:true,showSda:true,showAi:true};
function loadSettings(){try{return {...DEFAULT_SETTINGS,...JSON.parse(SAFE_STORAGE.getItem('verseStudy.settings')||'{}')}}catch{return {...DEFAULT_SETTINGS}}}
let settings=loadSettings();
function saveSettings(){SAFE_STORAGE.setItem('verseStudy.settings',JSON.stringify(settings))}
function buildVersionSelect(id,value,category){const el=$(id);el.innerHTML='';VERSION_OPTIONS[category].forEach(v=>{const o=document.createElement('option');o.value=v.code;o.textContent=v.name;el.appendChild(o)});el.value=VERSION_OPTIONS[category].some(v=>v.code===value)?value:DEFAULT_SETTINGS[category]}
function normalizeSettings(){for(const c of ['precise','loose','paraphrase'])if(!VERSION_OPTIONS[c].some(v=>v.code===settings[c]))settings[c]=DEFAULT_SETTINGS[c]}
function syncSettingsUI(){normalizeSettings();buildVersionSelect('preciseVersion',settings.precise,'precise');buildVersionSelect('looseVersion',settings.loose,'loose');buildVersionSelect('paraphraseVersion',settings.paraphrase,'paraphrase');$('showHenry').checked=settings.showHenry;$('showSda').checked=settings.showSda;$('showAi').checked=settings.showAi}
['preciseVersion','looseVersion','paraphraseVersion'].forEach((id,i)=>$(id).onchange=e=>{settings[['precise','loose','paraphrase'][i]]=e.target.value;saveSettings();render()});
['showHenry','showSda','showAi'].forEach((id,i)=>$(id).onchange=e=>{settings[['showHenry','showSda','showAi'][i]]=e.target.checked;saveSettings();render()});
$('resetSettings').onclick=()=>{settings={...DEFAULT_SETTINGS};saveSettings();syncSettingsUI();render()};
let current={book:43,chapter:8,verse:1}, currentPreciseText='', translationToken=0, pickerBook=null,pickerChapter=null,pickerTestament='NT';
let wordStudyTap=null,wordStudyFocusedIndex=null,wordStudyMode='key',wordStudyLoaded=null,wordStudyScrollPending=false;
let contextRevision=0,verseContextTimer=0,aiContextTimer=0,scrollFrame=0,pendingScrollSource=null,lastReadingAnchor=null;
const TRANSLATION_IDS=['preciseText','looseText','paraphraseText'],programmaticScroll=new WeakMap();
function validLocation(x){const b=bookById(x?.book);return !!(b&&Number(x.chapter)>=1&&Number(x.chapter)<=b.chapters&&Number(x.verse)>=1)}
function loadLocation(k){try{const x=JSON.parse(SAFE_STORAGE.getItem(k)||'null');return validLocation(x)?x:null}catch{return null}}
const last=loadLocation('verseStudy.lastLocation');if(last)current=last;
function refOf(x=current){return `${bookById(x.book).name} ${x.chapter}:${x.verse}`}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot',"'":'&#39;'}[c]))}
function cleanBibleText(text){return String(text||'').replace(/([A-Za-zÀ-ÿ])\d{3,5}\b/g,'$1').replace(/\s*\[\d+\]\s*/g,' ').replace(/\s*[ⓐ-ⓩ]\s*/g,' ').replace(/\s+/g,' ').trim()}
function htmlToText(html){const box=document.createElement('div');box.innerHTML=String(html||'');return cleanBibleText(box.textContent||box.innerText||'')}
function cacheKey(type,x=current){return `vs421_${type}_${x.book}_${x.chapter}_${x.verse}`}
function countKey(book,chapter){return `vs421_count_${book}_${chapter}`}
const TCW_CODE='TCW',TCW_EXPECTED=31102,DB_NAME='verseStudy.v420',DB_VERSION=1,TCW_STORE='tcwVerses',META_STORE='meta';
let tcwAvailable=false;
function openDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains(TCW_STORE))db.createObjectStore(TCW_STORE);if(!db.objectStoreNames.contains(META_STORE))db.createObjectStore(META_STORE)};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function idbGet(store,key){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readonly'),r=tx.objectStore(store).get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function idbPut(store,key,value){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).put(value,key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)})}
async function idbPutBatch(store,entries){if(!entries.length)return;const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite'),s=tx.objectStore(store);for(const [k,v] of entries)s.put(v,k);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)})}
async function idbClear(store){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).clear();tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)})}
function setTcwOption(on){const list=VERSION_OPTIONS.paraphrase,i=list.findIndex(v=>v.code===TCW_CODE);if(on&&i<0)list.push({code:TCW_CODE,name:'The Clear Word'});if(!on&&i>=0)list.splice(i,1);tcwAvailable=on;syncSettingsUI()}
async function refreshTcwStatus(){try{const count=Number(await idbGet(META_STORE,'tcwCount')||0);const ok=count===TCW_EXPECTED;setTcwOption(ok);$('tcwStatus').textContent=ok?`Ready on this device · ${count.toLocaleString()} verses. No EPUB is opened during startup.`:'No Clear Word local index yet.';$('tcwForget').style.display=ok?'block':'none';if(!ok&&settings.paraphrase===TCW_CODE){settings.paraphrase='MSG';saveSettings();syncSettingsUI()}}catch{$('tcwStatus').textContent='Clear Word local storage could not be checked.'}}
function loadJSZip(){if(window.JSZip)return Promise.resolve(window.JSZip);return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';s.onload=()=>resolve(window.JSZip);s.onerror=()=>reject(new Error('Could not load the EPUB reader.'));document.head.appendChild(s)})}
const PREFIXES=['gen','ex','lev','num','deut','josh','judg','ruth','sam1','sam2','kin1','kin2','chr1','chr2','ezra','neh','esth','job','ps','prov','eccl','song','is','jer','lam','ezek','dan','hos','joel','amos','obad','jon','mic','nah','hab','zeph','hag','zec','mal','matt','mark','luke','john','acts','rom','cor1','cor2','gal','eph','phil','col','thess1','thess2','tim1','tim2','titus','phile','heb','james','pet1','pet2','john1','john2','john3','jude','rev'];
const BOOK_NUM=Object.fromEntries(PREFIXES.map((p,i)=>[p,i+1]));
function extractTcw(html){if(!/(?:id|name)=["'][a-z0-9]+\.\d+\.\d+["']/i.test(html))return[];const doc=new DOMParser().parseFromString(html,'text/html'),anchors=[...doc.querySelectorAll('a[id],a[name]')].filter(a=>/^([a-z0-9]+)\.(\d+)\.(\d+)$/i.test(a.id||a.getAttribute('name')||'')),out=[];for(let i=0;i<anchors.length;i++){const a=anchors[i],m=(a.id||a.getAttribute('name')||'').match(/^([a-z0-9]+)\.(\d+)\.(\d+)$/i);if(!m)continue;const book=BOOK_NUM[m[1].toLowerCase()];if(!book)continue;const range=doc.createRange();range.setStartAfter(a);if(i+1<anchors.length)range.setEndBefore(anchors[i+1]);else{const c=a.closest('p,div,li,blockquote')||doc.body;try{range.setEnd(c,c.childNodes.length)}catch{range.setEndAfter(a)}}const text=String(range.toString()||'').replace(/\u00a0/g,' ').replace(/\s+/g,' ').replace(/^\s*\d+[a-z]?\s*/i,'').trim();if(text)out.push([`${book}.${Number(m[2])}.${Number(m[3])}`,text])}return out}
async function indexTcw(file){if(!file?.name?.toLowerCase().endsWith('.epub'))throw new Error('Choose your Clear Word EPUB file.');$('tcwStatus').textContent='Building private local index…';const JSZip=await loadJSZip(),zip=await JSZip.loadAsync(await file.arrayBuffer()),htmlFiles=Object.values(zip.files).filter(f=>!f.dir&&/\.(?:xhtml|html|htm)$/i.test(f.name));await idbClear(TCW_STORE);let count=0;for(let i=0;i<htmlFiles.length;i++){const entries=extractTcw(await htmlFiles[i].async('string'));await idbPutBatch(TCW_STORE,entries);count+=entries.length;$('tcwStatus').textContent=`Indexing The Clear Word… ${count.toLocaleString()} verses`;}if(count!==TCW_EXPECTED){await idbClear(TCW_STORE);await idbPut(META_STORE,'tcwCount',0);throw new Error(`Expected ${TCW_EXPECTED.toLocaleString()} verses but found ${count.toLocaleString()}.`)}await idbPut(META_STORE,'tcwCount',count);setTcwOption(true);settings.paraphrase=TCW_CODE;saveSettings();syncSettingsUI();$('tcwStatus').textContent=`Ready on this device · ${count.toLocaleString()} verses.`;$('tcwForget').style.display='block';render()}
$('tcwConnect').onclick=()=>$('tcwInput').click();
$('tcwInput').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;$('tcwConnect').disabled=true;try{await indexTcw(f);alert('The Clear Word is ready for private use on this device.')}catch(err){alert(`Could not index The Clear Word: ${err.message||err}`);await refreshTcwStatus()}finally{$('tcwConnect').disabled=false;e.target.value=''}};
$('tcwForget').onclick=async()=>{await idbClear(TCW_STORE);await idbPut(META_STORE,'tcwCount',0);setTcwOption(false);if(settings.paraphrase===TCW_CODE){settings.paraphrase='MSG';saveSettings()}await refreshTcwStatus();render()};
async function publicVerse(type,x){if(type===TCW_CODE){if(!tcwAvailable)throw new Error('Clear Word is not indexed');const text=await idbGet(TCW_STORE,`${x.book}.${x.chapter}.${x.verse}`);if(!text)throw new Error('Clear Word verse not found');return{text}}const sourceType=type==='CSB'?'CSB17':type,ck=cacheKey(type,x),cached=SAFE_STORAGE.getItem(ck);if(cached)return{text:cached};const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500);try{const r=await fetch(`https://bolls.life/get-verse/${sourceType}/${x.book}/${x.chapter}/${x.verse}/`,{signal:ctrl.signal,cache:'no-store'});if(!r.ok)throw new Error('source '+r.status);const j=await r.json(),raw=Array.isArray(j)?((j[0]&&j[0].text)||''):(j.text||j.content||''),text=htmlToText(raw);if(!text)throw new Error('empty');SAFE_STORAGE.setItem(ck,text);return{text}}finally{clearTimeout(timer)}}
const chapterCache=new Map(),xrefCache=new Map(),BOOK_IDS=['GEN','EXO','LEV','NUM','DEU','JOS','JDG','RUT','1SA','2SA','1KI','2KI','1CH','2CH','EZR','NEH','EST','JOB','PSA','PRO','ECC','SNG','ISA','JER','LAM','EZK','DAN','HOS','JOL','AMO','OBA','JON','MIC','NAM','HAB','ZEP','HAG','ZEC','MAL','MAT','MRK','LUK','JHN','ACT','ROM','1CO','2CO','GAL','EPH','PHP','COL','1TH','2TH','1TI','2TI','TIT','PHM','HEB','JAS','1PE','2PE','1JN','2JN','3JN','JUD','REV'];
const REF_BOOK_ALIASES={'genesis':1,'gen':1,'exodus':2,'exod':2,'exo':2,'leviticus':3,'lev':3,'numbers':4,'num':4,'deuteronomy':5,'deut':5,'joshua':6,'josh':6,'judges':7,'judg':7,'ruth':8,'1 samuel':9,'1 sam':9,'2 samuel':10,'2 sam':10,'1 kings':11,'1 kgs':11,'2 kings':12,'2 kgs':12,'1 chronicles':13,'1 chr':13,'2 chronicles':14,'2 chr':14,'ezra':15,'nehemiah':16,'neh':16,'esther':17,'est':17,'job':18,'psalms':19,'psalm':19,'ps':19,'proverbs':20,'prov':20,'ecclesiastes':21,'eccl':21,'song of solomon':22,'song':22,'isaiah':23,'isa':23,'jeremiah':24,'jer':24,'lamentations':25,'lam':25,'ezekiel':26,'ezek':26,'daniel':27,'dan':27,'hosea':28,'hos':28,'joel':29,'amos':30,'obadiah':31,'obad':31,'jonah':32,'micah':33,'mic':33,'nahum':34,'nah':34,'habakkuk':35,'hab':35,'zephaniah':36,'zeph':36,'haggai':37,'hag':37,'zechariah':38,'zech':38,'malachi':39,'mal':39,'matthew':40,'matt':40,'mark':41,'luke':42,'john':43,'jn':43,'acts':44,'romans':45,'rom':45,'1 corinthians':46,'1 cor':46,'2 corinthians':47,'2 cor':47,'galatians':48,'gal':48,'ephesians':49,'eph':49,'philippians':50,'phil':50,'colossians':51,'col':51,'1 thessalonians':52,'1 thess':52,'2 thessalonians':53,'2 thess':53,'1 timothy':54,'1 tim':54,'2 timothy':55,'2 tim':55,'titus':56,'philemon':57,'philem':57,'hebrews':58,'heb':58,'james':59,'jas':59,'1 peter':60,'1 pet':60,'2 peter':61,'2 pet':61,'1 john':62,'1 jn':62,'2 john':63,'2 jn':63,'3 john':64,'3 jn':64,'jude':65,'revelation':66,'rev':66};
function regexEscape(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}
const REF_BOOK_PATTERN=Object.keys(REF_BOOK_ALIASES).sort((a,b)=>b.length-a.length).map(s=>s.split(' ').map(p=>regexEscape(p)+'\\.?').join('\\s+')).join('|');
const NOTE_REF_RE=new RegExp(`\\b(${REF_BOOK_PATTERN})\\s+(\\d{1,3}):(\\d{1,3})(?:\\s*[–—-]\\s*(\\d{1,3}))?`,'gi');
function infoShow(title,source=''){$('vsInfoTitle').textContent=title;$('vsInfoSource').textContent=source;$('vsInfoLayer').classList.add('show');$('vsInfoLayer').setAttribute('aria-hidden','false')}
function infoOpen(title,body,source=''){$('vsInfoBody').textContent=body;infoShow(title,source)}
function infoClose(){$('vsInfoLayer').classList.remove('show');$('vsInfoLayer').setAttribute('aria-hidden','true')}
function infoOpenRefs(refs){const body=$('vsInfoBody');body.innerHTML='';const list=document.createElement('div');list.style.display='grid';list.style.gap='8px';for(const r of refs.slice(0,12)){const target=crossRefTarget(r),b=document.createElement('button');b.type='button';b.className='vs-verse-tool';b.style.width='100%';b.style.textAlign='left';b.style.lineHeight='1.25';b.style.padding='10px 12px';b.textContent=refText(r);if(target)b.onclick=()=>infoOpenReference(target,refText(r));else b.disabled=true;list.appendChild(b)}body.appendChild(list);infoShow('Cross references','OpenBible.info cross references')}
async function referenceText(type,target){try{const chapter=await getChapter(type,target),item=verseFromChapter(chapter,target.verse);if(item){const text=htmlToText(item.text||'');if(text)return text}}catch{}try{return(await publicVerse(type,target)).text}catch{return''}}
async function infoOpenReference(target,label='Reference'){const body=$('vsInfoBody'),book=bookById(target.book),title=book?`${book.name} ${target.chapter}:${target.verse}`:label;body.innerHTML='<div class="small">Loading referenced verse…</div>';infoShow(title,'Referenced verse · tap × to return to your study');const preferred=[settings.precise,settings.loose],results=await Promise.all(preferred.map(async type=>({type,text:await referenceText(type,target)}))),rows=results.filter(r=>r.text);if(!rows.length){for(const type of ['KJV','ASV']){if(preferred.includes(type))continue;const text=await referenceText(type,target);if(text){rows.push({type,text});break}}}body.innerHTML=rows.length?rows.map(r=>'<div style="margin-bottom:12px"><div class="eyebrow">'+esc(r.type)+'</div><div>'+esc(r.text)+'</div></div>').join(''):'<div class="small">Referenced verse could not load.</div>'}
function infoOpenNote(note,source=''){const text=String(note||''),body=$('vsInfoBody');body.innerHTML='';const wrap=document.createElement('div');wrap.style.whiteSpace='pre-wrap';const tokenRe=/(?:\bch\.?\s*)?(\d{1,3}):(\d{1,3})(?:\s*[–—-]\s*(\d{1,3}))?/gi,bookSuffixRe=new RegExp('('+REF_BOOK_PATTERN+')\\s*$','i');let lastIndex=0,m,lastBook=current.book;while((m=tokenRe.exec(text))){let linkStart=m.index,book=lastBook;const before=text.slice(lastIndex,m.index),suffix=before.match(bookSuffixRe);if(suffix){const raw=suffix[1],key=raw.toLowerCase().replace(/\./g,'').replace(/\s+/g,' ').trim(),explicitBook=REF_BOOK_ALIASES[key];if(explicitBook){book=explicitBook;lastBook=explicitBook;linkStart=m.index-suffix[0].length}}const isChapterRef=/^ch\.?\s*/i.test(m[0]);const prefix=text.slice(Math.max(0,linkStart-1),linkStart),hasContext=!!suffix||isChapterRef||/[;,[\s]/.test(prefix);if(!hasContext)continue;if(linkStart>lastIndex)wrap.appendChild(document.createTextNode(text.slice(lastIndex,linkStart)));const chapter=Number(m[1]),verse=Number(m[2]),target={book,chapter,verse,endVerse:Number(m[3]||verse)},label=text.slice(linkStart,tokenRe.lastIndex).trim(),b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='display:inline;border:0;background:transparent;color:var(--gold);text-decoration:underline;text-underline-offset:2px;font:inherit;padding:0;cursor:pointer';if(book&&chapter&&verse)b.onclick=()=>infoOpenReference({...target},label);else b.disabled=true;wrap.appendChild(b);lastIndex=tokenRe.lastIndex}if(lastIndex<text.length)wrap.appendChild(document.createTextNode(text.slice(lastIndex)));body.appendChild(wrap);infoShow('Translation note',source)}
$('vsInfoClose').onclick=infoClose;$('vsInfoLayer').onclick=e=>{if(e.target===$('vsInfoLayer'))infoClose()};
async function getChapter(type,x){const sourceType=type==='CSB'?'CSB17':type,key=`${sourceType}:${x.book}:${x.chapter}`;if(chapterCache.has(key))return chapterCache.get(key);const p=fetch(`https://bolls.life/get-chapter/${sourceType}/${x.book}/${x.chapter}/`,{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error();return r.json()});chapterCache.set(key,p);try{return await p}catch(e){chapterCache.delete(key);throw e}}
function verseFromChapter(data,v){if(Array.isArray(data))return data.find(x=>Number(x.verse)===Number(v))||null;if(Array.isArray(data?.verses))return data.verses.find(x=>Number(x.verse)===Number(v))||null;return null}
async function getCrossRefs(x){const bid=BOOK_IDS[x.book-1];if(!bid)return[];const key=`${bid}:${x.chapter}`;if(!xrefCache.has(key))xrefCache.set(key,fetch(`https://bible.helloao.org/api/d/open-cross-ref/${bid}/${x.chapter}.json`,{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null));const data=await xrefCache.get(key),row=data?.chapter?.content?.find(v=>Number(v.verse)===Number(x.verse));return Array.isArray(row?.references)?row.references:[]}
function crossRefTarget(r){const book=BOOK_IDS.indexOf(r.book)+1;return book>0?{book,chapter:Number(r.chapter),verse:Number(r.verse)}:null}
function refText(r){const id=BOOK_IDS.indexOf(r.book)+1,n=id>0?bookById(id).name:r.book;return `${n} ${r.chapter}:${r.verse}${r.endVerse&&r.endVerse!==r.verse?`–${r.endVerse}`:''}`}
const TYNDALE_OSIS={1:'Gen',2:'Exod',3:'Lev',4:'Num',5:'Deut',6:'Josh',7:'Judg',8:'Ruth',9:'1Sam',10:'2Sam',11:'1Kgs',12:'2Kgs',13:'1Chr',14:'2Chr',15:'Ezra',16:'Neh',17:'Esth',18:'Job',19:'Ps',20:'Prov',21:'Eccl',22:'Song',23:'Isa',24:'Jer',25:'Lam',26:'Ezek',27:'Dan',28:'Hos',29:'Joel',30:'Amos',31:'Obad',32:'Jonah',33:'Mic',34:'Nah',35:'Hab',36:'Zeph',37:'Hag',38:'Zech',39:'Mal',40:'Matt',41:'Mark',42:'Luke',43:'John',44:'Acts',45:'Rom',46:'1Cor',47:'2Cor',48:'Gal',49:'Eph',50:'Phil',51:'Col',52:'1Thess',53:'2Thess',54:'1Tim',55:'2Tim',56:'Titus',57:'Phlm',58:'Heb',59:'Jas',60:'1Pet',61:'2Pet',62:'1John',63:'2John',64:'3John',65:'Jude',66:'Rev'};
const tyndaleBookCache=new Map();
async function getTyndaleStudyNotes(x){const osis=TYNDALE_OSIS[x.book];if(!osis)return[];let data=tyndaleBookCache.get(osis);if(!data){const r=await fetch(`https://raw.githubusercontent.com/kensnyder/public-domain-books/master/data/commentaries/tyndale/${osis}.json`,{cache:'force-cache'});if(!r.ok)throw new Error();data=await r.json();tyndaleBookCache.set(osis,data)}const target=`${osis}.${x.chapter}.${x.verse}`;return(data.commentary||[]).filter(n=>n.verseOsisID===target).map(n=>{const box=document.createElement('div');box.innerHTML=n.html||'';box.querySelector('.sn-ref')?.remove();return cleanBibleText(box.textContent||'')}).filter(Boolean)}
function infoOpenStudyNotes(notes){const body=$('vsInfoBody');body.innerHTML='';notes.forEach((note,i)=>{const d=document.createElement('div');d.textContent=note;d.style.marginBottom=i<notes.length-1?'14px':'0';body.appendChild(d)});infoShow('Study note','Tyndale Open Study Notes · CC BY-SA 4.0')}
async function addStudyNoteButton(row,x){try{const notes=await getTyndaleStudyNotes(x);if(!notes.length)return;const b=document.createElement('button');b.className='vs-verse-tool';b.textContent='▤ Study note';b.onclick=()=>infoOpenStudyNotes(notes);row.insertBefore(b,row.lastElementChild?.textContent.includes('Cross references')?row.lastElementChild:null)}catch{}}
function addVerseTools(el,note,type,refs){const row=document.createElement('div');row.className='vs-verse-tools';const n=String(note||'').trim(),isTranslationNote=/\b(?:Greek|Hebrew|Or\b|Some manuscripts|manuscripts|Septuagint|Masoretic|literally|variant|alternate)\b/i.test(n);if(n&&isTranslationNote){const b=document.createElement('button');b.className='vs-verse-tool';b.textContent='† Translation note';b.onclick=()=>infoOpenNote(n,type);row.appendChild(b)}if(refs?.length){const b=document.createElement('button');b.className='vs-verse-tool';b.textContent='↗ Cross references';b.onclick=()=>infoOpenRefs(refs);row.appendChild(b)}if(row.children.length)el.appendChild(row);if(type==='ESV'){if(!row.parentNode)el.appendChild(row);addStudyNoteButton(row,{...current})}}
function chapterRows(data){return Array.isArray(data)?data:Array.isArray(data?.verses)?data.verses:[]}
const topicSectionCache=new Map();let activeTopicSection=null;
function fallbackVerseWindow(x,rows){const verses=rows.map(r=>Number(r.verse)).filter(Boolean),last=Math.max(...verses),start=Math.min(Number(x.verse),Math.max(1,last-4)),end=Math.min(last,start+4);return{start,end,title:'',prevStart:start>1?Math.max(1,start-5):null,nextStart:end<last?end+1:null,fallback:true}}
async function getTopicSection(x,rows){const code=BOOK_IDS[x.book-1];if(!code)return fallbackVerseWindow(x,rows);const key=`${code}:${x.chapter}`;if(!topicSectionCache.has(key))topicSectionCache.set(key,(async()=>{const url=`https://raw.githubusercontent.com/BSB-publishing/bsb-data-output/main/base/display/${code}/${code}${x.chapter}.jsonl`,txt=await cachedSourceText(url,'verse-study-bsb-sections-v2'),heads=[];let last=0;for(const line of txt.split(/\r?\n/)){if(!line.trim())continue;let o;try{o=JSON.parse(line)}catch{continue}const v=Number(Object.keys(o.eng||{})[0]||Object.keys(o.structure||{})[0]);if(!v)continue;last=Math.max(last,v);const h=o.structure?.[String(v)]?.headings||o.structure?.[v]?.headings||[];if(h.length){const title=cleanLexText(h.map(z=>z.text||'').filter(Boolean).join(' · '));heads.push({verse:v,title})}}return{heads,last}})());try{const{heads,last}=await topicSectionCache.get(key);if(!last)return fallbackVerseWindow(x,rows);const starts=[{verse:1,title:''},...heads.filter(h=>h.verse>1)].sort((a,b)=>a.verse-b.verse),i=Math.max(0,starts.findLastIndex(h=>h.verse<=Number(x.verse))),cur=starts[i],next=starts[i+1],prev=starts[i-1];return{start:cur.verse,end:next?next.verse-1:last,title:cur.title,prevStart:prev?.verse??null,nextStart:next?.verse??null,fallback:false}}catch{return fallbackVerseWindow(x,rows)}}
/* V4.63: whichever translation the reader scrolls drives all three and the active verse. */
function translationRows(el){return el?[...el.querySelectorAll('.verse-line[data-verse]')]:[]}
function nearestTranslationRow(el,verse){
 const rows=translationRows(el);
 return rows.find(r=>Number(r.dataset.verse)===Number(verse))
  ||rows.reduce((best,row)=>!best||Math.abs(Number(row.dataset.verse)-verse)<Math.abs(Number(best.dataset.verse)-verse)?row:best,null);
}
function translationRowTop(row,el){return row.getBoundingClientRect().top-el.getBoundingClientRect().top+el.scrollTop}
function scrollTranslationInstant(el,top){
 if(!el||!el.classList.contains('translation-scroll'))return;
 const limited=Math.max(0,Math.min(Math.round(top),Math.max(0,el.scrollHeight-el.clientHeight)));
 if(Math.abs(limited-el.scrollTop)<1)return;
 programmaticScroll.set(el,limited);
 el.scrollTop=limited;
}
function readingFocusY(el){return el.clientHeight*.28}
function currentReadingAnchor(el){
 const rows=translationRows(el);if(!rows.length)return null;
 const probe=el.scrollTop+readingFocusY(el);
 const row=rows.find(r=>translationRowTop(r,el)+r.offsetHeight>probe)||rows[rows.length-1];
 const fraction=Math.max(0,Math.min(1,(probe-translationRowTop(row,el))/Math.max(1,row.offsetHeight)));
 return {verse:Number(row.dataset.verse),fraction};
}
function positionTranslationAtAnchor(el,anchor){
 const row=nearestTranslationRow(el,anchor.verse);if(!row)return;
 scrollTranslationInstant(el,translationRowTop(row,el)+anchor.fraction*row.offsetHeight-readingFocusY(el));
}
function synchronizeTranslations(anchor,driver){
 lastReadingAnchor=anchor;
 for(const id of TRANSLATION_IDS){const el=$(id);if(el&&el!==driver)positionTranslationAtAnchor(el,anchor)}
}
function updateActiveVerseHighlights(){
 for(const id of TRANSLATION_IDS){
  const el=$(id);
  for(const row of translationRows(el))row.classList.toggle('current-verse',Number(row.dataset.verse)===Number(current.verse));
 }
}
function contextIsCurrent(x,revision,element,id){
 return revision===contextRevision&&current.book===x.book&&current.chapter===x.chapter&&current.verse===x.verse&&(!id||$(id)===element);
}
function refreshActiveVerseContent(fromScroll){
 clearTimeout(verseContextTimer);clearTimeout(aiContextTimer);
 const x={...current},revision=contextRevision;
 const word=$('wordStudy'),wordTitle=$('wordStudyTitle');
 if(word){word.textContent='Loading original-language word study…';if(wordTitle)wordTitle.textContent=x.book>=40?'Word Study · Greek':'Word Study · Hebrew'}
 const common=$('commonCommentary');if(common){common.textContent='Loading commentary…';$('commonCommentaryTitle').textContent='Matthew Henry Concise · '+refOf(x)}
 const sda=$('sdaCommentary');if(sda){sda.textContent='Loading SDA commentary…';$('sdaCommentaryTitle').textContent='SDA Commentary · '+refOf(x)}
 const ai=$('aiCommentary');if(ai)ai.textContent='Loading AI commentary…';
 const still=()=>contextIsCurrent(x,revision);
 const read=()=>{
  if(!still())return;
  const precise=nearestTranslationRow($('preciseText'),x.verse);
  if(precise&&Number(precise.dataset.verse)===x.verse)currentPreciseText=precise.querySelector('.verse-text')?.textContent||'';
  loadWordStudy(x,revision);
  if(settings.showHenry)loadHenry(x,revision);
  if(settings.showSda)loadSda(x,revision);
 };
 const readAi=()=>{if(still()&&settings.showAi)loadAI(x,revision)};
 if(fromScroll){verseContextTimer=setTimeout(read,180);aiContextTimer=setTimeout(readAi,850)}
 else{read();aiContextTimer=setTimeout(readAi,300)}
}
function activateVisibleVerse(verse,preserveWordStudy=false,fromScroll=true){
 verse=Number(verse);
 if(!verse||verse===Number(current.verse))return false;
 current={...current,verse};
 contextRevision++;
 if(!preserveWordStudy){wordStudyTap=null;wordStudyFocusedIndex=null;wordStudyMode='key'}
 wordStudyLoaded=null;
 const precise=nearestTranslationRow($('preciseText'),verse);
 currentPreciseText=precise&&Number(precise.dataset.verse)===verse?precise.querySelector('.verse-text')?.textContent||'':'';
 $('cur').textContent=refOf();$('cur').setAttribute('aria-label','Choose verse, current '+refOf());
 SAFE_STORAGE.setItem('verseStudy.lastLocation',JSON.stringify(current));
 updateActiveVerseHighlights();wordStudyMarkTappedWords();updateBookmarkUI();
 refreshActiveVerseContent(fromScroll);
 return true;
}
function onTranslationScroll(){
 const el=this,expected=programmaticScroll.get(el);
 if(expected!==undefined){
  programmaticScroll.delete(el);
  if(Math.abs(el.scrollTop-expected)<=2)return;
 }
 pendingScrollSource=el;
 if(scrollFrame)return;
 scrollFrame=requestAnimationFrame(()=>{
  scrollFrame=0;
  const source=pendingScrollSource;pendingScrollSource=null;
  if(!source||!source.isConnected||!source.classList.contains('translation-scroll'))return;
  const anchor=currentReadingAnchor(source);if(!anchor)return;
  synchronizeTranslations(anchor,source);
  activateVisibleVerse(anchor.verse,false,true);
 });
}
function alignSelectedVerse(source,verse){
 const row=nearestTranslationRow(source,verse);
 if(!row)return;
 const anchor={verse:Number(verse),fraction:Math.max(0,Math.min(1,(source.scrollTop+readingFocusY(source)-translationRowTop(row,source))/Math.max(1,row.offsetHeight)))};
 synchronizeTranslations(anchor,source);
}
function renderScrollableChapter(el,chapter,x,type,refs,idx,section){
 const rows=chapterRows(chapter);if(!rows.length)throw new Error();
 el.innerHTML='';el.classList.add('translation-scroll');
 const range=section||fallbackVerseWindow(x,rows);
 const windowRows=rows.filter(r=>{const v=Number(r.verse);return v>=range.start&&v<=range.end});
 if(idx===0)activeTopicSection={...range,book:x.book,chapter:x.chapter};
 let initialRow=null;
 for(const item of windowRows){
  const v=Number(item.verse);if(!v)continue;
  const target={book:x.book,chapter:x.chapter,verse:v};
  const row=document.createElement('div');
  row.className='verse-line'+(v===Number(current.verse)?' current-verse':'');
  row.dataset.verse=String(v);row.setAttribute('role','button');row.tabIndex=0;
  row.title='Tap to study this verse';
  row.onclick=e=>{
   if(e.target.closest('button,.vs-tap-word'))return;
   activateVisibleVerse(v,false,false);alignSelectedVerse(el,v);
  };
  row.onkeydown=e=>{
   if((e.key==='Enter'||e.key===' ')&&!e.target.closest('button,.vs-tap-word')){
    e.preventDefault();activateVisibleVerse(v,false,false);alignSelectedVerse(el,v);
   }
  };
  const num=document.createElement('span');num.className='verse-num';num.textContent=v;
  const txt=document.createElement('span');txt.className='verse-text';
  const plain=htmlToText(item.text||'');
  if(idx===0)wordStudyMakeVerseClickable(txt,plain,target);else txt.textContent=plain;
  row.append(num,txt);el.appendChild(row);
  if(v===Number(x.verse)){initialRow=row;addVerseTools(row,htmlToText(item.comment||''),type,refs)}
  window.VS_STUDIES?.decorateVerse(row,x,v,type);
 }
 if(idx===0){
  const precise=nearestTranslationRow(el,current.verse);
  currentPreciseText=precise&&Number(precise.dataset.verse)===current.verse?precise.querySelector('.verse-text')?.textContent||'':'';
  loadWordStudy({...current},contextRevision);
 }
 el.addEventListener('scroll',onTranslationScroll,{passive:true});
 requestAnimationFrame(()=>{
  if(!el.isConnected||$(el.id)!==el)return;
  updateActiveVerseHighlights();
  if(lastReadingAnchor)positionTranslationAtAnchor(el,lastReadingAnchor);
  else{
   const selected=nearestTranslationRow(el,current.verse)||initialRow;
   if(selected)scrollTranslationInstant(el,translationRowTop(selected,el)-8);
  }
 });
}
async function loadTranslations(x){
 const token=++translationToken,refsPromise=getCrossRefs(x),baseChapterPromise=getChapter(settings.precise,x);
 const sectionPromise=baseChapterPromise.then(ch=>getTopicSection(x,chapterRows(ch))).catch(()=>null);
 const slots=[['preciseText',settings.precise],['looseText',settings.loose],['paraphraseText',settings.paraphrase]];
 slots.forEach(async([id,type],idx)=>{
  const el=$(id);
  try{
   if(type===TCW_CODE){
    const r=await publicVerse(type,x);if(token!==translationToken)return;
    el.classList.remove('translation-scroll');el.innerHTML='<div>'+esc(r.text)+'</div>';return;
   }
   const chapterPromise=idx===0?baseChapterPromise:getChapter(type,x);
   const [chapter,refs,section]=await Promise.all([chapterPromise,idx===0?refsPromise:Promise.resolve([]),sectionPromise]);
   if(token!==translationToken)return;
   renderScrollableChapter(el,chapter,x,type,refs,idx,section);
  }catch{
   try{
    const r=await publicVerse(type,x);if(token!==translationToken)return;
    el.classList.remove('translation-scroll');el.innerHTML='';
    if(idx===0){
     const txt=document.createElement('span');txt.className='verse-text';
     wordStudyMakeVerseClickable(txt,r.text,x);el.appendChild(txt);
     currentPreciseText=r.text;loadWordStudy({...current},contextRevision);
    }else el.innerHTML='<div>'+esc(r.text)+'</div>';
   }catch{
    if(token!==translationToken)return;
    el.classList.remove('translation-scroll');
    el.innerHTML='<div class="small">'+esc(type)+' could not load. Tap the current verse to retry.</div>';
   }
  }
 });
}
const HENRY_BOOKS=Object.fromEntries(BOOKS.map(b=>[b.id,b.name.toLowerCase().replace(/ /g,'-')]));
function parseHenryCommentary(md,verse){const body=String(md||'').replace(/^---[\s\S]*?---/,'');const re=/## Verses?\s+(\d+)(?:[–-](\d+))?\s*\n\n([\s\S]*?)(?=\n## |$)/g;let m;while((m=re.exec(body))){const a=Number(m[1]),b=Number(m[2]||m[1]);if(verse>=a&&verse<=b)return{text:m[3].replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[*_#>`]/g,'').replace(/\s+/g,' ').trim(),a,b}}return null}
async function loadHenry(x,revision=contextRevision){
 const el=$('commonCommentary'),title=$('commonCommentaryTitle');if(!el)return;
 const still=()=>contextIsCurrent(x,revision,el,'commonCommentary'),slug=HENRY_BOOKS[x.book];
 try{
  const ck='vs421_henry_'+x.book+'_'+x.chapter;
  let md=SAFE_STORAGE.getItem(ck);
  if(!md){
   const filename=x.book===19?'psalm-'+x.chapter+'.md':'chapter-'+x.chapter+'.md';
   const r=await fetch('https://raw.githubusercontent.com/lyteword/mhenry-concise/main/'+slug+'/'+filename,{cache:'force-cache'});
   if(!r.ok)throw new Error();
   md=await r.text();SAFE_STORAGE.setItem(ck,md);
  }
  if(!still())return;
  const result=parseHenryCommentary(md,x.verse);
  title.textContent='Matthew Henry Concise · '+refOf(x);
  el.textContent=result?result.text:'No separate comment was found for this verse.';
 }catch{if(still())el.textContent='Common commentary could not load.'}
}
const SDA_RANGES=[[1,1,5],[2,6,12],[3,13,22],[4,23,39],[5,40,43],[6,44,49],[7,50,66]],SDA_NAMES={9:'1-Samuel',10:'2-Samuel',11:'1-Kings',12:'2-Kings',13:'1-Chronicles',14:'2-Chronicles',22:'The Song of Solomon',25:'Lamentations of Jeremiah',50:'Phillippians'};
function sdaFileInfo(id){const r=SDA_RANGES.find(([,a,b])=>id>=a&&id<=b),book=bookById(id);if(!r||!book)return null;return{volume:r[0],id:Number(id),file:'SdaBc-'+r[0]+' ('+String(id).padStart(2,'0')+') '+(SDA_NAMES[id]||book.name)}}
function extractSdaVerse(text,x){
 const t=String(text||'').replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').replace(/\f/g,'\n');
 const headers=[...t.matchAll(/^[ \t]*(?:CHAPTER|CHAP\.?)[ \t]*(?:\n[ \t]*)?(\d{1,3})[ \t]*[.:]?[ \t]*$/gim)];
 const matching=headers.filter(h=>Number(h[1])===Number(x.chapter));
 const notes=[];
 for(const h of matching){
  const next=headers.find(n=>n.index>h.index);
  const body=t.slice(h.index+h[0].length,next?next.index:t.length);
  const markers=[...body.matchAll(/^[ \t]*(?:(?:Verses?|Vss?\.?)[ \t]+)?(\d{1,3})(?:[ \t]*[-–—−][ \t]*(\d{1,3}))?[ \t]*(?:[.:)]|[-–—](?=[ \t]))[ \t]+(?=\S)/gim)];
  if(!markers.length)continue;
  const ranges=markers.map((m,i)=>({a:Number(m[1]),b:Number(m[2]||m[1]),text:body.slice(m.index,markers[i+1]?.index??body.length).trim()})).filter(m=>m.a>0&&m.b>=m.a&&m.b<=176);
  const found=ranges.filter(m=>m.a<=x.verse&&m.b>=x.verse).map(m=>m.text.replace(/\s+/g,' ').trim()).filter(Boolean);
  if(found.length)notes.push({count:ranges.length,note:[...new Set(found)].join('\n\n')});
 }
 return notes.sort((a,b)=>b.count-a.count)[0]?.note.slice(0,6000)||'';
}
const sdaBookSources=new Map();
let sdaArchiveIndex;
const SDA_ARCHIVE='https://archive.org/download/SdaBibleCommentary1980/';
async function sdaFetch(url,kind='text'){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
 try{const r=await fetch(url,{cache:'default',signal:controller.signal});if(!r.ok)return null;return kind==='json'?await r.json():await r.text()}catch{return null}finally{clearTimeout(timer)}
}
async function getSdaArchiveIndex(){
 if(!sdaArchiveIndex)sdaArchiveIndex=sdaFetch('https://archive.org/metadata/SdaBibleCommentary1980','json').then(data=>{if(!Array.isArray(data?.files)){sdaArchiveIndex=null;return []}return data.files.map(f=>f.name).filter(n=>typeof n==='string'&&/\.txt$/i.test(n))});
 return sdaArchiveIndex;
}
async function getSdaSourceText(info){
 if(!sdaBookSources.has(info.file)){
  const pending=(async()=>{
   const path=n=>SDA_ARCHIVE+n.split('/').map(encodeURIComponent).join('/');
   const known=[info.file+'_djvu.txt',info.file+'.txt'];
   const valid=t=>typeof t==='string'&&t.length>500&&!/^\s*<(?:!doctype|html)/i.test(t);
   const direct=await Promise.all(known.map(n=>sdaFetch(path(n))));
   const hit=direct.find(valid);if(hit)return hit;
   const names=await getSdaArchiveIndex();
   const bookPattern=new RegExp('SdaBc[- _]*'+info.volume+'\\s*\\(0?'+info.id+'\\)','i');
   const candidates=names.filter(n=>bookPattern.test(n)&&!known.includes(n)).sort((a,b)=>Number(b.endsWith('_djvu.txt'))-Number(a.endsWith('_djvu.txt')));
   for(const n of candidates.slice(0,4)){const t=await sdaFetch(path(n));if(valid(t))return t}
   throw new Error('SDA source unavailable');
  })().catch(e=>{sdaBookSources.delete(info.file);throw e});
  sdaBookSources.set(info.file,pending);
 }
 return sdaBookSources.get(info.file);
}
const SDA_WEB_BOOKS='gen exod lev num deut josh judg ruth 1sam 2sam 1kgs 2kgs 1chr 2chr ezra neh esth job ps prov eccl song isa jer lam ezek dan hos joel amos obad jonah mic nah hab zeph hag zech mal matt mark luke john acts rom 1cor 2cor gal eph phil col 1thess 2thess 1tim 2tim titus phlm heb jas 1pet 2pet 1john 2john 3john jude rev'.split(' ');
const sdaWebChapters=new Map();
function parseSdaWebChapter(html,x){
 const doc=new DOMParser().parseFromString(html,'text/html'),headings=[...doc.querySelectorAll('h2')];
 const name=bookById(x.book)?.name||'';
 const normalize=s=>s.toLowerCase().replace(/\s+/g,' ').trim();
 const entries=[];
 for(const h of headings){
  const m=h.textContent.trim().match(/^(.+?)\s+(\d+):(\d+)(?:\s*[-–—]\s*(\d+))?$/);
  if(!m||normalize(m[1])!==normalize(name)||Number(m[2])!==Number(x.chapter))continue;
  const start=Number(m[3]),end=Number(m[4]||m[3]);
  const range=doc.createRange();range.setStartAfter(h);
  const next=headings[headings.indexOf(h)+1];
  if(next)range.setEndBefore(next);else{
   const parent=h.closest('article, main')||h.parentElement;
   range.setEnd(parent,parent.childNodes.length);
  }
  const fragment=range.cloneContents();fragment.querySelectorAll('script,style,nav,footer,button,aside').forEach(n=>n.remove());
  const parts=[...fragment.querySelectorAll('p,h3,li,blockquote')].filter(n=>!n.parentElement?.closest('p,li,blockquote')).map(n=>n.textContent.trim()).filter(Boolean);
  const note=(parts.length?parts.join('\n\n'):fragment.textContent.trim()).trim();
  if(note)entries.push({start,end,note});
 }
 return entries;
}
async function getSdaWebNote(x){
 const slug=SDA_WEB_BOOKS[Number(x.book)-1];if(!slug)return{available:false,note:''};
 const key=x.book+':'+x.chapter;
 if(!sdaWebChapters.has(key)){
  const pending=(async()=>{
   const url='https://bible-strong.app/commentary/en/sdabc/'+slug+'/'+x.chapter;
   const html=await sdaFetch(url);
   if(!html)throw new Error('Commentary website is unavailable to the app');
   const entries=parseSdaWebChapter(html,x);
   if(!entries.length)throw new Error('No readable chapter headings');
   return entries;
  })().catch(e=>{sdaWebChapters.delete(key);throw e});
  sdaWebChapters.set(key,pending);
 }
 const entries=await sdaWebChapters.get(key);
 return{available:true,note:entries.filter(n=>n.start<=x.verse&&n.end>=x.verse).map(n=>n.note).join('\n\n')};
}
async function loadSda(x,revision=contextRevision){
 const el=$('sdaCommentary'),title=$('sdaCommentaryTitle');if(!el)return;
 const still=()=>contextIsCurrent(x,revision,el,'sdaCommentary');
 const info=sdaFileInfo(x.book);
 const message=s=>{if(still())el.textContent=s};
 if(!info){message('SDA commentary source is not connected for this book.');return}
 const ck='vs469_sda_'+x.book+'_'+x.chapter+'_'+x.verse,saved=SAFE_STORAGE.getItem(ck);
 const show=note=>{if(still()){title.textContent='SDA Commentary · vol. '+info.volume+' · '+refOf(x);el.textContent=note}};
 if(saved){show(saved);return}
 const sources=[
  getSdaWebNote(x),
  getSdaSourceText(info).then(tx=>({available:true,note:extractSdaVerse(tx,x)}))
 ];
 let first;
 try{first=await Promise.any(sources.map(p=>p.then(r=>{if(!r.note)throw new Error('No matching note');return r.note})))}
 catch{
  const outcomes=await Promise.allSettled(sources);
  if(!still())return;
  message(outcomes.some(r=>r.status==='fulfilled'&&r.value.available)?'No direct SDA note could be extracted for this verse.':'SDA commentary could not be retrieved. Please try again.');
  return;
 }
 if(!still())return;
 SAFE_STORAGE.setItem(ck,first);show(first);
}
const AI_WORKER='https://verse-study.jkharris27.workers.dev';
async function loadAI(x,revision=contextRevision){
 const el=$('aiCommentary');if(!el)return;
 const still=()=>contextIsCurrent(x,revision,el,'aiCommentary');
 const ck='vs_ai_'+x.book+'_'+x.chapter+'_'+x.verse,cached=SAFE_STORAGE.getItem(ck);
 if(cached){if(still())el.textContent=cached;return}
 if(!still())return;
 el.textContent='Generating AI commentary…';
 try{
  const [a,b,c]=await Promise.all([publicVerse(settings.precise,x),publicVerse(settings.loose,x),publicVerse(settings.paraphrase,x)]);
  if(!still())return;
  const r=await fetch(AI_WORKER,{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({reference:refOf(x),esv:a.text,nlt:b.text,msg:c.text,commonCommentary:$('commonCommentary')?.textContent||'',sdaCommentary:$('sdaCommentary')?.textContent||''})});
  if(!r.ok)throw new Error();
  const data=await r.json(),result=String(data.commentary||'').trim();
  if(!result)throw new Error();
  SAFE_STORAGE.setItem(ck,result);
  if(still())el.textContent=result;
 }catch{if(still())el.textContent='AI commentary could not load. Tap the current verse to try again.'}
}
const STEP_GREEK_BOOKS={40:'Matt',41:'Mark',42:'Luke',43:'John',44:'Acts',45:'Rom',46:'1Cor',47:'2Cor',48:'Gal',49:'Eph',50:'Phil',51:'Col',52:'1Thess',53:'2Thess',54:'1Tim',55:'2Tim',56:'Titus',57:'Phlm',58:'Heb',59:'Jas',60:'1Pet',61:'2Pet',62:'1John',63:'2John',64:'3John',65:'Jude',66:'Rev'},OSHB_BOOKS={1:'Gen',2:'Exod',3:'Lev',4:'Num',5:'Deut',6:'Josh',7:'Judg',8:'Ruth',9:'1Sam',10:'2Sam',11:'1Kgs',12:'2Kgs',13:'1Chr',14:'2Chr',15:'Ezra',16:'Neh',17:'Esth',18:'Job',19:'Ps',20:'Prov',21:'Eccl',22:'Song',23:'Isa',24:'Jer',25:'Lam',26:'Ezek',27:'Dan',28:'Hos',29:'Joel',30:'Amos',31:'Obad',32:'Jonah',33:'Mic',34:'Nah',35:'Hab',36:'Zeph',37:'Hag',38:'Zech',39:'Mal'};
function normEnglish(t){return String(t||'').toLowerCase().replace(/[“”‘’"'.,;:!?()[\\]{}—–-]/g,' ').replace(/\\s+/g,' ').trim()}
function preciseVerseWord(cands){const list=cands.filter(Boolean).map(c=>cleanLexText(c).replace(/[\[\]<>]/g,'').trim()).filter(Boolean),verse=(String(currentPreciseText||'').match(/[\p{L}\p{N}’'-]+/gu)||[]),vn=verse.map(normEnglish);for(const c of list){const cw=(c.match(/[\p{L}\p{N}’'-]+/gu)||[]);for(let len=Math.min(3,cw.length);len>=1;len--){for(let a=0;a+len<=cw.length;a++){const needle=cw.slice(a,a+len).map(normEnglish);for(let i=0;i+len<=vn.length;i++){if(needle.every((w,j)=>w===vn[i+j]))return verse.slice(i,i+len).join(' ')}}}}const fallback=(list[0]?.match(/[\p{L}\p{N}’'-]+/gu)||[]).slice(0,3).join(' ');return fallback||'—'}
function wordScore(w){let m=String(w.morph||'').toUpperCase(),s=0;if(/N-|V-|A-/.test(m))s+=5;if(/PREP|CONJ|PRT|T-|PRON/.test(m))s-=4;return s}
function cleanStrong(w){const x=Array.isArray(w.strongs)?w.strongs[0]:(w.strongs||'');return String(x).replace(/[A-Z]$/,'')}
function morphExplanation(m){m=String(m||'').replace(/^robinson:/,'');const p=m.split('-'),kind={N:'noun',V:'verb',A:'adjective',ADV:'adverb',P:'pronoun',R:'relative pronoun',D:'demonstrative',T:'article',PREP:'preposition',CONJ:'conjunction'}[p[0]]||p[0]?.toLowerCase()||'word';let number='';if(['N','A','P','R','D','T'].includes(p[0])&&p[1])number={S:'singular',P:'plural'}[p[1][1]]||'';else if(p[0]==='V'&&p[2])number=p[2].endsWith('P')?'plural':p[2].endsWith('S')?'singular':'';return[kind,number].filter(Boolean).join(' · ')}
async function cachedSourceText(url,cacheName){if('caches'in window){const cache=await caches.open(cacheName),saved=await cache.match(url);if(saved)return saved.text();const r=await fetch(url,{cache:'force-cache'});if(!r.ok)throw new Error();await cache.put(url,r.clone());return r.text()}const r=await fetch(url);if(!r.ok)throw new Error();return r.text()}
function hebrewStrong(lemma){const p=String(lemma||'').split('/'),m=(p[p.length-1]||'').match(/\d+/);return m?'H'+Number(m[0]):''}
function hebrewGrammar(morph){const parts=String(morph||'').split('/').map(p=>p.replace(/^H/,'')),core=parts.find(p=>/^[NVA]/.test(p))||parts.find(p=>/^[PRCDT]/.test(p))||'',types={N:'noun',V:'verb',A:'adjective',P:'pronoun',R:'preposition',C:'conjunction',D:'adverb',T:'particle'};return types[core[0]]||'Hebrew word'}
function cleanLexText(s){return String(s||'').replace(/\\s+/g,' ').replace(/^[:;,.\\s-]+|[:;,.\\s-]+$/g,'').trim()}
let greekLexiconPromise=null;
async function greekLexicon(){if(!greekLexiconPromise)greekLexiconPromise=cachedSourceText('https://raw.githubusercontent.com/morphgnt/strongs-dictionary-xml/master/strongsgreek.xml','verse-study-greek-strongs-v422').then(x=>new DOMParser().parseFromString(x,'application/xml'));return greekLexiconPromise}
function greekLexEntry(doc,strong){const n=Number(String(strong||'').replace(/^G/i,''));if(!n)return null;const entries=[...doc.getElementsByTagName('entry')],entry=entries.find(e=>Number(e.getAttribute('strongs'))===n);if(!entry)return null;const richText=tag=>{const node=entry.getElementsByTagName(tag)[0];if(!node)return'';let out='';for(const child of node.childNodes){if(child.nodeType===3)out+=child.textContent||'';else if(child.nodeName==='greek')out+=child.getAttribute('unicode')||'';else if(child.nodeName==='strongsref'){const rn=Number(child.getAttribute('strongs')),lang=child.getAttribute('language'),root=lang==='GREEK'?entries.find(e=>Number(e.getAttribute('strongs'))===rn):null,greek=root?.getElementsByTagName('greek')[0]?.getAttribute('unicode')||'';out+=lang==='GREEK'?(greek?greek+' (G'+rn+')':'G'+rn):'H'+rn}else out+=child.textContent||''}return cleanLexText(out).replace(/^--/,'').trim()};return{definition:richText('strongs_def'),derivation:richText('strongs_derivation'),usage:richText('kjv_def')}}
function hebrewLexEntry(entry){if(!entry)return{definition:'',derivation:'',usage:''};const text=tag=>cleanLexText(entry.getElementsByTagNameNS('*',tag)[0]?.textContent||entry.getElementsByTagName(tag)[0]?.textContent||'');return{definition:text('meaning'),derivation:text('source'),usage:text('usage')}}

/* V4.59: source-order word study without the five-word cap or Strong's deduplication. */
function wordStudyMatch(gloss){
 const source=String(gloss||'').replace(/\[[^\]]*\]|\{[^}]*\}|<[^>]*>/g,' ').replace(/[“”‘’]/g,' ');
 const sourceWords=source.match(/[\p{L}\p{N}'-]+/gu)||[];
 const verseWords=String(currentPreciseText||'').match(/[\p{L}\p{N}'-]+/gu)||[];
 if(!sourceWords.length||!verseWords.length)return '';
 const stop=new Set(['a','an','the','of','to','for','and','or','in','on','by','as','is','was','be','he','she','it','they','them','him','her','his','its','that','this','with']);
 const sourceNorm=sourceWords.map(normEnglish),verseNorm=verseWords.map(normEnglish);
 for(let n=Math.min(5,sourceWords.length);n>=1;n--){
  for(let start=0;start+n<=sourceWords.length;start++){
   const phrase=sourceNorm.slice(start,start+n);
   if(n===1&&(stop.has(phrase[0])||phrase[0].length<3))continue;
   for(let i=0;i+n<=verseWords.length;i++){
    if(phrase.every((token,j)=>token===verseNorm[i+j]))return verseWords.slice(i,i+n).join(' ');
   }
  }
 }
 return '';
}
function wordStudyGreekImportant(w){
 const m=String(w.morph||'').replace(/^robinson:/i,'').toUpperCase();
 if(/^T-/.test(m))return false;
 if(/^(CONJ|PRT|INJ|HEB)/.test(m)){
  const gloss=normEnglish(w.translation||w.metadata?.gloss||'');
  const strong=cleanStrong(w);
  return /^(not|never|no|if|unless|because|since|therefore|so that|so as|but|however|although|lest|rather|neither|nor|for this reason)\b/.test(gloss)||/^(G1063|G1487|G2443|G3361|G3756|G3761|G3762)$/i.test(strong);
 }
 return true;
}
function wordStudyHebrewImportant(w){
 const parts=String(w.morph||'').replace(/^H/,'').split('/').filter(Boolean);
 const root=parts.filter(s=>!/^S[pfc]/.test(s)).slice(-1)[0]||'';
 if(/^[NVARPD]/.test(root))return true;
 return /^(H3588|H3808|H369|H518|H176|H637|H1115)$/i.test(w.strong||'');
}
function wordStudyHebrewGrammar(morph){
 const parts=String(morph||'').replace(/^H/,'').split('/').filter(Boolean);
 const core=parts.filter(s=>!/^S[pfc]/.test(s)).slice(-1)[0]||'';
 const kinds={N:'noun',V:'verb',A:'adjective',P:'pronoun',R:'preposition',C:'conjunction',D:'adverb',T:'particle'};
 const base=kinds[core[0]]||'Hebrew word';
 const coreIndex=parts.findLastIndex(s=>!/^S[pfc]/.test(s));
 const elements=parts.slice(0,coreIndex).map(s=>({C:'conjunction',R:'preposition',T:'article'}[s[0]]||'attached element'));
 const suffix=parts.some(s=>/^S[pfc]/.test(s));
 return base+(elements.length?' · '+elements.join(' + '):'')+(suffix?' · suffix':'');
}
const wordStudyGreekIndex=new WeakMap();
function wordStudyIndexedGreekLex(doc,strong){
 const number=Number(String(strong||'').replace(/^G/i,''));if(!number)return null;
 let byNumber=wordStudyGreekIndex.get(doc);
 if(!byNumber){
  byNumber=new Map();
  for(const entry of doc.getElementsByTagName('entry'))byNumber.set(Number(entry.getAttribute('strongs')),entry);
  wordStudyGreekIndex.set(doc,byNumber);
 }
 const entry=byNumber.get(number);if(!entry)return null;
 function content(tag){
  const node=entry.getElementsByTagName(tag)[0];if(!node)return '';
  let out='';
  for(const child of node.childNodes){
   if(child.nodeType===3)out+=child.textContent||'';
   else if(child.nodeName==='greek')out+=child.getAttribute('unicode')||'';
   else if(child.nodeName==='strongsref'){
    const n=Number(child.getAttribute('strongs')),lang=child.getAttribute('language');
    const root=lang==='GREEK'?byNumber.get(n):null;
    const greek=root?.getElementsByTagName('greek')[0]?.getAttribute('unicode')||'';
    out+=lang==='GREEK'?(greek?greek+' (G'+n+')':'G'+n):'H'+n;
   }else out+=child.textContent||'';
  }
  return cleanLexText(out).replace(/^--/,'');
 }
 return {definition:content('strongs_def'),derivation:content('strongs_derivation'),usage:content('kjv_def')};
}
function wordStudyHtml(o){
 const original=o.original||'',lemma=o.lemma||'',strong=o.strong||'',grammar=o.grammar||'',verseWord=o.verseWord||'',gloss=o.gloss||'',meaning=o.meaning||'',root=o.root||'',deeper=o.deeper||'',rtl=!!o.rtl,parts=o.parts||'',secondary=!!o.secondary;
 const hasLemma=lemma&&normEnglish(lemma)!==normEnglish(original);
 return '<div class="wordrow'+(secondary?' vs-word-secondary':'')+'"'+(secondary?' hidden':'')+'>'
  +'<div><span class="originalword"'+(rtl?' dir="rtl"':'')+'>'+esc(original)+'</span><span class="wordmeta">'+esc([strong,grammar].filter(Boolean).join(' · '))+'</span></div>'
  +(hasLemma?'<div class="wordgrammar"><b>Lemma:</b> '+esc(lemma)+'</div>':'')
  +(parts?'<div class="wordgrammar"><b>Hebrew word parts:</b> '+esc(parts)+'</div>':'')
  +(verseWord?'<div class="wordmeaning"><b>'+esc(settings.precise)+' word/phrase:</b> '+esc(verseWord)+'</div>':'')
  +(gloss?'<div class="wordmeaning"><b>Original-language source gloss:</b> '+esc(gloss)+'</div>':'')
  +'<div class="wordmeaning"><b>Meaning:</b> '+esc(meaning||'Definition unavailable')+'</div>'
  +'<div class="wordgrammar"><b>Root / etymology:</b> '+esc(root||'No root information listed in the lexicon.')+'</div>'
  +'<div class="wordgrammar"><b>Deeper meaning:</b> '+esc(deeper||meaning||'No additional lexical detail listed.')+'</div></div>';
}
/* V4.61: choose key words by meaning, not a fixed count; longer passages naturally have more. */
function wordStudyIsKey(w){
 const grammar=String(w.grammar||'').toLowerCase().split(/\s*·\s*/)[0].trim();
 const gloss=normEnglish(w.gloss||w.verseWord||'');
 const strong=String(w.strong||'').toUpperCase();
 /* Negation, contrast, condition, and purpose can change the meaning of a whole verse. */
 if(/^(not|no|never|without|unless|if|because|therefore|lest|but|however|although|only|all|every|each|whoever|whosoever|nothing|neither|nor|rather|instead|even though|so that|in order to|whether|until|except)\b/.test(gloss))return true;
 if(/^(G3756|G3361|G1487|H3808|H369|H518)$/.test(strong))return true;
 /* Content words carry the central meaning; no quota is imposed. */
 if(/^(noun|verb|adjective|demonstrative)\b/.test(grammar))return true;
 if(/^adverb\b/.test(grammar))return !/^(now|then|also|there|here|again|indeed|thus|very|just)\b/.test(gloss);
 /* Most grammatical connectives and ordinary pronouns remain available on expansion. */
 if(/^(pronoun|relative pronoun)\b/.test(grammar))return /^(whoever|whomever|everyone|anyone|everybody|nobody|no one|nothing|all|each|myself|yourself|himself|herself|ourselves|themselves)\b/.test(gloss);
 if(/^preposition\b/.test(grammar))return /^(without|against|instead of|on behalf of|because of|according to|through)\b/.test(gloss);
 if(/^conjunction\b/.test(grammar))return /^(if|because|unless|but|however|although|so that|in order that|therefore|lest)\b/.test(gloss);
 /* Keep unclassified but substantive entries visible rather than silently dropping them. */
 if(!grammar||grammar==='hebrew word'||grammar==='word')return !!w.strong&&!/^(and|the|a|an|of|to|in|on|with|for|or|from|by|he|she|it)\b/.test(gloss);
 return false;
}

/* V4.62: tap an English verse word to explore its original-language context. */
function wordStudyTokens(text){
 const rx=/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
 return [...String(text||'').matchAll(rx)].map(m=>({text:m[0],start:m.index,end:m.index+m[0].length}));
}
function wordStudyWordStem(text){
 let w=normEnglish(text).replace(/[^a-z0-9]/g,'');
 if(w.length<5)return w;
 if(/ies$/.test(w))w=w.slice(0,-3)+'y';
 else if(/ing$/.test(w))w=w.slice(0,-3);
 else if(/ied$/.test(w))w=w.slice(0,-3)+'y';
 else if(/ed$/.test(w))w=w.slice(0,-2);
 else if(/es$/.test(w))w=w.slice(0,-2);
 else if(/s$/.test(w))w=w.slice(0,-1);
 return w.replace(/e$/,'');
}
function wordStudyGlossScore(token,gloss){
 const sought=normEnglish(token);if(!sought)return 0;
 const parts=wordStudyTokens(gloss).map(x=>normEnglish(x.text)).filter(Boolean);
 if(parts.includes(sought))return 100;
 const stem=wordStudyWordStem(sought);
 if(stem.length>=3&&parts.some(p=>wordStudyWordStem(p)===stem))return 75;
 /* The following are common English gloss correspondences, not a substitute for an interlinear alignment. */
 const aliases={
  whoever:['everyone','anyone','who'],anyone:['everyone','whoever'],believes:['believing','believe'],
  believed:['believe','believing'],his:['him','of him'],him:['his','of him'],
  heaven:['heavens'],heavens:['heaven'],eternal:['everlasting'],everlasting:['eternal'],
  give:['gave','given'],gave:['give','given'],wept:['weep'],weeps:['weep']
 };
 if((aliases[sought]||[]).some(a=>parts.includes(a)||parts.includes(wordStudyWordStem(a))))return 55;
 return 0;
}
function wordStudyFindAlignment(items,tap){
 const tokens=wordStudyTokens(currentPreciseText);
 const word=tokens[tap.index]?.text||tap.word||'';
 if(!items.length)return {index:0,approximate:true};
 const ratio=(tap.index+.5)/Math.max(1,tokens.length),isGreek=current.book>=40;
 let best=-Infinity,bestIndex=0,bestGloss=0;
 for(let i=0;i<items.length;i++){
  const item=items[i];
  const gloss=String(item.alignGloss||'');
  const score=wordStudyGlossScore(word,gloss);
  const distance=Math.abs((i+.5)/items.length-ratio);
  /* A match to the source's per-word translation outweighs English word-order differences. */
  const rank=score?score-distance*8:-100-distance*8;
  if(rank>best){best=rank;bestIndex=i;bestGloss=score}
 }
 if(bestGloss>=55){
  return {index:bestIndex,approximate:!isGreek||bestGloss<75};
 }
 /* If the English has no direct source gloss, make an explicitly approximate positional choice. */
 const nearest=Math.max(0,Math.min(items.length-1,Math.round(ratio*items.length-.5)));
 return {index:nearest,approximate:true};
}
function wordStudyLocationKey(x){return [x.book,x.chapter,x.verse].join(':')}
function wordStudyMarkTappedWords(){
 document.querySelectorAll('#preciseText .vs-tap-word').forEach(node=>{
  const row=node.closest('.verse-line');
  const selected=!!wordStudyTap&&row&&Number(row.dataset.verse)===wordStudyTap.verse
   &&current.book===wordStudyTap.book&&current.chapter===wordStudyTap.chapter
   &&Number(node.dataset.wordIndex)===wordStudyTap.index;
  node.classList.toggle('vs-tap-selected',selected);
  node.setAttribute('aria-pressed',String(selected));
 });
}
function wordStudyTapEnglish(x,index,word){
 wordStudyTap={book:Number(x.book),chapter:Number(x.chapter),verse:Number(x.verse),index,word};
 wordStudyFocusedIndex=null;wordStudyMode='focus';wordStudyScrollPending=true;
 const isCurrent=wordStudyLocationKey(x)===wordStudyLocationKey(current);
 if(!isCurrent){activateVisibleVerse(x.verse,true,false);alignSelectedVerse($('preciseText'),x.verse);return}
 wordStudyMarkTappedWords();
 const el=$('wordStudy'),saved=wordStudyLoaded;
 if(saved&&saved.key===wordStudyLocationKey(current))wordStudyRender(el,saved.items);
 else if(el)el.textContent='Finding the original-language word…';
}
function wordStudyMakeVerseClickable(txt,text,x){
 txt.textContent='';
 let pos=0;
 const parts=wordStudyTokens(text);
 parts.forEach((word,i)=>{
  if(word.start>pos)txt.appendChild(document.createTextNode(text.slice(pos,word.start)));
  const span=document.createElement('span');
  span.className='vs-tap-word';span.setAttribute('role','button');span.tabIndex=0;
  span.dataset.wordIndex=String(i);span.textContent=word.text;
  span.title='Study '+word.text+' in the original language';
  span.setAttribute('aria-label','Study word '+word.text);
  span.onclick=e=>{e.stopPropagation();wordStudyTapEnglish(x,i,word.text)};
  span.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();wordStudyTapEnglish(x,i,word.text)}};
  txt.appendChild(span);pos=word.end;
 });
 if(pos<text.length)txt.appendChild(document.createTextNode(text.slice(pos)));
 if(wordStudyTap&&wordStudyTap.book===x.book&&wordStudyTap.chapter===x.chapter&&wordStudyTap.verse===x.verse){
  const selected=txt.querySelector('[data-word-index="'+wordStudyTap.index+'"]');
  if(selected){selected.classList.add('vs-tap-selected');selected.setAttribute('aria-pressed','true')}
 }
}
function wordStudyRenderFocus(el,items){
 if(!wordStudyTap)return;
 if(wordStudyFocusedIndex==null){
  const match=wordStudyFindAlignment(items,wordStudyTap);
  wordStudyFocusedIndex=match.index;
 }
 const match=wordStudyFindAlignment(items,wordStudyTap);
 const i=Math.max(0,Math.min(items.length-1,wordStudyFocusedIndex));
 const approx=match.approximate;
 const start=Math.max(0,i-1),end=Math.min(items.length-1,i+1);
 const key=wordStudyTap.word||wordStudyTokens(currentPreciseText)[wordStudyTap.index]?.text||'';
 el.innerHTML='<div class="vs-word-focus-label">Tapped word: <b>'+esc(key)+'</b> · Original-language context</div>'
  +'<div class="vs-word-focus-nav" role="group" aria-label="Original-language word context"></div>'
  +'<div class="vs-word-focus-detail">'+wordStudyHtml(items[i])+'</div>'
  +(approx?'<div class="vs-word-focus-note">English and original-language words do not always correspond one-to-one. This is an approximate match; use the neighboring words to confirm the context.</div>':'')
  +'<div class="vs-word-focus-actions"></div>';
 const nav=el.querySelector('.vs-word-focus-nav');
 for(let p=start;p<=end;p++){
  const w=items[p],button=document.createElement('button');
  button.type='button';
  button.className='vs-word-neighbor'+(p===i?' active':'');
  button.textContent=w.original||w.lemma||w.strong||'Word';
  button.title=(p===i?'Selected word':p<i?'Previous word':'Next word')+' · '+(w.gloss||w.meaning||'');
  button.setAttribute('aria-label',(p===i?'Selected':p<i?'Previous':'Next')+' original word: '+(w.original||w.strong||''));
  button.setAttribute('aria-pressed',String(p===i));
  button.onclick=()=>{wordStudyFocusedIndex=p;wordStudyRender(el,items)};
  nav.appendChild(button);
 }
 const actions=el.querySelector('.vs-word-focus-actions');
 const all=document.createElement('button');all.type='button';all.className='vs-verse-tool';all.textContent='Show all words';
 all.onclick=()=>{wordStudyMode='all';wordStudyRender(el,items)};actions.appendChild(all);
 const back=document.createElement('button');back.type='button';back.className='vs-verse-tool';back.textContent='Return to key words';
 back.onclick=()=>{wordStudyTap=null;wordStudyFocusedIndex=null;wordStudyMode='key';wordStudyMarkTappedWords();wordStudyRender(el,items)};
 actions.appendChild(back);
 if(wordStudyScrollPending){
  wordStudyScrollPending=false;
  requestAnimationFrame(()=>el.closest('.wordstudy')?.scrollIntoView({behavior:'smooth',block:'start'}));
 }
}
function wordStudyRenderAll(el,items){
 el.innerHTML='<div class="small" style="margin:7px 0 8px">All original-language words in verse order ('+items.length+')</div>'
  +items.map(w=>wordStudyHtml(w)).join('');
 const controls=document.createElement('div');controls.className='vs-word-focus-actions';
 const back=document.createElement('button');back.type='button';back.className='vs-verse-tool';
 back.textContent=wordStudyTap?'Back to selected word':'Show key words';
 back.onclick=()=>{wordStudyMode=wordStudyTap?'focus':'key';wordStudyRender(el,items)};
 controls.appendChild(back);el.insertBefore(controls,el.firstChild);
}
function wordStudyRender(el,items){
 if(!items.length){el.innerHTML='<div class="small">No original-language words found for this verse.</div>';return}
 wordStudyLoaded={key:wordStudyLocationKey(current),items};
 if(wordStudyTap&&wordStudyLocationKey(wordStudyTap)===wordStudyLocationKey(current)&&wordStudyMode==='focus'){
  wordStudyRenderFocus(el,items);return;
 }
 if(wordStudyMode==='all'){wordStudyRenderAll(el,items);return}
 const chosen=items.map(wordStudyIsKey);
 if(!chosen.some(Boolean)){
  const candidates=items.map((w,i)=>({w,i})).filter(({w})=>w.strong&&!/^(article|conjunction|preposition|particle)\b/i.test(String(w.grammar||'')));
  if(candidates.length)candidates.forEach(({i})=>{chosen[i]=true});
  else items.forEach((w,i)=>{chosen[i]=!!w.strong});
  if(!chosen.some(Boolean))chosen[0]=true;
 }
 const shown=chosen.filter(Boolean).length,extra=items.length-shown;
 el.innerHTML='<div class="small" style="margin:7px 0 8px">Key words in verse order ('+shown+')</div>'
  +items.map((w,i)=>wordStudyHtml({...w,secondary:!chosen[i]})).join('');
 if(extra){
  const button=document.createElement('button');
  button.type='button';button.className='vs-verse-tool';
  button.style.margin='2px 0 8px';button.textContent='Show every word ('+extra+' more)';
  button.setAttribute('aria-expanded','false');
  button.onclick=()=>{
   const show=button.getAttribute('aria-expanded')!=='true';
   button.setAttribute('aria-expanded',String(show));
   button.textContent=show?'Show key words only':'Show every word ('+extra+' more)';
   el.querySelectorAll('.vs-word-secondary').forEach(row=>{row.hidden=!show});
  };
  el.insertBefore(button,el.querySelector('.wordrow'));
 }
}
async function loadWordStudy(x,revision=contextRevision){
 const el=$('wordStudy'),title=$('wordStudyTitle');if(!el||!title)return;
 const isNT=x.book>=40;title.textContent=isNT?'Word Study · Greek':'Word Study · Hebrew';
 el.textContent='Loading '+(isNT?'Greek':'Hebrew')+' word study…';
 function stillCurrent(){return contextIsCurrent(x,revision,el,'wordStudy')}
 try{
  if(isNT){
   const code=STEP_GREEK_BOOKS[x.book];
   const response=await fetch('https://raw.githubusercontent.com/metaxiamultimedia/scriptures-js-source-stepbible-tagnt-tr/main/data/stepbible-tagnt-tr/'+code+'/'+x.chapter+'/'+x.verse+'.json',{cache:'force-cache'});
   if(!response.ok)throw new Error('Greek source unavailable');
   const [data,lex]=await Promise.all([response.json(),greekLexicon()]);
   if(!stillCurrent())return;
   const rows=(data.words||[]).map((w,i)=>({w,i})).filter(x=>x.w&&x.w.text).sort((a,b)=>(Number(a.w.position)||a.i+1)-(Number(b.w.position)||b.i+1));
   const items=rows.map(({w})=>{
    const strong=cleanStrong(w),basic=cleanLexText(w.metadata?.gloss||w.metadata?.subMeaning||w.translation||''),context=cleanLexText(w.translation||''),original=cleanLexText(w.text||''),lemma=typeof w.lemma==='string'&&/[\u0370-\u03ff\u1f00-\u1fff]/u.test(w.lemma)?w.lemma:'',lexEntry=wordStudyIndexedGreekLex(lex,strong)||{};
    const meaning=lexEntry.definition||basic||context;
    const other=lexEntry.usage&&normEnglish(lexEntry.usage)!==normEnglish(meaning)&&lexEntry.usage.split(/[,;]/).length>1?'Other renderings: '+lexEntry.usage:'';
    return {original,lemma,strong,grammar:morphExplanation(w.morph),verseWord:wordStudyMatch(context||basic),gloss:context||basic,meaning,root:lexEntry.derivation,deeper:other||basic||meaning,alignGloss:context||basic,important:wordStudyGreekImportant(w)};
   });
   wordStudyRender(el,items);
  }else{
   const code=OSHB_BOOKS[x.book];
   const xml=await cachedSourceText('https://raw.githubusercontent.com/openscriptures/morphhb/master/wlc/'+code+'.xml','verse-study-hebrew-books-v420');
   const doc=new DOMParser().parseFromString(xml,'application/xml');
   const verse=[...doc.getElementsByTagNameNS('*','verse')].find(v=>v.getAttribute('osisID')===code+'.'+x.chapter+'.'+x.verse);
   if(!verse)throw new Error('Hebrew verse unavailable');
   const lexText=await cachedSourceText('https://raw.githubusercontent.com/openscriptures/HebrewLexicon/master/HebrewStrong.xml','verse-study-hebrew-lexicon-v420');
   const lexDoc=new DOMParser().parseFromString(lexText,'application/xml');
   if(!stillCurrent())return;
   const entries=new Map([...lexDoc.getElementsByTagNameNS('*','entry')].map(e=>[e.getAttribute('id'),e]));
   const items=[...verse.getElementsByTagNameNS('*','w')].map(node=>{
    const raw=node.textContent||'',lemma=node.getAttribute('lemma')||'',morph=node.getAttribute('morph')||'',strong=hebrewStrong(lemma),lexEntry=hebrewLexEntry(entries.get(strong));
    const uses=cleanLexText(lexEntry.usage||'');
    const cleanParts=raw.split('/').map(s=>s.trim()).filter(Boolean);
    return {original:raw.replaceAll('/',''),strong,grammar:wordStudyHebrewGrammar(morph),parts:cleanParts.length>1?cleanParts.join(' / '):'',verseWord:wordStudyMatch(uses.split(/[,;]/).slice(0,3).join(' ')),gloss:'',meaning:lexEntry.definition||uses,root:lexEntry.derivation,deeper:uses||lexEntry.definition,alignGloss:uses||lexEntry.definition,rtl:true,important:wordStudyHebrewImportant({morph,strong})};
   });
   wordStudyRender(el,items);
  }
 }catch(e){if(stillCurrent())el.innerHTML='<div class="small">Original-language word study could not load. The verse translations are unaffected.</div>'}
}
function loadBookmarks(){try{const a=JSON.parse(SAFE_STORAGE.getItem('verseStudy.bookmarks')||'[]');return Array.isArray(a)?a.filter(validLocation):[]}catch{return[]}}
function saveBookmarks(a){SAFE_STORAGE.setItem('verseStudy.bookmarks',JSON.stringify(a))}
function loadStudies(){try{const a=JSON.parse(SAFE_STORAGE.getItem('verseStudy.studies')||'[]');return Array.isArray(a)?a:[]}catch{return[]}}
function saveStudies(a){SAFE_STORAGE.setItem('verseStudy.studies',JSON.stringify(a))}
function loadStudyNotes(){try{const a=JSON.parse(SAFE_STORAGE.getItem('verseStudy.studyNotes')||'{}');return a&&typeof a==='object'&&!Array.isArray(a)?a:{}}catch{return{}}}
function saveStudyNotes(a){SAFE_STORAGE.setItem('verseStudy.studyNotes',JSON.stringify(a))}
function locationKey(x){return`${x.book}:${x.chapter}:${x.verse}`}
function isBookmarked(x=current){return loadBookmarks().some(b=>locationKey(b)===locationKey(x))}
function updateBookmarkUI(){const marked=isBookmarked(),count=loadBookmarks().length;const btn=$('bookmarkBtn');btn.classList.toggle('active',marked);btn.setAttribute('aria-pressed',String(marked));btn.setAttribute('aria-label',marked?`Remove bookmark for ${refOf()} (${count} saved)`:`Bookmark ${refOf()} (${count} saved)`);btn.title=marked?'Remove bookmark':'Bookmark this verse';window.VS_STUDIES?.refreshBookmarkMarkings(current)}
function toggleCurrentBookmark(){let a=loadBookmarks(),key=locationKey(current);a=a.some(b=>locationKey(b)===key)?a.filter(b=>locationKey(b)!==key):[...a,{...current}];saveBookmarks(a);updateBookmarkUI()}
function commentarySection(id,title,loading){return`<section class="group-section commentary-section"><div class="eyebrow" id="${id}Title">${title}</div><div id="${id}" class="commentary-body">${loading}</div></section>`}
function commentaryCard(id,title,loading){return`<article class="card nested-scroll-card"><div class="eyebrow" id="${id}Title">${title}</div><div id="${id}" class="commentary-body">${loading}</div></article>`}
function render(){
 clearTimeout(verseContextTimer);clearTimeout(aiContextTimer);
 contextRevision++;lastReadingAnchor=null;pendingScrollSource=null;
 if(scrollFrame){cancelAnimationFrame(scrollFrame);scrollFrame=0}
 currentPreciseText='';wordStudyLoaded=null;
 const ref=refOf();$('cur').textContent=ref;$('cur').setAttribute('aria-label','Choose verse, current '+ref);
 let html='<article class="card grouped-card translations-card">'
  +'<section class="group-section translation-section"><div class="eyebrow">Precise · '+esc(settings.precise)+'</div><div id="preciseText" class="note">Loading '+esc(settings.precise)+'…</div></section>'
  +'<section class="group-section translation-section"><div class="eyebrow">Loose · '+esc(settings.loose)+'</div><div id="looseText" class="note">Loading '+esc(settings.loose)+'…</div></section>'
  +'<section class="group-section translation-section"><div class="eyebrow">Paraphrase · '+esc(settings.paraphrase)+'</div><div id="paraphraseText" class="note">Loading '+esc(settings.paraphrase)+'…</div></section></article>'
  +'<article class="card wordstudy"><div class="eyebrow" id="wordStudyTitle">Word Study</div><div id="wordStudy" class="wordloading">Loading original-language word study…</div></article>';
 if(settings.showHenry||settings.showSda){
  html+='<article class="card grouped-card commentary-group">';
  if(settings.showHenry)html+=commentarySection('commonCommentary','Common Commentary · Matthew Henry Concise','Loading commentary…');
  if(settings.showSda)html+=commentarySection('sdaCommentary','SDA Commentary · SDA Bible Commentary','Loading SDA commentary…');
  html+='</article>';
 }
 if(settings.showAi)html+=commentaryCard('aiCommentary','AI Commentary','Generating AI commentary…');
 $('study').innerHTML=html;
 SAFE_STORAGE.setItem('verseStudy.lastLocation',JSON.stringify(current));
 updateBookmarkUI();
 const x={...current},revision=contextRevision;
 loadTranslations(x);
 if(settings.showHenry)loadHenry(x,revision);
 if(settings.showSda)loadSda(x,revision);
 if(settings.showAi)loadAI(x,revision);
}
function goTo(x,keepWordStudyFocus=false){
 if(!validLocation(x))return;
 infoClose();closeAll();
 const sameChapter=current.book===Number(x.book)&&current.chapter===Number(x.chapter);
 const existing=sameChapter?TRANSLATION_IDS.map(id=>$(id)).find(el=>translationRows(el).some(row=>Number(row.dataset.verse)===Number(x.verse))):null;
 if(existing){
  if(!keepWordStudyFocus){wordStudyTap=null;wordStudyFocusedIndex=null;wordStudyMode='key'}
  activateVisibleVerse(Number(x.verse),keepWordStudyFocus,false);
  synchronizeTranslations({verse:Number(x.verse),fraction:0.15},null);
  return;
 }
 if(!keepWordStudyFocus){wordStudyTap=null;wordStudyFocusedIndex=null;wordStudyMode='key'}
 current={book:Number(x.book),chapter:Number(x.chapter),verse:Number(x.verse)};
 render();
}
const BOOK_GROUPS={OT:[{title:'Law',ids:[1,2,3,4,5]},{title:'History & Wisdom',ids:[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22]},{title:'Prophets',ids:[23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39]}],NT:[{title:'Gospels & Acts',ids:[40,41,42,43,44]},{title:"Paul's Letters",ids:[45,46,47,48,49,50,51,52,53,54,55,56,57]},{title:'General & Revelation',ids:[58,59,60,61,62,63,64,65,66]}]};
function setMainTab(t){pickerTestament=t;$('otTab').classList.toggle('active',t==='OT');$('ntTab').classList.toggle('active',t==='NT');$('studiesTab').classList.toggle('active',t==='STUDIES');$('chapterScreen').style.display='none';$('verseScreen').style.display='none';$('studyDetailScreen').style.display='none';$('booksScreen').style.display='block';if(t==='STUDIES'){$('bookColumns').style.display='none';$('savedPickerSection').style.display='block';renderSavedPicker()}else{$('savedPickerSection').style.display='none';$('bookColumns').style.display='grid';renderBookColumns()}}
function renderBookColumns(){const box=$('bookColumns');box.innerHTML='';BOOK_GROUPS[pickerTestament].forEach(g=>{const col=document.createElement('section');col.className='booksection';const h=document.createElement('div');h.className='sectiontitle';h.textContent=g.title;col.appendChild(h);g.ids.forEach(id=>{const b=bookById(id),btn=document.createElement('button');btn.className='bookbtn';if(id===current.book)btn.classList.add('current');if(id===pickerBook)btn.classList.add('selected');btn.textContent=b.name;btn.onclick=()=>selectBookForChapters(id);col.appendChild(btn)});box.appendChild(col)})}
function selectBookForChapters(id){const b=bookById(id);if(!b)return;pickerBook=id;$('chapterHeading').textContent=b.name;$('chapterGrid').innerHTML='';for(let ch=1;ch<=b.chapters;ch++){const btn=document.createElement('button');btn.className='numbtn';btn.textContent=ch;if(id===current.book&&ch===current.chapter)btn.classList.add('current');btn.onclick=()=>openVerseScreen(id,ch);$('chapterGrid').appendChild(btn)}$('booksScreen').style.display='none';$('verseScreen').style.display='none';$('chapterScreen').style.display='block';$('pickerOverlay').scrollTop=0}
function renderBooks(){pickerBook=current.book;setMainTab(current.book<=39?'OT':'NT');$('pickerOverlay').scrollTop=0}
async function verseCount(book,chapter){let n=+SAFE_STORAGE.getItem(countKey(book,chapter));if(n>0)return n;const source=settings.precise==='CSB'?'CSB17':settings.precise,r=await fetch(`https://bolls.life/get-chapter/${source}/${book}/${chapter}/`,{cache:'no-store'});if(!r.ok)throw new Error();const j=await r.json();n=Array.isArray(j)?j.length:0;if(n)SAFE_STORAGE.setItem(countKey(book,chapter),String(n));return n}
async function openVerseScreen(book,chapter){pickerBook=book;pickerChapter=chapter;$('booksScreen').style.display='none';$('chapterScreen').style.display='none';$('verseScreen').style.display='block';$('pickerOverlay').scrollTop=0;$('verseHeading').textContent=`${bookById(book).name} ${chapter}`;$('verseGrid').innerHTML='';$('pickerLoading').textContent='Loading verses…';try{const n=await verseCount(book,chapter);$('pickerLoading').textContent='';for(let v=1;v<=n;v++){const b=document.createElement('button');b.className='numbtn';b.textContent=v;if(book===current.book&&chapter===current.chapter&&v===current.verse)b.classList.add('current');b.onclick=()=>goTo({book,chapter,verse:v});$('verseGrid').appendChild(b)}}catch{$('pickerLoading').textContent='Could not load verse list.'}}
function renderSavedPicker(){if(window.VS_STUDIES){window.VS_STUDIES.renderPicker();return}const box=$('savedPickerSection'),bookmarks=loadBookmarks(),studies=loadStudies();let h='<div class="saved-title">Saved Studies</div>';if(!studies.length)h+='<div class="saved-empty">Named studies will appear here.</div>';else h+=studies.map((st,i)=>`<div class="study-choice"><span></span><button class="study-open" data-open-study="${i}">${esc(st.name||'Untitled study')}</button><button class="saved-delete" data-delete-study="${i}">×</button></div>`).join('');h+='<div class="saved-title">Current Bookmarks</div>';if(!bookmarks.length)h+='<div class="saved-empty">No bookmarks saved yet.</div>';else{h+=bookmarks.map((b,i)=>`<div class="saved-row"><input type="checkbox" class="study-select" data-index="${i}"><button class="saved-link" data-bookmark="${i}">${esc(refOf(b))}</button><button class="saved-delete" data-delete-bookmark="${i}">×</button></div>`).join('');h+='<button class="save-study-btn" id="saveSelectedStudy">Save selected bookmarks as a study</button>'}box.innerHTML=h;box.querySelectorAll('[data-bookmark]').forEach(b=>b.onclick=()=>goTo(bookmarks[+b.dataset.bookmark]));box.querySelectorAll('[data-delete-bookmark]').forEach(b=>b.onclick=()=>{const a=loadBookmarks();a.splice(+b.dataset.deleteBookmark,1);saveBookmarks(a);renderSavedPicker();updateBookmarkUI()});box.querySelectorAll('[data-open-study]').forEach(b=>b.onclick=()=>showStudy(+b.dataset.openStudy));box.querySelectorAll('[data-delete-study]').forEach(b=>b.onclick=()=>{const a=loadStudies();a.splice(+b.dataset.deleteStudy,1);saveStudies(a);renderSavedPicker()});const sb=$('saveSelectedStudy');if(sb)sb.onclick=()=>{const picked=[...box.querySelectorAll('.study-select:checked')].map(c=>bookmarks[+c.dataset.index]).filter(Boolean);if(!picked.length)return alert('Select at least one bookmark first.');const name=(prompt('Name this study:')||'').trim();if(!name)return;const a=loadStudies();a.push({name,verses:picked.map(v=>({...v}))});saveStudies(a);renderSavedPicker()}}
function showStudy(i){const st=loadStudies()[i];if(!st)return;$('booksScreen').style.display='none';$('chapterScreen').style.display='none';$('verseScreen').style.display='none';$('studyDetailScreen').style.display='block';$('studyDetailTitle').textContent=st.name||'Study';$('studyDetailBody').innerHTML=(st.verses||[]).map((v,j)=>`<button class="study-verse" data-v="${j}">${esc(refOf(v))}</button>`).join('')||'<div class="saved-empty">This study has no verses.</div>';$('studyDetailBody').querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>goTo(st.verses[+b.dataset.v]))}
function openOverlay(id){$(id).classList.add('show');$(id).setAttribute('aria-hidden','false');document.body.style.overflow='hidden';history.pushState({vs:id},'')}
function closeAll(){cancelSearchRequest();['pickerOverlay','settingsOverlay','searchOverlay'].forEach(id=>{$(id).classList.remove('show');$(id).setAttribute('aria-hidden','true')});$('shareOverlay').classList.remove('show');$('booksScreen').style.display='block';$('chapterScreen').style.display='none';$('verseScreen').style.display='none';$('studyDetailScreen').style.display='none';document.body.style.overflow=''}
function exitOverlay(){if(history.state?.vs)history.back();else closeAll()}
window.addEventListener('popstate',closeAll);
$('cur').onclick=()=>{openOverlay('pickerOverlay');renderBooks()};$('closePicker').onclick=exitOverlay;$('backToBooks').onclick=()=>{$('chapterScreen').style.display='none';$('booksScreen').style.display='block';renderBookColumns();$('pickerOverlay').scrollTop=0};$('backToChapters').onclick=()=>{$('verseScreen').style.display='none';$('chapterScreen').style.display='block';$('pickerOverlay').scrollTop=0};$('closeStudyDetail').onclick=()=>{$('studyDetailScreen').style.display='none';$('booksScreen').style.display='block'};$('otTab').onclick=()=>setMainTab('OT');$('ntTab').onclick=()=>setMainTab('NT');$('studiesTab').onclick=()=>setMainTab('STUDIES');
$('openSettings').onclick=()=>{syncSettingsUI();openOverlay('settingsOverlay')};$('closeSettings').onclick=exitOverlay;

const SEARCH_PAGE_SIZE=25;
let searchTimer=null,searchController=null,searchGeneration=0,searchPage=0,searchTotal=0,searchQuery='',searchExactMode=false,searchShown=0,searchReturnScroll=0;
function cancelSearchRequest(){
 clearTimeout(searchTimer);
 searchTimer=null;
 searchGeneration++;
 if(searchController){searchController.abort();searchController=null}
}
function openSearch(){
 const returningToResults=$('searchResults').childElementCount>0;
 openOverlay('searchOverlay');
 requestAnimationFrame(()=>{
  if(returningToResults)$('searchResults').scrollTop=searchReturnScroll;
  else if(!$('searchInput').value.trim())$('searchInput').focus();
 });
}
function clearSearch(){
 cancelSearchRequest();
 $('searchInput').value='';
 $('searchExact').checked=false;
 $('searchResults').replaceChildren();
 $('searchStatus').textContent='Search for words or describe an idea to find related Bible verses.';
 $('searchMore').hidden=true;
 searchQuery='';searchExactMode=false;searchPage=0;searchTotal=0;searchShown=0;searchReturnScroll=0;
 $('searchResults').scrollTop=0;
 $('searchInput').focus();
}
function showSearchResult(x,text){
 const btn=document.createElement('button');
 btn.className='searchresult';
 btn.type='button';
 const ref=document.createElement('span');
 ref.className='searchref';
 ref.textContent=refOf(x);
 const body=document.createElement('span');
 body.className='searchverse';
 body.textContent=text;
 btn.append(ref,body);
 btn.onclick=()=>{searchReturnScroll=$('searchResults').scrollTop;goTo(x)};
 $('searchResults').appendChild(btn);
}
function searchReference(q){
 const match=q.match(/^(.+?)\s+(\d{1,3}):(\d{1,3})$/i);
 if(!match)return null;
 const key=match[1].trim().toLowerCase().replace(/\./g,'').replace(/\s+/g,' ');
 const book=REF_BOOK_ALIASES[key];
 const x={book,chapter:Number(match[2]),verse:Number(match[3])};
 return validLocation(x)?x:null;
}
async function runSearch(more=false){
 clearTimeout(searchTimer);
 searchTimer=null;
 const q=$('searchInput').value.trim();
 const exact=$('searchExact').checked;
 if(q.length<2){
  cancelSearchRequest();
  $('searchResults').replaceChildren();
  $('searchStatus').textContent='Enter at least two characters to search.';
  $('searchMore').hidden=true;
  return;
 }
 if(more&&(q!==searchQuery||exact!==searchExactMode))more=false;
 const page=more?searchPage+1:1;
 cancelSearchRequest();
 const generation=searchGeneration;
 searchController=new AbortController();
 $('searchMore').hidden=true;
 if(!more){
  $('searchResults').replaceChildren();
  searchShown=0;searchReturnScroll=0;
  $('searchResults').scrollTop=0;
  $('searchStatus').textContent='Searching…';
  const direct=searchReference(q);
  if(direct){
   searchQuery=q;searchExactMode=exact;searchPage=1;searchTotal=1;searchShown=1;
   showSearchResult(direct,'Open this passage in Verse Study');
   $('searchStatus').textContent='1 passage found';
   try{
    const hit=await publicVerse(settings.precise,direct);
    if(generation===searchGeneration){
     const line=$('searchResults').querySelector('.searchverse');
     if(line)line.textContent=hit.text;
    }
   }catch{}
   return;
  }
 }else $('searchStatus').textContent='Loading more results…';
 const source=settings.precise==='CSB'?'CSB17':settings.precise;
 const params=new URLSearchParams({search:q,page:String(page),limit:String(SEARCH_PAGE_SIZE)});
 if(exact)params.set('match_whole','true');
 try{
  const response=await fetch(`https://bolls.life/v2/find/${encodeURIComponent(source)}?${params.toString()}`,{cache:'no-store',signal:searchController.signal});
  if(!response.ok)throw new Error('Search request failed');
  const data=await response.json();
  if(generation!==searchGeneration)return;
  const rows=Array.isArray(data.results)?data.results:[];
  const total=Number(data.total);
  searchQuery=q;searchExactMode=exact;searchPage=page;
  searchTotal=Number.isFinite(total)?total:rows.length;
  let added=0;
  for(const row of rows){
   const x={book:Number(row.book),chapter:Number(row.chapter),verse:Number(row.verse)};
   if(!validLocation(x))continue;
   showSearchResult(x,htmlToText(row.text||''));
   added++;
  }
  searchShown+=added;
  $('searchStatus').textContent=searchShown? `Showing ${searchShown.toLocaleString()} of ${searchTotal.toLocaleString()} related verses · ${source}` : 'No verses found. Try different words or describe the thought another way.';
  $('searchMore').hidden=!rows.length||searchShown>=searchTotal||rows.length<SEARCH_PAGE_SIZE;
 }catch(err){
  if(generation!==searchGeneration||err?.name==='AbortError')return;
  $('searchStatus').textContent=more?'Could not load more results. Try again.':'Search is unavailable right now. Check your connection and try again.';
  $('searchMore').hidden=!more;
 }finally{
  if(generation===searchGeneration)searchController=null;
 }
}
function queueSearch(){
 cancelSearchRequest();
 $('searchMore').hidden=true;
 if($('searchInput').value.trim().length<2){
  $('searchResults').replaceChildren();
  $('searchStatus').textContent='Search for words or describe an idea to find related Bible verses.';
  return;
 }
 searchTimer=setTimeout(()=>runSearch(false),500);
}
$('openSearch').onclick=openSearch;
$('closeSearch').onclick=exitOverlay;
$('searchOverlay').onclick=e=>{if(e.target===$('searchOverlay'))exitOverlay()};
$('searchForm').onsubmit=e=>{e.preventDefault();runSearch(false)};
$('searchInput').oninput=queueSearch;
$('searchExact').onchange=()=>{if($('searchInput').value.trim().length>=2)runSearch(false)};
$('searchMore').onclick=()=>runSearch(true);
$('clearSearch').onclick=clearSearch;
$('searchResults').addEventListener('scroll',()=>{searchReturnScroll=$('searchResults').scrollTop},{passive:true});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('searchOverlay').classList.contains('show'))exitOverlay()});
function openShare(){$('shareOverlay').classList.add('show');$('shareOverlay').setAttribute('aria-hidden','false');$('shareStatus').textContent='';document.body.style.overflow='hidden'}function closeShare(){$('shareOverlay').classList.remove('show');$('shareOverlay').setAttribute('aria-hidden','true');document.body.style.overflow=''}
$('openShare').onclick=openShare;$('closeShare').onclick=closeShare;$('shareOverlay').onclick=e=>{if(e.target===$('shareOverlay'))closeShare()};async function copyShare(){try{await navigator.clipboard.writeText(SHARE_URL)}catch{}$('shareStatus').textContent='Link copied'}$('copyShare').onclick=copyShare;$('nativeShare').onclick=async()=>navigator.share?navigator.share({title:'Verse Study',url:SHARE_URL}).catch(()=>{}):copyShare();
$('bookmarkBtn').onclick=toggleCurrentBookmark;
async function previous(){if(current.verse>1)return goTo({...current,verse:current.verse-1});if(current.chapter>1){const ch=current.chapter-1,n=await verseCount(current.book,ch).catch(()=>1);return goTo({book:current.book,chapter:ch,verse:n||1})}if(current.book>1){const b=bookById(current.book-1),ch=b.chapters,n=await verseCount(b.id,ch).catch(()=>1);return goTo({book:b.id,chapter:ch,verse:n||1})}}
async function next(){const n=await verseCount(current.book,current.chapter).catch(()=>current.verse+1);if(current.verse<n)return goTo({...current,verse:current.verse+1});const b=bookById(current.book);if(current.chapter<b.chapters)return goTo({book:current.book,chapter:current.chapter+1,verse:1});if(current.book<66)return goTo({book:current.book+1,chapter:1,verse:1})}
$('prev').onclick=previous;$('next').onclick=next;
let sx=0,sy=0,st=0,overlaySwipe=false;document.addEventListener('touchstart',e=>{if(e.touches.length!==1)return;sx=e.touches[0].clientX;sy=e.touches[0].clientY;st=Date.now();overlaySwipe=!!e.target.closest('.overlay.show,.shareoverlay.show,.searchoverlay.show')},{passive:true});document.addEventListener('touchend',e=>{if(!st||e.changedTouches.length!==1)return;const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy,dt=Date.now()-st;st=0;if(dt>900||Math.abs(dx)<65||Math.abs(dx)<Math.abs(dy)*1.25)return;if(overlaySwipe){if(dx>0)exitOverlay();return}if(e.target.closest('input,select,textarea,.commentary-body'))return;const verseScroller=e.target.closest('.translation-scroll');if(verseScroller&&activeTopicSection&&activeTopicSection.book===current.book&&activeTopicSection.chapter===current.chapter){if(dx<0&&activeTopicSection.nextStart)return goTo({...current,verse:activeTopicSection.nextStart});if(dx>0&&activeTopicSection.prevStart)return goTo({...current,verse:activeTopicSection.prevStart})}if(dx<0)next();else previous()},{passive:true});
window.VS_STUDIES?.connect({bookByName:n=>BOOKS.find(b=>b.name.toLowerCase()===String(n).trim().toLowerCase()),isValidLocation:validLocation,refOf,loadStudies,saveStudies,loadStudyNotes,saveStudyNotes,loadBookmarks,saveBookmarks,updateBookmarkUI,goTo,render,current:()=>current,bookById,infoShow,infoClose,getChapter,chapterRows,cleanBibleText,settings:()=>settings});
async function init(){syncSettingsUI();await refreshTcwStatus();render();if('serviceWorker'in navigator&&location.protocol==='https:'){try{const r=await navigator.serviceWorker.register('./sw.js?v=469');r.update()}catch{}}}
init();
})();