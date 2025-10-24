import fs from 'fs';

const p = 'app/idl.json';
const idl = JSON.parse(fs.readFileSync(p, 'utf8'));

// Ensure program name
if (!idl.name) idl.name = 'conditional_mint';
if (!idl.version) idl.version = '0.1.0';

// Ensure account type definitions for Config & Lock
idl.accounts = idl.accounts || [];
for (const acc of idl.accounts) {
  if (!acc?.name) continue;
  if (!acc.type) {
    if (acc.name === 'Config') {
      acc.type = {
        kind: 'struct',
        fields: [
          { name: 'admin', type: 'publicKey' },
          { name: 'mint',  type: 'publicKey' },
          { name: 'bumpAuth', type: 'u8' }, // matches Rust field `bump_auth`
        ],
      };
    } else if (acc.name === 'Lock') {
      acc.type = {
        kind: 'struct',
        fields: [
          { name: 'user', type: 'publicKey' },
          { name: 'amount', type: 'u64' },
          { name: 'claimed', type: 'bool' },
        ],
      };
    }
  }
}

// Make sure instructions exist (they should already)
if (!idl.instructions || !idl.instructions.length) {
  console.warn('⚠️  IDL has no instructions — program.methods.* will not work.');
}

fs.writeFileSync(p, JSON.stringify(idl, null, 2));
console.log('✅ Patched IDL:', { name: idl.name, accounts: idl.accounts.length });
console.log('First account entry now:', idl.accounts[0]);
