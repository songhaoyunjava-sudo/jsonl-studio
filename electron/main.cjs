const {app,BrowserWindow,session,dialog,ipcMain,clipboard,shell}=require('electron');
const path=require('node:path');
const {FolderWorkspace}=require('./folder.cjs');
const {FileSources}=require('./file-source.cjs');
const {fileKind,LOG_EXTENSIONS,DOCUMENT_EXTENSIONS,UNSUPPORTED_DOCUMENT}=require('./file-types.mjs');
const {selectOpenFiles}=require('./os-open.cjs');
const windows=new WeakMap();
const pendingExternal=[];
let uiWindow=null;
function offerFile(file){
 if(!selectOpenFiles([file]).length)return;
 if(!pendingExternal.includes(file))pendingExternal.push(file);
 if(!app.isReady())return;
 const win=uiWindow??createWindow();
 if(win.isMinimized())win.restore();
 win.focus();
 win.webContents.send('jsonl:external-document-ready');
}
async function grantDocument(sources,file,followOnly=false){
 const kind=fileKind(path.basename(file));
 if(!kind)throw new Error(UNSUPPORTED_DOCUMENT);
 if(followOnly&&kind==='json')throw new Error('仅逐行 JSON 日志支持跟随，请用「打开文件」查看普通 JSON');
 return sources.grant(file,{follow:kind!=='json'});
}
function documentFilters(follow=false){
 // Native filters handle suffixes, not names such as app.log.1. “All files” makes those selectable.
 return [{name:follow?'JSON Lines':'JSON / JSON Lines',extensions:follow?LOG_EXTENSIONS:DOCUMENT_EXTENSIONS},
         {name:'所有文件（含轮转日志）',extensions:['*']}];
}
function owner(event){
 const win=BrowserWindow.fromWebContents(event.sender);
 if(!win||event.senderFrame!==event.sender.mainFrame)throw new Error('不允许的来源');
 let context=windows.get(event.sender);
 if(!context){context={sources:new FileSources(),folder:null,directoryRequest:0};windows.set(event.sender,context);}
 return {win,...context,context};
}
function createWindow(){
 const win=new BrowserWindow({width:1440,height:940,minWidth:880,minHeight:640,title:'JSONL Studio',icon:path.join(__dirname,'../dist/brand/jsonl-studio.png'),backgroundColor:'#f6f8fa',autoHideMenuBar:true,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,preload:path.join(__dirname,'preload.cjs')}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',e=>e.preventDefault());
 uiWindow=win;
 win.on('closed',()=>{if(uiWindow===win)uiWindow=null;});
 win.loadFile(path.join(__dirname,'../dist/index.html'));
 return win;
}
// macOS can emit open-file before Electron is ready. Windows passes the path via argv.
app.on('open-file',(event,file)=>{event.preventDefault();offerFile(file);});
const launchFiles=app.isPackaged&&process.platform!=='darwin'?selectOpenFiles(process.argv.slice(1)):[];
const primary=app.requestSingleInstanceLock({files:launchFiles});
if(!primary)app.quit();
else {
 for(const file of launchFiles)pendingExternal.push(file);
 app.on('second-instance',(_event,_argv,_cwd,data)=>{
  const files=selectOpenFiles(data?.files);
  if(files.length)for(const file of files)offerFile(file);
  else if(uiWindow){if(uiWindow.isMinimized())uiWindow.restore();uiWindow.focus();}
 });
 app.whenReady().then(()=>{
 ipcMain.handle('jsonl:open-project-info',async event=>{
  owner(event);
  await shell.openExternal('https://github.com/songhaoyunjava-sudo/jsonl-studio');
 });
 ipcMain.handle('jsonl:copy-text',async(event,value)=>{
  owner(event);
  if(typeof value!=='string'||value.length>16*1024*1024)throw new Error('剪贴板文本无效或超过大小限制');
  await clipboard.writeText(value);
 });
 ipcMain.handle('jsonl:open-follow',async(event)=>{
  const {win,sources}=owner(event);
  const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:documentFilters(true)});
  if(result.canceled)return null;
  return grantDocument(sources,result.filePaths[0],true);
 });
 ipcMain.handle('jsonl:open-document',async(event)=>{
  const {win,sources}=owner(event);
  const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:documentFilters()});
  if(result.canceled)return null;
  return grantDocument(sources,result.filePaths[0]);
 });
 ipcMain.handle('jsonl:take-external-document',async event=>{
  const {win,sources}=owner(event);
  if(win!==uiWindow)return {done:true};
  const file=pendingExternal.shift();
  if(!file)return {done:true};
  try{return {source:await grantDocument(sources,file)};}
  catch(error){return {error:'无法打开 '+path.basename(file)+'：'+error.message};}
 });
 ipcMain.handle('jsonl:probe-source',(event,id)=>owner(event).sources.describe(id));
 ipcMain.handle('jsonl:read-range',(event,source,offset,length)=>owner(event).sources.read(source,offset,length));
 ipcMain.handle('jsonl:release-source',(event,id)=>owner(event).sources.release(id));
 ipcMain.handle('jsonl:open-directory',async(event)=>{
  const {win,context}=owner(event),request=++context.directoryRequest;
  const result=await dialog.showOpenDialog(win,{title:'打开文件夹',properties:['openDirectory']});
  if(result.canceled||request!==context.directoryRequest)return null;
  const folder=await FolderWorkspace.open(result.filePaths[0]);
  if(request!==context.directoryRequest)return null;
  context.folder=folder;
  return folder.snapshot();
 });
 ipcMain.handle('jsonl:close-directory',event=>{
  const {context}=owner(event);context.directoryRequest++;context.folder=null;
 });
 ipcMain.handle('jsonl:navigate-directory',async(event,id)=>{
  const {context,folder}=owner(event);
  if(!folder)throw new Error('请先打开文件夹');
  const result=await folder.navigate(id);
  return context.folder===folder?result:null;
 });
 ipcMain.handle('jsonl:grant-folder-file',(event,id)=>{
  const {folder,sources}=owner(event);
  if(!folder)throw new Error('请先打开文件夹');
  return folder.grantFile(id,sources);
 });
 session.defaultSession.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
 if(!uiWindow)createWindow();
 app.on('activate',()=>{if(!uiWindow)createWindow();});
 });
}
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
