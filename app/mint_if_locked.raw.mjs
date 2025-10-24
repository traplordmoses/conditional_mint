import * as anchor from '@coral-xyz/anchor';
import { PublicKey, Keypair, Connection, Transaction, TransactionInstruction } from '@solana/web3.js';
import { readFileSync } from 'fs';

// ----- ENV -----
const RPC        = process.env.ANCHOR_PROVIDER_URL;
const WALLET     = process.env.ANCHOR_WALLET;
const PROGRAM_ID = new PublicKey(process.env.PROGRAM_ID);
const CONFIG     = new PublicKey(process.env.CONFIG);
const USER       = new PublicKey(process.env.USER);       // signer who will receive tokens
const USER_ATA   = new PublicKey(process.env.USER_ATA);   // user's ATA for the mint

if (!RPC || !WALLET || !PROGRAM_ID || !CONFIG || !USER || !USER_ATA) {
  throw new Error('Missing one of: ANCHOR_PROVIDER_URL, ANCHOR_WALLET, PROGRAM_ID, CONFIG, USER, USER_ATA');
}

// Provider / payer (same as USER for this demo)
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(WALLET, 'utf8'))));
const connection = new Connection(RPC, 'confirmed');

// --- Fetch Config to get mint + bump ---
const cfgAcc = await connection.getAccountInfo(CONFIG, 'confirmed');
if (!cfgAcc?.data || cfgAcc.data.length < 8 + 32 + 32 + 1) {
  throw new Error('Config account not found or too small');
}
const data = cfgAcc.data;
const MINT = new PublicKey(data.slice(8 + 32, 8 + 32 + 32)); // after discr+admin

// Derive lock PDA = ["lock", user, mint]
const [lockPda] = PublicKey.findProgramAddressSync(
  [Buffer.from('lock'), USER.toBuffer(), MINT.toBuffer()],
  PROGRAM_ID
);

// Derive mint-auth PDA = ["mint-auth", mint]
const [mintAuthPda] = PublicKey.findProgramAddressSync(
  [Buffer.from('mint-auth'), MINT.toBuffer()],
  PROGRAM_ID
);

// Load IDL coder
const idl = await anchor.Program.fetchIdl(PROGRAM_ID, { connection });
if (!idl) throw new Error('Could not fetch on-chain IDL');
const coder = new anchor.BorshCoder(idl);

// Encode instruction data for mint_if_locked() (no args)
const ixData = coder.instruction.encode('mint_if_locked', {});

// Accounts (order must match IDL):
// user (signer), config, lock (mut), mint_auth, mint (mut), user_ata (mut), token_program
const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const keys = [
  { pubkey: USER,             isSigner: true,  isWritable: true  }, // user
  { pubkey: CONFIG,           isSigner: false, isWritable: true  }, // config (mut per IDL)
  { pubkey: lockPda,          isSigner: false, isWritable: true  }, // lock
  { pubkey: mintAuthPda,      isSigner: false, isWritable: false }, // pda signer
  { pubkey: MINT,             isSigner: false, isWritable: true  }, // mint
  { pubkey: USER_ATA,         isSigner: false, isWritable: true  }, // destination ATA
  { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }, // token program
];

const ix = new TransactionInstruction({
  programId: PROGRAM_ID,
  keys,
  data: ixData,
});

const tx = new Transaction().add(ix);
tx.feePayer = payer.publicKey;

const sig = await connection.sendTransaction(tx, [payer], { skipPreflight: false, preflightCommitment: 'confirmed' });

console.log('✅ mint_if_locked sent');
console.log('LOCK PDA  :', lockPda.toBase58());
console.log('MINT AUTH :', mintAuthPda.toBase58());
console.log('tx        :', sig);
