import {PublicKey, Connection} from '@solana/web3.js';

const RPC   = process.env.ANCHOR_PROVIDER_URL;
const PID   = new PublicKey(process.env.PROGRAM_ID);
const USER  = new PublicKey(process.env.USER);     // export USER=... before running
const MINT  = new PublicKey(process.env.MINT);

const [lockPda] = PublicKey.findProgramAddressSync(
  [Buffer.from('lock'), USER.toBuffer(), MINT.toBuffer()],
  PID
);

const conn = new Connection(RPC,'confirmed');
const ai = await conn.getAccountInfo(lockPda);
console.log('Lock PDA :', lockPda.toBase58());
console.log('Exists   :', !!ai);
