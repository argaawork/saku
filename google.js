// OAuth access stays in this tab's memory. Drive permissions govern access.
const driveScope='https://www.googleapis.com/auth/drive.file'
const columns=['Perubahan','ID','Versi awal','Aksi','Tanggal','Transaksi','Nominal','Kategori','Sumber','Tenor','Dibayar','Oleh','Waktu']
let googleReady=false, busy=false, expiry, loginMessage=''
function showLogin(){
 $('nav').innerHTML=''
 $('#toolbar').innerHTML=''
 $('#sync').textContent=''
 const action=session?'Buka buku':'Masuk dengan Google'
 $('#content').innerHTML=`<section class="login">
 <h1>Buku keuangan</h1>
 <p>${session?esc(session.email):'Masuk untuk membuka buku pribadi atau buku yang dibagikan kepada Anda.'}</p>
 <button class="primary" onclick="${session?'listBooks':'loginGoogle'}()" ${googleReady?'':'disabled'}>${action}</button>
 ${session?'<button onclick="newBook()">Buat buku pribadi</button>':''}
 <p role="status">${esc(loginMessage)}</p>
 ${session?'<button class="link" onclick="logoutGoogle()">Ganti akun</button>':''}</section>`
}
function notice(message){
 loginMessage=message
 if(session?.ready)$('#sync').textContent=message
 else render()
}
function loadSDK(src){
 return new Promise((resolve,reject)=>{
 const script=document.createElement('script')
 script.src=src;script.onload=resolve;script.onerror=reject
 document.head.append(script)
 })
}
async function initGoogle(){
 if(!googleConfig.clientId.endsWith('.apps.googleusercontent.com')||!/^\d+$/.test(googleConfig.projectNumber))
 return notice('Login belum dikonfigurasi. Pemilik perlu mengisi config.js sesuai README.')
 notice('Menyiapkan login Google…')
 try{
 await loadSDK('https://accounts.google.com/gsi/client')
 googleReady=true
 notice('')
 }catch{notice('Layanan login tidak termuat. Periksa koneksi dan muat ulang halaman.')}
 setInterval(()=>{if(!document.hidden)syncGoogle()},30000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncGoogle()})
}
function logoutGoogle(message=''){
 clearTimeout(expiry)
 session=null;rows=[];page=0;period=current
 form.innerHTML=""
 if(dialog.open)dialog.close()
 loginMessage=typeof message==='string'?message:''
 render()
}
function loginGoogle(){
 if(!googleReady||session||busy)return
 busy=true
 const fail=()=>{busy=false;notice('Login dibatalkan atau gagal. Izinkan pop-up dan coba lagi.')}
 try{
 google.accounts.oauth2.initTokenClient({
 client_id:googleConfig.clientId,scope:driveScope,include_granted_scopes:false,
 error_callback:fail,
 callback:async response=>{
 if(!response.access_token)return fail()
 try{
 const owner={token:response.access_token}
 session=owner
 expiry=setTimeout(()=>logoutGoogle('Sesi berakhir. Silakan masuk lagi.'),response.expires_in*1000)
 const info=await requestGoogle(owner,'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')
 owner.email=info.user.emailAddress
 if(!owner.email)throw Error('Identitas Google tidak tersedia.')
 notice('Buat buku pribadi atau pilih file Saku milik Anda maupun yang dibagikan kepada Anda.')
 }catch(e){logoutGoogle(e.message)}
 finally{busy=false}
 }
 }).requestAccessToken({prompt:'select_account'})
 }catch{fail()}
}
async function requestGoogle(owner,url,body,method=body?'POST':'GET'){
 if(!owner||session!==owner)throw Error('Sesi berubah.')
 const headers={Authorization:'Bearer '+owner.token}
 if(body)headers['Content-Type']='application/json'
 const response=await fetch(url,{method,headers,body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(20000)})
 if(session!==owner)throw Error('Sesi berubah.')
 if(response.status===401){logoutGoogle('Sesi berakhir. Masuk kembali.');throw Error('Sesi berakhir.')}
 if(owner.ready&&[403,404].includes(response.status)&&url.startsWith(owner.url)){
  clearBook()
  throw Error('Akses buku gagal. Periksa izin di Google Drive lalu buka kembali.')
 }
 if(!response.ok)throw Error(response.status===400?'Periksa tab SakuLog dan struktur spreadsheet.':response.status===429?'Batas permintaan tercapai. Tunggu satu menit.':'Akses gagal. Periksa izin Editor dan konfigurasi API.')
 if(response.status===204)return
 const result=await response.json()
 if(session!==owner)throw Error('Sesi berubah.')
 return result
}
async function listBooks(){
 if(!session||session.ready||busy)return
 const owner=session
 busy=true
 try{
  notice('Memuat buku dari Google Drive…')
  const files=[]
  const query=new URLSearchParams({q:"trashed=false and mimeType='application/vnd.google-apps.spreadsheet'",fields:'nextPageToken,files(id,name,ownedByMe,owners(emailAddress))',orderBy:'modifiedTime desc',pageSize:'100'})
  let data
  do{
   data=await requestGoogle(owner,'https://www.googleapis.com/drive/v3/files?'+query)
   files.push(...(data.files||[]))
   if(data.nextPageToken)query.set('pageToken',data.nextPageToken)
  }while(data.nextPageToken)
  notice('Pilih buku yang sudah diizinkan untuk Saku.')
  modal('Buka buku',`
   ${files.length?'<label>Buku yang tersedia<select name="book">'+files.map((f,i)=>'<option value="'+i+'">'+esc(f.name)+' · '+(f.ownedByMe?'Pribadi':esc(f.owners?.[0]?.emailAddress||'Dibagikan'))+'</option>').join('')+'</select></label><button class="primary" type="submit">Buka</button>':'<p>Belum ada buku yang dapat dibuka. Tutup jendela ini untuk membuat buku pribadi.</p>'}
   <details><summary>Buku belum muncul?</summary>
   <p>Pastikan pemilik memberi akses Editor. Untuk mengizinkan file lain lewat Google Picker, masukkan key browser khusus Picker. Key hanya dipakai di tab ini.</p>
   <label>Key Google Picker<input type="password" autocomplete="off" id="browserKey"></label>
   <button type="button" id="chooseFile">Pilih dari Drive</button></details>`,async ({book})=>{
    if(busy||!files[book])return
    busy=true
    try{await openBook(owner,files[book].id)}
    finally{busy=false}
  })
  $('#chooseFile').onclick=async()=>{
   const key=$('#browserKey').value.trim()
   if(!/^AIza[\w-]{35}$/.test(key)){form.querySelector('[role=alert]').textContent='Periksa key Google Picker.';return}
   $('#browserKey').value=''
   dialog.close()
   try{
    if(!window.gapi)await loadSDK('https://apis.google.com/js/api.js')
 await new Promise((resolve,reject)=>gapi.load('picker',{callback:resolve,onerror:reject,timeout:15000,ontimeout:reject}))
    if(session===owner)pickBook(key)
   }catch{notice('Google Picker gagal dimuat. Coba lagi.')}
  }
 }catch(e){if(session===owner)notice(e.message)}
 finally{busy=false}
}
function pickBook(key){
 if(!session||session.ready||busy)return
 const owner=session
 const view=new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS)
 view.setMimeTypes('application/vnd.google-apps.spreadsheet')
 const picker=new google.picker.PickerBuilder().addView(view)
 .setAppId(googleConfig.projectNumber).setDeveloperKey(key)
 .setOAuthToken(owner.token).setTitle('Pilih buku keuangan')
 .setCallback(async result=>{
 if(result.action!==google.picker.Action.PICKED||session!==owner||busy)return
 busy=true
 try{
 const file=result.docs[0]
 if(!/^[a-zA-Z0-9_-]+$/.test(file.id))throw Error('File tidak dikenali.')
 await openBook(owner,file.id)
 }catch(e){if(session===owner)notice(e.message)}
 finally{busy=false}
 }).build()
 picker.setVisible(true)
}
async function readLog(owner){
 const data=await requestGoogle(owner,owner.url+'!A:N?valueRenderOption=FORMULA')
 return data.values||[]
}
function appendLog(owner,row){
 return requestGoogle(owner,owner.url+'!A:M:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',{values:[row]})
}
// Append instead of overwriting row numbers. For competing edits the first
// matching version wins. A retry of the same change cannot apply twice.
function replay(values){
 const book=new Map(),accepted=new Set()
 const invalid=()=>{throw Error('Format SakuLog tidak sesuai. Periksa header dan riwayat perubahan.')}
 if(!values.length||JSON.stringify(values[0].slice(0,13))!==JSON.stringify(columns))invalid()
 for(const line of values.slice(1)){
 if(JSON.stringify(line)===JSON.stringify(columns))continue
 const [event,id,base,action,date,title,amount,category,source,terms,paid,editor,at]=line
 if(![event,id,editor,at].every(v=>typeof v==='string'&&v.length>0)||!Number.isInteger(base)||base<0)invalid()
 const old=book.get(id)
 if(accepted.has(event)||old?.deleted||(old?.version||0)!==base)continue
 if(action==='hapus'&&old)book.set(id,{deleted:true})
 else{
 if(action!=='simpan'||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||
 new Date(date).toISOString().slice(0,10)!==date||typeof title!=='string'||!title.trim()||title.length>90||
 !Number.isSafeInteger(amount)||amount<1||amount>999999999999||![...cats,'Pemasukan'].includes(category)||
 !sources.includes(source)||!Number.isInteger(terms)||terms<1||terms>600||!Number.isInteger(paid)||paid<0||paid>terms||
 (source!==sources[3]&&terms!==1)||(source===sources[0]&&paid!==0)||(category==='Pemasukan'&&source!==sources[0]))invalid()
 book.set(id,{id,version:base+1,date,title,amount,category,source,terms,paid,author:old?.author||editor,editor,at})
 }
 accepted.add(event)
 }
 return {entries:[...book.values()].filter(r=>!r.deleted).reverse(),accepted}
}
function applyLog(owner,values){
 if(session!==owner)throw Error('Sesi berubah.')
 const saved=readPayday(values)
 const state=replay(values)
 if(!owner.ready||saved!==payday){
  payday=saved
  period=salaryMonth(today())
 }
 rows=state.entries;sortRows();owner.ready=true
 render()
 notice(owner.name+' · Diperbarui '+new Date().toLocaleTimeString('id-ID'))
 return state.accepted
}
async function syncGoogle(){
 if(!session?.ready||busy||dialog.open)return
 const owner=session
 busy=true
 try{
 const values=await readLog(owner)
 if(!dialog.open&&owner.ready)applyLog(owner,values)
 }catch(e){if(session===owner)notice('Data belum diperbarui. '+e.message)}
 finally{busy=false}
}
async function saveGoogle(r,data,draftId){
 if(busy||!session?.ready)throw Error('Tunggu sinkronisasi selesai lalu coba lagi.')
 const owner=session,event=crypto.randomUUID(),id=r.id||draftId
 const change=data?[data.date,data.title,data.amount,data.category,data.source,data.terms,data.paid]:Array(7).fill('')
 const line=[event,id,r.version||0,data?'simpan':'hapus',...change,owner.email,new Date().toISOString()]
 busy=true
 let sent=false
 try{
 const values=await readLog(owner)
 const before=replay(values).entries.find(item=>item.id===id)
 if(before?.version!==r.version){
 applyLog(owner,values)
 throw Error('Catatan sudah berubah. Tutup formulir dan periksa data terbaru.')
 }
 sent=true
 await appendLog(owner,line)
 const accepted=applyLog(owner,await readLog(owner))
 sent=false
 if(!accepted.has(event))throw Error('Pengguna lain mengubah catatan ini lebih dulu. Buka ulang transaksi.')
 }catch(e){
 if(sent)throw Error('Penyimpanan belum terkonfirmasi. Periksa transaksi sebelum mencoba lagi.')
 throw e
 }finally{busy=false}
}

