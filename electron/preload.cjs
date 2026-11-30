const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('jsonlDesktop',Object.freeze({
 copyText:value=>ipcRenderer.invoke('jsonl:copy-text',value),
 open:()=>ipcRenderer.invoke('jsonl:open-follow'),
 probe:id=>ipcRenderer.invoke('jsonl:probe-source',id),
 readRange:(source,offset,length)=>ipcRenderer.invoke('jsonl:read-range',source,offset,length),
 releaseSource:id=>ipcRenderer.invoke('jsonl:release-source',id),
 closeDirectory:()=>ipcRenderer.invoke('jsonl:close-directory'),
 openDirectory:()=>ipcRenderer.invoke('jsonl:open-directory'),
 navigateDirectory:id=>ipcRenderer.invoke('jsonl:navigate-directory',id),
 grantFolderFile:id=>ipcRenderer.invoke('jsonl:grant-folder-file',id)
}));
