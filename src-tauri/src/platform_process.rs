use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Creates a child process that never opens a console window on Windows.
///
/// RetroFrame is built as a GUI subsystem application, but console children such
/// as `reg.exe` and `codex.exe` otherwise allocate a visible console of their own.
pub fn background_command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut command = Command::new(program);
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);
    command
}

#[cfg(test)]
mod tests {
    #[cfg(windows)]
    #[test]
    fn uses_the_windows_no_console_creation_flag() {
        assert_eq!(super::CREATE_NO_WINDOW, 0x0800_0000);
    }
}
