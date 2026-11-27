// Pixel-only export: no EXIF or local source path is written to assets.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const master=new URL('../extension/assets/kol-logo.png',import.meta.url),dir=fileURLToPath(new URL('../extension/icons/',import.meta.url));
const source=process.argv[2],bytes=await readFile(source||master),mime=bytes[0]===0x89?'image/png':'image/jpeg';
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{
 const page=await browser.newPage();
 const assets=await page.evaluate(async({url})=>{
  const img=new Image();img.src=url;await img.decode();
  const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
  const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
  const background=`rgb(${data[0]},${data[1]},${data[2]})`;
  const render=(size,rounded)=>{
   const out=document.createElement('canvas');out.width=out.height=size;const c=out.getContext('2d');
   c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
   if(rounded){c.beginPath();c.roundRect(0,0,size,size,size*.22);c.clip();}
   c.fillStyle=background;c.fillRect(0,0,size,size);
   const scale=Math.min(size/img.naturalWidth,size/img.naturalHeight),width=img.naturalWidth*scale,height=img.naturalHeight*scale;
   c.drawImage(img,(size-width)/2,(size-height)/2,width,height);
   return out.toDataURL('image/png').split(',')[1];
  };
  return {master:render(512,false),icons:Object.fromEntries([16,32,48,128].map(size=>[size,render(size,true)]))};
 },{url:`data:${mime};base64,${bytes.toString('base64')}`});
 await mkdir(dir,{recursive:true});if(source)await writeFile(master,Buffer.from(assets.master,'base64'));
 for(const [size,data]of Object.entries(assets.icons))await writeFile(`${dir}/${size}.png`,Buffer.from(data,'base64'));
 console.log('已生成新 Logo 与 16 / 32 / 48 / 128 图标（无图片元数据）');
}finally{await browser.close();}
