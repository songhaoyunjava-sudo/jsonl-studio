const {app,BrowserWindow,session,dialog,ipcMain,clipboard,shell}=require('electron');
const path=require('node:path');
const {FolderWorkspace}=require('./folder.cjs');
const {FileSources}=require('./file-source.cjs');
const windows=new WeakMap();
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
 win.loadFile(path.join(__dirname,'../dist/index.html'));
}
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
  const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'JSON Lines',extensions:['jsonl','ndjson','log','txt']}]});
  if(result.canceled)return null;
  return sources.grant(result.filePaths[0],{follow:true});
 });
 ipcMain.handle('jsonl:open-document',async(event)=>{
  const {win,sources}=owner(event);
  const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'JSON / JSON Lines',extensions:['json','jsonl','ndjson','log','txt']}]});
  if(result.canceled)return null;
  const file=result.filePaths[0];
  return sources.grant(file,{follow:!/[.]json$/i.test(file)});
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
 createWindow();app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)createWindow();});
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
