//! Applications that registered themselves with the OAuth server.

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "oauth_clients")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub client_id: String,
    pub client_name: String,
    /// JSON array of the registered redirect addresses.
    pub redirect_uris: String,
    pub creation_date: chrono::NaiveDateTime,
    /// When the registration can be removed, if no user has the application connected.
    pub expiry_date: chrono::NaiveDateTime,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(has_many = "super::oauth_grants::Entity")]
    OauthGrants,
}

impl Related<super::oauth_grants::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::OauthGrants.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}
