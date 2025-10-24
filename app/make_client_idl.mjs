import fs from "fs";

// Source (Anchor build output) -> target (client-only)
const SRC = "target/idl/conditional_mint.json";
const OUT = "app/idl.client.json";

// 1) load the raw Anchor IDL
const raw = JSON.parse(fs.readFileSync(SRC, "utf8"));

// 2) build a *sanitized* client IDL:
//  - keep only what's needed by the JS client (name/version/instructions)
//  - set metadata.address to your actual program id
//  - strip any 'address' fields in nested account metas (avoid undefined=>PublicKey errors)
const PROGRAM_ID = process.env.PROGRAM_ID || "";
if (!PROGRAM_ID) {
  console.error("Missing env PROGRAM_ID (export it first).");
  process.exit(1);
}

const clean = {
  name: raw.name || "conditional_mint",
  version: raw.version || "0.1.0",
  metadata: { address: PROGRAM_ID },
  instructions: (raw.instructions || []).map(ix => ({
    name: ix.name,
    // args & discriminator are all the coder needs to encode the instruction data
    // (accounts are provided at call time via .accounts({...}))
    discriminator: ix.discriminator,
    args: ix.args || [],
    // keep a minimal accounts shape, but remove any 'address' fields if present
    accounts: (ix.accounts || []).map(a => {
      const { address, ...rest } = a || {};
      // if there are nested accounts (e.g. "accounts" for remaining accounts), sanitize those too
      if (Array.isArray(rest.accounts)) {
        rest.accounts = rest.accounts.map(sub => {
          const { address: _addr, ...r } = sub || {};
          return r;
        });
      }
      return rest;
    }),
  })),
};

// 3) save
fs.mkdirSync("app", { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(clean, null, 2));
console.log("✅ Wrote", OUT);
console.log("Summary:", {
  name: clean.name,
  version: clean.version,
  programId: clean.metadata.address,
  instructions: clean.instructions.length,
});
