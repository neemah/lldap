//! Read access to the directory with the rights of a user, the same as in the GraphQL API.

use lldap_access_control::{
    AccessControlledBackendHandler, ReadonlyBackendHandler, UserReadableBackendHandler,
};
use lldap_auth::access_control::ValidationResults;
use lldap_domain::{
    public_schema::PublicSchema,
    types::{GroupDetails, GroupId, GroupName, User, UserAndGroups, UserId},
};
use lldap_domain_handlers::handler::{
    BackendHandler, GroupRequestFilter, ReadSchemaBackendHandler, UserRequestFilter,
};
use lldap_domain_model::error::DomainError;

#[derive(Debug)]
pub enum ToolError {
    /// The caller can correct the call.
    Invalid(String),
    Forbidden(&'static str),
    Internal(String),
}

pub type ToolResult<T> = Result<T, ToolError>;

impl From<DomainError> for ToolError {
    fn from(e: DomainError) -> Self {
        Self::Internal(e.to_string())
    }
}

/// `EntityNotFound` is the only database error that the caller can do something about.
fn not_found(message: String) -> impl FnOnce(DomainError) -> ToolError {
    move |e| match e {
        DomainError::EntityNotFound(_) => ToolError::Invalid(message),
        e => e.into(),
    }
}

/// There is no way to the methods that write from here.
#[derive(Clone)]
pub struct Directory<Backend> {
    handler: AccessControlledBackendHandler<Backend>,
    credentials: ValidationResults,
}

impl<Backend> Directory<Backend> {
    pub fn user(&self) -> &UserId {
        &self.credentials.user
    }

    pub fn can_read_all(&self) -> bool {
        self.credentials.can_read_all()
    }
}

impl<Backend: BackendHandler> Directory<Backend> {
    pub fn new(
        handler: AccessControlledBackendHandler<Backend>,
        credentials: ValidationResults,
    ) -> Self {
        Self {
            handler,
            credentials,
        }
    }

    fn reader(&self) -> ToolResult<&(impl ReadonlyBackendHandler + use<Backend>)> {
        self.handler
            .get_readonly_handler(&self.credentials)
            .ok_or(ToolError::Forbidden(
                "The connected user may only read their own account. The whole directory is for members of lldap_admin, lldap_password_manager and lldap_strict_readonly.",
            ))
    }

    /// Without the attributes that the user may not see.
    pub async fn schema(&self) -> ToolResult<PublicSchema> {
        Ok(self
            .handler
            .get_user_restricted_lister_handler(&self.credentials)
            .get_schema()
            .await?
            .into())
    }

    pub async fn user_details(&self, user_id: &UserId) -> ToolResult<(User, Vec<GroupDetails>)> {
        // Checked first: the answer must not tell whether another user exists.
        let handler = self
            .handler
            .get_readable_handler(&self.credentials, user_id)
            .ok_or(ToolError::Forbidden(
                "The connected user may only read their own account.",
            ))?;
        let message = || format!("There is no user with the id {:?}.", user_id.as_str());
        let user = handler
            .get_user_details(user_id)
            .await
            .map_err(not_found(message()))?;
        let mut groups: Vec<_> = handler
            .get_user_groups(user_id)
            .await
            .map_err(not_found(message()))?
            .into_iter()
            .collect();
        sort_groups(&mut groups);
        Ok((user, groups))
    }

    /// Ordered by id.
    pub async fn users(
        &self,
        member_of: Option<GroupId>,
        get_groups: bool,
    ) -> ToolResult<Vec<UserAndGroups>> {
        let mut users = self
            .reader()?
            .list_users(member_of.map(UserRequestFilter::MemberOfId), get_groups)
            .await?;
        users.sort_by(|a, b| a.user.user_id.cmp(&b.user.user_id));
        for groups in users.iter_mut().filter_map(|user| user.groups.as_mut()) {
            sort_groups(groups);
        }
        Ok(users)
    }

    /// Ordered by name, with the number of members.
    pub async fn groups(&self) -> ToolResult<Vec<(GroupDetails, usize)>> {
        let mut groups: Vec<_> = self
            .reader()?
            .list_groups(None)
            .await?
            .into_iter()
            .map(|group| {
                let details = GroupDetails {
                    group_id: group.id,
                    display_name: group.display_name,
                    creation_date: group.creation_date,
                    uuid: group.uuid,
                    attributes: group.attributes,
                    modified_date: group.modified_date,
                };
                (details, group.users.len())
            })
            .collect();
        groups.sort_by(|(a, _), (b, _)| group_order(a).cmp(&group_order(b)));
        Ok(groups)
    }

    pub async fn group_details(&self, group_id: GroupId) -> ToolResult<GroupDetails> {
        self.reader()?
            .get_group_details(group_id)
            .await
            .map_err(not_found(format!(
                "There is no group with the id {}. Use list_groups to find it.",
                group_id.0
            )))
    }

    pub async fn find_group(&self, name: &str) -> ToolResult<GroupId> {
        let filter = GroupRequestFilter::DisplayName(GroupName::from(name));
        self.reader()?
            .list_groups(Some(filter))
            .await?
            .first()
            .map(|group| group.id)
            .ok_or_else(|| {
                ToolError::Invalid(format!(
                    "There is no group with the name {name:?}. Use list_groups to find it."
                ))
            })
    }
}

fn group_order(group: &GroupDetails) -> (&GroupName, GroupId) {
    (&group.display_name, group.group_id)
}

fn sort_groups(groups: &mut [GroupDetails]) {
    groups.sort_by(|a, b| group_order(a).cmp(&group_order(b)));
}
