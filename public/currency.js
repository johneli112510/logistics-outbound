export const currencyCodes=['AED','BHD','KWD','OMR','QAR','SAR','USD','EUR','GBP','CZK','DKK','HUF','PLN','RON','SEK'];
export const digits=code=>['BHD','KWD','OMR'].includes(code)?3:2;
export const factor=code=>10**digits(code);
export const minor=(n,code)=>Math.round(Number(n)*factor(code));
export const fixed=(n,code)=>(n/factor(code)).toFixed(digits(code));
export const formatMoney=(n,code)=>(n/factor(code)).toLocaleString('en-US',{minimumFractionDigits:digits(code),maximumFractionDigits:digits(code)});
