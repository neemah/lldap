//! Clients, grants and tokens in the database. Codes and tokens are only stored hashed.
//!
//! Several requests can work on the same grant at once, so every change starts by locking its row.

use super::protocol::{Scopes, generate_secret, hash_secret, verify_code_challenge};
use chrono::{Duration, NaiveDateTime, Utc};
use lldap_domain::types::UserId;
use lldap_domain_model::{
    error::{DomainError, Result},
    model::{
        self, JwtStorageColumn, OauthClientsColumn, OauthGrantsColumn, OauthTokensColumn,
        UserColumn, oauth_clients, oauth_grants, oauth_tokens,
    },
};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, DatabaseConnection, DatabaseTransaction,
    DbBackend, EntityTrait, IntoActiveModel, IsolationLevel, QueryFilter, QueryOrder, QuerySelect,
    QueryTrait, TransactionTrait,
    sea_query::{Condition, Expr},
};
use tracing::{info, warn};
use uuid::Uuid;

const CODE_LIFETIME: Duration = Duration::minutes(10);
pub const ACCESS_TOKEN_LIFETIME: Duration = Duration::hours(1);
const REFRESH_TOKEN_LIFETIME: Duration = Duration::days(30);
/// How long a replaced refresh token still gives a new pair.
///
/// Sessions of one client can share a pair, for instance several windows of an editor. The first
/// one to refresh replaces the token, and the others come with the old one when their access token
/// expires, which is at most its lifetime later.
const REFRESH_REUSE_WINDOW: Duration = ACCESS_TOKEN_LIFETIME;
/// For a client that nobody finished connecting.
const UNUSED_CLIENT_LIFETIME: Duration = Duration::days(7);
/// After the last use. Clients remember their registration, and cannot connect again if it's gone.
const USED_CLIENT_LIFETIME: Duration = Duration::days(90);
/// Expired rows stay for a while, so that the cleanup never races with a request that still saw
/// them as valid.
const CLEANUP_MARGIN: Duration = Duration::hours(1);
/// Limits how often reading through a token writes to the database.
const LAST_USED_PRECISION: Duration = Duration::minutes(5);

fn now() -> NaiveDateTime {
    Utc::now().naive_utc()
}

#[derive(Clone)]
pub struct OAuthStore {
    pool: DatabaseConnection,
}

pub struct Client {
    pub id: String,
    pub name: String,
    pub redirect_uris: Vec<String>,
    pub creation_date: NaiveDateTime,
}

impl TryFrom<oauth_clients::Model> for Client {
    type Error = DomainError;
    fn try_from(client: oauth_clients::Model) -> Result<Self> {
        Ok(Self {
            redirect_uris: serde_json::from_str(&client.redirect_uris).map_err(|e| {
                DomainError::InternalError(format!("Invalid redirect URIs in the database: {e}"))
            })?,
            id: client.client_id,
            name: client.client_name,
            creation_date: client.creation_date,
        })
    }
}

pub struct NewGrant {
    pub client_id: String,
    pub user_id: UserId,
    pub scopes: Scopes,
    pub resource: String,
    pub redirect_uri: String,
    pub code_challenge: String,
}

pub struct TokenPair {
    pub access_token: String,
    pub refresh_token: String,
    pub scope: String,
}

/// The reason of a refusal is for the log only: the client always gets the same error.
pub type Issued = std::result::Result<TokenPair, &'static str>;

/// A grant behind a valid access token.
pub struct ActiveGrant {
    pub user_id: UserId,
    pub client_id: String,
    pub client_name: String,
    pub scopes: Scopes,
    pub resource: String,
}

pub struct Connection {
    pub id: String,
    pub client_name: String,
    pub redirect_uri: String,
    pub scope: String,
    pub creation_date: NaiveDateTime,
    pub last_used_date: Option<NaiveDateTime>,
}

async fn lock_grant(
    transaction: &DatabaseTransaction,
    filter: Condition,
) -> Result<Option<oauth_grants::Model>> {
    Ok(model::OauthGrants::find()
        .filter(filter)
        .lock_exclusive()
        .one(transaction)
        .await?)
}

/// The tokens go with it.
async fn delete_grant(transaction: &DatabaseTransaction, grant_id: &str) -> Result<()> {
    model::OauthGrants::delete_by_id(grant_id)
        .exec(transaction)
        .await?;
    Ok(())
}

