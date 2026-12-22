// Windows Script Host. Reads only the shell status of the supplied synced paths.
var shell = new ActiveXObject("Shell.Application");
var fso = new ActiveXObject("Scripting.FileSystemObject");
for (var i=0;i<WScript.Arguments.length;i++){
    try {
        var path=WScript.Arguments.Item(i);
        var parent=shell.NameSpace(fso.GetParentFolderName(path));
        var item=parent.ParseName(fso.GetFileName(path));
        var state=item.ExtendedProperty("System.StorageProviderState");
        var shared=item.ExtendedProperty("System.SharingStatus");
        WScript.StdOut.WriteLine(String(state)+","+String(shared));
    } catch(e){ WScript.StdOut.WriteLine("unknown,unknown"); }
}
