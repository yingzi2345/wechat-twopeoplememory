using System;
using System.IO;
using System.Collections.Generic;
using System.Runtime.InteropServices;

// Fixed statements, opaque page numbers, DPAPI-protected values. No WeChat database access.
internal sealed class Archive : IDisposable {
    const string lib="winsqlite3.dll";
    [DllImport(lib,CallingConvention=CallingConvention.Cdecl, CharSet=CharSet.Unicode,ExactSpelling=true)]
    static extern int sqlite3_open16(string path,out IntPtr db);
    [DllImport(lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_close(IntPtr db);
    [DllImport(lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_prepare_v2(IntPtr db,string sql,int len,out IntPtr stmt,IntPtr tail);
    [DllImport(lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_step(IntPtr stmt);
    [DllImport(lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_finalize(IntPtr stmt);
    [DllImport(lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_bind_int(IntPtr stmt,int col,int value);
    [DllImport(lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_bind_blob(IntPtr stmt,int col,byte[] bytes,int length,IntPtr free);
    [DllImport(lib,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr sqlite3_column_blob(IntPtr stmt,int col);
    [DllImport(lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_column_bytes(IntPtr stmt,int col);
    [DllImport(lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_column_int(IntPtr stmt,int col);
    IntPtr db;
    static void Check(int code){
        if(code!=0)throw new IOException("本地数据库操作失败 ("+code+")。请检查磁盘空间及文件权限，原有记录未被覆盖。");
    }
    public Archive(string path){
        try{
            Check(sqlite3_open16(path,out db));
            Run("CREATE TABLE IF NOT EXISTS pages(id INTEGER PRIMARY KEY, data BLOB NOT NULL)");
        }catch{Dispose();throw;}
    }
    public void Dispose(){if(db!=IntPtr.Zero){sqlite3_close(db);db=IntPtr.Zero;}}
    void Run(string sql,int? id=null,byte[] data=null,Action<IntPtr> visit=null){
        IntPtr s;
        Check(sqlite3_prepare_v2(db,sql,-1,out s,IntPtr.Zero));
        try{
            if(id.HasValue)Check(sqlite3_bind_int(s,1,id.Value));
            if(data!=null)Check(sqlite3_bind_blob(s,2,data,data.Length,new IntPtr(-1)));
            int code;
            while((code=sqlite3_step(s))==100)if(visit!=null)visit(s);
            if(code!=101)Check(code);
        }finally{sqlite3_finalize(s);}
    }
    public Dictionary<string,string> Load(){
        var result=new Dictionary<string,string>();
        Run("SELECT id,data FROM pages",visit:s=>{
            int n=sqlite3_column_bytes(s,1);
            byte[] raw=new byte[n];
            Marshal.Copy(sqlite3_column_blob(s,1),raw,0,n);
            result.Add(sqlite3_column_int(s,0).ToString(),DiaryWindow.Unseal(raw));
        });
        if(result.Count>0&&!result.ContainsKey("0"))throw new IOException("档案目录缺失，已停止打开。");
        return result;
    }
    public void Save(Dictionary<string,string> delta){
        if(!delta.ContainsKey("0")||String.IsNullOrEmpty(delta["0"]))throw new IOException("缺少档案目录。");
        Run("BEGIN IMMEDIATE");
        try{
            foreach(var pair in delta){
                int id=Int32.Parse(pair.Key);
                if(pair.Value==null)Run("DELETE FROM pages WHERE id=?",id);
                else Run("INSERT OR REPLACE INTO pages(id,data) VALUES (?,?)",id,DiaryWindow.Seal(pair.Value));
            }
            Run("COMMIT");
        }catch{Run("ROLLBACK");throw;}
    }
}