async fn extend_client(transaction: &DatabaseTransaction, client_id: &str) -> Result<bool> {
    let result = model::OauthClients::update_many()
        .col_expr(
            OauthClientsColumn::ExpiryDate,
            Expr::value(now() + USED_CLIENT_LIFETIME),
        )
        .filter(OauthClientsColumn::ClientId.eq(client_id))
        .exec(transaction)
        .await?;
    Ok(result.rows_affected > 0)
}

async fn issue_tokens(
    transaction: &DatabaseTransaction,
    grant: &oauth_grants::Model,
) -> Result<TokenPair> {
    let now = now();
    let pair = TokenPair {
        access_token: generate_secret("at"),
        refresh_token: generate_secret("rt"),
        scope: grant.scope.clone(),
    };
    oauth_tokens::Model {
        refresh_token_hash: hash_secret(&pair.refresh_token),
        refresh_expiry_date: now + REFRESH_TOKEN_LIFETIME,
        access_token_hash: hash_secret(&pair.access_token),
        access_expiry_date: now + ACCESS_TOKEN_LIFETIME,
        grant_id: grant.grant_id.clone(),
        rotation_date: None,
    }
    .into_active_model()
    .insert(transaction)
    .await?;
    Ok(pair)
}

impl OAuthStore {
    pub fn new(pool: DatabaseConnection) -> Self {
        Self { pool }
    }

    /// After waiting for a lock, the statements have to see what the other request has committed.
    /// With the default isolation level of MySQL they see the old state, and MariaDB fails.
    async fn begin(&self) -> Result<DatabaseTransaction> {
        // SQLite has a single writer, and no isolation levels.
        let isolation_level = match self.pool.get_database_backend() {
            DbBackend::Sqlite => None,
            _ => Some(IsolationLevel::ReadCommitted),
        };
        Ok(self.pool.begin_with_config(isolation_level, None).await?)
    }

    pub async fn register_client(
        &self,
        name: String,
        redirect_uris: Vec<String>,
    ) -> Result<Client> {
        let now = now();
        let client = oauth_clients::Model {
            client_id: Uuid::new_v4().to_string(),
            client_name: name,
            redirect_uris: serde_json::json!(redirect_uris).to_string(),
            creation_date: now,
            expiry_date: now + UNUSED_CLIENT_LIFETIME,
        };
        client
            .clone()
            .into_active_model()
            .insert(&self.pool)
            .await?;
        client.try_into()
    }

    pub async fn find_client(&self, client_id: &str) -> Result<Option<Client>> {
        model::OauthClients::find_by_id(client_id)
            .one(&self.pool)
            .await?
            .map(Client::try_from)
            .transpose()
    }

    /// Records the consent of a user, and returns the authorization code for the client.
    ///
    /// `jwt_hash` is the web session that gave the consent. A password change ends the sessions
    /// and the grants of the user: checking the session again under a lock on the user makes sure
    /// that a consent given at the same time doesn't outlive it. Returns `None` if the session, or
    /// the client, is gone.
    pub async fn create_grant(&self, grant: NewGrant, jwt_hash: u64) -> Result<Option<String>> {
        let transaction = self.begin().await?;
        let user_exists = model::User::find_by_id(grant.user_id.clone())
            .select_only()
            .column(UserColumn::UserId)
            .lock_exclusive()
            .into_tuple::<(UserId,)>()
            .one(&transaction)
            .await?
            .is_some();
        let session_exists = model::JwtStorage::find_by_id(jwt_hash as i64)
            .filter(JwtStorageColumn::UserId.eq(&grant.user_id))
            .filter(JwtStorageColumn::Blacklisted.eq(false))
            .one(&transaction)
            .await?
            .is_some();
        if !user_exists || !session_exists || !extend_client(&transaction, &grant.client_id).await?
        {
            return Ok(None);
        }
        let code = generate_secret("ac");
        let now = now();
        oauth_grants::Model {
            grant_id: Uuid::new_v4().to_string(),
            client_id: grant.client_id,
            user_id: grant.user_id,
            scope: grant.scopes.to_string(),
            resource: grant.resource,
            redirect_uri: grant.redirect_uri,
            code_challenge: grant.code_challenge,
            code_hash: hash_secret(&code),
            code_expiry_date: now + CODE_LIFETIME,
            code_used_date: None,
            creation_date: now,
            last_used_date: None,
        }
        .into_active_model()
        .insert(&transaction)
        .await?;
        transaction.commit().await?;
        Ok(Some(code))
    }

