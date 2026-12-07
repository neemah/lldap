//! Token pairs of a grant. Each session of an application gets a pair of its own.

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "oauth_tokens")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub refresh_token_hash: String,
    pub refresh_expiry_date: chrono::NaiveDateTime,
    pub access_token_hash: String,
    pub access_expiry_date: chrono::NaiveDateTime,
    pub grant_id: String,
    /// When the refresh token was first exchanged for a new pair. The row stays until the token
    /// expires, so that a replay of any earlier token is recognized.
    pub rotation_date: Option<chrono::NaiveDateTime>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "super::oauth_grants::Entity",
        from = "Column::GrantId",
        to = "super::oauth_grants::Column::GrantId",
        on_update = "Cascade",
        on_delete = "Cascade"
    )]
    OauthGrants,
}

impl Related<super::oauth_grants::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::OauthGrants.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}
