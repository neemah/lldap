//! Limits the registration of clients, the only thing that anonymous callers can write.

use crate::configuration::McpOptions;
use actix_web::HttpRequest;
use anyhow::{Context, Result};
use ipnet::IpNet;
use std::{
    collections::HashMap,
    net::{IpAddr, Ipv6Addr},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

const WINDOW: Duration = Duration::from_secs(3600);
/// For all the callers together, as a multiple of the limit of a single one. It keeps the number
/// of rows (and of counters in memory) bounded when the requests come from many addresses.
const TOTAL_LIMIT_FACTOR: u32 = 10;

struct Counters {
    window_start: Instant,
    total: u32,
    by_address: HashMap<IpAddr, u32>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum LimitError {
    TooManyRequests,
    /// The counters cannot be read. Nothing else limits anonymous writes, so refuse them.
    Unavailable,
}

#[derive(Clone)]
pub struct RegistrationLimiter {
    limit: u32,
    trusted_proxies: Arc<[IpNet]>,
    counters: Arc<Mutex<Counters>>,
}

impl RegistrationLimiter {
    pub fn new(options: &McpOptions) -> Result<Self> {
        let trusted_proxies = options
            .trusted_proxies
            .iter()
            .map(|value| {
                value
                    .parse::<IpNet>()
                    .or_else(|_| value.parse::<IpAddr>().map(IpNet::from))
                    .with_context(|| {
                        format!("trusted_proxies: {value:?} is neither an IP address nor a network")
                    })
            })
            .collect::<Result<_>>()?;
        Ok(Self {
            limit: options.client_registrations_per_hour,
            trusted_proxies,
            counters: Arc::new(Mutex::new(Counters {
                window_start: Instant::now(),
                total: 0,
                by_address: HashMap::new(),
            })),
        })
    }

    pub fn check(&self, request: &HttpRequest) -> Result<(), LimitError> {
        self.check_address(self.caller_address(request), Instant::now())
    }

    fn check_address(&self, address: Option<IpAddr>, now: Instant) -> Result<(), LimitError> {
        let address = limit_key(address.ok_or(LimitError::Unavailable)?);
        let mut counters = self.counters.lock().map_err(|_| LimitError::Unavailable)?;
        if now.duration_since(counters.window_start) >= WINDOW {
            *counters = Counters {
                window_start: now,
                total: 0,
                by_address: HashMap::new(),
            };
        }
        let count = counters.by_address.get(&address).copied().unwrap_or(0);
        if count >= self.limit || counters.total >= self.limit.saturating_mul(TOTAL_LIMIT_FACTOR) {
            return Err(LimitError::TooManyRequests);
        }
        counters.by_address.insert(address, count + 1);
        counters.total += 1;
        Ok(())
    }

    /// The caller can send any X-Forwarded-For header, and proxies append to it. So the header is
    /// read from the end, for as long as the addresses are those of the trusted proxies.
    fn caller_address(&self, request: &HttpRequest) -> Option<IpAddr> {
        let mut address = request.peer_addr()?.ip().to_canonical();
        let forwarded = request
            .headers()
            .get_all("x-forwarded-for")
            .filter_map(|value| value.to_str().ok())
            .flat_map(|value| value.split(','))
            .collect::<Vec<_>>();
        for value in forwarded.into_iter().rev() {
            if !self.is_trusted(&address) {
                break;
            }
            match value.trim().parse::<IpAddr>() {
                Ok(ip) => address = ip.to_canonical(),
                Err(_) => break,
            }
        }
        Some(address)
    }

    fn is_trusted(&self, address: &IpAddr) -> bool {
        self.trusted_proxies.iter().any(|net| net.contains(address))
    }
}

/// A single IPv6 subscriber has a whole /64 to pick addresses from.
fn limit_key(address: IpAddr) -> IpAddr {
    match address {
        IpAddr::V4(_) => address,
        IpAddr::V6(ip) => {
            let [a, b, c, d, ..] = ip.segments();
            IpAddr::V6(Ipv6Addr::new(a, b, c, d, 0, 0, 0, 0))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::test::TestRequest;

    fn limiter(limit: u32, trusted_proxies: &[&str]) -> RegistrationLimiter {
        RegistrationLimiter::new(&McpOptions {
            client_registrations_per_hour: limit,
            trusted_proxies: trusted_proxies.iter().map(|s| s.to_string()).collect(),
            ..Default::default()
        })
        .unwrap()
    }

    fn ip(value: &str) -> Option<IpAddr> {
        Some(value.parse().unwrap())
    }

    fn caller(limiter: &RegistrationLimiter, peer: &str, forwarded: &str) -> Option<IpAddr> {
        limiter.caller_address(
            &TestRequest::default()
                .peer_addr(format!("{peer}:1234").parse().unwrap())
                .insert_header(("X-Forwarded-For", forwarded))
                .to_http_request(),
        )
    }

    #[test]
    fn test_limit_per_address_and_window() {
        let limiter = limiter(2, &[]);
        let now = Instant::now();
        assert_eq!(limiter.check_address(ip("10.0.0.1"), now), Ok(()));
        assert_eq!(limiter.check_address(ip("10.0.0.1"), now), Ok(()));
        assert_eq!(
            limiter.check_address(ip("10.0.0.1"), now),
            Err(LimitError::TooManyRequests)
        );
        assert_eq!(limiter.check_address(ip("10.0.0.2"), now), Ok(()));
        assert_eq!(limiter.check_address(ip("10.0.0.1"), now + WINDOW), Ok(()));
        assert_eq!(
            limiter.check_address(None, now),
            Err(LimitError::Unavailable)
        );
    }

    #[test]
    fn test_total_limit_and_ipv6_prefix() {
        let limiter = limiter(1, &[]);
        let now = Instant::now();
        assert_eq!(limiter.check_address(ip("2001:db8::1"), now), Ok(()));
        assert_eq!(
            limiter.check_address(ip("2001:db8::2"), now),
            Err(LimitError::TooManyRequests)
        );
        for i in 1..10 {
            assert_eq!(
                limiter.check_address(ip(&format!("10.0.0.{i}")), now),
                Ok(())
            );
        }
        assert_eq!(
            limiter.check_address(ip("10.0.0.99"), now),
            Err(LimitError::TooManyRequests)
        );
    }

    #[test]
    fn test_refuses_when_the_counters_are_broken() {
        let limiter = limiter(10, &[]);
        let counters = limiter.counters.clone();
        std::thread::spawn(move || {
            let _guard = counters.lock().unwrap();
            panic!("poison the lock");
        })
        .join()
        .unwrap_err();
        assert_eq!(
            limiter.check_address(ip("10.0.0.1"), Instant::now()),
            Err(LimitError::Unavailable)
        );
    }

    #[test]
    fn test_parallel_requests_do_not_exceed_the_limit() {
        let limiter = limiter(50, &[]);
        let now = Instant::now();
        let accepted: usize = std::thread::scope(|scope| {
            let threads: Vec<_> = (0..8)
                .map(|_| {
                    scope.spawn(|| {
                        (0..20)
                            .filter(|_| limiter.check_address(ip("10.0.0.1"), now).is_ok())
                            .count()
                    })
                })
                .collect();
            threads.into_iter().map(|t| t.join().unwrap()).sum()
        });
        assert_eq!(accepted, 50);
    }

    #[test]
    fn test_forwarded_header_only_from_trusted_proxies() {
        let untrusting = limiter(1, &[]);
        assert_eq!(
            caller(&untrusting, "172.18.0.2", "1.1.1.1"),
            ip("172.18.0.2")
        );
        let trusting = limiter(1, &["172.18.0.0/16", "10.0.0.1"]);
        assert_eq!(caller(&trusting, "172.18.0.2", "1.1.1.1"), ip("1.1.1.1"));
        // The caller forged the first address, the proxy appended the second one.
        assert_eq!(
            caller(&trusting, "172.18.0.2", "9.9.9.9, 1.1.1.1"),
            ip("1.1.1.1")
        );
        assert_eq!(
            caller(&trusting, "172.18.0.2", "9.9.9.9, 1.1.1.1, 10.0.0.1"),
            ip("1.1.1.1")
        );
        assert_eq!(caller(&trusting, "1.1.1.1", "9.9.9.9"), ip("1.1.1.1"));
        assert_eq!(caller(&trusting, "172.18.0.2", "junk"), ip("172.18.0.2"));
    }

    #[test]
    fn test_invalid_proxy_is_a_configuration_error() {
        assert!(
            RegistrationLimiter::new(&McpOptions {
                trusted_proxies: vec!["proxy.local".to_owned()],
                ..Default::default()
            })
            .is_err()
        );
    }
}
