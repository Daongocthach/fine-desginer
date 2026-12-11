#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif
#ifndef StageDir
  #define StageDir "..\out\stage-win-x64"
#endif
#ifndef OutputDir
  #define OutputDir "..\out"
#endif

[Setup]
AppId={{B8F6A93E-6E5C-4D9A-9D8A-4D7A3C2F1E01}
AppName=FineDesign SCADA/HMI
AppVersion={#AppVersion}
AppPublisher=FinePro
DefaultDirName={autopf}\FineDesign
DefaultGroupName=FineDesign
DisableProgramGroupPage=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#OutputDir}
OutputBaseFilename=FineDesign-v{#AppVersion}-win-x64
Compression=lzma2/normal
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Files]
Source: "{#StageDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
; Extracted to {tmp} by PrepareToInstall to stop the old install before files are replaced.
Source: "{#StageDir}\scripts\pre-upgrade.ps1"; Flags: dontcopy

[Icons]
Name: "{autodesktop}\FineDesign"; Filename: "http://localhost:18080"
Name: "{group}\FineDesign"; Filename: "http://localhost:18080"
Name: "{group}\9Router AI Dashboard"; Filename: "http://localhost:20128"
Name: "{group}\Uninstall FineDesign"; Filename: "{uninstallexe}"

[Run]
Filename: "http://localhost:18080"; Description: "Mở FineDesign trên trình duyệt"; Flags: shellexec postinstall skipifsilent nowait; Check: SetupSucceeded

[UninstallRun]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\scripts\uninstall-native.ps1"" -AppDir ""{app}"""; RunOnceId: "FineDesignUninstall"; Flags: runhidden waituntilterminated

[Code]
var
  AdminPage: TInputQueryWizardPage;
  SetupOk: Boolean;

function AdminAlreadyCreated: Boolean;
begin
  Result := FileExists(ExpandConstant('{commonappdata}\FineDesign\.admin-created'));
end;

function SetupSucceeded: Boolean;
begin
  Result := SetupOk;
end;

procedure InitializeWizard;
begin
  AdminPage := CreateInputQueryPage(wpSelectDir,
    'Tài khoản quản trị', 'Tạo tài khoản admin đầu tiên của FineDesign',
    'Dùng tài khoản này để đăng nhập sau khi cài. Mật khẩu dài 10-72 ký tự.');
  AdminPage.Add('Tên đăng nhập:', False);
  AdminPage.Add('Mật khẩu:', True);
  AdminPage.Add('Nhập lại mật khẩu:', True);
  AdminPage.Values[0] := 'admin';
end;

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := (PageID = AdminPage.ID) and AdminAlreadyCreated;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if CurPageID = AdminPage.ID then
  begin
    if Length(Trim(AdminPage.Values[0])) < 3 then
    begin
      MsgBox('Tên đăng nhập cần ít nhất 3 ký tự.', mbError, MB_OK);
      Result := False;
    end
    else if (Length(AdminPage.Values[1]) < 10) or (Length(AdminPage.Values[1]) > 72) then
    begin
      MsgBox('Mật khẩu phải dài 10-72 ký tự.', mbError, MB_OK);
      Result := False;
    end
    else if AdminPage.Values[1] <> AdminPage.Values[2] then
    begin
      MsgBox('Hai lần nhập mật khẩu không khớp.', mbError, MB_OK);
      Result := False;
    end;
  end;
end;

// Upgrading over a running install: its services lock nginx.exe/postgres.exe/node.exe,
// so stop them (after a DB backup) before any file is copied.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
begin
  Result := '';
  if not DirExists(ExpandConstant('{app}\runtime')) then Exit;
  WizardForm.PreparingLabel.Caption := 'Đang sao lưu dữ liệu và dừng FineDesign đang chạy...';
  ExtractTemporaryFile('pre-upgrade.ps1');
  if not Exec('powershell.exe', '-NoProfile -ExecutionPolicy Bypass -File "' +
      ExpandConstant('{tmp}\pre-upgrade.ps1') + '" -AppDir "' + ExpandConstant('{app}') + '"',
      '', SW_HIDE, ewWaitUntilTerminated, ResultCode) or (ResultCode <> 0) then
    Result := 'Không dừng được FineDesign đang chạy (mã ' + IntToStr(ResultCode) + ').' + #13#10 +
      'Xem log: ' + ExpandConstant('{commonappdata}\FineDesign\logs\pre-upgrade.log') + #13#10 +
      'Khởi động lại máy rồi chạy lại bộ cài.';
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Params, AdminFile: String;
  Lines: TArrayOfString;
  ResultCode: Integer;
begin
  if CurStep <> ssPostInstall then Exit;
  Params := '-NoProfile -ExecutionPolicy Bypass -File "' + ExpandConstant('{app}\scripts\setup-native.ps1') +
    '" -AppDir "' + ExpandConstant('{app}') + '" -Version "{#AppVersion}"';
  if not AdminAlreadyCreated then
  begin
    AdminFile := ExpandConstant('{tmp}\fine-admin.txt');
    SetArrayLength(Lines, 2);
    Lines[0] := Trim(AdminPage.Values[0]);
    Lines[1] := AdminPage.Values[1];
    SaveStringsToUTF8File(AdminFile, Lines, False);
    Params := Params + ' -AdminFile "' + AdminFile + '"';
  end;
  WizardForm.StatusLabel.Caption := 'Đang cấu hình dịch vụ, cơ sở dữ liệu và khởi động FineDesign (1-3 phút)...';
  WizardForm.ProgressGauge.Style := npbstMarquee;
  try
    SetupOk := Exec('powershell.exe', Params, '', SW_HIDE, ewWaitUntilTerminated, ResultCode) and (ResultCode = 0);
  finally
    WizardForm.ProgressGauge.Style := npbstNormal;
  end;
  if not SetupOk then
    MsgBox('Cài đặt chưa hoàn tất: bước cấu hình FineDesign bị lỗi (mã ' + IntToStr(ResultCode) + ').' + #13#10#13#10 +
      'Xem log tại:' + #13#10 + ExpandConstant('{commonappdata}\FineDesign\logs\setup-{#AppVersion}.log') + #13#10#13#10 +
      'Gửi file log này cho bộ phận kỹ thuật, sau đó có thể chạy lại bộ cài.', mbError, MB_OK);
end;
