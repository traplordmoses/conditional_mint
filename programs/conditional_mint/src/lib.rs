use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount};

declare_id!("34GDtMW6tYNLSMKWZNJdfF4tcQd6a1SASrDLR19j3LXv");

#[program]
pub mod conditional_mint {
    use super::*;

    /// Initializes the Config and records the bump for the "mint-auth" PDA.
    /// NOTE: We derive the bump from `ctx.bumps` instead of passing it in.
    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        let cfg = &mut ctx.accounts.config;
        cfg.admin = ctx.accounts.admin.key();
        cfg.mint = ctx.accounts.mint.key();
        cfg.bump_auth = ctx.bumps.mint_auth;
        Ok(())
    }


    /// Admin records that a user has locked something worth `amount` (base units).
    pub fn record_lock(ctx: Context<RecordLock>, amount: u64) -> Result<()> {
        require_keys_eq!(
            ctx.accounts.admin.key(),
            ctx.accounts.config.admin,
            CustomError::NotAdmin
        );
        let l = &mut ctx.accounts.lock;
        l.user = ctx.accounts.user.key();
        l.amount = amount;
        l.claimed = false;
        Ok(())
    }

    /// If a lock exists and is not claimed, mint that amount to user's ATA and mark claimed.
    pub fn mint_if_locked(ctx: Context<MintIfLocked>) -> Result<()> {
        let lock = &mut ctx.accounts.lock;
        require!(!lock.claimed, CustomError::AlreadyClaimed);
        require_keys_eq!(lock.user, ctx.accounts.user.key(), CustomError::WrongUser);

        // CPI to SPL token: mint_to using our PDA signer as mint authority
        let cfg = &ctx.accounts.config;
        let mint_key = ctx.accounts.mint.key(); // keep this value alive
        let seeds: &[&[u8]] = &[
            b"mint-auth",
            mint_key.as_ref(),
            &[cfg.bump_auth],
        ];
        let signer = &[seeds];

        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.user_ata.to_account_info(),
                authority: ctx.accounts.mint_auth.to_account_info(),
            },
            signer,
        );
        token::mint_to(cpi_ctx, lock.amount)?;
        lock.claimed = true;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(
        init,
        payer = admin,
        space = 8 + 32 + 32 + 1
    )]
    pub config: Account<'info, Config>,

    /// CHECK: PDA that will be the mint authority (no data account needed)
    #[account(seeds = [b"mint-auth", mint.key().as_ref()], bump)]
    pub mint_auth: UncheckedAccount<'info>,

    #[account(mut)]
    pub mint: Account<'info, Mint>,

    #[account(mut)]
    pub admin: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RecordLock<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(has_one = admin @ CustomError::NotAdmin)]
    pub config: Account<'info, Config>,

    /// PDA lock record: one per (user, mint)
    #[account(
        init,
        payer = admin,
        space = 8 + 32 + 8 + 1,
        seeds = [b"lock", user.key().as_ref(), config.mint.as_ref()],
        bump
    )]
    pub lock: Account<'info, Lock>,

    /// CHECK: just needed for address in seeds
    pub user: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct MintIfLocked<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    #[account(mut)]
    pub config: Account<'info, Config>,

    /// lock PDA must match (user, mint)
    #[account(
        mut,
        seeds = [b"lock", user.key().as_ref(), config.mint.as_ref()],
        bump
    )]
    pub lock: Account<'info, Lock>,

    /// CHECK: PDA signer seeds = ["mint-auth", mint]
    #[account(seeds = [b"mint-auth", mint.key().as_ref()], bump = config.bump_auth)]
    pub mint_auth: UncheckedAccount<'info>,

    #[account(mut, address = config.mint)]
    pub mint: Account<'info, Mint>,

    /// user's associated token account for this mint
    #[account(mut, constraint = user_ata.mint == mint.key(), constraint = user_ata.owner == user.key())]
    pub user_ata: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

#[account]
pub struct Config {
    pub admin: Pubkey,
    pub mint: Pubkey,
    pub bump_auth: u8,
}

#[account]
pub struct Lock {
    pub user: Pubkey,
    pub amount: u64,
    pub claimed: bool,
}

#[error_code]
pub enum CustomError {
    #[msg("Only admin can perform this action")]
    NotAdmin,
    #[msg("This lock has already been claimed")]
    AlreadyClaimed,
    #[msg("Wrong user for this lock")]
    WrongUser,
    #[msg("Missing bump for PDA")]
    MissingBump,
}
