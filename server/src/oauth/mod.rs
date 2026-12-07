//! OAuth 2.1 authorization server, used by MCP clients to act on behalf of an LLDAP user.
//! See docs/mcp.md for the rules it follows.

mod authorize;
mod connections;
mod endpoints;
mod pages;
pub mod protocol;
mod rate_limit;
pub mod store;

use crate::{
    configuration::Configuration, tcp_backend_handler::TcpBackendHandler, tcp_server::AppState,
};
use actix_web::{
    HttpResponse,
    body::MessageBody,
    dev::{ServiceRequest, ServiceResponse},
    http::header::{self, HeaderMap, HeaderValue},
    middleware::{Next, from_fn},
    web,
};
use anyhow::{Context, Result};
use lldap_domain_handlers::handler::{BackendHandler, LoginHandler};
use lldap_opaque_handler::OpaqueHandler;
use protocol::ServerAddress;
use rate_limit::RegistrationLimiter;
use sea_orm::DatabaseConnection;
use store::OAuthStore;
use tracing::warn;

/// State shared by all the workers.
#[derive(Clone)]
pub struct OAuthService {
    pub address: ServerAddress,
    pub store: OAuthStore,
    limiter: RegistrationLimiter,
}

impl OAuthService {
    /// Returns `None` if the MCP server is disabled in the configuration, or if `http_url` doesn't
    /// allow it. It is enabled by default, so that must not keep the rest of LLDAP from starting.
    pub fn from_config(config: &Configuration, pool: DatabaseConnection) -> Result<Option<Self>> {
        if !config.mcp_options.enabled {
            return Ok(None);
        }
        let address = match ServerAddress::new(&config.http_url.0) {
            Ok(address) => address,
            Err(e) => {
                warn!(
                    "The MCP server is not available, http_url cannot be used as its address: {e}"
                );
                return Ok(None);
            }
        };
        if !address.is_secure() {
            warn!(
                "The MCP server is enabled, but http_url ({}) is neither https nor a local address: passwords and tokens would be sent unencrypted, and most MCP clients will refuse to connect",
                address.issuer()
            );
        }
        Ok(Some(Self {
            address,
            store: OAuthStore::new(pool),
            limiter: RegistrationLimiter::new(&config.mcp_options)
                .context("while reading mcp_options")?,
        }))
    }
}

async fn allow_cross_origin<B: MessageBody>(
    request: ServiceRequest,
    next: Next<B>,
) -> Result<ServiceResponse<B>, actix_web::Error> {
    let mut response = next.call(request).await?;
    insert_cors_headers(response.headers_mut());
    Ok(response)
}

/// For endpoints that ignore cookies, so that MCP clients running in a browser can reach them.
pub fn insert_cors_headers(headers: &mut HeaderMap) {
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        HeaderValue::from_static("*"),
    );
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_METHODS,
        HeaderValue::from_static("GET, POST, OPTIONS"),
    );
    // Mcp-Method and Mcp-Name come with the 2026-07-28 revision, Mcp-Session-Id and Last-Event-ID
    // with the earlier ones.
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_HEADERS,
        HeaderValue::from_static(
            "Content-Type, Authorization, Accept, Mcp-Protocol-Version, Mcp-Method, Mcp-Name, Mcp-Session-Id, Last-Event-ID",
        ),
    );
    headers.insert(
        header::ACCESS_CONTROL_EXPOSE_HEADERS,
        HeaderValue::from_static("WWW-Authenticate"),
    );
}

/// Registers the OAuth endpoints. Other addresses next to them, and all of them without a service,
/// answer with 404: the default route would serve the web interface instead, and clients would try
/// to read it as metadata.
pub fn configure<Backend>(cfg: &mut web::ServiceConfig, service: Option<OAuthService>)
where
    Backend: TcpBackendHandler + BackendHandler + LoginHandler + OpaqueHandler + 'static,
{
    let Some(service) = service else {
        for path in ["/.well-known", "/oauth"] {
            cfg.service(web::scope(path).default_service(web::to(HttpResponse::NotFound)));
        }
        return;
    };
    cfg.app_data(web::Data::new(service))
        .service(
            web::scope("/.well-known/oauth-authorization-server")
                .wrap(from_fn(allow_cross_origin))
                .configure(endpoints::configure_server_metadata),
        )
        .service(
            web::scope("/.well-known/oauth-protected-resource")
                .wrap(from_fn(allow_cross_origin))
                .configure(endpoints::configure_resource_metadata),
        )
        .service(
            web::scope("/oauth")
                .configure(authorize::configure::<Backend>)
                .configure(connections::configure::<Backend>)
                .service(
                    web::scope("")
                        .wrap(from_fn(allow_cross_origin))
                        .configure(endpoints::configure)
                        // This scope matches all the other paths, so the default has to be here.
                        .default_service(web::to(HttpResponse::NotFound)),
                ),
        )
        .service(web::scope("/.well-known").default_service(web::to(HttpResponse::NotFound)));
}

/// The state of the web server, with the bounds that the handlers here need.
type State<Backend> = web::Data<AppState<Backend>>;

#[cfg(test)]
pub mod tests;
