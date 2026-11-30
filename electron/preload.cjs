const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('jsonlDesktop',Object.freeze({
 open:()=>ipcRenderer.invoke('jsonl:open-follow'),
 snapshot:()=>ipcRenderer.invoke('jsonl:snapshot')
}));
