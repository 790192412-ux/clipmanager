' ClipManager dev launcher -- no console window.
' Logs: _logs\dev.out.log / _logs\dev.err.log (created automatically)
' Mode: uses "dev:ui" (renderer only) when out\main + out\preload are newer
'       than src\main, src\preload, src\common and the build config files;
'       otherwise uses full "dev" to rebuild main/preload.
Option Explicit
Dim fso, sh, root, parent, node, cmd, logDir, logOut, logErr
Dim outMain, outPreload, outDate, srcDate, scriptName, modeLog, fh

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
  MsgBox "ffmpeg\win32-x64\lib\ffmpeg.exe is missing." & vbCrLf & "Videos will show as unsupported.", 48, "ClipManager dev"
End If

Function NewestFile(folderPath)
  Dim f2, folder, f, child, newest, t
  Set f2 = CreateObject("Scripting.FileSystemObject")
  newest = 0
  If Not f2.FolderExists(folderPath) Then
    NewestFile = newest
    Exit Function
  End If
  Set folder = f2.GetFolder(folderPath)
  For Each f In folder.Files
    If f.DateLastModified > newest Then newest = f.DateLastModified
  Next
  For Each child In folder.SubFolders
    t = NewestFile(child.Path)
    If t > newest Then newest = t
  Next
  NewestFile = newest
End Function

Function MaxDate(a, b)
  If a > b Then
    MaxDate = a
  Else
    MaxDate = b
  End If
End Function

scriptName = "dev"
outMain = fso.BuildPath(root, "out\main\index.js")
outPreload = fso.BuildPath(root, "out\preload\index.cjs")
If fso.FileExists(outMain) And fso.FileExists(outPreload) Then
  outDate = fso.GetFile(outMain).DateLastModified
  If fso.GetFile(outPreload).DateLastModified < outDate Then
    outDate = fso.GetFile(outPreload).DateLastModified
  End If

  srcDate = NewestFile(fso.BuildPath(root, "src\main"))
  srcDate = MaxDate(srcDate, NewestFile(fso.BuildPath(root, "src\preload")))
  srcDate = MaxDate(srcDate, NewestFile(fso.BuildPath(root, "src\common")))
  Dim cfg
  For Each cfg In Array("electron.vite.config.ts", "package.json", "tsconfig.main.json", "tsconfig.common.json", "yarn.lock")
    If fso.FileExists(fso.BuildPath(root, cfg)) Then
      srcDate = MaxDate(srcDate, fso.GetFile(fso.BuildPath(root, cfg)).DateLastModified)
    End If
  Next

  If srcDate <= outDate Then
    ' dev:ui only works with a development build; a production build has isDev=false
    Dim mainFile, mainSource
    Set mainFile = fso.OpenTextFile(outMain, 1)
    mainSource = mainFile.ReadAll
    mainFile.Close
    If InStr(mainSource, "isDev = true") > 0 Then scriptName = "dev:ui"
  End If
End If

logDir = fso.BuildPath(root, "_logs")
If Not fso.FolderExists(logDir) Then fso.CreateFolder(logDir)
logOut = fso.BuildPath(logDir, "dev.out.log")
logErr = fso.BuildPath(logDir, "dev.err.log")
modeLog = fso.BuildPath(logDir, "dev.mode.log")
Set fh = fso.OpenTextFile(modeLog, 8, True)
fh.WriteLine Now & " " & scriptName
fh.Close

cmd = "cmd /c """ & node & " .yarn\releases\yarn-4.18.0.cjs " & scriptName & " > " & logOut & " 2> " & logErr & """"

' 0 = hidden window, False = do not wait
sh.Run cmd, 0, False
