using System;
using System.Collections.Generic;
using System.Text;
using System.Linq;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class Program {
    public static string root, assets;
    static System.Threading.Mutex mutex;
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern bool SetDllDirectory(string path);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [STAThread] static void Main(string[] args){
        root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"BetweenTwo");
        try {
            {
                bool first;
                mutex=new System.Threading.Mutex(true,@"Local\BetweenTwo2026",out first);
                if(!first){MessageBox.Show("「我们之间」已在运行，请切换到已打开的窗口。");return;}
            }
            SetProcessDpiAwarenessContext(new IntPtr(-4));
            var asm=Assembly.GetExecutingAssembly();
            assets=Path.Combine(root,"runtime",asm.ManifestModule.ModuleVersionId.ToString("N"));
            Directory.CreateDirectory(assets);
            using(var zip=new ZipArchive(asm.GetManifestResourceStream("site"),ZipArchiveMode.Read)){
                foreach(var e in zip.Entries){
                    var target=Path.Combine(assets,e.FullName);
                    if(e.FullName.EndsWith("/")){Directory.CreateDirectory(target);continue;}
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    e.ExtractToFile(target,true);
                }
            }
            SetDllDirectory(assets);
            AppDomain.CurrentDomain.AssemblyResolve+=(s,e)=>{
                var name=new AssemblyName(e.Name).Name;
                if(name=="Microsoft.Web.WebView2.Core"||name=="Microsoft.Web.WebView2.WinForms")return Assembly.LoadFrom(Path.Combine(assets,name+".dll"));
                return null;
            };
            Run();
            GC.KeepAlive(mutex);
        }catch(Exception e){Problem(e);}
    }
    public static void Problem(Exception e){
        MessageBox.Show("无法启动，请确认已安装 Microsoft Edge WebView2 运行时。\n"+e.Message,"我们之间");
    }
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    static void Run(){
        Application.EnableVisualStyles();
        Application.Run(new DiaryWindow());
    }
}

