use std::{fs, path::Path};

use null_setup_core::shell::{sys::*, System};

const FIXTURE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/data/NullIDETestCert.cer");
const FIXTURE_THUMBPRINT: &str = "DEFC3CBFB0BA9450E2AC0568B47871FADD963B9A";

#[test]
fn reads_the_thumbprint_and_subject_of_a_der_certificate() {
    assert_eq!(WinSystem.cert_thumbprint(Path::new(FIXTURE)).unwrap(), FIXTURE_THUMBPRINT);
    assert_eq!(cert_subject(Path::new(FIXTURE)).unwrap(), "Null IDE");
}

#[test]
fn a_certificate_nobody_trusted_is_not_trusted() {
    assert!(!WinSystem.cert_trusted_machine(FIXTURE_THUMBPRINT));
}

fn install(root: &Path, marker: bool, cer: Option<&[u8]>) -> std::path::PathBuf {
    let dir = root.join("Null IDE");
    fs::create_dir_all(dir.join("shell-ext")).unwrap();
    if marker {
        fs::write(dir.join(".null-ide-install.json"), "{}").unwrap();
    }
    if let Some(b) = cer {
        fs::write(dir.join("shell-ext").join("NullIDECert.cer"), b).unwrap();
    }
    dir
}

#[test]
fn trust_target_only_accepts_a_null_install_with_a_null_certificate() {
    let t = tempfile::tempdir().unwrap();
    let good = fs::read(FIXTURE).unwrap();
    assert!(trust_target(&install(t.path(), true, Some(&good))).unwrap().ends_with("NullIDECert.cer"));
    assert!(trust_target(&install(&t.path().join("a"), false, Some(&good))).is_err()); // no marker
    assert!(trust_target(&install(&t.path().join("b"), true, None)).is_err()); // no certificate
    assert!(trust_target(&install(&t.path().join("c"), true, Some(b"not a cert"))).is_err());
}

#[test]
fn trust_der_returns_the_one_buffer_that_was_checked() {
    let t = tempfile::tempdir().unwrap();
    let good = fs::read(FIXTURE).unwrap();
    assert_eq!(trust_der(&install(t.path(), true, Some(&good))).unwrap(), good);
    assert!(trust_der(&install(&t.path().join("a"), false, Some(&good))).is_err());
    assert!(trust_der(&install(&t.path().join("c"), true, Some(b"not a cert"))).is_err());
}

/// What Network Service (S-1-5-20) is explicitly or by inheritance allowed on `path`, as Windows itself reports it.
fn network_service_rights(path: &Path) -> String {
    let script = format!(
        "(Get-Acl -LiteralPath {}).GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier]) | \
         Where-Object {{ $_.IdentityReference.Value -eq 'S-1-5-20' }} | \
         ForEach-Object {{ \"$($_.AccessControlType): $($_.FileSystemRights)\" }}",
        quote(path)
    );
    // The CI step's pwsh 7 leaves a PSModulePath that Windows PowerShell 5.1 cannot load Get-Acl from.
    let o = std::process::Command::new("powershell.exe")
        .env_remove("PSModulePath")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()
        .unwrap();
    assert!(o.status.success(), "{}", String::from_utf8_lossy(&o.stderr));
    String::from_utf8_lossy(&o.stdout).trim().to_string()
}

#[test]
fn granting_activation_read_reaches_files_nested_below_the_folder() {
    let t = tempfile::tempdir().unwrap();
    let dir = t.path().join("Null IDE ünï").join("shell-ext");
    let dll = dir.join("x64").join("handler.dll");
    fs::create_dir_all(dll.parent().unwrap()).unwrap();
    fs::write(&dll, "MZ").unwrap();
    assert_eq!(network_service_rights(&dll), "", "precondition: a new folder does not let Network Service read");

    WinSystem.grant_activation_read(&dir).unwrap();
    WinSystem.grant_activation_read(&dir).unwrap(); // every update repeats it

    assert_eq!(network_service_rights(&dll), "Allow: ReadAndExecute, Synchronize");
    assert!(WinSystem.grant_activation_read(&t.path().join("missing")).is_err());
}

#[test]
fn powershell_quoting_doubles_every_quote_character_powershell_recognises() {
    assert_eq!(quote(Path::new(r"C:\it's")), r"'C:\it''s'");
    assert_eq!(quote(Path::new("C:\\x\u{2019}; calc; \u{2018}")), "'C:\\x\u{2019}\u{2019}; calc; \u{2018}\u{2018}'");
}

#[test]
fn the_machine_store_can_be_asked_about_without_admin_rights() {
    // Opening LocalMachine\TrustedPeople for writing needs admin; the trust question must only read.
    assert!(machine_store_readable());
}
