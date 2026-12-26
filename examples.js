// Loaded only by the isolated, editable example workspace.
(async function startExamples() {
  const store = "personal-assistant-examples-v1";
  // Bump when the examples change. Someone who opened the examples before keeps what they have, and is told a newer set exists.
  const exampleVersion = "2026-12-26.1", versionKey = store + "-version";
  window.exampleWorkspace = true;
  try {
    if (!localStorage.getItem(store)) {
      const projects = [], workspaceData = {}, documents = [], bodies = [];
      const day = new Date().toLocaleDateString("sv-SE");
      const id = () => crypto.randomUUID();
      const work = title => ({id:id(),title,status:"doing",required:true,requests:[],checklist:[]});
      const row = (title,state="missing",note="") => ({id:id(),title,state,note,refs:[],seenOutput:""});
      function project(name,goal,works) {
        const key=id();
        const colors=["#83e8d3","#c1b1ee","#eac184","#95c7df"];
        projects.push({id:key,name,color:colors[projects.length % colors.length],isSample:true});
        return workspaceData[key]={deliveryModelVersion:1,lifecycle:"active",goal:{title:goal},tasks:works,files:[],issues:[],activity:[],decisions:[],timeline:[]};
      }
      function list(task,title,person,items) {
        task.requests.push({id:id(),title,person,due:"",state:"preparing",direction:"outbound",rounds:[],items});
      }
      async function document(data,task,name,content) {
        const blob=new Blob(["教學範例 · 合成資料\n"+content],{type:"text/plain"});
        const bytes=await crypto.subtle.digest("SHA-256",await blob.arrayBuffer());
        const sha256=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
        const body={id:id(),name,sha256,blob,size:blob.size,type:blob.type};
        bodies.push(body);
        const version={id:id(),name,blobId:body.id,size:blob.size,type:blob.type,source:"stored",sha256,date:day};
        const doc={id:id(),name,versions:[version],currentVersionId:version.id,aliases:[],events:[]};
        documents.push(doc);
        const file={id:id(),documentId:doc.id,workIds:[task.id]};
        data.files.push(file);
        return {fileId:file.id,versionId:version.id,name,versionLabel:"v1"};
      }
      const submit=work("準備送件資料"), report=work("取得監察報告"), certificate=work("取得謄本");
      const permit=project("範例｜許可申請","取得許可並交付客戶",[submit,report,certificate]);
      certificate.parentId=submit.id;
      certificate.requests.push({id:id(),assignment:true,title:"取得謄本",person:"小林",returnTo:"我",direction:"inbound",state:"waiting",rounds:[]});
      const items=["公司謄本","申請表","監察報告","銀行流水","委託書","聯絡資料","公司概要","場所說明","組織資料","人員名單","計畫書","簽署頁"].map(t=>row(t));
      list(submit,"社勞士提供的清單（示例）","社勞士",items);
      items[0].sourceId=certificate.id;
      items[1].refs=[await document(permit,submit,"A社_最終候選_02.txt","申請資料草稿，簽署人待確認")];items[1].state="checking";
      const call={...work("致電確認簽署人"),status:"queue",parentId:submit.id,due:"",dueTime:"",detail:"",owner:"",criteria:""};permit.tasks.push(call);items[1].stepId=call.id;
      items[2].sourceId=report.id;
      report.listOutput={id:id(),at:new Date().toISOString(),note:"會計師交回正式報告",refs:[await document(permit,report,"RPT_07.txt","正式交回的監察報告示例")]};
      await document(permit,report,"計算底稿.txt","這是底稿，未被選為交回結果");
      items[3].refs=[await document(permit,submit,"bank_04.txt","四月示例"),await document(permit,submit,"bank_05.txt","五月示例")];items[3].state="revise";items[3].note="還缺六月";
      for(const item of items.slice(4)){item.state="ready";item.refs=[await document(permit,submit,item.title+".txt",item.title+"示例")];}

      const launch=work("確認首頁更新"), layout=work("製作首頁預覽");
      const site=project("範例｜網站更新","客戶確認後發布新版首頁",[launch,layout]);
      const preview=row("首頁預覽");preview.sourceId=layout.id;
      layout.listOutput={id:id(),at:new Date().toISOString(),note:"版面第一輪可供檢視",refs:[await document(site,layout,"版面交回說明.txt","首屏與行動版版面已交回")]};
      const urlVersion={id:id(),name:"首頁預覽（示意網址）",url:"https://example.org/",source:"link",date:day};
      const urlDoc={id:id(),name:urlVersion.name,source:"link",url:urlVersion.url,versions:[urlVersion],currentVersionId:urlVersion.id,aliases:[],events:[]};
      documents.push(urlDoc);
      const urlFile={id:id(),documentId:urlDoc.id,workIds:[layout.id]};
      site.files.push(urlFile);
      layout.listOutput.refs.push({fileId:urlFile.id,versionId:urlVersion.id,name:urlVersion.name,versionLabel:"v1"});
      const photo=work("取得攝影師照片");site.tasks.push(photo);
      photo.requests.push({id:id(),assignment:true,title:"取得攝影師照片",person:"攝影師",returnTo:"我",direction:"inbound",state:"waiting",due:"",expectedDate:"",rounds:[]});
      list(launch,"上線前確認","客戶窗口",[preview,row("手機文案","checking","編輯已更新，等核對"),row("攝影師照片","missing","還缺兩張"),row("發布時段","ready","電話確認週五下午")]);

      const setup=work("彙整設立資料"), admin=work("核對公司名稱");
      const company=project("範例｜公司設立","完成設立與交接",[setup,admin]);
      const form=row("簽署表單","revise","客戶更換簽署人，待修正");form.refs=[await document(company,setup,"draft-A.txt","舊簽署人版本示例")];
      const title=row("名稱確認");title.sourceId=admin.id;
      list(setup,"送審前準備","承辦窗口",[title,form,row("聯絡窗口","ready","行政已核對")]);
      const sendSigned={...work("寄出簽署頁給客戶"),status:"queue",parentId:setup.id,due:"",dueTime:"",detail:"",owner:"",criteria:""};company.tasks.push(sendSigned);
      // One task, several plain sub-tasks, and it is late: on home this is one row that unfolds.
      const basics=work("整理公司基本資料");company.tasks.push(basics);
      const steps=["確認營業地址","核對負責人姓名","列出股東名單"].map(title=>({...work(title),status:"queue",parentId:basics.id,due:"",dueTime:"",detail:"",owner:"",criteria:""}));company.tasks.push(...steps);
      const seal=work("取得印鑑證明");company.tasks.push(seal);
      seal.requests.push({id:id(),assignment:true,title:"取得印鑑證明",person:"行政書士",returnTo:"我",direction:"inbound",state:"checking",due:"",expectedDate:"",rounds:[{id:id(),state:"checking",receivedDate:"",recordedAt:new Date().toISOString(),actor:"範例",person:"行政書士",artifacts:[await document(company,seal,"印鑑證明.txt","行政書士交回的印鑑證明示例")]}]});
      seal.status="review";
      const audit=work("提供稅理士資料");
      const tax=project("範例｜稅理士報告","取得年度報告並交回客戶",[audit]);
      const ledger=row("決算書","checking");ledger.refs=[await document(tax,audit,"FY_final.txt","年度決算資料示例")];
      list(audit,"年度資料","稅理士",[ledger,row("銀行流水","revise","尚缺最後一個月份"),row("異常交易說明","ready","財務已電話說明")]);

      // A shared date can include a receipt, a review and an unrelated case milestone.
      function relativeDay(offset) {
        const date = new Date();
        date.setDate(date.getDate() + offset);
        return date.toLocaleDateString("sv-SE");
      }
      function milestone(task, title, field, offset) {
        task.milestones ||= [];
        task.milestones.push({id:id(),title,[field]:relativeDay(offset)});
      }
      permit.deadlineDate=relativeDay(7);
      site.deadlineDate=relativeDay(4);
      company.deadlineDate=relativeDay(9);
      tax.deadlineDate=relativeDay(6);
      milestone(submit,"確認送件範圍","actualDate",-4);
      milestone(submit,"確認簽署人","committedDate",2);
      milestone(report,"收到會計師底稿","actualDate",-2);
      milestone(layout,"完成手機版預覽","actualDate",-2);
      milestone(launch,"客戶檢視首頁","committedDate",2);
      milestone(setup,"收到設立委託書","actualDate",-3);
      milestone(admin,"確認公司名稱","actualDate",-2);
      milestone(audit,"與稅理士核對流水","committedDate",2);
      certificate.requests[0].due=relativeDay(2);
      certificate.requests[0].expectedDate=relativeDay(2);
      // Situations the home, case pages, map, timeline and 優先 need to show; every date is relative to the day the examples are opened.
      call.due=relativeDay(-11);   // overdue 10+ days: the call to confirm the signer was never made
      admin.due=relativeDay(-4);   // overdue 3+ days
      basics.due=relativeDay(-6);   // overdue, with three plain sub-tasks still open
      steps[0].due=relativeDay(3);steps[1].due=relativeDay(4); // on home they stay in the one row of their task (操作規則 14)
      // Tasks of their own for 之後到期 and 其他任務: one with a day to come, one without a date and with nobody waiting.
      site.tasks.push({...work("更新常見問題頁"),status:"queue",required:false,due:relativeDay(3)});
      tax.tasks.push({...work("整理年度收據夾"),status:"queue",required:false});
      photo.due=relativeDay(1);    // waiting on the photographer, who promised tomorrow
      photo.requests[0].due=relativeDay(1);photo.requests[0].expectedDate=relativeDay(1);
      sendSigned.due=relativeDay(0); // due today
      seal.requests[0].rounds[0].receivedDate=relativeDay(0); // handed back today, waiting for my check

      await new Promise((resolve,reject)=>{
        const open=indexedDB.open("personal-assistant-example-attachments",1);
        open.onupgradeneeded=()=>open.result.createObjectStore("bodies",{keyPath:"id"});
        open.onerror=()=>reject(open.error);
        open.onsuccess=()=>{
          const db=open.result,tx=db.transaction("bodies","readwrite");
          bodies.forEach(body=>tx.objectStore("bodies").put(body));
          tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};
        };
      });
      localStorage.setItem(store,JSON.stringify({schemaVersion:6,projects,workspaceData,documentLibrary:{documents}}));
      localStorage.setItem(versionKey,exampleVersion);
    }
    for (const tag of document.querySelectorAll("script[data-example-src]")) {
      await new Promise((resolve,reject)=>{const script=document.createElement("script");script.src=tag.dataset.exampleSrc;script.onload=resolve;script.onerror=reject;document.body.append(script);});
    }
    if (localStorage.getItem(versionKey)!==exampleVersion && !sessionStorage.getItem(versionKey+"-later")) {
      const notice=document.createElement("div");
      notice.className="w-conflict w-example-update";notice.setAttribute("role","status");
      notice.innerHTML='<span>範例內容已更新。你現在看到的是舊版範例；更新會重置範例工作區（你在範例裡的修改會清除，不影響「我的工作區」）。</span> <button type="button" class="d-action" data-example-update>更新範例</button> <button type="button" class="d-action" data-example-later>先不要</button>';
      notice.querySelector("[data-example-update]").addEventListener("click",()=>{
        localStorage.removeItem(store);localStorage.removeItem(versionKey);
        const done=()=>location.reload(), request=indexedDB.deleteDatabase("personal-assistant-example-attachments");
        request.onsuccess=request.onerror=request.onblocked=done;
      });
      notice.querySelector("[data-example-later]").addEventListener("click",()=>{sessionStorage.setItem(versionKey+"-later","1");notice.remove();});
      (document.querySelector(".app-frame")||document.body).prepend(notice);
      makeRoomForNotice(notice);
    }
  } catch (error) { console.warn(error); document.body.textContent="範例工作區沒有開啟成功。這不影響「我的工作區」的資料。請重新整理頁面；仍無法開啟時，請換一個瀏覽器或關閉無痕模式。"; }
})();
