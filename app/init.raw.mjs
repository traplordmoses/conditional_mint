import * as anchor from '@coral-xyz/anchor';
import {
  PublicKey,
  Keypair,
  SystemProgram,
  Connection,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from '@solana/web3.js';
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

// ---------- Provider-ish setup ----------
const payer = Keypair.fromSecretKey(
  Uint8Array.from(JSON.parse(readFileSync(WALLET, 'utf8')))
);
const connection = new Connection(RPC, 'confirmed');
const provider   = new anchor.AnchorProvider(connection, new anchor.Wallet(payer), {});
anchor.setProvider(provider);

// ---------- Load an IDL (on-chain preferred) ----------
let idl;
try {
  idl = await anchor.Program.fetchIdl(PROGRAM_ID, provider);
  if (!idl) throw new Error('fetchIdl returned null');
  console.log('Using on-chain IDL');
} catch (e) {
  console.warn('Falling back to local app/idl.onchain.json:', e.message);
  idl = JSON.parse(readFileSync('app/idl.onchain.json','utf8'));
}
if (!idl?.instructions) throw new Error('IDL missing instructions[]');

// Build an InstructionCoder so we can encode instruction data without using methods()
const coder = new anchor.BorshCoder(idl).instruction;

// ---------- Derive PDA + print mint authority ----------
const [mintAuthPda, bumpAuth] = PublicKey.findProgramAddressSync(
  [Buffer.from('mint-auth'), MINT.toBuffer()],
  PROGRAM_ID
);
console.log('Program ID:', PROGRAM_ID.toBase58());
console.log('Mint      :', MINT.toBase58());
console.log('mint-auth :', mintAuthPda.toBase58(), 'bump:', bumpAuth);
try {
  const acc = await connection.getParsedAccountInfo(MINT, 'confirmed');
  const info = acc?.value?.data?.parsed?.info;
  console.log('Mint authority (parsed):', info?.mintAuthority);
} catch (e) {
  console.warn('Could not read mint info:', e.message);
}

// ---------- Find the initialize IDL entry ----------
const initIx = idl.instructions.find(ix => ix.name === 'initialize');
if (!initIx) throw new Error("IDL has no 'initialize'");

// Initialize takes no args in your code now (bump comes from ctx.bumps["mint_auth"])
const data = coder.encode('initialize', {}); // <— raw instruction data

// Create the new config account keypair (must sign, program will create/allocate it)
const config = Keypair.generate();

// Build account metas in the exact order the IDL lists them
// From your printed IDL: ['config','mint_auth','mint','admin','system_program']
const keys = [
  { pubkey: config.publicKey,      isSigner: true,  isWritable: true  }, // #[account(init,...)]
  { pubkey: mintAuthPda,           isSigner: false, isWritable: false },
  { pubkey: MINT,                  isSigner: false, isWritable: true  },
  { pubkey: payer.publicKey,       isSigner: true,  isWritable: true  },
  { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
];

// Build and send the transaction
const ix  = new TransactionInstruction({ programId: PROGRAM_ID, keys, data });
const tx  = new Transaction().add(ix);
const sig = await sendAndConfirmTransaction(connection, tx, [payer, config], {
  commitment: 'confirmed',
});

console.log('✅ initialize() sent via raw instruction');
console.log('CONFIG:', config.publicKey.toBase58());
console.log('tx:', sig);
