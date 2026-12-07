use sea_orm::{
    ConnectionTrait, DbBackend, DeriveIden,
    sea_query::{ColumnDef, ForeignKey, ForeignKeyAction, Index, Table},
};

use crate::{sql_migrations::Users, sql_tables::DbConnection};

/// Applications that registered themselves with the OAuth server.
#[derive(DeriveIden)]
pub enum OauthClients {
    Table,
    ClientId,
    ClientName,
    RedirectUris,
    CreationDate,
    ExpiryDate,
}

/// Access that a user gave to an application.
#[derive(DeriveIden)]
pub enum OauthGrants {
    Table,
    GrantId,
    ClientId,
    UserId,
    Scope,
    Resource,
    RedirectUri,
    CodeChallenge,
    CodeHash,
    CodeExpiryDate,
    CodeUsedDate,
    CreationDate,
    LastUsedDate,
}

/// Token pairs of a grant.
#[derive(DeriveIden)]
pub enum OauthTokens {
    Table,
    RefreshTokenHash,
    RefreshExpiryDate,
    AccessTokenHash,
    AccessExpiryDate,
    GrantId,
    RotationDate,
}

/// This needs to be initialized after the domain tables are.
///
/// Like the JWT tables, these hold sessions rather than directory data, so they are created on
/// startup outside of the versioned migrations.
pub async fn init_table(pool: &DbConnection) -> std::result::Result<(), sea_orm::DbErr> {
    let builder = pool.get_database_backend();

    pool.execute(
        builder.build(
            Table::create()
                .table(OauthClients::Table)
                .if_not_exists()
                .col(
                    ColumnDef::new(OauthClients::ClientId)
                        .string_len(36)
                        .not_null()
                        .primary_key(),
                )
                .col(
                    ColumnDef::new(OauthClients::ClientName)
                        .string_len(255)
                        .not_null(),
                )
                .col(ColumnDef::new(OauthClients::RedirectUris).text().not_null())
                .col(
                    ColumnDef::new(OauthClients::CreationDate)
                        .date_time()
                        .not_null(),
                )
                .col(
                    ColumnDef::new(OauthClients::ExpiryDate)
                        .date_time()
                        .not_null(),
                ),
        ),
    )
    .await?;

    pool.execute(
        builder.build(
            Table::create()
                .table(OauthGrants::Table)
                .if_not_exists()
                .col(
                    ColumnDef::new(OauthGrants::GrantId)
                        .string_len(36)
                        .not_null()
                        .primary_key(),
                )
                .col(
                    ColumnDef::new(OauthGrants::ClientId)
                        .string_len(36)
                        .not_null(),
                )
                .col(
                    ColumnDef::new(OauthGrants::UserId)
                        .string_len(255)
                        .not_null(),
                )
                .col(
                    ColumnDef::new(OauthGrants::Scope)
                        .string_len(255)
                        .not_null(),
                )
                .col(ColumnDef::new(OauthGrants::Resource).text().not_null())
                .col(ColumnDef::new(OauthGrants::RedirectUri).text().not_null())
                .col(
                    ColumnDef::new(OauthGrants::CodeChallenge)
                        .string_len(64)
                        .not_null(),
                )
                .col(
                    ColumnDef::new(OauthGrants::CodeHash)
                        .string_len(64)
                        .not_null()
                        .unique_key(),
                )
                .col(
                    ColumnDef::new(OauthGrants::CodeExpiryDate)
                        .date_time()
                        .not_null(),
                )
                .col(ColumnDef::new(OauthGrants::CodeUsedDate).date_time())
                .col(
                    ColumnDef::new(OauthGrants::CreationDate)
                        .date_time()
                        .not_null(),
                )
                .col(ColumnDef::new(OauthGrants::LastUsedDate).date_time())
                .foreign_key(
                    ForeignKey::create()
                        .name("OauthGrantsClientForeignKey")
                        .from(OauthGrants::Table, OauthGrants::ClientId)
                        .to(OauthClients::Table, OauthClients::ClientId)
                        .on_delete(ForeignKeyAction::Cascade)
                        .on_update(ForeignKeyAction::Cascade),
                )
                .foreign_key(
                    ForeignKey::create()
                        .name("OauthGrantsUserForeignKey")
                        .from(OauthGrants::Table, OauthGrants::UserId)
                        .to(Users::Table, Users::UserId)
                        .on_delete(ForeignKeyAction::Cascade)
                        .on_update(ForeignKeyAction::Cascade),
                ),
        ),
    )
    .await?;

    pool.execute(
        builder.build(
            Table::create()
                .table(OauthTokens::Table)
                .if_not_exists()
                .col(
                    ColumnDef::new(OauthTokens::RefreshTokenHash)
                        .string_len(64)
                        .not_null()
                        .primary_key(),
                )
                .col(
                    ColumnDef::new(OauthTokens::RefreshExpiryDate)
                        .date_time()
                        .not_null(),
                )
                .col(
                    ColumnDef::new(OauthTokens::AccessTokenHash)
                        .string_len(64)
                        .not_null()
                        .unique_key(),
                )
                .col(
                    ColumnDef::new(OauthTokens::AccessExpiryDate)
                        .date_time()
                        .not_null(),
                )
                .col(
                    ColumnDef::new(OauthTokens::GrantId)
                        .string_len(36)
                        .not_null(),
                )
                .col(ColumnDef::new(OauthTokens::RotationDate).date_time())
                .foreign_key(
                    ForeignKey::create()
                        .name("OauthTokensGrantForeignKey")
                        .from(OauthTokens::Table, OauthTokens::GrantId)
                        .to(OauthGrants::Table, OauthGrants::GrantId)
                        .on_delete(ForeignKeyAction::Cascade)
                        .on_update(ForeignKeyAction::Cascade),
                ),
        ),
    )
    .await?;

    // MySQL indexes foreign keys by itself, and has no "CREATE INDEX IF NOT EXISTS".
    if builder != DbBackend::MySql {
        for statement in [
            Index::create()
                .if_not_exists()
                .name("oauth-grants-client-id")
                .table(OauthGrants::Table)
                .col(OauthGrants::ClientId)
                .to_owned(),
            Index::create()
                .if_not_exists()
                .name("oauth-grants-user-id")
                .table(OauthGrants::Table)
                .col(OauthGrants::UserId)
                .to_owned(),
            Index::create()
                .if_not_exists()
                .name("oauth-tokens-grant-id")
                .table(OauthTokens::Table)
                .col(OauthTokens::GrantId)
                .to_owned(),
        ] {
            pool.execute(builder.build(&statement)).await?;
        }
    }

    Ok(())
}
