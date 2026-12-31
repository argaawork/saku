function details(){
 return [['Tanggal','Transaksi','Kategori','Sumber dana','Pemasukan','Pengeluaran','Tenor','Terbayar (kali)','Sisa Later','Pencatat'],...selected().map(r=>[r.date,r.title,r.category,r.source,income(r)?r.amount:0,income(r)?0:r.amount,later(r)?r.terms:'',later(r)?r.paid:'',remaining(r),r.author])]
}
function download(data,ext){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data]));a.download='Saku-'+period+'.'+ext;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function csv(){
 download('\ufeff'+details().map(row=>row.map(v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n'),'csv')
}
function report(){
 const a=selected(),x=sum(a.filter(income)),out=a.filter(r=>!income(r)),y=sum(out)
 const summary=[['Saku · '+label(),'Nominal (Rp)'],['Pemasukan',x],['Pengeluaran',y],['Selisih',x-y],['Kategori','Pengeluaran'],...cats.map(c=>[c,sum(out.filter(r=>r.category===c))]),['Sumber dana','Pengeluaran'],...sources.map(s=>[s,sum(out.filter(r=>r.source===s))]),['Sisa Later periode ini',out.reduce((t,r)=>t+remaining(r),0)]]
 summary.push(['Periode gajian',rangeText()])
 download(workbook(summary,details()),'xlsx')
}
function workbook(summary,data){
 const ns='http://schemas.openxmlformats.org/',main=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships'
 const links=items=>'<Relationships xmlns="'+ns+'package/2006/relationships">'+items.map(([kind,path],i)=>`<Relationship Id="r${i}" Type="${rel}/${kind}" Target="${path}"/>`).join('')+'</Relationships>'
 function sheet(rows,isSummary){
 return `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${(isSummary?[34,36]:[16,40,19,24,21,21,12,18,21,36]).map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((row,i)=>`<row r="${i+1}" ht="23" customHeight="1">${row.map((v,j)=>typeof v==='number'?`<c s="2"><v>${v}</v></c>`:`<c t="inlineStr" s="${!i||isSummary&&[4,9].includes(i)?1:0}"><is><t>${esc(v).replace(/[\x00-\x1f]/g,' ')}</t></is></c>`).join('')}</row>`).join('')}</sheetData>${isSummary?'':'<autoFilter ref="A1:J'+rows.length+'"/>'}</worksheet>`
 }
 return zip({
 '[Content_Types].xml':`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${['workbook','styles','worksheets/sheet1','worksheets/sheet2'].map((p,i)=>`<Override PartName="/xl/${p}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${['sheet.main','styles','worksheet','worksheet'][i]}+xml"/>`).join('')}</Types>`,
 '_rels/.rels':links([['officeDocument','xl/workbook.xml']]),
 'xl/workbook.xml':`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Ringkasan" sheetId="1" r:id="r0"/><sheet name="Transaksi" sheetId="2" r:id="r1"/></sheets></workbook>`,
 'xl/_rels/workbook.xml.rels':links([['worksheet','worksheets/sheet1.xml'],['worksheet','worksheets/sheet2.xml'],['styles','styles.xml']]),
 'xl/styles.xml':`<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF006D62"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFill="1" applyFont="1"/><xf numFmtId="3" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
 'xl/worksheets/sheet1.xml':sheet(summary,true),'xl/worksheets/sheet2.xml':sheet(data,false)
 })
}
// Uncompressed ZIP records for Office Open XML.
function zip(files){
 const encoder=new TextEncoder(),parts=[],directory=[]
 const u16=n=>[n&255,n>>>8&255],u32=n=>[...u16(n),...u16(n>>>16)]
 let offset=0
 for(const [name,xml] of Object.entries(files)){
 const bytes=encoder.encode(xml),file=encoder.encode(name)
 let crc=-1
 for(const b of bytes){crc^=b;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 const common=[20,0,0,0,0,0,0,0,33,0,...u32(~crc),...u32(bytes.length),...u32(bytes.length),...u16(file.length),0,0]
 const header=new Uint8Array([80,75,3,4,...common,...file])
 parts.push(header,bytes)
 directory.push(new Uint8Array([80,75,1,2,20,0,...common,...Array(10).fill(0),...u32(offset),...file]))
 offset+=header.length+bytes.length
 }
 const count=u16(directory.length)
 return new Blob([...parts,...directory,new Uint8Array([80,75,5,6,0,0,0,0,...count,...count,...u32(directory.reduce((n,d)=>n+d.length,0)),...u32(offset),0,0])])
}
