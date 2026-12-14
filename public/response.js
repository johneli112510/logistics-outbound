// Develop by eligioardales.app
export function operation(path,method){
 if(path.endsWith('/return-to-draft'))return 'Return to draft';
 if(path.endsWith('/issue'))return 'Issue documents';
 if(path.endsWith('/dispatch'))return 'Dispatch delivery';
 if(path.endsWith('/documents'))return 'Load issued documents';
 if(method==='PUT'||(path===''&&method==='POST'))return 'Save draft';
 return 'Shipment request';
}
export async function shipmentResponse(response,action){
 const ray=response.headers.get('cf-ray');
 const info='HTTP '+response.status+(ray?' · Cloudflare Ray '+ray:'');
 if(response.status===401)throw Error('Your session has expired. Log in again. ('+info+')');
 let data;
 try{data=await response.json()}
 catch{
  const message=response.status===403?'Access denied':response.redirected?'Unexpected redirect':'Unexpected server response';
  throw Error(action+' — '+message+' ('+info+'). Check the shipment status before retrying.');
 }
 if(!response.ok)throw Error(action+' — '+(data?.error||'Request failed')+' ('+info+')');
 return data;
}