function readPayday(values){
 const cell=values[0]?.[13]
 return /^SakuPayday=([1-9]|[12][0-9]|3[01])$/.test(cell)?Number(cell.split('=')[1]):31
}
async function savePayday(owner,day){
 if(!owner?.ready||!owner.own||session!==owner)throw Error('Hanya pemilik buku yang dapat mengubah tanggal gajian.')
 if(!Number.isInteger(day)||day<1||day>31)throw Error('Pilih tanggal 1–31.')
 if(busy)throw Error('Tunggu sinkronisasi selesai lalu coba lagi.')
 busy=true
 try{
  const info=await fileInfo(owner,owner.id)
  if(!info.ownedByMe)throw Error('Izin pemilik diperlukan.')
  const values=await readLog(owner)
  replay(values)
  const cell=values[0][13]
  if(cell!=null&&cell!==''&&cell!=='SakuPayday='+readPayday(values))throw Error('Sel N1 di SakuLog sudah terisi data lain. Tidak ada perubahan.')
  if(readPayday(values)!==payday)throw Error('Pengaturan berubah di perangkat lain. Tutup formulir lalu tunggu sinkronisasi.')
  await requestGoogle(owner,owner.url+'!N1?valueInputOption=RAW',{values:[['SakuPayday='+day]]},'PUT')
  notice('Tanggal gajian tersimpan untuk '+owner.name)
 }finally{busy=false}
}
