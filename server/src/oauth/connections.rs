//! The connected applications of the user of a web session, for the web interface.

use super::{OAuthService, State};
use crate::{
    auth_service::{CookieToHeaderTranslatorFactory, check_if_token_is_valid},
    tcp_backend_handler::TcpBackendHandler,
    tcp_server::{TcpError, TcpResult, error_to_http_response},
};
use actix_web::{HttpResponse, web};
use actix_web_httpauth::extractors::bearer::BearerAuth;
use lldap_auth::access_control::CredentialScope;
use lldap_domain::types::UserId;
use lldap_domain_handlers::handler::BackendHandler;
use serde_json::json;
use tracing::info;

async fn session_user<Backend>(state: &State<Backend>, bearer: &BearerAuth) -> TcpResult<UserId>
where
    Backend: TcpBackendHandler + BackendHandler + 'static,
{
    match check_if_token_is_valid(state, bearer.token()).await {
        Ok(session) if session.scope == CredentialScope::Full => Ok(session.user),
        Err(e) if e.as_response_error().status_code().is_server_error() => {
            Err(TcpError::InternalServerError("Database error".to_owned()))
        }
        _ => Err(TcpError::UnauthorizedError("Invalid session".to_owned())),
    }
}

async fn list<Backend>(
    state: State<Backend>,
    service: web::Data<OAuthService>,
    bearer: BearerAuth,
) -> HttpResponse
where
    Backend: TcpBackendHandler + BackendHandler + 'static,
{
    let connections = async {
        let user = session_user(&state, &bearer).await?;
        Ok(service.store.list_connections(&user).await?)
    };
    match connections.await {
        Err(e) => error_to_http_response(e),
        Ok(connections) => HttpResponse::Ok().json(
            connections
                .into_iter()
                .map(|c| {
                    json!({
                        "id": c.id,
                        "client_name": c.client_name,
                        "redirect_uri": c.redirect_uri,
                        "scope": c.scope,
                        "creation_date": c.creation_date.and_utc(),
                        "last_used_date": c.last_used_date.map(|d| d.and_utc()),
                    })
                })
                .collect::<Vec<_>>(),
        ),
    }
}

async fn revoke<Backend>(
    state: State<Backend>,
    service: web::Data<OAuthService>,
    bearer: BearerAuth,
    id: web::Path<String>,
) -> HttpResponse
where
    Backend: TcpBackendHandler + BackendHandler + 'static,
{
    let revoked = async {
        let user = session_user(&state, &bearer).await?;
        if !service.store.revoke_connection(&user, &id).await? {
            return Err(TcpError::NotFoundError("No such connection".to_owned()));
        }
        info!(%user, connection = %id, "OAuth connection revoked");
        Ok(())
    };
    match revoked.await {
        Err(e) => error_to_http_response(e),
        Ok(()) => HttpResponse::NoContent().finish(),
    }
}

pub fn configure<Backend>(cfg: &mut web::ServiceConfig)
where
    Backend: TcpBackendHandler + BackendHandler + 'static,
{
    cfg.service(
        web::scope("/connections")
            .wrap(CookieToHeaderTranslatorFactory)
            .service(web::resource("").route(web::get().to(list::<Backend>)))
            .service(web::resource("/{id}").route(web::delete().to(revoke::<Backend>))),
    );
}
