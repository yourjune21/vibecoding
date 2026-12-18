import fs from 'node:fs';
const html=fs.readFileSync('index.html','utf8').replace('/* CLIENT */',()=>fs.readFileSync('qr.js','utf8')+'\n'+fs.readFileSync('app.js','utf8'));
fs.writeFileSync('worker.mjs','const page='+JSON.stringify(html)+';\n'+fs.readFileSync('server.mjs','utf8'));
fs.writeFileSync('preview.html',html);
