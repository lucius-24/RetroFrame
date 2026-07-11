//! Logging module (PRD Section 21.15).
//!
//! Uses tracing with rolling file appender.
//! Production default: INFO. Debug: DEBUG.
//! Sensitive data (tokens, keys) stripped before logging via a custom
//! `MakeWriter` wrapper that runs each line through `redact_sensitive`.

use std::io::{self, Write};
use std::sync::{Arc, Mutex};
use tracing_appender::rolling;
use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

pub fn init_logging() {
    let log_dir = get_log_directory();
    let file_appender = rolling::daily(&log_dir, "retroframe.log");

    // RollingFileAppender 不是 Clone，用 Arc<Mutex<>> 共享给每次 make_writer 调用。
    // 不使用 NonBlocking：其 Writer<'a> 借用生命周期，无法满足 HRTB。
    // 桌面应用日志量低，阻塞写可接受。
    let shared_appender = Arc::new(Mutex::new(file_appender));
    let appender_for_closure = shared_appender.clone();
    let sanitizing_writer = SanitizingMakeWriter::from_factory(move || SharedWriter {
        inner: appender_for_closure.clone(),
    });

    let file_layer = fmt::layer()
        .with_writer(sanitizing_writer)
        .with_ansi(false)
        .with_target(true)
        .with_file(true)
        .with_line_number(true);

    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| {
        if cfg!(debug_assertions) {
            EnvFilter::new("retroframe=debug,tauri=info")
        } else {
            EnvFilter::new("retroframe=info,tauri=warn")
        }
    });

    let registry = tracing_subscriber::registry().with(filter).with(file_layer);

    #[cfg(debug_assertions)]
    {
        // debug 模式下 stdout 也脱敏（开发时也可能泄露 token）
        // Stdout 不是 Clone，但 io::stdout() 每次调用返回新 handle，可作为 factory。
        let stdout_sanitizer = SanitizingMakeWriter::from_factory(io::stdout);
        let stdout_layer = fmt::layer()
            .with_writer(stdout_sanitizer)
            .with_target(true)
            .with_file(true)
            .with_line_number(true);
        registry.with(stdout_layer).init();
    }

    #[cfg(not(debug_assertions))]
    {
        registry.init();
    }

    // 保留 shared_appender 的引用避免被 drop（其实 Arc 在 closure 里已持有，此处仅记录）
    let _ = shared_appender;

    tracing::info!("RetroFrame logging initialized (with sensitive data redaction)");
}

pub fn get_log_directory() -> String {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| ".".to_string());
    format!("{}\\RetroFrame\\logs", app_data)
}

pub fn sanitize_log_message(message: &str) -> String {
    crate::diagnostics::redact_sensitive(message)
}

// ── 脱敏 MakeWriter 包装器 ─────────────────────────────────────────
//
// 拦截每行日志输出，写入前调用 `redact_sensitive` 脱敏。
// 实现 `MakeWriter` trait 以接入 tracing-subscriber 的 fmt layer。
// 按 newline 分割行，逐行脱敏后写入内部 writer；未结束的行在 flush 时脱敏。
//
// 设计：SanitizingMakeWriter 是具体类型（非泛型），内部持有闭包
// `Box<dyn Fn() -> Box<dyn Write + Send>>`。每次 make_writer 调用执行闭包，
// 返回一个新的 'static SanitizingWriter。因 Writer 类型不依赖任何生命周期，
// HRTB `for<'writer> MakeWriter<'writer>` 自动满足。

struct SanitizingMakeWriter {
    make: Box<dyn Fn() -> Box<dyn Write + Send> + Send + Sync>,
}

impl SanitizingMakeWriter {
    /// 从工厂闭包构造脱敏包装器。闭包每次调用应返回一个新的 Write 实例。
    fn from_factory<F, W>(make_writer: F) -> Self
    where
        F: Fn() -> W + Send + Sync + 'static,
        W: Write + Send + 'static,
    {
        Self {
            make: Box::new(move || Box::new(make_writer()) as Box<dyn Write + Send>),
        }
    }
}

impl<'a> tracing_subscriber::fmt::MakeWriter<'a> for SanitizingMakeWriter {
    type Writer = SanitizingWriter<Box<dyn Write + Send>>;
    fn make_writer(&'a self) -> Self::Writer {
        SanitizingWriter {
            inner: (self.make)(),
            buf: Vec::new(),
        }
    }
}

struct SanitizingWriter<W: Write> {
    inner: W,
    buf: Vec<u8>,
}

impl<W: Write> Write for SanitizingWriter<W> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.buf.extend_from_slice(buf);
        // 处理完整的行（以 \n 结尾）
        while let Some(pos) = self.buf.iter().position(|&b| b == b'\n') {
            let line: Vec<u8> = self.buf.drain(..=pos).collect();
            let line_str = String::from_utf8_lossy(&line);
            let sanitized = crate::diagnostics::redact_sensitive(&line_str);
            self.inner.write_all(sanitized.as_bytes())?;
        }
        Ok(buf.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        // flush 时若缓冲区还有未结束的行，也脱敏后写出
        if !self.buf.is_empty() {
            let line_str = String::from_utf8_lossy(&self.buf);
            let sanitized = crate::diagnostics::redact_sensitive(&line_str);
            self.inner.write_all(sanitized.as_bytes())?;
            self.buf.clear();
        }
        self.inner.flush()
    }
}

/// 共享 writer 包装器：通过 Arc<Mutex<W>> 让多个 Writer 句柄共享同一个底层 writer。
/// 用于 RollingFileAppender 这类非 Clone 的 writer。
struct SharedWriter<W: Write> {
    inner: Arc<Mutex<W>>,
}

impl<W: Write> Write for SharedWriter<W> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.inner.lock().unwrap().write(buf)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.inner.lock().unwrap().flush()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanitize_api_key() {
        let msg = "Request failed with key=abc123def456 and status 401";
        let sanitized = sanitize_log_message(msg);
        assert!(sanitized.contains("[REDACTED]"));
        assert!(!sanitized.contains("abc123def456"));
    }

    #[test]
    fn test_no_sensitive_data() {
        let msg = "Connection timeout after 30s";
        assert_eq!(sanitize_log_message(msg), msg);
    }

    #[test]
    fn test_sanitizing_writer_redacts_lines() {
        // 验证 SanitizingWriter 能正确脱敏并按行写出
        let mut output = Vec::new();
        {
            let mut writer = SanitizingWriter {
                inner: &mut output,
                buf: Vec::new(),
            };
            writer
                .write_all(b"Request with token=secret123 ok\n")
                .unwrap();
            writer.write_all(b"next line\n").unwrap();
            writer.flush().unwrap();
        }
        let result = String::from_utf8(output).unwrap();
        assert!(result.contains("[REDACTED]"));
        assert!(!result.contains("secret123"));
        assert!(result.contains("next line"));
    }
}
