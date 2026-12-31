"""Windows x64 per-user release. No downloads, no upload, no recursive runtime/node_modules copy.
Usage: python windows.py --wix path/to/wix.dll --webview2 <SDK.nupkg> --out <release-folder> --scratch <work-root>
Prepare an official runtime/node/{node.exe,LICENSE} first, or pass --node-dir.
"""
import argparse, hashlib, json, os, re, shutil, subprocess, tempfile, uuid, zipfile
from pathlib import Path
from xml.etree import ElementTree as X
from ctypes import WinDLL, byref, c_uint, c_wchar_p, c_void_p, create_string_buffer, create_unicode_buffer, POINTER

ROOT=Path(__file__).resolve().parents[1]

def check(condition, error):
    if not condition: raise RuntimeError(str(error))

def sha(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def desktop_inputs(sdk,work):
    # Microsoft.Web.WebView2 1.0.3650.58. Only redistribute the x64 loader, WinForms
    # bindings and licence. The Evergreen runtime itself is serviced by Windows.
    check(sha(sdk)=='911a472128c82ac8baa0c486c23342cc9dd6e7dc50d754e676726642ca065c60','Wrong WebView2 SDK')
    files={};refs=[]
    with zipfile.ZipFile(sdk) as z:
        for name in ['Core','WinForms']:
            dll=f'Microsoft.Web.WebView2.{name}.dll'
            files[dll]=work/dll;files[dll].write_bytes(z.read('lib/net462/'+dll));refs.append('/reference:'+str(files[dll]))
        loader='WebView2Loader.dll';files[loader]=work/loader
        files[loader].write_bytes(z.read('runtimes/win-x64/native/'+loader))
        for name in ['LICENSE.txt','NOTICE.txt']:
            files['runtime/webview2/'+name]=work/name;(work/name).write_bytes(z.read(name))
    csc=Path(os.environ['SystemRoot'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    exe=work/'ModernFrontline.exe'
    subprocess.run([csc,'/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/out:'+str(exe),
        '/win32manifest:'+str(ROOT/'packaging/Frontline.manifest'),*refs,ROOT/'packaging/Frontline.cs'],check=True)
    files[exe.name]=exe
    return files

def inspect_msi(msi, stage, files, version, work):
    db=c_uint(); m=WinDLL('msi.dll'); U=c_uint; P=POINTER(U); S=c_wchar_p
    for name,args in {'MsiOpenDatabaseW':[S,S,P],'MsiDatabaseOpenViewW':[U,S,P],'MsiViewExecute':[U,U],
      'MsiViewFetch':[U,P],'MsiRecordGetStringW':[U,U,S,P],'MsiRecordReadStream':[U,U,c_void_p,P],'MsiCloseHandle':[U]}.items():
        fn=getattr(m,name);fn.argtypes=args;fn.restype=U
    def ck(rc):
        if rc: raise OSError(rc,'MSI database read')
    ck(m.MsiOpenDatabaseW(str(msi),None,byref(db)))
    def query(sql,columns=1):
        view=U();ck(m.MsiDatabaseOpenViewW(db,sql,byref(view)));results=[]
        try:
            ck(m.MsiViewExecute(view,0))
            while True:
                row=U();rc=m.MsiViewFetch(view,byref(row))
                if rc==259:break
                ck(rc)
                try:
                    if columns==0:
                        buf=create_string_buffer(1<<20);payload=bytearray()
                        while True:
                            n=U(len(buf));ck(m.MsiRecordReadStream(row,1,buf,byref(n)));payload+=buf.raw[:n.value]
                            if n.value<len(buf):return payload
                    cells=[]
                    for i in range(1,columns+1):
                        buf=create_unicode_buffer(1024);size=U(len(buf));ck(m.MsiRecordGetStringW(row,i,buf,byref(size)));cells.append(buf.value)
                    results.append(tuple(cells))
                finally:m.MsiCloseHandle(row)
        finally:m.MsiCloseHandle(view)
        return results
    try:
        check(query("SELECT `Value` FROM `Property` WHERE `Property`='ProductVersion'")==[(version,)],'MSI version mismatch')
        check(query('SELECT `Target` FROM `Shortcut`')==[('[#FLaunch]',)],'Shortcut mismatch')
        check({k:v.split('|')[-1] for k,v in query('SELECT `File`,`FileName` FROM `File`',2)}=={k:Path(v).name for k,v in files.items()},'MSI manifest mismatch')
        cab=query('SELECT `Cabinet` FROM `Media`')[0][0];check(re.fullmatch(r'#[a-zA-Z0-9_.-]+',cab),cab)
        compressed=query("SELECT `Data` FROM `_Streams` WHERE `Name`='"+cab[1:]+"'",0)
    finally:m.MsiCloseHandle(db)
    payload=work/'archive.cab';payload.write_bytes(compressed);unpacked=work/'expanded';unpacked.mkdir()
    subprocess.run([str(Path(os.environ['SystemRoot'])/'System32/expand.exe'),payload,'-F:*',unpacked],stdout=subprocess.DEVNULL,check=True)
    check(len(list(unpacked.iterdir()))==len(files),'CAB count')
    for k,rel in files.items():check(sha(unpacked/k)==sha(stage/rel),rel)

def build(args):
    version=json.loads((ROOT/'package.json').read_text('utf8'))['version']
    lock=json.loads((ROOT/'package-lock.json').read_text('utf8'))
    check(version==lock['version']==lock['packages']['']['version'] and version in (ROOT/'index.html').read_text('utf8'),'inconsistent versions')
    check(args.wix.is_file(),args.wix)
    out=args.out.resolve();out.mkdir(exist_ok=True,parents=True);args.scratch.mkdir(exist_ok=True,parents=True)
    stem=f'Modern-Frontline-{version}-x64';outputs=[out/(stem+s) for s in ['.msi','-portable.zip']]
    for p in outputs:check(not p.exists(),f'Will not replace {p}')
    with tempfile.TemporaryDirectory(dir=args.scratch) as tmp:
        work=Path(tmp).resolve();stage=work/'payload';stage.mkdir();inputs=desktop_inputs(args.webview2,work)
        for name in ['index.html','style.css','server.mjs','package.json','package-lock.json','README.md','README.en.md','LICENSE','START.txt','launch.cmd','launch.ps1','quiet.ps1']:
            inputs[name]=ROOT/name
        bank=json.loads((ROOT/'packaging/audio-sha256.json').read_text('utf8'))
        check(len(bank)==188,'Incomplete sound bank manifest')
        for rel,digest in bank.items():
            check(re.fullmatch(r'sfx/cs2/[a-z0-9_]+[.]ogg',rel),rel)
            src=ROOT/rel
            check(src.is_file() and sha(src)==digest,'Missing or changed release audio: '+rel)
            inputs[rel]=src
        for folder in ['js','lib']:
            for src in (ROOT/folder).rglob('*'):
                if src.is_file() and src.suffix.lower() in ('.js','.txt','.webp','.png','.ogg','.mp3','.wav','.glb','.woff2'):
                    inputs[src.relative_to(ROOT).as_posix()]=src
        for f in ['node.exe','LICENSE']:inputs['runtime/node/'+f]=args.node_dir/f
        for rel,src in inputs.items():
            dest=stage/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dest);check(sha(dest)==sha(src),rel)
        node=stage/'runtime/node/node.exe';check(subprocess.check_output([node,'-p','process.arch']).strip()==b'x64','missing x64 runtime')
        subprocess.run(['cmd.exe','/d','/c',r'call .\launch.cmd -PrepareOnly'],cwd=stage,stdin=subprocess.DEVNULL,timeout=25,check=True)
        for rel in inputs:
            if rel.startswith('js/') and rel.endswith('.js') or rel=='server.mjs':subprocess.run([node,'--check',stage/rel],check=True)
        ns='http://wixtoolset.org/schemas/v4/wxs';X.register_namespace('',ns)
        def add(parent,element,**attributes):return X.SubElement(parent,'{'+ns+'}'+element,attributes)
        def guid(value):return str(uuid.uuid5(uuid.NAMESPACE_URL,'https://github.com/Lumistack-Lab/Morden_Line/windows/'+value)).upper()
        def ident(kind,value):return kind+hashlib.sha256(value.encode('utf8')).hexdigest()[:21]
        root=X.Element('{'+ns+'}Wix');pkg=add(root,'Package',Name='Modern Frontline',Manufacturer='Lumistack Lab',Version=version,Scope='perUser',UpgradeCode=guid('upgrade'))
        add(pkg,'MajorUpgrade',DowngradeErrorMessage='A newer version is already installed.');add(pkg,'MediaTemplate',EmbedCab='yes')
        local=add(pkg,'StandardDirectory',Id='LocalAppDataFolder');install=add(local,'Directory',Id='INSTALLFOLDER',Name='MordenLine');dirs={'.':install}
        menu=add(pkg,'StandardDirectory',Id='ProgramMenuFolder');feature=add(pkg,'Feature',Id='Game',Title='Modern Frontline',Level='1')
        files={}
        for rel in sorted(inputs):
            folder=Path(rel).parent.as_posix();d=install
            for item in reversed([Path(folder),*Path(folder).parents]):
                k=item.as_posix()
                if k not in dirs:dirs[k]=add(d,'Directory',Id=ident('D',k),Name=item.name)
                d=dirs[k]
            cid=ident('C',rel);fid='FLaunch' if rel=='ModernFrontline.exe' else ident('F',rel);files[fid]=rel
            component=add(d,'Component',Id=cid,Guid=guid(rel),Bitness='always64');add(feature,'ComponentRef',Id=cid)
            add(component,'File',Id=fid,Source=str(stage/rel),KeyPath='yes')
        links=add(menu,'Component',Id='Links',Guid=guid('menu'))
        add(links,'Shortcut',Id='StartGame',Name='Modern Frontline',Target='[#FLaunch]',WorkingDirectory='INSTALLFOLDER')
        add(links,'RegistryValue',Root='HKCU',Key=r'Software\LumistackLab\MordenLine',Name='installed',Type='integer',Value='1',KeyPath='yes');add(feature,'ComponentRef',Id='Links')
        wxs=work/'package.wxs';X.ElementTree(root).write(wxs,encoding='utf-8',xml_declaration=True)
        msi,portable=[work/p.name for p in outputs]
        subprocess.run(['dotnet',args.wix,'build',wxs,'-arch','x64','-intermediatefolder',work/'obj','-pdbtype','none','-o',msi],env={**os.environ,'DOTNET_ROLL_FORWARD':'Major'},check=True)
        inspect_msi(msi,stage,files,version,work)
        with zipfile.ZipFile(portable,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
            for rel in sorted(inputs):z.write(stage/rel,rel)
        with zipfile.ZipFile(portable) as z:
            check(z.testzip() is None and sorted(z.namelist())==sorted(inputs),'ZIP manifest')
            for rel in inputs:check(hashlib.sha256(z.read(rel)).hexdigest()==sha(stage/rel)==sha(inputs[rel]),rel)
        print('MSI CAB / ZIP / source:',version,len(files),'files match')
        for src,dst in zip([msi,portable],outputs):
            with src.open('rb') as f,dst.open('xb') as g:shutil.copyfileobj(f,g)
            check(sha(src)==sha(dst),dst);print(dst,dst.stat().st_size,sha(dst))
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for k in ['wix','webview2','out','scratch']:parser.add_argument('--'+k,type=Path,required=True)
    parser.add_argument('--node-dir',type=Path,default=ROOT/'runtime/node');build(parser.parse_args())
