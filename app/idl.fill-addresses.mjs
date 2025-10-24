import fs from 'fs';

const p = 'app/idl.client.json';
const idl = JSON.parse(fs.readFileSync(p, 'utf8'));

// Known program addresses
const ADDRS = {
  systemProgram: '11111111111111111111111111111111',
  tokenProgram:  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
};

// Fallback for dynamic accounts (won't be used if you pass accounts explicitly)
const FALLBACK = ADDRS.systemProgram;

for (const ix of idl.instructions || []) {
  for (const a of ix.accounts || []) {
    // Fill ONLY if missing or falsy
    if (!('address' in a) || !a.address) {
      if (ADDRS[a.name]) {
        a.address = ADDRS[a.name];
      } else {
        a.address = FALLBACK;
      }
    }
  }
}

idl.metadata ||= {};
idl.metadata.address ||= process.env.PROGRAM_ID;

fs.writeFileSync(p, JSON.stringify(idl, null, 2));
console.log('✅ Filled addresses in IDL');
console.log('Program ID in metadata:', idl.metadata.address);
