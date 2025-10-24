import fs from 'fs';

const p = 'app/idl.client.json';
if (!fs.existsSync(p)) {
  throw new Error(`Missing ${p}. Make sure you created it from your build output.`);
}
const idl = JSON.parse(fs.readFileSync(p,'utf8'));

// Ensure metadata.address is set (falls back to env PROGRAM_ID)
idl.metadata ||= {};
idl.metadata.address = idl.metadata.address || process.env.PROGRAM_ID;
if (!idl.metadata.address) {
  throw new Error('idl.metadata.address missing and PROGRAM_ID not set');
}

function stripEmptyAddresses(obj) {
  if (Array.isArray(obj)) return obj.map(stripEmptyAddresses);
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'address' && (v === undefined || v === null || v === '')) continue;
      out[k] = stripEmptyAddresses(v);
    }
    return out;
  }
  return obj;
}

const cleaned = stripEmptyAddresses(idl);
fs.writeFileSync(p, JSON.stringify(cleaned, null, 2));

console.log('✅ IDL sanitized');
console.log('name:', cleaned.name);
console.log('metadata.address:', cleaned?.metadata?.address);
console.log('#instructions:', (cleaned.instructions || []).length);
console.log('#accounts:', (cleaned.accounts || []).length);
