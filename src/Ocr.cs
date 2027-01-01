using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Windows.Automation;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.IO.Compression;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using Windows.Media.Ocr;
using Windows.Graphics.Imaging;
using Windows.Globalization;

internal static partial class ChatImage {
    delegate bool Callback(IntPtr h, IntPtr p);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback f, IntPtr p);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder b, int n);
    [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Rectangle rect);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h,ref Point pt);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h,uint message,IntPtr w,IntPtr l);
    static bool Match(IntPtr h, string title) {
        var sb = new StringBuilder(512);
        GetWindowText(h, sb, sb.Capacity);
        if (sb.ToString()!=title || !IsWindowVisible(h) || IsIconic(h)) return false;
        int pid;
        GetWindowThreadProcessId(h, out pid);
        try {
            var name = Process.GetProcessById(pid).ProcessName.ToLowerInvariant();
            return name=="weixin" || name=="wechat";
        } catch { return false; }
    }
    // Only the client area of an explicitly named standalone conversation. Never capture the desktop.
    static IntPtr Find(string title) {
        title = (title??"").Trim();
        if(title=="" || title=="微信" || title.ToLowerInvariant()=="wechat" || title=="企业微信")
            throw new Exception("请指定单独打开的聊天窗口标题，不能使用微信主窗口。");
        var targets = new List<IntPtr>();
        EnumWindows(delegate(IntPtr h, IntPtr p){ if(Match(h,title)) targets.Add(h); return true; }, IntPtr.Zero);
        Rectangle rect;
        if (targets.Count!=1 || !GetClientRect(targets[0],out rect) || rect.Width<200 || rect.Height<200)
            throw new Exception("没有找到唯一匹配的微信独立聊天窗口。请双击会话并保持窗口展开，或用截图识别。");
        return targets[0];
    }
    public static Bitmap Capture(string title) {
        var window=Find(title);
        return Frame(window,title.Trim(),Size.Empty);
    }
    static Bitmap Frame(IntPtr window,string title,Size expected){
        Rectangle rect;
        if(!Match(window,title)||!GetClientRect(window,out rect)||(!expected.IsEmpty && expected!=rect.Size))
            throw new Exception("窗口已关闭、最小化、改名或改变大小。已停止读取。");
        var bmp = new Bitmap(rect.Width,rect.Height,PixelFormat.Format32bppRgb);
        bool ok;
        using (var g = Graphics.FromImage(bmp)){
            var dc=g.GetHdc();
            try {ok=PrintWindow(window,dc,3);} finally {g.ReleaseHdc(dc);}
        }
        if(!ok || !Match(window,title)){bmp.Dispose();throw new Exception("微信没有返回可用画面，请手动导入截图。");}
        return bmp;
    }
    // A session is pinned to one explicitly chosen, unminimized WeChat window.
    // No foreground change, mouse movement, keystrokes or clipboard access.
    public sealed class Reader : IDisposable {
        readonly IntPtr window;
        readonly string title;
        readonly Size size;
        readonly int pid;
        Bitmap latest;
        int revision;
        public void Dispose(){if(latest!=null)latest.Dispose();latest=null;}
        public Reader(string name){
            title=name.Trim();
            window=Find(title);
            GetWindowThreadProcessId(window,out pid);
            Rectangle rect;
            if(!GetClientRect(window,out rect))throw new Exception("无法确定聊天区域。");
            size=rect.Size;
        }
        void Verify(){
            int current;Rectangle rect;
            GetWindowThreadProcessId(window,out current);
            if(current!=pid||!Match(window,title)||!GetClientRect(window,out rect)||rect.Size!=size)
                throw new Exception("选中的窗口已变化，请保存当前结果后重新定位。");
        }
        // Inspect only visible labels/list items from the selected conversation.
        public object Controls(int[] area){
            Verify();
            if(area.Length!=3||area[0]!=revision||area[1]<0||area[2]>size.Height||area[2]<=area[1])
                throw new Exception("当前画面已改变。");
            var origin=Point.Empty;
            if(!ClientToScreen(window,ref origin))throw new Exception("无法获取窗口位置。");
            var data=VisibleItems(window,origin,size,area[1],area[2]);
            Verify();
            return data;
        }
        public void Scroll(int steps,int y){
            Verify();
            if(steps<1||steps>5||y<10||y>size.Height-10)throw new Exception("滚动范围无效。");
            var p=new Point(size.Width/2,y);
            if(!ClientToScreen(window,ref p)||!PostMessage(window,0x020A,new IntPtr((120*steps)<<16),new IntPtr((p.X&65535)|(p.Y<<16))))
                throw new Exception("窗口未接受滚动，请改为手动滚动。");
        }
        public object Read(int[] geometry){
            Verify();
            var image=Frame(window,title,size);
            try{
                Verify();
                object result=Pack(image,geometry,++revision);
                lock(this){Dispose();latest=image;image=null;}
                return result;
            } finally {if(image!=null)image.Dispose();}
        }
        public async Task<object> Recognize(int[] region){
            Bitmap part;
            lock(this){
                if(latest==null||region[0]!=revision)throw new Exception("预览已变化，请重新选取当前画面。");
                part=latest.Clone(new Rectangle(region[1],region[2],region[3],region[4]),PixelFormat.Format32bppArgb);
            }
            using(part)return await ChatImage.Read(part,false);
        }
    }
    internal static object VisibleItems(IntPtr window, Point origin,Size size,int top,int bottom){
        var root=AutomationElement.FromHandle(window);
        var filter=new OrCondition(new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Text),
                                   new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.ListItem));
        var results=new List<object>();
        var cache=new CacheRequest();
        cache.AutomationElementMode=AutomationElementMode.None;
        cache.Add(AutomationElement.NameProperty);
        cache.Add(AutomationElement.BoundingRectangleProperty);
        cache.Add(AutomationElement.ControlTypeProperty);
        cache.Add(AutomationElement.ClassNameProperty);
        cache.Add(AutomationElement.IsOffscreenProperty);
        cache.Add(AutomationElement.IsPasswordProperty);
        using(cache.Activate()){
            foreach(AutomationElement elem in root.FindAll(TreeScope.Descendants,filter)){
                var node=elem.Cached;
                var box=node.BoundingRectangle;
                if(node.IsOffscreen||node.IsPassword||box.IsEmpty||box.Height<5||box.Width<4)continue;
                var x=box.X-origin.X;var y=box.Y-origin.Y;
                if(y<top||y+box.Height>bottom||x<0||x+box.Width>size.Width)continue;
                string name=(node.Name??"").Trim();
                if(name.Length>0&&name.Length<=8192)
                    results.Add(new {text=name,x=x,y=y-top,w=box.Width,h=box.Height,item=node.ControlType==ControlType.ListItem,kind=node.ClassName});
                if(results.Count>=300)break;
            }
        }
        return new {nodes=results};
    }
    static string Deflate(byte[] bytes){
        using(var ms=new MemoryStream()){
            using(var z=new DeflateStream(ms,CompressionLevel.Fastest,true))z.Write(bytes,0,bytes.Length);
            return Convert.ToBase64String(ms.ToArray());
        }
    }
    // Only calibration needs full-resolution PNG. Later frames use lossless
    // strips around the two avatars and the exact column samples used for alignment.
    public static object Pack(Bitmap image, int[] geometry,int rev){
        int w=image.Width,h=image.Height;
        using(var ms=new MemoryStream()){
            if(geometry==null){
                image.Save(ms,ImageFormat.Png);
                return new {rev=rev,img="data:image/png;base64,"+Convert.ToBase64String(ms.ToArray())};
            }
            int top=geometry[0],bottom=geometry[1],right=geometry[2],left=geometry[3],r=geometry[4]+1;
            if(top<0||bottom>h||top>=bottom||r<9||r>19||left<r||right<r||right>=w-r||left>=w-r)
                throw new Exception("采样范围无效，请重新标记头像。");
            int count=bottom-top,band=(r*2+1)*4;
            var bands=new byte[2*count*band];
            var lum=new byte[count*48];var cols=new int[48];
            for(int x=0;x<42;x++)cols[x]=4*(int)Math.Floor(w*(.075+.85*x/41));
            for(int x=0;x<6;x++)cols[42+x]=4*((x<3?right:left)+(x%3-1)*6);
            var data=image.LockBits(new Rectangle(0,top,w,count),ImageLockMode.ReadOnly,PixelFormat.Format32bppRgb);
            try{
                byte[] row=new byte[w*4];
                for(int y=0;y<count;y++){
                    Marshal.Copy(IntPtr.Add(data.Scan0,data.Stride*y),row,0,row.Length);
                    Buffer.BlockCopy(row,4*(right-r),bands,band*y,band);
                    Buffer.BlockCopy(row,4*(left-r),bands,band*(count+y),band);
                    for(int x=0;x<48;x++){
                        int p=cols[x];
                        lum[y*48+x]=(byte)((row[p]+2*row[p+1]+row[p+2])>>2);
                    }
                }
            } finally {image.UnlockBits(data);}
            if(geometry.Length>5&&geometry[5]==1)
                return new {rev=rev,width=w,height=h,lum=Deflate(lum),bands=Deflate(bands)};
            double ratio=Math.Min(1,Math.Min(540.0/w,440.0/h));
            using(var thumb=new Bitmap((int)(w*ratio),(int)(h*ratio),PixelFormat.Format24bppRgb)){
                using(var g=Graphics.FromImage(thumb))g.DrawImage(image,0,0,thumb.Width,thumb.Height);
                thumb.Save(ms,ImageFormat.Jpeg);
            }
            return new {rev=rev,width=w,height=h,lum=Deflate(lum),bands=Deflate(bands),
                        img="data:image/jpeg;base64,"+Convert.ToBase64String(ms.ToArray())};
        }
    }
    static OcrEngine engine;
    public static async Task<object> Read(Bitmap input,bool preview=true) {
        if(engine==null)engine=OcrEngine.TryCreateFromLanguage(new Language("zh-Hans-CN")) ?? OcrEngine.TryCreateFromUserProfileLanguages();
        if(engine==null) throw new Exception("没有可用的 Windows 文字识别语言包，请先安装中文 OCR。");
        double scale=Math.Min(1.0,Math.Min(1600.0/input.Width,26000.0/input.Height));
        using(var bmp=new Bitmap((int)(input.Width*scale),(int)(input.Height*scale),PixelFormat.Format32bppRgb))
        using(var ms=new MemoryStream()){
            using(var g=Graphics.FromImage(bmp))g.DrawImage(input,0,0,bmp.Width,bmp.Height);
            if(preview)bmp.Save(ms,ImageFormat.Png);
            var lines=new List<object>();
            int top=0;
            while(top<bmp.Height){
                int height=Math.Min(3000,bmp.Height-top);
                using(var part=bmp.Clone(new Rectangle(0,top,bmp.Width,height),PixelFormat.Format32bppArgb))
                using(var software=new SoftwareBitmap(BitmapPixelFormat.Bgra8,part.Width,part.Height,BitmapAlphaMode.Ignore)){
                    var data=part.LockBits(new Rectangle(Point.Empty,part.Size),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
                    try{
                        var bytes=new byte[data.Stride*part.Height];
                        Marshal.Copy(data.Scan0,bytes,0,bytes.Length);
                        using(var writer=new Windows.Storage.Streams.DataWriter()){
                            writer.WriteBytes(bytes);
                            software.CopyFromBuffer(writer.DetachBuffer());
                        }
                    } finally {part.UnlockBits(data);}
                    var pending = new TaskCompletionSource<OcrResult>();
                    var op=engine.RecognizeAsync(software);
                    op.Completed = (job,status) => {
                        try { pending.SetResult(job.GetResults()); } catch(Exception ex) { pending.SetException(ex); }
                    };
                    var result=await pending.Task;
                    // Windows OCR boxes refer to the deskewed page. Put their
                    // centers back in image coordinates before grouping bubbles.
                    double angle=(result.TextAngle??0)*Math.PI/180;
                    double cosine=Math.Cos(angle),sine=Math.Sin(angle);
                    foreach(var line in result.Lines) {
                        double left=bmp.Width,right=0,y=part.Height,bottom=0;
                        foreach(var word in line.Words){
                            var r=word.BoundingRect;
                            left=Math.Min(left,r.X); right=Math.Max(right,r.X+r.Width);
                            y=Math.Min(y,r.Y);bottom=Math.Max(bottom,r.Y+r.Height);
                        }
                        if((top>0 && (y+bottom)/2<60) || (top+height<bmp.Height && (y+bottom)/2>=height-60)) continue;
                        double cx=(left+right-part.Width)/2,cy=(y+bottom-part.Height)/2;
                        lines.Add(new {x=left+(cosine-1)*cx-sine*cy, y=y+top+sine*cx+(cosine-1)*cy,w=right-left,h=bottom-y,text=line.Text});
                    }
                }
                if(top+height==bmp.Height)break;
                top+=height-120;
            }
            if(preview&&lines.Count==0)throw new Exception("没有识别到文字，请改用清晰的聊天截图。");
            return new {lines=lines,width=bmp.Width,height=bmp.Height,img=preview?"data:image/png;base64,"+Convert.ToBase64String(ms.ToArray()):null};
        }
    }
}
