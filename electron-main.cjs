const { app, BrowserWindow, shell, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const providers = require('./ai-providers.cjs');
const research = require('./research-search.cjs');
const pdfText = require('./pdf-text.cjs');
ipcMain.handle('golem-document:pdf-text', (_event, buffer) => pdfText.extract(buffer));
ipcMain.handle('golem-research:search', (_event, query) => research.search(query));
const modelRequests = new Map();
ipcMain.handle('golem-ai:models', (_event, config) => providers.models(config, AbortSignal.timeout(15000)));
ipcMain.handle('golem-ai:capabilities', (_event, config) => providers.capabilities(config, AbortSignal.timeout(15000)));
ipcMain.handle('golem-ai:chat', async (event, {id, config, messages, options}) => {
  const controller = new AbortController();
  modelRequests.set(id, controller);
  const timer = setTimeout(() => controller.abort(), 300000);
  try {
    let text = '', tools = [];
    for await (const part of providers.chat(config, messages, options || {}, controller.signal)) {
      text += part.text;
      tools.push(...part.tools);
      if (!event.sender.isDestroyed()) event.sender.send('golem-ai:chunk', {id, text: part.text});
    }
    return {text, tools:providers.assembleTools(tools)};
  } finally { clearTimeout(timer); modelRequests.delete(id); }
});
ipcMain.handle('golem-ai:cancel', (_event, id) => { modelRequests.get(id)?.abort(); return true; });
const { spawn } = require('node:child_process');
let dictation = null;

const memoryPath = () => path.join(app.getPath('userData'), 'memory.txt');
const systemMemoryPath = () => path.join(app.getPath('userData'), 'system-memory.txt');
ipcMain.handle('golem-memory:load', () => { try { return fs.readFileSync(memoryPath(), 'utf8'); } catch (_) { return null; } });
ipcMain.handle('golem-memory:save', (_event, value) => {
  const file = memoryPath(); fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, String(value || '').slice(0, 4000000), 'utf8'); return true;
});
ipcMain.handle('golem-system-memory:load', () => { try { return fs.readFileSync(systemMemoryPath(), 'utf8'); } catch (_) { return null; } });
ipcMain.handle('golem-system-memory:save', (_event, value) => { const file=systemMemoryPath(); fs.mkdirSync(path.dirname(file),{recursive:true}); fs.writeFileSync(file,String(value||'').slice(0,4000000),'utf8'); return true; });
ipcMain.handle('golem-dictation:start', (event) => {
  if (dictation && !dictation.killed) return true;
  const win = BrowserWindow.fromWebContents(event.sender);
  const ps = [
    "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Speech;",
    "$r=[System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers() | Where-Object {$_.Culture.Name -like 'en-*'} | Select-Object -First 1;",
    'if(-not $r){[Console]::Out.WriteLine((ConvertTo-Json -Compress @{error="noengine"})); exit 2};',
    "$e=New-Object System.Speech.Recognition.SpeechRecognitionEngine $r; $g=New-Object System.Speech.Recognition.DictationGrammar; $e.LoadGrammar($g);",
    'try{$e.SetInputToDefaultAudioDevice()}catch{[Console]::Out.WriteLine((ConvertTo-Json -Compress @{error="nomic"})); exit 3};',
    "$null=Register-ObjectEvent -InputObject $e -EventName SpeechRecognized -SourceIdentifier golemDictation; $e.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple);",
    "[Console]::Out.WriteLine('{\\\"ready\\\":true}'); [Console]::Out.Flush(); while($true){$x=Wait-Event -SourceIdentifier golemDictation -Timeout 30; if($x){$t=[string]$x.SourceEventArgs.Result.Text; Remove-Event -EventIdentifier $x.EventIdentifier; [Console]::Out.WriteLine((ConvertTo-Json -Compress @{text=$t})); [Console]::Out.Flush()}}"
  ].join(' ');
  dictation = spawn('powershell.exe', ['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-Command',ps], { windowsHide:true, stdio:['ignore','pipe','pipe'] });
  dictation.stdout.setEncoding('utf8'); let buf=''; dictation.stdout.on('data', chunk => { buf += chunk; const lines=buf.split(/\r?\n/); buf=lines.pop()||''; for(const line of lines){try{const d=JSON.parse(line); if(d.text) win.webContents.send('golem-dictation:text',d.text); if(d.error) win.webContents.send('golem-dictation:state',{state:'idle',reason:d.error}); if(d.ready) win.webContents.send('golem-dictation:state',{state:'listening'});}catch{}} });
  dictation.on('error', () => win.webContents.send('golem-dictation:state',{state:'idle',reason:'unavailable'}));
  dictation.on('exit', () => { dictation=null; win.webContents.send('golem-dictation:state',{state:'idle',reason:'stopped'}); });
  return true;
});
ipcMain.handle('golem-dictation:stop', () => { if (dictation) { const p=dictation; dictation=null; try { p.kill(); } catch (_) {} } return true; });

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 900,
    minHeight: 640,
    title: 'Golem',
    backgroundColor: '#0b1424',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'electron-preload.cjs')
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(async () => {
  if(process.argv.includes('--golem-self-test')){
    try{
      const result=await require('./packaged-check.cjs').check(__dirname);
      console.log(JSON.stringify(result));app.exit(0);
    }catch(error){console.error(String(error));app.exit(1);}
    return;
  }
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

