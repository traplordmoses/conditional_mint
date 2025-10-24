import * as anchor from '@coral-xyz/anchor';
import { PublicKey, Keypair, Connection, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import { readFileSync } from 'fs';
import BN from 'bn.js';

// ----- ENV -----
const RPC      = process.env.ANCHOR_PROVIDER_URL;
const WALLET   = process.env.ANCHOR_WALLET;
const PROGRAM_ID = new PublicKey(process.env.PROGRAM_ID);
const CONFIG     = new PublicKey(process.env.CONFIG);
const USER       = new PublicKey(process.env.USER);       // wallet to lock for
const AMOUNT     = process.env.AMOUNT_BASE_UNITS;         // u64 (string/number)

// sanity
if (!RPC || !WALLET || !PROGRAM_ID || !CONFIG || !USER || !AMOUNT) {
  throw new Error('Missing one of: ANCHOR_PROVIDER_URL, ANCHOR_WALLET, PROGRAM_ID, CONFIG, USER, AMOUNT_BASE_UNITS');
}

// Provider / payer
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(WALLET, 'utf8'))));
const connection = new Connection(RPC, 'confirmed');

// --- Fetch Config account to get the mint pubkey (layout: 8 discr + 32 admin + 32 mint + 1 bump) ---
const cfgAcc = await connection.getAccountInfo(CONFIG, 'confirmed');
if (!cfgAcc?.data || cfgAcc.data.length < 8 + 32 + 32 + 1) {
  throw new Error('Config account not found or too small');
}
const cfgData = cfgAcc.data;
const mintBytes = cfgData.slice(8 + 32, 8 + 32 + 32);
const MINT = new PublicKey(mintBytes);

// Derive lock PDA = ["lock", user, mint]
const [lockPda] = PublicKey.findProgramAddressSync(
  [Buffer.from('lock'), USER.toBuffer(), MINT.toBuffer()],
  PROGRAM_ID
);

// Load the minimal on-chain IDL and construct a Borsh coder
const idl = await anchor.Program.fetchIdl(PROGRAM_ID, { connection });
if (!idl) throw new Error('Could not fetch on-chain IDL');
const coder = new anchor.BorshCoder(idl);

// Encode instruction data for record_lock(amount: u64)
const data = coder.instruction.encode('record_lock', { amount: new BN(String(AMOUNT)) });

// Accounts (order must match the IDL): admin, config, lock, user, system_program
const keys = [
  { pubkey: payer.publicKey,   isSigner: true,  isWritable: true  }, // admin (you)
  { pubkey: CONFIG,            isSigner: false, isWritable: false }, // config
  { pubkey: lockPda,           isSigner: false, isWritable: true  }, // lock (init)
  { pubkey: USER,              isSigner: false, isWritable: false }, // user
  { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
];

const ix = new TransactionInstruction({
  programId: PROGRAM_ID,
  keys,
  data,
});

const tx = new Transaction().add(ix);
tx.feePayer = payer.publicKey;

const sig = await connection.sendTransaction(tx, [payer], { skipPreflight: false, preflightCommitment: 'confirmed' });

console.log('✅ record_lock sent');
console.log('LOCK PDA:', lockPda.toBase58());
console.log('amount  :', AMOUNT);
console.log('tx      :', sig);
