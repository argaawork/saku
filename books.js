const driveFiles='https://www.googleapis.com/drive/v3/files/'
const sheetFiles='https://sheets.googleapis.com/v4/spreadsheets'
function renderBook(){
 const bar=$('#book')
 if(!session?.ready){bar.innerHTML='';return}
 bar.innerHTML=`<div><b>${esc(session.name)}</b><small>${session.own?'Buku pribadi':'Dibagikan oleh '+esc(session.holder)}</small></div>
 <button onclick="switchBook()">Ganti buku</button>
 ${session.own?'<button onclick="manageAccess()">Kelola akses</button>':''}`
}
function clearBook(){
 const {email,token}=session
 session={email,token}
 rows=[];page=0;period=current
 if(dialog.open)dialog.close()
 form.innerHTML=''
 notice('Pilih buku pribadi atau buku yang dibagikan kepada Anda.')
}
function switchBook(){
 if(!session?.ready||busy)return
 clearBook()
 listBooks()
}
function newBook(){
 if(!session||session.ready)return
 if(busy)return notice('Tunggu proses sebelumnya selesai, lalu coba lagi.')
 const owner=session
 modal('Buat buku pribadi',`
 <label>Nama buku<input name="bookName" required maxlength="100" autofocus value="Saku · ${esc(owner.email.split('@')[0])}"></label>
 <p>Saku akan membuat satu spreadsheet baru di Google Drive Anda.</p>
 <button type="submit" class="primary">Buat buku</button>`,async ({bookName})=>{
  if(!bookName.trim())throw Error('Masukkan nama buku.')
  const button=form.querySelector('[type=submit]')
  button.textContent='Membuat buku…'
  try{await createBook(owner,bookName.trim())}
  finally{button.textContent='Buat buku'}
 })
}
async function createBook(owner,name){
 if(!owner||owner!==session||owner.ready||busy)throw Error('Periksa sesi akun dan coba lagi.')
 busy=true
 try{
 const sheet=await requestGoogle(owner,sheetFiles,{
   properties:{title:name},sheets:[{properties:{title:'SakuLog'},data:[{
    rowData:[{values:columns.map(stringValue=>({userEnteredValue:{stringValue}}))}]
   }]}]
 })
 try{await openBook(owner,sheet.spreadsheetId)}
 catch(e){
  if(owner===session)notice('Buku sudah dibuat. Klik Buka buku untuk memilihnya. '+e.message)
 }
 }catch(e){throw Error(e.message+' Periksa Google Drive sebelum membuat buku lagi.')}
 finally{busy=false}
}
async function fileInfo(owner,id){
 return requestGoogle(owner,driveFiles+id+'?fields=name,ownedByMe,owners(emailAddress),capabilities(canEdit,canShare),writersCanShare,permissions(id,type,role,emailAddress)')
}
async function openBook(owner,id){
 if(!/^[a-zA-Z0-9_-]+$/.test(id))throw Error('ID file tidak valid.')
 notice('Memeriksa izin dan tab SakuLog…')
 const info=await fileInfo(owner,id)
 if(!info.capabilities?.canEdit)throw Error('Akun ini perlu izin Editor.')
 if(!info.owners?.length)throw Error('Gunakan buku di Drive pribadi.')
 Object.assign(owner,{id,name:info.name,own:info.ownedByMe===true,holder:info.owners[0].emailAddress,url:sheetFiles+'/'+id+'/values/SakuLog'})
 let values=await readLog(owner)
 if(!values.length){
  if(!owner.own)throw Error('Minta pemilik menyiapkan buku ini lebih dulu.')
  if(!confirm('Siapkan tab kosong SakuLog pada '+info.name+'?'))return notice('Pilih buku untuk melanjutkan.')
  await appendLog(owner,columns)
  values=await readLog(owner)
 }
 applyLog(owner,values)
}
async function accessInfo(owner){
 if(!owner?.ready||!owner.own||session!==owner)throw Error('Hanya pemilik buku yang dapat mengatur akses.')
 const info=await fileInfo(owner,owner.id)
 if(!info.ownedByMe||!info.capabilities?.canShare||!info.permissions)throw Error('Izin pemilik tidak tersedia.')
 return info
}
async function grantAccess(owner,email){
 const info=await accessInfo(owner)
 email=email.trim().toLowerCase()
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))throw Error('Masukkan alamat email Google.')
 if(info.permissions.some(p=>p.emailAddress?.toLowerCase()===email))throw Error('Akun sudah memiliki akses. Periksa izin di Google Drive.')
 if(!confirm('Beri '+email+' izin melihat, mengunduh, menambah, mengedit dan menghapus data di seluruh file '+info.name+'? Hanya pemilik yang boleh membagikan file.'))throw Error('Pemberian akses dibatalkan.')
 if(info.writersCanShare!==false){
  await requestGoogle(owner,driveFiles+owner.id,{writersCanShare:false},'PATCH')
 }
 await requestGoogle(owner,driveFiles+owner.id+'/permissions?sendNotificationEmail=false',{type:'user',role:'writer',emailAddress:email})
}
async function removeAccess(owner,id){
 const info=await accessInfo(owner)
 const person=info.permissions.find(p=>p.id===id&&p.type==='user'&&p.role==='writer')
 if(!person)throw Error('Izin tidak ditemukan. Periksa Google Drive.')
 if(!confirm('Cabut akses '+person.emailAddress+' dari '+info.name+'? Salinan yang sudah diunduh tetap ada.'))return
 await requestGoogle(owner,driveFiles+owner.id+'/permissions/'+encodeURIComponent(id),undefined,'DELETE')
}
async function manageAccess(){
 if(busy||!session?.own)return
 const owner=session
 busy=true
 try{
 const info=await accessInfo(owner)
 const people=info.permissions.filter(p=>p.type==='user'&&p.role==='writer')
 const others=info.permissions.some(p=>p.type!=='user'||!['writer','owner'].includes(p.role))
 modal('Kelola akses',`<b>${esc(info.name)}</b>
 <p>Editor bisa mengubah dan menghapus semua transaksi. Untuk saling mengontrol, masing-masing pemilik perlu memberi akses.</p>
 ${others?'<p class="minus">Ada izin lain di Google Drive. Periksa pengaturan Bagikan pada file ini.</p>':''}
 ${people.map((p,i)=>`<div class="row"><p>${esc(p.emailAddress)}</p><button type="button" data-revoke="${i}">Cabut</button></div>`).join('')||'<p>Belum ada editor langsung.</p>'}
 <label>Email akun Google<input type="email" name="email" required></label>
 <button class="primary" type="submit">Beri akses editor</button>`,async data=>{
  if(busy)throw Error('Tunggu sebentar.')
  busy=true
  try{await grantAccess(owner,data.email);notice('Akses diberikan. Penerima bisa memilih buku ini di Google Drive.')}
  finally{busy=false}
 })
 for(const button of form.querySelectorAll('[data-revoke]')){
  button.onclick=async()=>{
   if(busy)return
   busy=true
   try{await removeAccess(owner,people[button.dataset.revoke].id);dialog.close()}
   catch(e){if(dialog.open)form.querySelector('[role=alert]').textContent=e.message}
   finally{busy=false}
  }
 }
 }catch(e){if(session===owner)notice(e.message)}
 finally{busy=false}
}
