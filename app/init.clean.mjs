// app/init.clean.mjs
import * as anchor from '@coral-xyz/anchor';
import { PublicKey, Keypair, SystemProgram, Connection } from '@solana/web3.js';
import { readFileSync } from 'fs';

// ---------- ENV ----------
const RPC      = process.env.ANCHOR_PROVIDER_URL;
const WALLET   = process.env.ANCHOR_WALLET;
const PID      = process.env.PROGRAM_ID;
const MINT_B58 = process.env.MINT;
if (!RPC) throw new Error('ANCHOR_PROVIDER_URL missing');
if (!WALLET) throw new Error('ANCHOR_WALLET missing');
if (!PID) throw new Error('PROGRAM_ID missing');
if (!MINT_B58) throw new Error('MINT missing');

const PROGRAM_ID = new PublicKey(PID);
const MINT       = new PublicKey(MINT_B58);

// ---------- Provider ----------
const payer = Keypair.fromSecretKey(
  Uint8Array.from(JSON.parse(readFileSync(WALLET, 'utf8')))
);
const connection = new Connection(RPC, 'confirmed');
const provider   = new anchor.AnchorProvider(connection, new anchor.Wallet(payer), {});
anchor.setProvider(provider);

// ---------- IDL (on-chain first, fallback local) ----------
let idl;
try {
  idl = await anchor.Program.fetchIdl(PROGRAM_ID, provider);
  if (!idl) throw new Error('fetchIdl returned null');
  console.log('Using on-chain IDL');
} catch (e) {
  console.warn('Could not fetch on-chain IDL; falling back to app/idl.onchain.json:', e.message);
  idl = JSON.parse(readFileSync('app/idl.onchain.json', 'utf8'));
}

// ---------- Sanitize IDL (IMPORTANT) ----------
if (!idl || !Array.isArray(idl.instructions)) {
  throw new Error('IDL malformed: missing instructions[]');
}
// force the correct program address (good hygiene)
idl.metadata = idl.metadata ?? {};
idl.metadata.address = PROGRAM_ID.toBase58();

// **DO THIS:** remove the `accounts` block so Program constructor won’t try to size() them
delete idl.accounts;

// also drop any bogus `address` fields inside ix.accounts
for (const ix of idl.instructions) {
  for (const a of ix.accounts ?? []) {
    if (Object.prototype.hasOwnProperty.call(a, 'address')) {
      if (typeof a.address !== 'string' || a.address.length === 0) delete a.address;
    }
  }
}

console.log('IDL ok — name:', idl.name ?? '(none)', 'ix:', idl.instructions.length);

// ---------- Program ----------
const program = new anchor.Program(idl, PROGRAM_ID, provider);

// ---------- PDAs ----------
const [mintAuthPda, bumpAuth] = PublicKey.findProgramAddressSync(
  [Buffer.from('mint-auth'), MINT.toBuffer()],
  PROGRAM_ID
);
console.log('Program ID:', PROGRAM_ID.toBase58());
console.log('Mint      :', MINT.toBase58());
console.log('mint-auth :', mintAuthPda.toBase58(), 'bump:', bumpAuth);

// Optional sanity: current mint authority
try {
  const acc  = await connection.getParsedAccountInfo(MINT, 'confirmed');
  const info = acc?.value?.data?.parsed?.info;
  console.log('Mint authority (parsed):', info?.mintAuthority);
} catch (e) {
  console.warn('Could not read mint info:', e.message);
}

// --- Inspect the IDL to see what 'initialize' expects ---
const initIx = (idl.instructions || []).find(ix => ix.name === 'initialize');
if (!initIx) throw new Error("IDL has no 'initialize' instruction");
console.log('initialize expects accounts:', initIx.accounts.map(a => a.name));

// Create the Config keypair NOW (it must sign the init)
const config = Keypair.generate();

// Build the accounts object using the EXACT snake_case keys from the IDL
const initializeAccounts = {
  config:         config.publicKey,
  mint_auth:      mintAuthPda,
  mint:           MINT,
  admin:          payer.publicKey,
  system_program: SystemProgram.programId,
};
console.log('Supplying accounts (snake_case):', Object.keys(initializeAccounts));

// ---------- Send initialize (no args; bump comes from ctx.bumps["mint_auth"]) ----------
const sig = await program.methods
  .initialize()
  .accountsStrict(initializeAccounts)
  .signers([config]) // config MUST sign (it’s being created)
  .rpc();

console.log('✅ initialize() sent');
console.log('CONFIG:', config.publicKey.toBase58());
console.log('tx:', sig);