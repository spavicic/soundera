// Run by the deployment: writes the published version into public/version.js.
import {readFile,writeFile} from 'node:fs/promises';
const {version}=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
const build=process.argv[2];
if(!/^\d+$/.test(build??''))throw Error('Usage: node scripts/stamp-version.js <build number>');
const file=new URL('../public/version.js',import.meta.url),before=await readFile(file,'utf8');
const after=before.replace(/version = "[^"]*"/,`version = "${version}+${build}"`);
if(after===before)throw Error('version.js was not stamped');
await writeFile(file,after);
console.log(`${version}+${build}`);
