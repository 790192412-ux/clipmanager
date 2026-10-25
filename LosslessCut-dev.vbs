' LosslessCut dev launcher -- no console window.
' Logs: _logs\dev.out.log / _logs\dev.err.log (created automatically)
Option Explicit
Dim fso, sh, root, parent, node, cmd, logDir, logOut, logErr

Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
root = fso.GetParentFolderName(WScript.ScriptFullName)
parent = fso.GetParentFolderName(root)
sh.CurrentDirectory = root

' node: prefer ..\node\node.exe (this machine has no global node), else PATH
node = "node"
If fso.FileExists(fso.BuildPath(parent, "node\node.exe")) Then
  node = """" & fso.BuildPath(parent, "node\node.exe") & """"
End If

If Not fso.FileExists(fso.BuildPath(root, "ffmpeg\win32-x64\lib\ffmpeg.exe")) Then
  MsgBox "ffmpeg\win32-x64\lib\ffmpeg.exe is missing." & vbCrLf & "Videos will show as unsupported.", 48, "LosslessCut dev"
End If

logDir = fso.BuildPath(root, "_logs")
If Not fso.FolderExists(logDir) Then fso.CreateFolder(logDir)
logOut = fso.BuildPath(logDir, "dev.out.log")
logErr = fso.BuildPath(logDir, "dev.err.log")
cmd = "cmd /c """ & node & " .yarn\releases\yarn-4.18.0.cjs dev > " & logOut & " 2> " & logErr & """"

' 0 = hidden window, False = do not wait
sh.Run cmd, 0, False
