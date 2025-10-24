import * as anchor from '@coral-xyz/anchor';
import { readFileSync } from 'fs';
import { PublicKey, Keypair, SystemProgram } from '@solana/web3.js';

const RPC    = process.env.ANCHOR_PROVIDER_URL;
const WALLET = process.env.ANCHOR_WALLET;
const PID    = process.env.PROGRAM_ID;
const MINT_B58 = process.env.MINT;

if (!RPC) throw new Error('ANCHOR_PROVIDER_URL missing');
if (!WALLET) throw new Error('ANCHOR_WALLET missing');
if (!PID) throw new Error('PROGRAM_ID missing');
if (!MINT_B58) throw new Error('MINT missing');

const PROGRAM_ID = new PublicKey(PID);
const MINT       = new PublicKey(MINT_B58);

// Provider
const kp = Keypair.fromSecretKey(
  Uint8Array.from(JSON.parse(readFileSync(WALLET,'utf8')))
);
const connection = new anchor.web3.Connection(RPC, 'confirmed');
const provider   = new anchor.AnchorProvider(connection, new anchor.Wallet(kp), {});
anchor.setProvider(provider);

// Load ONLY the local client IDL (already sanitized)
const idl = JSON.parse(readFileSync('app/idl.client.json','utf8'));
const program = new anchor.Program(idl, PROGRAM_ID, provider);

// Derive PDA for mint authority
const [mintAuthPda, bumpAuth] = PublicKey.findProgramAddressSync(
  [Buffer.from('mint-auth'), MINT.toBuffer()],
  PROGRAM_ID
);

console.log('Program ID:', PROGRAM_ID.toBase58());
console.log('Mint:', MINT.toBase58());
console.log('Derived mint-auth PDA:', mintAuthPda.toBase58(), 'bump:', bumpAuth);

// Optional: verify current mint authority
try {
  const mintAccInfo = await connection.getParsedAccountInfo(MINT, 'confirmed');
  const mintData = mintAccInfo?.value?.data?.parsed?.info;
  const currentAuth = mintData?.mintAuthority;
  if (currentAuth && currentAuth !== mintAuthPda.toBase58()) {
    console.warn('⚠️  Mint authority != PDA');
    console.warn('   mint authority:', currentAuth);
    console.warn('   PDA          :', mintAuthPda.toBase58());
  } else if (currentAuth === null) {
    console.warn('⚠️  Mint authority is disabled (null). Set it to the PDA before minting.');
  } else {
    console.log('✅ Mint authority equals PDA.');
  }
} catch (e) {
  console.warn('Could not verify mint authority (non-fatal):', e.message);
}

// Create a new Config account keypair and call initialize()
const config = Keypair.generate();

const sig = await program.methods
  .initialize()
  .accounts({
    config: config.publicKey,
    mintAuth: mintAuthPda,
    mint: MINT,
    admin: kp.publicKey,
    systemProgram: SystemProgram.programId,
  })
  .signers([config])
  .rpc();

console.log('✅ init ok');
console.log('CONFIG:', config.publicKey.toBase58());
console.log('tx:', sig);
