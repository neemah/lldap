//! The client side of OPAQUE for the web UI.
//!
//! The frontend never sends a password to the server. It runs the OPAQUE protocol with exactly the
//! same primitives and parameters as the server, by compiling `lldap_auth` to WASM. Messages cross
//! the JS boundary as the JSON bodies expected by the `/auth/opaque/*` endpoints, so JS doesn't need
//! to know anything about their contents.
#![forbid(non_ascii_idents)]

use lldap_auth::{login, opaque::client, registration};
use rand::rngs::OsRng;
use wasm_bindgen::prelude::*;

fn describe(e: impl std::fmt::Display) -> String {
    e.to_string()
}

/// A login attempt. Single use: [`OpaqueLogin::finish`] consumes it.
#[wasm_bindgen]
pub struct OpaqueLogin {
    state: client::login::ClientLogin,
    request: String,
}

#[wasm_bindgen]
impl OpaqueLogin {
    #[wasm_bindgen(constructor)]
    pub fn new(username: &str, password: &str) -> Result<OpaqueLogin, String> {
        let start = client::login::start_login(password, &mut OsRng).map_err(describe)?;
        let request = serde_json::to_string(&login::ClientLoginStartRequest {
            username: username.into(),
            login_start_request: start.message,
        })
        .map_err(describe)?;
        Ok(Self {
            state: start.state,
            request,
        })
    }

    /// The body of the request to `/auth/opaque/login/start`.
    #[wasm_bindgen(getter)]
    pub fn request(&self) -> String {
        self.request.clone()
    }

    /// Takes the response from `/auth/opaque/login/start` and returns the body of the request to
    /// `/auth/opaque/login/finish`. Fails if the password is wrong.
    pub fn finish(self, response: &str) -> Result<String, String> {
        let response: login::ServerLoginStartResponse =
            serde_json::from_str(response).map_err(describe)?;
        let finish = client::login::finish_login(self.state, response.credential_response)
            .map_err(describe)?;
        serde_json::to_string(&login::ClientLoginFinishRequest {
            server_data: response.server_data,
            credential_finalization: finish.message,
        })
        .map_err(describe)
    }
}

/// The registration of a new password. Single use: [`OpaqueRegistration::finish`] consumes it.
#[wasm_bindgen]
pub struct OpaqueRegistration {
    state: client::registration::ClientRegistration,
    request: String,
}

#[wasm_bindgen]
impl OpaqueRegistration {
    #[wasm_bindgen(constructor)]
    pub fn new(username: &str, password: &str) -> Result<OpaqueRegistration, String> {
        let start = client::registration::start_registration(password.as_bytes(), &mut OsRng)
            .map_err(describe)?;
        let request = serde_json::to_string(&registration::ClientRegistrationStartRequest {
            username: username.into(),
            registration_start_request: start.message,
        })
        .map_err(describe)?;
        Ok(Self {
            state: start.state,
            request,
        })
    }

    /// The body of the request to `/auth/opaque/register/start`.
    #[wasm_bindgen(getter)]
    pub fn request(&self) -> String {
        self.request.clone()
    }

    /// Takes the response from `/auth/opaque/register/start` and returns the body of the request to
    /// `/auth/opaque/register/finish`.
    pub fn finish(self, response: &str) -> Result<String, String> {
        let response: registration::ServerRegistrationStartResponse =
            serde_json::from_str(response).map_err(describe)?;
        let finish = client::registration::finish_registration(
            self.state,
            response.registration_response,
            &mut OsRng,
        )
        .map_err(describe)?;
        serde_json::to_string(&registration::ClientRegistrationFinishRequest {
            server_data: response.server_data,
            registration_upload: finish.message,
        })
        .map_err(describe)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use lldap_auth::{opaque::server, types::UserId};

    fn register(
        setup: &server::ServerSetup,
        user: &str,
        password: &str,
    ) -> server::ServerRegistration {
        let client = OpaqueRegistration::new(user, password).unwrap();
        let request: registration::ClientRegistrationStartRequest =
            serde_json::from_str(&client.request()).unwrap();
        let start = server::registration::start_registration(
            setup,
            request.registration_start_request,
            &request.username,
        )
        .unwrap();
        let response = serde_json::to_string(&registration::ServerRegistrationStartResponse {
            server_data: "opaque to the client".to_owned(),
            registration_response: start.message,
        })
        .unwrap();
        let finish: registration::ClientRegistrationFinishRequest =
            serde_json::from_str(&client.finish(&response).unwrap()).unwrap();
        assert_eq!(finish.server_data, "opaque to the client");
        server::registration::get_password_file(finish.registration_upload)
    }

    /// Returns the client's error, or whether the server accepted the login.
    fn login(
        setup: &server::ServerSetup,
        password_file: server::ServerRegistration,
        user: &str,
        password: &str,
    ) -> Result<bool, String> {
        let client = OpaqueLogin::new(user, password)?;
        let request: login::ClientLoginStartRequest =
            serde_json::from_str(&client.request()).unwrap();
        let start = server::login::start_login(
            &mut OsRng,
            setup,
            Some(password_file),
            request.login_start_request,
            &UserId::new(user),
        )
        .unwrap();
        let response = serde_json::to_string(&login::ServerLoginStartResponse {
            server_data: "opaque to the client".to_owned(),
            credential_response: start.message,
        })
        .unwrap();
        let finish: login::ClientLoginFinishRequest =
            serde_json::from_str(&client.finish(&response)?).unwrap();
        Ok(server::login::finish_login(start.state, finish.credential_finalization).is_ok())
    }

    #[test]
    fn registered_password_logs_in() {
        let setup = server::generate_random_private_key();
        let file = register(&setup, "Bob", "пароль-correct horse");
        // User IDs are case insensitive.
        assert_eq!(login(&setup, file, "bob", "пароль-correct horse"), Ok(true));
    }

    #[test]
    fn wrong_password_is_rejected_by_the_client() {
        let setup = server::generate_random_private_key();
        let file = register(&setup, "bob", "correct horse");
        assert!(login(&setup, file, "bob", "battery staple").is_err());
    }

    #[test]
    fn malformed_responses_are_errors() {
        let login = OpaqueLogin::new("bob", "correct horse").unwrap();
        assert!(login.finish("{}").is_err());
        let registration = OpaqueRegistration::new("bob", "correct horse").unwrap();
        assert!(registration.finish("not json").is_err());
    }
}
