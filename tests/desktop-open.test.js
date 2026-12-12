import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import osOpen from '../electron/os-open.cjs';
import {fileKind} from '../electron/file-types.mjs';

const requireSource=createRequire(new URL('../electron/main.cjs',import.meta.url));
function boot(platform,argv=[],{primary=true}={}){
 const events=new Map(),handlers=new Map(),grants=[],signals=[];
 let isReady=false,ready,window,locked,quit=false;
 class BrowserWindow {
  static fromWebContents(contents){return contents===window?.webContents?window:null;}
  webContents={mainFrame:{},setWindowOpenHandler(){},on(){},send(channel){signals.push(channel);}};
  constructor(){window=this;}
  on(){}
  loadFile(){}
  isMinimized(){return false;}
  focus(){}
 }
 const electron={
  app:{isPackaged:true,on:(event,handler)=>events.set(event,handler),isReady:()=>isReady,
   requestSingleInstanceLock(data){locked=data;return primary;},quit(){quit=true;},
   whenReady:()=>({then:fn=>{ready=fn;}})},
  BrowserWindow,ipcMain:{handle:(channel,handler)=>handlers.set(channel,handler)},
  session:{defaultSession:{setPermissionRequestHandler(){}}}
 };
 const source=readFileSync(new URL('../electron/main.cjs',import.meta.url),'utf8');
 const require=id=>{
  if(id==='electron')return electron;
  if(id==='./file-source.cjs')return {FileSources:class {
   async grant(file,{follow}){grants.push([file,follow]);return {name:path.basename(file)};}
  }};
  return requireSource(id);
 };
 runInNewContext(source,{require,process:{platform,argv},__dirname:'/app/electron'});
 return {events,grants,signals,get locked(){return locked;},get quit(){return quit;},
  ready(){isReady=true;ready();},
  receive(frame=null){
   const sender=window.webContents;
   return handlers.get('jsonl:take-external-document')({sender,senderFrame:frame??sender.mainFrame});
  }};
}
test('macOS Finder cold open is held until renderer requests it, then warm open notifies',async()=>{
 const desktop=boot('darwin');
 let prevents=0;
 desktop.events.get('open-file')({preventDefault(){prevents++;}},'/logs/config.json');
 assert.equal(prevents,1);
 assert.equal(desktop.grants.length,0);
 desktop.ready();
 await assert.rejects(desktop.receive({}),/不允许的来源/);
 assert.equal((await desktop.receive()).source.name,'config.json');
 assert.equal((await desktop.receive()).done,true);
 desktop.events.get('open-file')({preventDefault(){}},'/logs/stream.ndjson');
 assert.equal(desktop.signals.at(-1),'jsonl:external-document-ready');
 assert.equal((await desktop.receive()).source.name,'stream.ndjson');
 assert.deepEqual(desktop.grants,[['/logs/config.json',false],['/logs/stream.ndjson',true]]);
});
test('Windows cold argv and warm second-instance data go through the same grant route',async()=>{
 const desktop=boot('win32',['Executable','--','/my logs/current.JSONL']);
 assert.equal(desktop.locked.files[0],'/my logs/current.JSONL');
 desktop.ready();
 assert.equal((await desktop.receive()).source.name,'current.JSONL');
 desktop.events.get('second-instance')({},['unsafe'],'.',{files:['/logs/next.json','--flag','../no.json','/logs/packed.jsonl.gz']});
 assert.equal((await desktop.receive()).source.name,'next.json');
 assert.equal((await desktop.receive()).done,true);
 assert.deepEqual(desktop.grants,[['/my logs/current.JSONL',true],['/logs/next.json',false]]);
 const other=boot('win32',['exe','--','/logs/next.json'],{primary:false});
 assert.equal(other.quit,true);
 assert.equal(other.locked.files[0],'/logs/next.json');
});
test('input recognition includes common uncompressed rotations but not compressed or unknown files',()=>{
 assert.deepEqual(osOpen.selectOpenFiles(['--','C:\\My Logs\\recent.jsonl','relative.jsonl','C:\\foo.jsonl.gz'],path.win32),['C:\\My Logs\\recent.jsonl']);
 for(const name of ['app.LOG','app.txt','app.log.1','app.log-20261212','app.ndjson.2026-12-12','app.1.jsonl'])assert.ok(fileKind(name),name);
 for(const name of ['app.jsonl.gz','app.log.zip','app.csv','app.json.1','app'])assert.equal(fileKind(name),null,name);
});
