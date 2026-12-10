import {getDocument,GlobalWorkerOptions} from './pdfjs/pdf.min.js';
GlobalWorkerOptions.workerSrc='/pdfjs/pdf.worker.min.js';

export async function renderLetterhead(file){
 const task=getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,
   cMapUrl:'/pdf-resources/cmaps/',cMapPacked:true,standardFontDataUrl:'/pdf-resources/standard_fonts/',
   wasmUrl:'/pdf-resources/wasm/',iccUrl:'/pdf-resources/iccs/'});
 try{
   const pdf=await task.promise;
   if(pdf.numPages!==1)throw Error('Choose a single-page letterhead PDF.');
   const page=await pdf.getPage(1),base=page.getViewport({scale:1});
   const viewport=page.getViewport({scale:Math.min(300/72,4000/Math.max(base.width,base.height))});
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   await page.render({canvas,viewport,background:'white'}).promise;
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(!blob)throw Error('Could not render the letterhead.');
   return blob;
 }finally{await task.destroy()}
}
