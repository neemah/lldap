//! Access that a user gave to an application: one row per completed consent screen.

use sea_orm::entity::prelude::*;

use lldap_domain::types::UserId;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "oauth_grants")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub grant_id: String,
    pub client_id: String,
    pub user_id: UserId,
    /// Space-separated list.
    pub scope: String,
    pub resource: String,
    pub redirect_uri: String,
    pub code_challenge: String,
    pub code_hash: String,
    pub code_expiry_date: chrono::NaiveDateTime,
    pub code_used_date: Option<chrono::NaiveDateTime>,
    pub creation_date: chrono::NaiveDateTime,
    pub last_used_date: Option<chrono::NaiveDateTime>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "super::oauth_clients::Entity",
        from = "Column::ClientId",
        to = "super::oauth_clients::Column::ClientId",
        on_update = "Cascade",
        on_delete = "Cascade"
    )]
    OauthClients,
    #[sea_orm(
        belongs_to = "super::users::Entity",
        from = "Column::UserId",
        to = "super::users::Column::UserId",
        on_update = "Cascade",
        on_delete = "Cascade"
    )]
    Users,
    #[sea_orm(has_many = "super::oauth_tokens::Entity")]
    OauthTokens,
}

impl Related<super::oauth_clients::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::OauthClients.def()
    }
}

impl Related<super::users::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Users.def()
    }
}

impl Related<super::oauth_tokens::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::OauthTokens.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}
