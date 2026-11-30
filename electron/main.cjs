const { app, BrowserWindow, session, dialog, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
let chosenPath=null, lastSnapshot=null;
async function snapshot(force=false){
 if(!chosenPath)return null;
 const stat=await fs.stat(chosenPath);
 if(!stat.isFile())throw new Error('所选路径不是普通文件');
 if(stat.size>100*1024*1024)throw new Error('MVP 最大支持 100 MiB 文件');
 const signature=stat.size+':'+stat.mtimeMs;
 if(!force&&signature===lastSnapshot)return null;
 const text=await fs.readFile(chosenPath,'utf8');
 if(Buffer.byteLength(text,'utf8')>100*1024*1024)throw new Error('文件已超过 100 MiB');
 lastSnapshot=signature;
 return {name:path.basename(chosenPath),lastModified:stat.mtimeMs,text};
}
function createWindow(){
 const win=new BrowserWindow({width:1440,height:940,minWidth:880,minHeight:640,title:'JSONL Studio',backgroundColor:'#f6f8fa',autoHideMenuBar:true,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,preload:path.join(__dirname,'preload.cjs')}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',e=>e.preventDefault());
 win.loadFile(path.join(__dirname,'../dist/index.html'));
}
app.whenReady().then(()=>{
 ipcMain.handle('jsonl:open-follow',async(event)=>{const win=BrowserWindow.fromWebContents(event.sender);if(!win||event.senderFrame!==event.sender.mainFrame)throw new Error('不允许的来源');const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'JSON Lines',extensions:['jsonl','ndjson','log','txt','json']}]});if(result.canceled)return null;chosenPath=result.filePaths[0];lastSnapshot=null;return snapshot(true);});
 ipcMain.handle('jsonl:snapshot',async(event)=>{if(!BrowserWindow.fromWebContents(event.sender)||event.senderFrame!==event.sender.mainFrame)throw new Error('不允许的来源');return snapshot();});
 session.defaultSession.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));createWindow();app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)createWindow();});});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
