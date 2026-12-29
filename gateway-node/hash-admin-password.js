'use strict';
const crypto=require('node:crypto');
let input='';
process.stdin.setEncoding('utf8');
process.stdin.on('data',chunk=>{input+=chunk;if(input.length>1024){console.error('Parol juda uzun.');process.exit(1);}});
process.stdin.on('end',()=>{
  const password=input.replace(/[\r\n]+$/,'');
  if(password.length<12){console.error('Admin paroli kamida 12 belgidan iborat bo‘lsin.');process.exit(1);}
  const salt=crypto.randomBytes(16);
  const hash=crypto.scryptSync(password,salt,64);
  process.stdout.write(`${salt.toString('hex')}:${hash.toString('hex')}\n`);
  input='';
});
