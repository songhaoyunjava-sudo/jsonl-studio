const path=require('node:path');
const {fileKind}=require('./file-types.mjs');
function selectOpenFiles(args,pathApi=path){
 if(!Array.isArray(args))return [];
 return [...new Set(args.filter(file=>typeof file==='string'&&!file.includes('\0')&&pathApi.isAbsolute(file)&&fileKind(pathApi.basename(file))))];
}
module.exports={selectOpenFiles};
