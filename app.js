(() => {
  "use strict";
  const STORAGE_KEY = "daymark.tasks.v1";
  const $ = (id) => document.getElementById(id);
  const els = {
    taskList: $("taskList"), empty: $("emptyState"), dialog: $("taskDialog"),
    form: $("taskForm"), title: $("taskTitle"), category: $("taskCategory"),
    date: $("taskDate"), priority: $("taskPriority"), notes: $("taskNotes"),
    error: $("formError"), search: $("searchInput"), categoryFilter: $("categoryFilter"),
    sort: $("sortSelect"), toast: $("toast")
  };
  let tasks = loadTasks();
  let activeFilter = "all";
  let editingId = null;
  let toastTimer;

  function loadTasks() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(saved) ? saved.filter(t => t && typeof t.id === "string" && typeof t.title === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.date)) : [];
    } catch { return []; }
  }
  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
    catch { showToast("Storage is full. Delete a few old tasks."); }
  }
  function localDate(date = new Date()) {
    const y = date.getFullYear(), m = String(date.getMonth()+1).padStart(2,"0"), d = String(date.getDate()).padStart(2,"0");
    return y+"-"+m+"-"+d;
  }
  function dateLabel(value) {
    const [y,m,d] = value.split("-").map(Number);
    return new Date(y,m-1,d).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
  }
  function dayDiff(value) {
    const [y,m,d] = value.split("-").map(Number);
    const target = new Date(y,m-1,d); target.setHours(0,0,0,0);
    const now = new Date(); now.setHours(0,0,0,0);
    return Math.round((target-now)/86400000);
  }
  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  }
  function showToast(message) {
    els.toast.textContent = message; els.toast.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(()=>els.toast.classList.remove("show"),2200);
  }
  function visibleTasks() {
    const query = els.search.value.trim().toLowerCase();
    let list = tasks.filter(t => {
      const diff = dayDiff(t.date);
      const filterMatch = activeFilter==="all" || (activeFilter==="today" && !t.done && diff===0) ||
        (activeFilter==="upcoming" && !t.done && diff>0) || (activeFilter==="completed" && t.done);
      const categoryMatch = els.categoryFilter.value==="all" || t.category===els.categoryFilter.value;
      const queryMatch = (t.title+" "+(t.notes||"")+" "+t.category).toLowerCase().includes(query);
      return filterMatch && categoryMatch && queryMatch;
    });
    if (els.sort.value==="priority") {
      const rank={High:0,Medium:1,Low:2}; list.sort((a,b)=>(rank[a.priority]??1)-(rank[b.priority]??1) || a.date.localeCompare(b.date));
    } else if (els.sort.value==="created") list.sort((a,b)=>b.created-a.created);
    else list.sort((a,b)=>a.date.localeCompare(b.date) || b.created-a.created);
    return list;
  }
  function renderStats() {
    const today=localDate(), active=tasks.filter(t=>!t.done);
    const todayCount=active.filter(t=>t.date===today).length;
    const overdue=active.filter(t=>t.date<today).length;
    const done=tasks.filter(t=>t.done).length;
    const percent=tasks.length ? Math.round(done/tasks.length*100) : 0;
    $("totalStat").textContent=tasks.length; $("todayStat").textContent=todayCount;
    $("doneStat").textContent=done; $("overdueStat").textContent=overdue;
    $("allCount").textContent=tasks.length; $("progressPercent").textContent=percent+"%";
    $("progressBar").style.width=percent+"%";
    $("progressCaption").textContent=tasks.length ? done+" of "+tasks.length+" tasks completed. Keep your momentum going." : "Add your first task to start tracking progress.";
    $("resultCount").textContent=visibleTasks().length+" task"+(visibleTasks().length===1?"":"s");
  }
  function render() {
    renderStats();
    const list=visibleTasks();
    els.taskList.innerHTML=list.map(t=>{
      const diff=dayDiff(t.date);
      const dueText=t.done ? "Completed" : diff<0 ? Math.abs(diff)+" day"+(diff===-1?"":"s")+" overdue" : diff===0 ? "Due today" : diff===1 ? "Due tomorrow" : "Due in "+diff+" days";
      const dueClass=!t.done&&diff<0?"due-over":"";
      return '<article class="task-card '+(t.done?"is-done":"")+'">'+
        '<button class="check-btn '+(t.done?"checked":"")+'" data-action="toggle" data-id="'+t.id+'" aria-label="'+(t.done?"Mark incomplete":"Mark complete")+'" aria-pressed="'+t.done+'">'+(t.done?"✓":"")+'</button>'+
        '<div class="task-main"><p class="task-title">'+escapeHTML(t.title)+'</p><div class="task-meta"><span class="category-tag">'+escapeHTML(t.category)+'</span><span class="priority-tag '+escapeHTML(t.priority)+'">'+escapeHTML(t.priority)+" priority</span>"+(t.notes?'<span>'+escapeHTML(t.notes)+'</span>':"")+'</div></div>'+
        '<div class="task-actions"><span class="task-date '+dueClass+'">'+dateLabel(t.date)+' · '+dueText+'</span><button class="delete-btn" data-action="delete" data-id="'+t.id+'" aria-label="Delete '+escapeHTML(t.title)+'">×</button></div></article>';
    }).join("");
    els.empty.hidden=list.length!==0;
    els.taskList.hidden=list.length===0;
  }
  function openForm(task=null) {
    editingId=task?task.id:null; els.form.reset(); els.error.textContent="";
    $("dialogTitle").textContent=task?"Edit task":"Add a task";
    if(task){els.title.value=task.title;els.category.value=task.category;els.date.value=task.date;els.priority.value=task.priority;els.notes.value=task.notes||"";}
    else {els.date.value=localDate();els.priority.value="Medium";}
    els.dialog.showModal(); els.title.focus();
  }
  function closeForm(){els.dialog.close();editingId=null;els.error.textContent="";}
  $("openFormBtn").addEventListener("click",()=>openForm());
  $("emptyAddBtn").addEventListener("click",()=>openForm());
  $("closeDialogBtn").addEventListener("click",closeForm);
  $("cancelBtn").addEventListener("click",closeForm);
  els.dialog.addEventListener("click",e=>{if(e.target===els.dialog)closeForm();});
  els.form.addEventListener("submit",e=>{
    e.preventDefault();
    const title=els.title.value.trim(), date=els.date.value;
    if(!title){els.error.textContent="Please enter a task name.";els.title.focus();return;}
    if(!date){els.error.textContent="Please choose a due date.";return;}
    if(editingId){
      const task=tasks.find(t=>t.id===editingId);
      if(task)Object.assign(task,{title,category:els.category.value,date,priority:els.priority.value,notes:els.notes.value.trim()});
      showToast("Task updated.");
    } else {
      tasks.push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2),title,category:els.category.value,date,priority:els.priority.value,notes:els.notes.value.trim(),done:false,created:Date.now()});
      showToast("Task added. You’ve got this!");
    }
    persist();closeForm();render();
  });
  els.taskList.addEventListener("click",e=>{
    const btn=e.target.closest("button[data-action]");if(!btn)return;
    const task=tasks.find(t=>t.id===btn.dataset.id);if(!task)return;
    if(btn.dataset.action==="toggle"){task.done=!task.done;showToast(task.done?"Nice work — task completed!":"Task moved back to your list.");}
    if(btn.dataset.action==="delete"){tasks=tasks.filter(t=>t.id!==task.id);showToast("Task deleted.");}
    persist();render();
  });
  document.querySelectorAll(".nav-item").forEach(btn=>btn.addEventListener("click",()=>{
    activeFilter=btn.dataset.filter;
    document.querySelectorAll(".nav-item").forEach(item=>item.classList.toggle("active",item===btn));
    const titles={all:"All tasks",today:"Due today",upcoming:"Upcoming",completed:"Completed"};
    $("listTitle").textContent=titles[activeFilter];render();
  }));
  [els.search,els.categoryFilter,els.sort].forEach(el=>el.addEventListener(el===els.search?"input":"change",render));
  const now=new Date();
  $("todayLabel").textContent=now.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}).toUpperCase();
  $("greeting").textContent=now.getHours()<12?"Make today count.":now.getHours()<17?"Keep your momentum.":"A little progress goes a long way.";
  render();
})();