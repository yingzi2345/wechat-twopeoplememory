using System;
using System.Collections.Generic;
using System.Drawing;
using System.Text;
using System.Windows.Automation;

internal static partial class ChatImage {
    // Separate from Reader. No screenshot, simulated keyboard or global focus.
    internal sealed class History {
        readonly IntPtr handle;
        readonly int pid;
        readonly string title;
        readonly AutomationElement list;
        static bool SingleChatTitle(string actual,string contact){
            if(contact.Length==0)return false;
            foreach(string suffix in new[]{"的聊天记录","的聊天記錄","的聊天记录 - 微信"})
                if(actual=="与\""+contact+"\""+suffix ||actual=="与“"+contact+"”"+suffix ||
                   actual=="與「"+contact+"」"+suffix)return true;
            return actual=="Chat History with \""+contact+"\""||actual=="Chat history with \""+contact+"\""||
                 (actual==contact&&(actual.StartsWith("与\"")||actual.StartsWith("与“")||actual.StartsWith("與「")||actual.StartsWith("Chat History with ")));
        }
        public History(string contact){
            var windows=new List<IntPtr>();string match=null;
            EnumWindows(delegate(IntPtr w,IntPtr unused){
                var text=new StringBuilder(512);
                GetWindowText(w,text,text.Capacity);
                string candidate=text.ToString();
                if(SingleChatTitle(candidate,contact.Trim())&&Match(w,candidate)){windows.Add(w);match=candidate;}
                return true;
            },IntPtr.Zero);
            if(windows.Count!=1)throw new Exception("没有找到唯一匹配的单聊记录窗口。请打开「查找聊天记录」，选择「全部」，填写备注名或含引号的完整窗口标题，保持展开。");
            handle=windows[0];title=match;
            GetWindowThreadProcessId(handle,out pid);
            var root=AutomationElement.FromHandle(handle);
            var choices=root.FindAll(TreeScope.Descendants,new AndCondition(
                new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.List),
                new OrCondition(new PropertyCondition(AutomationElement.NameProperty,"聊天记录"),
                    new PropertyCondition(AutomationElement.NameProperty,"聊天記錄"),
                    new PropertyCondition(AutomationElement.NameProperty,"Chat History"))));
            if(choices.Count!=1)throw new Exception("当前窗口未开放唯一的聊天记录列表。可改用流水线扫描，或导入已有的单聊文件。");
            list=choices[0];
        }
        void Verify(){
            int current;
            GetWindowThreadProcessId(handle,out current);
            if(current!=pid||!Match(handle,title)||list.Current.IsOffscreen)throw new Exception("原来的聊天记录窗口已变化或最小化，已停止。");
        }
        public void Older(){
            Verify();
            object scroll;
            if(list.TryGetCurrentPattern(ScrollPattern.Pattern,out scroll)&&((ScrollPattern)scroll).Current.VerticallyScrollable){
                var pattern=(ScrollPattern)scroll;
                double view=pattern.Current.VerticalViewSize;
                double pos=pattern.Current.VerticalScrollPercent;
                if(pos>=0&&pos<100&&view>0&&view<100){
                    pattern.SetScrollPercent(ScrollPattern.NoScroll,Math.Min(100,pos+view*62/(100-view)));
                    return;
                }
            }
            var rect=list.Current.BoundingRectangle;
            if(rect.IsEmpty||rect.Height<120||rect.Width<80)throw new Exception("请展开聊天记录窗口。");
            int x=(int)(rect.Left+rect.Width/2),y=(int)(rect.Top+rect.Height/2);
            if(!PostMessage(handle,0x020A,new IntPtr((-120*(rect.Height>670?3:1))<<16),new IntPtr((x&65535)|(y<<16))))
                throw new Exception("列表不支持自动翻页。");
        }
        public object Page(){
            Verify();
            var result=ReadItems(list);
            Verify();
            return result;
        }
    }
    internal static object ReadItems(AutomationElement list){
        var filter=new OrCondition(new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button),
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.ListItem));
        var cache=new CacheRequest();
        cache.AutomationElementMode=AutomationElementMode.None;
        cache.Add(AutomationElement.ControlTypeProperty);
        cache.Add(AutomationElement.ClassNameProperty);
        cache.Add(AutomationElement.NameProperty);
        cache.Add(AutomationElement.RuntimeIdProperty);
        cache.Add(AutomationElement.IsPasswordProperty);
        var items=new List<object>();
        using(cache.Activate()){
            foreach(AutomationElement el in list.FindAll(TreeScope.Descendants,filter)){
                var props=el.Cached;
                if(props.IsPassword)continue;
                var rid=el.GetCachedPropertyValue(AutomationElement.RuntimeIdProperty,true) as int[];
                items.Add(new {button=props.ControlType==ControlType.Button,kind=props.ClassName,text=props.Name,
                    rid=rid==null?"":String.Join(".",rid)});
            }
        }
        return new {items=items};
    }
}
