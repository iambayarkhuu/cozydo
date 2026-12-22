#ifndef AppVersion
  #define AppVersion "0.2.0"
#endif
#ifndef SourceDir
  #define SourceDir "staging\win-x64"
#endif
#ifndef OutputDir
  #define OutputDir "..\dist"
#endif

[Setup]
AppId={{7A9B8E6C-3F2A-4D1E-9C4B-1E5D8B2A4F10}
AppName=CozyDo
AppVersion={#AppVersion}
AppVerName=CozyDo {#AppVersion}
AppPublisher=CozyDo
AppPublisherURL=https://github.com/iambayarkhuu/cozydo
AppSupportURL=https://github.com/iambayarkhuu/cozydo
DefaultDirName={localappdata}\Programs\CozyDo
DefaultGroupName=CozyDo
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#OutputDir}
OutputBaseFilename=CozyDoSetup-{#AppVersion}-win-x64
SetupIconFile=..\src\CozyDo.Host\Assets\cozydo.ico
UninstallDisplayIcon={app}\CozyDo.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
AppMutex=Local\CozyDo.DesktopHost.v1
CloseApplications=force
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "startup"; Description: "Start CozyDo automatically when Windows starts"; GroupDescription: "Windows Integration:"
Name: "desktopicon"; Description: "Create a &Desktop shortcut"; GroupDescription: "Additional icons:"; Flags: unchecked

[InstallDelete]
; Remove previous hashed frontend assets on upgrade so stale WebView2 bundles can never linger
Type: filesandordirs; Name: "{app}\wwwroot"
Type: filesandordirs; Name: "{app}\chrome-extension"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\CozyDo"; Filename: "{app}\CozyDo.exe"; IconFilename: "{app}\CozyDo.exe"
Name: "{autodesktop}\CozyDo"; Filename: "{app}\CozyDo.exe"; IconFilename: "{app}\CozyDo.exe"; Tasks: desktopicon

[Registry]
; Create startup entry if selected during install, and always remove on uninstall even if toggled on later in Settings
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "CozyDo"; ValueData: """{app}\CozyDo.exe"" --startup"; Flags: uninsdeletevalue; Tasks: startup
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: none; ValueName: "CozyDo"; Flags: dontcreatekey uninsdeletevalue
; Clean up Chrome / Chromium Native Messaging host registrations on uninstall
Root: HKCU; Subkey: "Software\Google\Chrome\NativeMessagingHosts\com.cozydo.chromebridge"; Flags: dontcreatekey uninsdeletekey
Root: HKCU; Subkey: "Software\Chromium\NativeMessagingHosts\com.cozydo.chromebridge"; Flags: dontcreatekey uninsdeletekey

[Run]
Filename: "{app}\CozyDo.exe"; Description: "{cm:LaunchProgram,CozyDo}"; Flags: nowait postinstall skipifsilent

[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
  BridgeManifest: String;
begin
  // 1. Temporarily remove the Native Messaging JSON manifest so an open Chrome browser
  //    cannot respawn CozyDo.exe mid-upgrade while DLLs are being replaced.
  BridgeManifest := ExpandConstant('{localappdata}\CozyDo\com.cozydo.chromebridge.json');
  if FileExists(BridgeManifest) then
  begin
    DeleteFile(BridgeManifest);
  end;

  // 2. Terminate both the desktop CozyDo host and any background Chrome Native Messaging
  //    CozyDo.exe relay processes so all .NET runtime DLLs in {app} are unlocked.
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM CozyDo.exe /T', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Sleep(650);
  Result := '';
end;
