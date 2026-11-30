const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('jsonlDesktop',Object.freeze({
 open:()=>ipcRenderer.invoke('jsonl:open-follow'),
 snapshot:()=>ipcRenderer.invoke('jsonl:snapshot'),
 closeDirectory:()=>ipcRenderer.invoke('jsonl:close-directory'),
 openDirectory:()=>ipcRenderer.invoke('jsonl:open-directory'),
 readFolderFile:id=>ipcRenderer.invoke('jsonl:read-folder-file',id)
}));