    /// Exchanges an authorization code for tokens. A code that comes twice has leaked, so the
    /// whole grant is revoked (OAuth 2.1, section 4.1.3).
    pub async fn exchange_code(
        &self,
        code: &str,
        client_id: &str,
        redirect_uri: &str,
        code_verifier: &str,
    ) -> Result<Issued> {
        let transaction = self.begin().await?;
        let filter = OauthGrantsColumn::CodeHash.eq(hash_secret(code));
        let Some(grant) = lock_grant(&transaction, Condition::all().add(filter)).await? else {
            return Ok(Err("unknown code"));
        };
        if grant.client_id != client_id {
            return Ok(Err("the code belongs to another client"));
        }
        if grant.code_used_date.is_some() {
            delete_grant(&transaction, &grant.grant_id).await?;
            transaction.commit().await?;
            warn!(user = %grant.user_id, client_id, "OAuth code used twice, the connection is revoked");
            return Ok(Err("the code was already used"));
        }
        if grant.code_expiry_date <= now() {
            return Ok(Err("expired code"));
        }
        if grant.redirect_uri != redirect_uri {
            return Ok(Err("redirect_uri differs from the authorization request"));
        }
        if !verify_code_challenge(code_verifier, &grant.code_challenge) {
            return Ok(Err("code_verifier doesn't match the code_challenge"));
        }
        model::OauthGrants::update_many()
            .col_expr(OauthGrantsColumn::CodeUsedDate, Expr::value(now()))
            .filter(OauthGrantsColumn::GrantId.eq(&grant.grant_id))
            .exec(&transaction)
            .await?;
        let pair = issue_tokens(&transaction, &grant).await?;
        transaction.commit().await?;
        info!(user = %grant.user_id, client_id, scope = %grant.scope, "OAuth client connected");
        Ok(Ok(pair))
    }

    /// Exchanges a refresh token for a new pair. The other pairs of the grant are not touched, and
    /// neither is the access token of this one, which works until it expires.
    ///
    /// After `REFRESH_REUSE_WINDOW`, a replaced token is refused, but the grant stays. OAuth 2.1
    /// (section 4.3.1) would revoke it, since the token may be a stolen copy. Here it is more likely
    /// a window of the client that was idle, and that must not disconnect the other ones.
    pub async fn refresh(
        &self,
        refresh_token: &str,
        client_id: &str,
        requested_scopes: Option<&Scopes>,
    ) -> Result<Issued> {
        let token_hash = hash_secret(refresh_token);
        let transaction = self.begin().await?;
        let Some(token) = model::OauthTokens::find_by_id(&token_hash)
            .one(&transaction)
            .await?
        else {
            return Ok(Err("unknown refresh token"));
        };
        let filter = OauthGrantsColumn::GrantId.eq(token.grant_id);
        let grant = lock_grant(&transaction, Condition::all().add(filter)).await?;
        // Another request may have replaced the token while this one was waiting for the lock.
        let token = model::OauthTokens::find_by_id(&token_hash)
            .one(&transaction)
            .await?;
        let (Some(grant), Some(token)) = (grant, token) else {
            return Ok(Err("the connection was just revoked"));
        };
        if grant.client_id != client_id {
            return Ok(Err("the refresh token belongs to another client"));
        }
        let now = now();
        if token.refresh_expiry_date <= now {
            return Ok(Err("expired refresh token"));
        }
        if token
            .rotation_date
            .is_some_and(|date| date + REFRESH_REUSE_WINDOW <= now)
        {
            warn!(user = %grant.user_id, client_id, "Old OAuth refresh token used again, refused");
            return Ok(Err("the refresh token was replaced long ago"));
        }
        if let Some(requested) = requested_scopes
            && !Scopes::parse(&grant.scope).is_some_and(|granted| requested.is_subset(&granted))
        {
            return Ok(Err("the requested scope is wider than the granted one"));
        }
        if token.rotation_date.is_none() {
            model::OauthTokens::update_many()
                .col_expr(OauthTokensColumn::RotationDate, Expr::value(now))
                .filter(OauthTokensColumn::RefreshTokenHash.eq(token_hash))
                .exec(&transaction)
                .await?;
        }
        let pair = issue_tokens(&transaction, &grant).await?;
        extend_client(&transaction, client_id).await?;
        transaction.commit().await?;
        Ok(Ok(pair))
    }

