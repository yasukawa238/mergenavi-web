const enc=s=>new TextEncoder().encode(s);
function bytes(...parts){
 const a=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
 let i=0;
 for(const p of parts){a.set(p,i);i+=p.length}
 return a;
}
const u16=n=>Uint8Array.of(n,n>>>8),u32=n=>bytes(u16(n),u16(n>>>16));
function zip(files){
 const local=[],central=[];
 let size=0;
 for(const [name,body] of Object.entries(files)){
  const n=enc(name),b=typeof body==='string'?enc(body):body;
  let crc=-1;
  for(const v of b){
   crc^=v;
   for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  const header=bytes(u16(20),u16(0),u16(0),u16(0),u16(33),u32(~crc),u32(b.length),u32(b.length),u16(n.length),u16(0));
  const block=bytes(u32(0x04034b50),header,n,b);
  local.push(block);
  central.push(bytes(u32(0x02014b50),u16(20),header,new Uint8Array(10),u32(size),n));
  size+=block.length;
 }
 const index=bytes(...central);
 return bytes(...local,index,u32(0x06054b50),u32(0),u16(local.length),u16(local.length),u32(index.length),u32(size),u16(0));
}
const xml=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const ns='http://schemas.openxmlformats.org/';
const doc=ns+'officeDocument/2006/relationships';
const sheet=ns+'spreadsheetml/2006/main';
const rel=(type,target)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+doc+'/'+type+'" Target="'+target+'"/></Relationships>';
function excel(rows){
 const content=rows.map(row=>'<row>'+row.map(x=>typeof x==='number'?'<c><v>'+x+'</v></c>':'<c t="inlineStr"><is><t>'+xml(x)+'</t></is></c>').join('')+'</row>').join('');
 return zip({
  '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  '_rels/.rels':rel('officeDocument','xl/workbook.xml'),
  'xl/workbook.xml':'<workbook xmlns="'+sheet+'" xmlns:r="'+doc+'"><sheets><sheet name="PED DEMO" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':rel('worksheet','worksheets/sheet1.xml'),
  'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheet+'"><sheetData>'+content+'</sheetData></worksheet>'
 });
}
export function archive(data){
 const files={'demo.json':JSON.stringify(data)};
 const combined=[['type','payload_json']];
 for(const key of ['RAW','CALC','EVENT','SUMMARY']){
  const list=data[key],keys=[...new Set(list.flatMap(x=>Object.keys(x)))];
  const rows=[keys,...list.map(o=>keys.map(k=>o[k]??''))];
  files[key+'.csv']='\ufeff'+rows.map(row=>row.map(v=>'"'+(typeof v==='string'&&/^[=+@-]/.test(v)?"'":'')+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  for(const item of list)combined.push([key,JSON.stringify(item)]);
 }
 files['demo.xlsx']=excel(combined);
 files['summary.html']='<meta charset="utf-8"><h1>PED DEMO</h1><pre>'+xml(JSON.stringify(data.SUMMARY,null,2))+'</pre>';
 let kml='',gpx='';
 for(const role of ['car','ped']){
  const a=data.RAW.filter(p=>p.r===role&&Number.isFinite(p.lat)&&Number.isFinite(p.lon));
  if(!a.length)continue;
  const coords=a.map(p=>p.lon+','+p.lat).join(' ');
  const tag=a.length===1?'Point':'LineString';
  kml+='<Placemark><name>'+role+'</name><'+tag+'><coordinates>'+coords+'</coordinates></'+tag+'></Placemark>';
  gpx+='<trk><name>'+role+'</name><trkseg>'+a.map(p=>'<trkpt lat="'+p.lat+'" lon="'+p.lon+'"><time>'+new Date(p.t).toISOString()+'</time></trkpt>').join('')+'</trkseg></trk>';
 }
 files['demo.kml']='<kml xmlns="http://www.opengis.net/kml/2.2"><Document>'+kml+'</Document></kml>';
 files['demo.gpx']='<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="PED DEMO">'+gpx+'</gpx>';
 return zip(files);
}
