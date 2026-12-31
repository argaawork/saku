const $=s=>document.querySelector(s), money=n=>'Rp'+n.toLocaleString('id-ID'), pad=n=>String(n).padStart(2,'0')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const paths={
 wallet:'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12q0 2 2 2h15V8m0 4h-5v4h5',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 swap:'M3 7h18l-4-4M21 17H3l4 4',card:'M2 5h20v14H2zM2 10h20M6 15h4',
 report:'M4 3h16v18H4zM8 16v-3m4 3V8m4 8v-6',down:'M6 9l6 6 6-6',
 calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 11h18',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',add:'M12 4v16M4 12h16',
 income:'M18 6 6 18M6 7v11h11',expense:'M6 18 18 6M7 6h11v11',right:'M5 12h14m-5-5 5 5-5 5'}
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const cats=['Primer','Sekunder','Tersier','Infaq'],sources=['Utama','Later · Harian','Later · Belanja','Later · Cicilan']
const colors=['#008879','#f6aa46','#8a82df','#ef826e'],green='#089785',orange='#f38a61'
const months='Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(' ')
// Periods are named for the month in which they end.
let payday=location.protocol==='file:'?Number(localStorage.sakuPayday):31
if(!Number.isInteger(payday)||payday<1||payday>31)payday=31
const payLabel=day=>day===31?'Akhir bulan':'Tanggal '+day
function boundary(month,day){
 const y=+month.slice(0,4),m=+month.slice(5)
 return month+'-'+pad(Math.min(day,new Date(Date.UTC(y,m,0)).getUTCDate()))
}
function shiftDay(iso,days){
 const date=new Date(iso+'T00:00:00Z')
 date.setUTCDate(date.getUTCDate()+days)
 return date.toISOString().split('T')[0]
}
function salaryMonth(date,day=payday){
 const month=date.slice(0,7)
 if(day===1||date<boundary(month,day))return month
 return new Date(Date.UTC(+month.slice(0,4),+month.slice(5),1)).toISOString().slice(0,7)
}
function today(){
 const d=new Date()
 return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
}
const current=salaryMonth(today()),year=+current.slice(0,4)
function bounds(key,day=payday){
 const first=key.length===4?key+'-01':key
 const last=key.length===4?key+'-12':key
 const previous=shiftDay(first+'-01',-1).slice(0,7)
 const start=day===1?first+'-01':boundary(previous,day)
 const end=day===1?boundary(last,31):shiftDay(boundary(last,day),-1)
 return {start,end,lastDay:1+(Date.parse(end)-Date.parse(start))/86400000}
}
function rangeText(key=period,day=payday){
 const {start,end}=bounds(key,day)
 const fmt=d=>+d.slice(8)+' '+months[+d.slice(5,7)-1].slice(0,3)+' '+d.slice(0,4)
 return fmt(start)+' – '+fmt(end)
}
function paydaySettings(){
 if(cloud&&!session?.own)return
 modal('Tanggal gajian',`
 <label>Gajian setiap<select name="day">${Array.from({length:31},(_,i)=>31-i).map(n=>`<option value="${n}" ${n===payday?'selected':''}>${payLabel(n)}</option>`).join('')}</select></label>
 <b id="preview"></b>
 <p>Periode dimulai pada hari gajian. Jika tanggalnya tidak ada, Saku memakai hari terakhir bulan itu.</p>
 <p>Semua laporan buku ini, termasuk periode lama, akan dihitung ulang. Tanggal transaksi tetap sama.</p>
 <button type="submit" class="primary">Simpan pengaturan</button>`,async ({day})=>{
  const next=Number(day)
  if(next===payday)return
  if(cloud)await savePayday(session,next)
  else localStorage.sakuPayday=String(next)
  payday=next
  period=salaryMonth(today())
 })
 const select=form.elements.day
 select.onchange=()=>$('#preview').textContent='Periode saat ini · '+rangeText(salaryMonth(today(),+select.value),+select.value)
 select.onchange()
}
function defaultDate(){
 const date=today()
 return salaryMonth(date).startsWith(period)?date:bounds(period).start
}
function chartGroups(items){
 const annual=period.length===4
 const {start,lastDay}=bounds(period)
 const groups=Array.from({length:annual?12:Math.ceil(lastDay/7)},()=>[])
 for(const r of items){
  const index=annual?+salaryMonth(r.date).slice(5)-1:Math.floor((Date.parse(r.date)-Date.parse(start))/604800000)
  groups[index].push(r)
 }
 return groups
}
const pages=['Dashboard','Transaksi','Later','Laporan'], cloud=location.protocol!=='file:'
let period=current,page=0,rows=[],session=null,demo=!cloud&&!localStorage.sakuData
const dialog=$('dialog'),form=$('form')
$('#close').onclick=()=>{if(!busy)dialog.close()}
dialog.oncancel=e=>{if(busy)e.preventDefault()}
$('#brand').insertAdjacentHTML('afterbegin',icon('wallet'))
const sample=[[28,'Belanja bulanan',650,0,2],[27,'Makan siang',75,0,1],[26,'Proyek desain',1500],[25,'Cicilan laptop',1800,1,3],[23,'Infaq Jumat',350,3],[22,'Transportasi',420,0],[19,'Bonus',1200],[18,'Kebutuhan dapur',860,0],[16,'Nonton bioskop',220,2],[13,'Belanja pakaian',480,1,2],[12,'Freelance',2300],[9,'Kopi dan camilan',165,2],[8,'Listrik dan air',580,0],[5,'Sewa rumah',2100,0],[3,'Gaji bulanan',6500],[2,'Paket internet',250,0]].map(([day,title,n,c,s=0],i)=>({id:i,date:shiftDay(bounds(current).start,day-1),title,amount:n*1000,category:cats[c]||'Pemasukan',source:sources[s],terms:s===3?6:1,paid:s===3?1:0,author:i%2?'Arga':'Dina'}))
const sum=a=>a.reduce((v,r)=>v+r.amount,0),income=r=>r.category==='Pemasukan',later=r=>r.source!==sources[0]
const remaining=r=>later(r)?r.amount-Math.floor(r.amount*r.paid/r.terms):0
const selected=()=>rows.filter(r=>salaryMonth(r.date).startsWith(period))
const label=()=>period.length===4?'Tahun '+period:months[+period.slice(5)-1]+' '+period.slice(0,4)
const dot=(c,t)=>`<span><i style="--c:${c}"></i>${t}</span>`
function go(p){page=p;render()}
function render(){
 if(cloud&&session&&!session.email)return
 if(cloud)renderBook()
 $('nav').innerHTML=pages.map((p,i)=>`<button class="${page===i?'active':''}" onclick="go(${i})">${icon(['grid','swap','card','report'][i])}${p}</button>`).join('')
 $('#account').innerHTML='<span class="avatar">'+(cloud?esc(session?.email[0].toUpperCase()||'?'):'A')+'</span>'+ (cloud?(session?'Akun':'Masuk'):demo?'Mode contoh':'Data lokal')+icon('down')
 if(cloud&&!session?.ready){showLogin();return}
 const years=[...new Set([...Array.from({length:12},(_,i)=>String(year+1-i)),...rows.map(r=>salaryMonth(r.date).slice(0,4)),period.slice(0,4)])].sort().reverse()
 $('#toolbar').innerHTML=`<h1>${['Ringkasan keuangan','Semua transaksi','Tagihan Later','Laporan keuangan'][page]}</h1><div class="actions">
 <label class="period row" style="background:white;border:1px solid #d8e2e4;border-radius:9px;padding:10px 12px;font-weight:600">${icon('calendar')}${label()}${icon('down')}<select aria-label="Periode" onchange="period=this.value;render()">${years.map(y=>[y,...months.map((_,i)=>y+'-'+pad(i+1))].map(v=>`<option value="${v}" ${v===period?'selected':''}>${v.length===4?'Semua bulan':months[+v.slice(5)-1]} ${y}</option>`).join('')).join('')}</select></label>
 <button onclick="report()">${icon('download')}Excel</button><button class="primary" onclick="edit()">${icon('add')}Tambah transaksi</button></div><div class="payline"><small>Periode · ${rangeText()}</small>${!cloud||session.own?`<button class="link" onclick="paydaySettings()">Gajian · ${payLabel(payday)} ▾</button>`:`<small>Gajian · ${payLabel(payday)}</small>`}</div>`
 const a=selected(),inc=a.filter(income),out=a.filter(r=>!income(r)),x=sum(inc),y=sum(out)
 const groups=chartGroups(a)
 const series=[true,false].map(b=>groups.map(g=>sum(g.filter(r=>income(r)===b))))
 const cards=['Selisih','Pemasukan','Pengeluaran'].map((t,i)=>{
 const data=series[i-1],color=i===1?green:orange
 const art=i?`<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none"><polyline points="${data.map((n,j)=>j*100/(data.length-1)+','+(37-n*34/Math.max(1,...data))).join(' ')}" fill="none" stroke="${color}" stroke-width="2"/></svg>`:`<svg class="wave" viewBox="0 0 150 160" preserveAspectRatio="none">${Array.from({length:19},(_,j)=>`<path d="M${j*5-20} 180 Q100 ${145-j*5} 109 ${80-j*6} T210 -40" stroke="#9cfff9" opacity=".24" fill="none"/>`).join('')}</svg>`
 return `<section class="metric ${['balance','','out'][i]}"><div class="row"><span class="symbol">${icon(['wallet','income','expense'][i])}</span>${t}</div><b>${money([x-y,x,y][i])}</b><small>${i?(i===1?inc:out).length+' transaksi':'Pemasukan − pengeluaran'}</small>${art}</section>`
 }).join('')
 const max=Math.max(1,...series.flat()),unit=10**Math.floor(Math.log10(max)),limit=Math.ceil(max/unit*2)*unit/2
 const tick=n=>n>=1e6?+(n/1e6).toFixed(2)+' jt':n>=1000?+(n/1000).toFixed(1)+' rb':+n.toFixed(2)
 const chart=`<section><h2>Arus kas</h2><div class="legend">${dot(green,'Pemasukan')}${dot(orange,'Pengeluaran')}</div><div class="plot">
 ${[0,1,2,3,4].map(i=>`<div class="grid" style="bottom:${25*i}%"><span>${tick(limit*i/4)}</span></div>`).join('')}
 <div class="bars">${groups.map((g,j)=>`<div class="group">${series.map((s,i)=>`<div title="${money(s[j])}" style="height:${100*s[j]/limit}%;background:${i?orange:green}"></div>`).join('')}<span>${groups.length===12?j+1:'M'+(j+1)}</span></div>`).join('')}</div></div></section>`
 function breakdown(names,data,title){
 const amounts=names.map(n=>sum(data.filter(r=>r.category===n||r.source===n))),total=sum(data)
 let pos=0
 const fill=amounts.map((n,i)=>colors[i]+' '+pos+'% '+(pos+=100*n/(total||1))+'%').join(',')
 return `<section><h2>${title}</h2><div class="breakdown"><div class="ring" style="background:${total?'conic-gradient('+fill+')':'#eef2f3'}"><div class="hole"><b>${data.length}</b><small>Transaksi</small></div></div><div class="list">${names.map((n,i)=>`<div class="row">${dot(colors[i],n)}<b>${money(amounts[i])}</b></div>`).join('')}</div></div><div class="row total">Total pengeluaran<b>${money(total)}</b></div></section>`
 }
 const list=page===2?a.filter(later):page===0?a.slice(0,5):a
 $('#content').innerHTML=(page===0||page===3?`<div class="cards">${cards}</div><div class="charts">${page?breakdown(sources,out,'Sumber dana'):chart}${breakdown(cats,out,'Pengeluaran per kategori')}</div></div>`:page===2?`<section style="margin-bottom:18px"><h2>Sisa tagihan dari pembelian periode ini · ${money(list.reduce((v,r)=>v+remaining(r),0))}</h2><p>Semua periode · ${money(rows.reduce((v,r)=>v+remaining(r),0))}. Pilih transaksi untuk memperbarui pembayaran.</p></section>`:'')+
 `<section><div class="row"><h2>${!page?'Transaksi terbaru':label()}</h2>${!page?'<button class="link" onclick="go(1)">Lihat semua '+icon('right')+'</button>':page===3?'<button onclick="csv()">Unduh CSV</button>':''}</div>
 <table><thead><tr><th>Tanggal</th><th>Transaksi</th><th>Kategori</th><th>Sumber dana</th><th>Nominal</th></tr></thead><tbody>${list.map(r=>`<tr tabindex="0" onclick="edit(${rows.indexOf(r)})" onkeydown="if(event.key==='Enter')this.click()"><td>${r.date.slice(8)} ${months[+r.date.slice(5,7)-1].slice(0,3)} ${r.date.slice(0,4)}</td><td><b>${esc(r.title)}</b><small>${esc(r.author)}</small>${r.version>1?'<small>Diubah oleh '+esc(r.editor)+'</small>':''}</td><td>${dot(colors[cats.indexOf(r.category)]||green,r.category)}</td><td>${r.source}${later(r)?'<small>'+r.paid+'/'+r.terms+' dibayar · '+(remaining(r)?money(remaining(r))+' tersisa':'Lunas')+'</small>':''}</td><td class="${income(r)?'plus':'minus'}"><b>${income(r)?'+':'−'}${money(r.amount)}</b></td></tr>`).join('')}</tbody></table>${list.length?'':'<p>Belum ada transaksi pada periode ini.</p>'}</section>`
}
function modal(title,body,save){
 form.innerHTML='<h2>'+title+'</h2>'+body+'<p role="alert" class="minus"></p>'
 form.onsubmit=async e=>{
 e.preventDefault()
 const btn=form.querySelector('[type=submit]')
 if(!btn||btn.disabled)return
 btn.disabled=true
 try{await save(Object.fromEntries(new FormData(form)));dialog.close();render()}
 catch(err){if(dialog.open)form.querySelector('p[role]').textContent=err.message}
 finally{btn.disabled=false}
 }
 dialog.showModal()
}
function account(){
 if(cloud&&busy)return
 if(!cloud)return modal(demo?'Mode contoh':'Data lokal',demo?'<p>Transaksi ini hanya ilustrasi. Mulai dengan catatan kosong untuk menyimpan data di browser ini.</p><button type="submit" class="primary">Mulai catatan saya</button>':'<p>Data hanya tersimpan di browser ini. Unduh Excel untuk arsip. Untuk berbagi, ikuti panduan Google Sheets di README.</p>',start)
 if(!session)return loginGoogle()
 modal('Akun Google','<p>'+esc(session.email)+'</p><p>'+esc(session.name||'Belum memilih spreadsheet')+'</p><button type="submit">Keluar dari Saku</button>',logoutGoogle)
}
$('#account').onclick=account
function start(){localStorage.sakuData='[]';demo=false;rows=[]}
function edit(index){
 if(cloud&&!session?.ready)return
 const draftId=cloud?crypto.randomUUID():null
 const r=rows[index]||{}
 const opts=(list,chosen)=>list.map(x=>'<option '+(x===chosen?'selected':'')+'>'+x+'</option>').join('')
 modal(r.id!=null?'Detail transaksi':'Tambah transaksi',`
 ${demo?'<p>Mode contoh. Menyimpan akan memulai catatan lokal tanpa data contoh lainnya.</p>':''}
 <label>Transaksi<input name="title" required maxlength="90" pattern=".*\\S.*" value="${esc(r.title||'')}"></label>
 <label>Nominal (Rp)<input type="number" inputmode="numeric" name="amount" min="1" max="999999999999" required value="${r.amount||''}"></label>
 <label>Tanggal<input type="date" name="date" required min="1899-12-31" max="9999-12-30" value="${r.date||defaultDate()}"></label>
 <label>Kategori<select name="category">${opts([...cats,'Pemasukan'],r.category)}</select></label>
 <label>Sumber dana<select name="source">${opts(sources,r.source)}</select></label>
 <label id="tenor">Jumlah cicilan<input type="number" name="terms" min="1" max="600" required value="${r.terms||1}"></label>
 <label id="payment">Jumlah pembayaran yang sudah dilakukan<input type="number" name="paid" min="0" required value="${r.paid||0}"></label>
 <button class="primary" type="submit">Simpan transaksi</button>${r.id!=null&&!demo?'<button type="button" class="minus" id="remove">Hapus transaksi</button>':''}`,async d=>{
 if(demo)start()
 d.amount=+d.amount;d.terms=+d.terms||1;d.paid=+d.paid||0;d.source=d.source||sources[0]
 await persist(r,d,draftId);period=salaryMonth(d.date);page=0
 })
 const {source,category,terms,paid}=form.elements
 function update(){
 source.disabled=category.value==='Pemasukan'
 if(source.disabled)source.selectedIndex=0
 $('#tenor').hidden=terms.disabled=source.selectedIndex!==3
 $('#payment').hidden=paid.disabled=!source.selectedIndex
 paid.max=terms.disabled?1:terms.value
 }
 form.oninput=update;update()
 if($('#remove'))$('#remove').onclick=async()=>{if(!form.querySelector('[type=submit]').disabled&&confirm('Hapus transaksi ini?'))try{await persist(r);dialog.close();render()}catch(e){alert(e.message)}}
 dialog.onclose=()=>{form.oninput=null}
}
async function persist(r,data,draftId){
 if(cloud){
 await saveGoogle(r,data,draftId)
 }else{
 const next=rows.filter(x=>x!==r)
 if(data)next.unshift({...data,id:Date.now(),author:'Saya'})
 localStorage.sakuData=JSON.stringify(next);rows=next
 }
 sortRows()
}
function sortRows(){rows.sort((a,b)=>b.date.localeCompare(a.date))}
if(!cloud){rows=demo?sample:JSON.parse(localStorage.sakuData);sortRows()}
render()
if(cloud)initGoogle()