    /// Finds the grant of an access token, if the token is still valid. The caller has to check
    /// that the user still exists, and what they may access.
    pub async fn authenticate(&self, access_token: &str) -> Result<Option<ActiveGrant>> {
        let now = now();
        let Some((_, Some(grant))) = model::OauthTokens::find()
            .filter(OauthTokensColumn::AccessTokenHash.eq(hash_secret(access_token)))
            .filter(OauthTokensColumn::AccessExpiryDate.gt(now))
            .find_also_related(model::OauthGrants)
            .one(&self.pool)
            .await?
        else {
            return Ok(None);
        };
        let (Some(client), Some(scopes)) = (
            self.find_client(&grant.client_id).await?,
            Scopes::parse(&grant.scope),
        ) else {
            return Ok(None);
        };
        if grant
            .last_used_date
            .is_none_or(|date| date + LAST_USED_PRECISION <= now)
            && let Err(e) = model::OauthGrants::update_many()
                .col_expr(OauthGrantsColumn::LastUsedDate, Expr::value(now))
                .filter(OauthGrantsColumn::GrantId.eq(&grant.grant_id))
                .exec(&self.pool)
                .await
        {
            warn!("Could not update the last use of an OAuth connection: {e}");
        }
        Ok(Some(ActiveGrant {
            user_id: grant.user_id,
            client_id: client.id,
            client_name: client.name,
            scopes,
            resource: grant.resource,
        }))
    }

    /// Revokes the whole grant of an access or refresh token.
    pub async fn revoke_token(&self, token: &str, client_id: Option<&str>) -> Result<()> {
        let hash = hash_secret(token);
        let grants = model::OauthTokens::find()
            .select_only()
            .column(OauthTokensColumn::GrantId)
            .filter(
                Condition::any()
                    .add(OauthTokensColumn::AccessTokenHash.eq(&hash))
                    .add(OauthTokensColumn::RefreshTokenHash.eq(&hash)),
            )
            .into_tuple::<(String,)>()
            .all(&self.pool)
            .await?;
        for (grant_id,) in grants {
            let mut query =
                model::OauthGrants::delete_many().filter(OauthGrantsColumn::GrantId.eq(grant_id));
            if let Some(client_id) = client_id {
                query = query.filter(OauthGrantsColumn::ClientId.eq(client_id));
            }
            query.exec(&self.pool).await?;
        }
        Ok(())
    }

    /// The applications that a user connected, the latest first.
    pub async fn list_connections(&self, user_id: &UserId) -> Result<Vec<Connection>> {
        Ok(model::OauthGrants::find()
            .filter(OauthGrantsColumn::UserId.eq(user_id))
            // Until then, the application is only asking.
            .filter(OauthGrantsColumn::CodeUsedDate.is_not_null())
            .find_also_related(model::OauthClients)
            .order_by_desc(OauthGrantsColumn::CreationDate)
            .order_by_asc(OauthGrantsColumn::GrantId)
            .all(&self.pool)
            .await?
            .into_iter()
            .map(|(grant, client)| Connection {
                id: grant.grant_id,
                client_name: client.map(|c| c.client_name).unwrap_or_default(),
                redirect_uri: grant.redirect_uri,
                scope: grant.scope,
                creation_date: grant.creation_date,
                last_used_date: grant.last_used_date,
            })
            .collect())
    }

    /// Returns false if the user has no such connection.
    pub async fn revoke_connection(&self, user_id: &UserId, grant_id: &str) -> Result<bool> {
        let result = model::OauthGrants::delete_many()
            .filter(OauthGrantsColumn::GrantId.eq(grant_id))
            .filter(OauthGrantsColumn::UserId.eq(user_id))
            .exec(&self.pool)
            .await?;
        Ok(result.rows_affected > 0)
    }
}

/// Removes expired tokens, then the grants that have none left, then the unused clients.
pub async fn cleanup(pool: &DatabaseConnection) -> std::result::Result<(), sea_orm::DbErr> {
    let expired_before = now() - CLEANUP_MARGIN;
    model::OauthTokens::delete_many()
        .filter(OauthTokensColumn::RefreshExpiryDate.lt(expired_before))
        .filter(OauthTokensColumn::AccessExpiryDate.lt(expired_before))
        .exec(pool)
        .await?;
    model::OauthGrants::delete_many()
        .filter(OauthGrantsColumn::CodeExpiryDate.lt(expired_before))
        .filter(
            OauthGrantsColumn::GrantId.not_in_subquery(
                model::OauthTokens::find()
                    .select_only()
                    .column(OauthTokensColumn::GrantId)
                    .into_query(),
            ),
        )
        .exec(pool)
        .await?;
    model::OauthClients::delete_many()
        .filter(OauthClientsColumn::ExpiryDate.lt(now()))
        .filter(
            OauthClientsColumn::ClientId.not_in_subquery(
                model::OauthGrants::find()
                    .select_only()
                    .column(OauthGrantsColumn::ClientId)
                    .into_query(),
            ),
        )
        .exec(pool)
        .await?;
    Ok(())
}
