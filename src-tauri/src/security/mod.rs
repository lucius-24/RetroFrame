//! Security and privacy helpers (PRD Section 14).

/// Parse and validate a URL used for outbound HTTP requests or external opening.
/// Only HTTP(S) URLs without embedded credentials are accepted.
pub fn validate_http_url(input: &str) -> Result<String, String> {
    let url = reqwest::Url::parse(input.trim()).map_err(|_| "URL 格式无效".to_string())?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("仅允许 http 或 https 协议".to_string());
    }
    if url.host_str().is_none() {
        return Err("URL 缺少主机名".to_string());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("URL 不允许包含用户名或密码".to_string());
    }
    Ok(url.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_http_and_https_urls() {
        assert!(validate_http_url("https://example.com/feed.xml").is_ok());
        assert!(validate_http_url("http://localhost:8080/health").is_ok());
    }

    #[test]
    fn rejects_unsafe_schemes_and_credentials() {
        assert!(validate_http_url("file:///C:/secret.txt").is_err());
        assert!(validate_http_url("javascript:alert(1)").is_err());
        assert!(validate_http_url("https://user:pass@example.com").is_err());
    }
}
