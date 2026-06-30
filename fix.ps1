SetContent = CreateObject(\"Scripting.FileSystemObject\").OpenTextFile(\"C:\Websites\EchoDrop_Fitness\src\index.css\")  
$c = SetContent.ReadAll()  
$c = $c -replace 'var\(--font-mono\)','var(--mono)'  
$c = $c -replace 'var\(--text-1\)','var(--txt)'  
$c = $c -replace 'var\(--text-3\)','var(--txt-muted)'  
$c = $c -replace 'var\(--border2\)','var(--border-light)'  
$c = $c -replace 'var\(--bg-card2\)','var(--bg-raised)'  
$c = $c -replace 'var\(--radius-lg\)','var(--rl)'  
[IO.File]::WriteAllText(\"C:\Websites\EchoDrop_Fitness\src\index.css\",$c)  
