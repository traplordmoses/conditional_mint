# conditional_mint (Solana / Anchor)

**What this does:** Admin records a "lock" for a user (amount in base units).  
The user can then mint exactly that amount of SPL tokens from a PDA mint authority (once).

## Contracts
- Program ID: `34GDtMW6tYNLSMKWZNJdfF4tcQd6a1SASrDLR19j3LXv`
- Mint:       `EHcdesTRWdo5CuZSFTMp67b1NvMmbYiatm4V6dNxMM2E`
- Config:     `<fill your CONFIG address>`

## Setup
1) `cp .env.example .env` and fill values.
2) Export env in your shell or use a process runner that loads `.env`.

## Commands
```bash
# record a lock (admin)
export USER=<recipient pubkey>
export USER_ATA=<recipient's token account for the mint>
export AMOUNT_BASE_UNITS=1000000000
npm run sol:lock

# user mints (must match USER + mint above)
npm run sol:mint

# read the lock PDA
export USER=<pubkey>
npm run sol:read






