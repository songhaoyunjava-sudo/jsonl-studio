const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('jsonlDesktop',Object.freeze({
 openProjectInfo:()=>ipcRenderer.invoke('jsonl:open-project-info'),
 copyText:value=>ipcRenderer.invoke('jsonl:copy-text',value),
 openDocument:()=>ipcRenderer.invoke('jsonl:open-document'),
 takeExternalDocument:()=>ipcRenderer.invoke('jsonl:take-external-document'),
 onExternalDocument:callback=>{
  const listener=()=>callback();
  ipcRenderer.on('jsonl:external-document-ready',listener);
  return ()=>ipcRenderer.removeListener('jsonl:external-document-ready',listener);
 },
 open:()=>ipcRenderer.invoke('jsonl:open-follow'),
 probe:id=>ipcRenderer.invoke('jsonl:probe-source',id),
 readRange:(source,offset,length)=>ipcRenderer.invoke('jsonl:read-range',source,offset,length),
 releaseSource:id=>ipcRenderer.invoke('jsonl:release-source',id),
 closeDirectory:()=>ipcRenderer.invoke('jsonl:close-directory'),
 openDirectory:()=>ipcRenderer.invoke('jsonl:open-directory'),
 navigateDirectory:id=>ipcRenderer.invoke('jsonl:navigate-directory',id),
 grantFolderFile:id=>ipcRenderer.invoke('jsonl:grant-folder-file',id)
}));
