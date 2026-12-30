' Arranca el vigilante de Bocado sin abrir ninguna ventana, y espera a que acabe para que Windows no abra otro.
Set sh = CreateObject("WScript.Shell")
carpeta = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "node.exe """ & carpeta & "\vigilante.js""", 0, True