class DiaryWindow : Form {
    WebView2 w=new WebView2();
    CoreWebView2 core;
    JavaScriptSerializer json = new JavaScriptSerializer {MaxJsonLength=Int32.MaxValue, RecursionLimit=60};
    const string home="https://between.local/index.html";
    string selected, bound;
    ChatImage.Reader reader;
    Task<object> probing;
    ChatImage.History history;
    int historyEpoch;
    Task<object> pendingHistory;
    string archive=Path.Combine(Program.root,"diary.sqlite");
    string resume=Path.Combine(Program.root,"scan.vault");
    string scanPages=Path.Combine(Program.root,"scan.sqlite");
    string file=Path.Combine(Program.root,"diary.vault");
    string link=Path.Combine(Program.root,"source.vault");
    const string extensions=".csv .tsv .txt .json .jsonl .xlsx .html .htm";
    public DiaryWindow(){
        Text="我们之间  ·  聊天纪念册";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen;
        MinimumSize=new Size(840,610);
        Size=new Size(Math.Min(1390,Screen.PrimaryScreen.WorkingArea.Width-36), Math.Min(910,Screen.PrimaryScreen.WorkingArea.Height-36));
        WindowState=FormWindowState.Maximized;
        BackColor=Color.FromArgb(250,248,246);
        Controls.Add(w);w.Dock=DockStyle.Fill;
        Shown+=async (s,e)=>{try {await Boot();} catch(Exception ex){Program.Problem(ex);Close();}};
    }
    async Task Boot(){
        var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.root,"WebView"));
        await w.EnsureCoreWebView2Async(env);
        core=w.CoreWebView2;
        core.Settings.AreDevToolsEnabled=false;
        core.Settings.IsStatusBarEnabled=false;
        core.Settings.AreDefaultContextMenusEnabled=false;
        core.Settings.IsPasswordAutosaveEnabled=false;
        core.Settings.IsGeneralAutofillEnabled=false;
        core.Settings.AreBrowserAcceleratorKeysEnabled=false;
        core.SetVirtualHostNameToFolderMapping("between.local",Path.Combine(Program.assets,"web"),CoreWebView2HostResourceAccessKind.Deny);
        core.NavigationStarting+=(s,e)=>{if(e.Uri!=home)e.Cancel=true;};
        core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
        core.WebMessageReceived+=Received;
        core.Navigate(home);
    }
    internal static byte[] Seal(string value){
        using(var output = new MemoryStream()) {
            using(var z=new GZipStream(output,CompressionLevel.Fastest,true))
            using(var writer=new StreamWriter(z,new UTF8Encoding(false)))writer.Write(value);
            return ProtectedData.Protect(output.ToArray(),null,DataProtectionScope.CurrentUser);
        }
    }
    static void Protect(string path,string value){
            var encrypted=Seal(value);
            var tmp=path+".writing";
            File.WriteAllBytes(tmp,encrypted);
            if(File.Exists(path))File.Replace(tmp,path,null);
            else File.Move(tmp,path);
    }
    static string LoadVault(string path){
        if(!File.Exists(path))return null;
        return Unseal(File.ReadAllBytes(path));
    }
    internal static string Unseal(byte[] raw){
        var data=ProtectedData.Unprotect(raw,null,DataProtectionScope.CurrentUser);
        using(var z=new GZipStream(new MemoryStream(data),CompressionMode.Decompress))
        using(var reader=new StreamReader(z,Encoding.UTF8)) return reader.ReadToEnd();
    }
    static object FilesAt(string path,HashSet<string> seen=null){
        if(String.IsNullOrEmpty(path))return null;
        bool folder=Directory.Exists(path);
        if(!folder&&!File.Exists(path))throw new Exception("找不到已绑定的数据源。旧统计仍保留，请检查原路径。");
        var paths=folder? Directory.EnumerateFiles(path).Where(x=>extensions.Split(' ').Contains(Path.GetExtension(x).ToLowerInvariant())&&!Path.GetFileName(x).StartsWith("~")).OrderBy(x=>x).Take(201).ToArray() : new[]{path};
        long total=0;
        var list=new List<object>();var keys=new List<string>();
        if(paths.Length>200)throw new Exception("当前目录超过 200 份文件，请单独建一个只含两人记录的文件夹。");
        foreach(var fn in paths){
            var info=new FileInfo(fn);
            if((info.Attributes&FileAttributes.ReparsePoint)!=0)throw new Exception("请使用本机普通文件，不支持链接或云占位符。");
            total+=info.Length;
            if(total>75*1024*1024)throw new Exception("一次最多读取 75 MB，请分批导入。");
            var modified=info.LastWriteTimeUtc;
            var buf=File.ReadAllBytes(fn);
            info.Refresh();
            if(modified!=info.LastWriteTimeUtc || info.Length!=buf.Length)throw new Exception("正在写入文件，请稍后刷新。");
            string key;
            using(var hash=SHA256.Create())key=Convert.ToBase64String(hash.ComputeHash(buf))+"."+info.Extension.ToLowerInvariant();
            keys.Add(key);
            if(seen!=null&&seen.Contains(key))continue;
            list.Add(new {name=info.Name,content=Convert.ToBase64String(buf)});
        }
        return new {label=path,folder=folder,files=list,keys=keys};
    }
    string Pick(bool folder){
        using(var d=new OpenFileDialog()){
            d.CheckFileExists=!folder;
            d.ValidateNames=!folder;
            d.Title=folder?"进入两人的聊天记录专用文件夹，然后点打开":"选择两人的单聊记录";
            d.Filter=folder?"当前文件夹|*.folder":"聊天记录|*.csv;*.tsv;*.json;*.jsonl;*.txt;*.xlsx;*.htm;*.html";
            if(folder)d.FileName="选择当前文件夹";
            if(d.ShowDialog(this)!=DialogResult.OK)return null;
            return folder?Path.GetDirectoryName(d.FileName):d.FileName;
        }
    }
    async Task<object> Dispatch(string op,string arg){
        if(op=="load"){
            var pages=await Task.Run(()=>{using(var store=new Archive(archive))return store.Load();});
            if(pages.Count==0)bound=LoadVault(link);
            else {pages.TryGetValue("-1",out bound);pages.Remove("-1");}
            return new {indexed=true,pages=pages,value=pages.Count==0?LoadVault(file):null,label=bound};
        }
        if(op=="savePages"){
            var delta=json.Deserialize<Dictionary<string,string>>(arg);
            string target=bound;
            if(delta.ContainsKey("-1")){
                target=delta["-1"];
                if(target!=null&&target!=selected)throw new Exception("请重新选择文件。");
            }
            delta["-1"]=target;
            await Task.Run(()=>{using(var store=new Archive(archive))store.Save(delta);});
            bound=target;
            return true;
        }
        if(op=="draftRead")return await Task.Run<object>(()=>{
            if(File.Exists(scanPages))using(var store=new Archive(scanPages)){
                var pages=store.Load();
                if(pages.Count!=0)return pages;
            }
            return LoadVault(resume);
        });
        if(op=="draftPages"){
            var delta=json.Deserialize<Dictionary<string,string>>(arg);
            await Task.Run(()=>{
                using(var store=new Archive(scanPages))store.Save(delta);
                File.Delete(resume);
            });
            return true;
        }
        if(op=="draftSave"){await Task.Run(()=>Protect(resume,arg));return true;}
        if(op=="draftClear"){File.Delete(resume);File.Delete(scanPages);return true;}
        if(op=="erase"){File.Delete(resume);File.Delete(scanPages);File.Delete(link);File.Delete(file);File.Delete(archive);bound=null;selected=null;return true;}
        if(op=="choose"){
            selected=Pick(arg=="folder");
            return await Task.Run(()=>FilesAt(selected));
        }
        if(op=="read"){
            var seen=new HashSet<string>(json.Deserialize<string[]>(arg));
            return await Task.Run(()=>FilesAt(bound,seen));
        }
        if(op=="historyEnd"){history=null;historyEpoch++;return true;}
        if(op=="historyStart"||op=="historyNext"||op=="historyCheck"){
            if(pendingHistory!=null&&!pendingHistory.IsCompleted)throw new Exception("列表还未响应，请稍后再试。");
            int token=++historyEpoch;
            var target=history;
            if(op=="historyStart")history=null;
            else if(target==null)throw new Exception("请重新选择独立的聊天记录窗口。");
            pendingHistory=Task.Run<object>(async ()=>{
                if(op=="historyStart")target=new ChatImage.History(arg);
                if(op=="historyNext"){target.Older();await Task.Delay(60);}
                return target.Page();
            });
            var task=pendingHistory;
            if(await Task.WhenAny(task,Task.Delay(4000))!=task)throw new Exception("微信控件响应超时。保留当前进度，请尝试流水线扫描。");
            var page=await task;
            if(token==historyEpoch)history=target;
            return page;
        }
        if(op=="scanEnd"){if(reader!=null)reader.Dispose();reader=null;return true;}
        if(op=="scanControls"){
            var pinned=reader;
            if(pinned==null)throw new Exception("请先预览单聊窗口。");
            if(probing!=null&&!probing.IsCompleted)throw new Exception("窗口控件无响应，改用画面识别。");
            var bounds=json.Deserialize<int[]>(arg);
            probing=Task.Run(()=>pinned.Controls(bounds));
            var job=probing;
            if(await Task.WhenAny(job,Task.Delay(1600))!=job)throw new Exception("控件检测超时，改用画面识别。");
            return await job;
        }
        if(op=="scanText"){
            if(reader==null)throw new Exception("扫描窗口已关闭。");
            return await reader.Recognize(json.Deserialize<int[]>(arg));
        }
        if(op=="scanStart"||op=="scanPeek"||op=="scanScroll"){
            if(op=="scanStart"){if(reader!=null)reader.Dispose();reader=new ChatImage.Reader(arg);}
            var current=reader;
            if(current==null)throw new Exception("请先选定单独的微信会话。");
            int[] req=op=="scanStart"||String.IsNullOrEmpty(arg)?null:json.Deserialize<int[]>(arg);
            if(op=="scanScroll"){
                current.Scroll(req[0],req[1]);
                await Task.Delay(Math.Max(28,Math.Min(650,req[2])));
            }
            if(current!=reader)return null;
            int[] geometry=req==null?null:req.Skip(3).ToArray();
            return await Task.Run(()=>current.Read(geometry));
        }
        if(op=="shot"){
            using(var bmp=ChatImage.Capture(arg))return await ChatImage.Read(bmp);
        }
        if(op=="ocr"){
            using(var stream=new MemoryStream(Convert.FromBase64String(arg)))
            using(var bmp=new Bitmap(stream))return await ChatImage.Read(bmp);
        }
        if(op=="export"){
            int n=arg.IndexOf(',');
            string name=Path.GetFileName(arg.Substring(0,n));
            var ext=Path.GetExtension(name);
            if(!new[]{".html",".json",".pdf",".csv",".png",".webm",".txt"}.Contains(ext))throw new Exception("文件格式不支持");
            string dest;
            using(var d=new SaveFileDialog {FileName=name,Filter="文件|*"+ext,DefaultExt=ext.Substring(1)}){
                if(d.ShowDialog(this)!=DialogResult.OK)return false;
                dest=d.FileName;
                if(!String.Equals(ext,Path.GetExtension(dest),StringComparison.OrdinalIgnoreCase))throw new Exception("请保留文件扩展名 "+ext);
            }
            if(ext==".pdf"){
                var ps=core.Environment.CreatePrintSettings();
                ps.PageWidth=15;
                ps.PageHeight=820.0/96;
                ps.ShouldPrintBackgrounds=true;ps.ShouldPrintHeaderAndFooter=false;
                ps.MarginLeft=ps.MarginRight=ps.MarginBottom=ps.MarginTop=0;
                return await core.PrintToPdfAsync(dest,ps);
            }
            File.WriteAllBytes(dest,Convert.FromBase64String(arg.Substring(n+1)));return true;
        }
        throw new Exception("不支持的操作");
    }
    async void Received(object sender,CoreWebView2WebMessageReceivedEventArgs e){
        if(e.Source!=home)return;
        int id=0;
        try{
            var obj=json.Deserialize<Dictionary<string,string>>(e.TryGetWebMessageAsString());
            id=Int32.Parse(obj["id"]);
            // Return from the WebView callback before opening modal pickers.
            await Task.Yield();
            var val=await Dispatch(obj["op"],obj["arg"]);
            if(!IsDisposed)core.PostWebMessageAsJson(json.Serialize(new {id=id,value=val}));
        }catch(Exception ex){if(!IsDisposed)core.PostWebMessageAsJson(json.Serialize(new {id=id,error=ex.Message}));}
    }
}
