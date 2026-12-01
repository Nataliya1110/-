import { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase";
import { Activity, Users, CalendarDays, Dumbbell, ClipboardList, TrendingUp, FileSpreadsheet, BrainCircuit, Plus, Search, Menu, X, ChevronRight, Sparkles, ArrowUpRight, CheckCircle2, CircleAlert, ExternalLink, LoaderCircle, UserRound } from "lucide-react";

type Section = "Огляд" | "Клієнти" | "Бібліотека вправ" | "Програми" | "Результати" | "Календар" | "Google Таблиці" | "ШІ-помічник";
type Client = { id: number; name: string; goal: string; status: string; sessions: number; next: string };
const initialClients: Client[] = [
  { id: 1, name: "Анна Коваленко", goal: "Сила та тонус", status: "Активна", sessions: 18, next: "Сьогодні, 18:00" },
  { id: 2, name: "Марія Бондар", goal: "Зниження ваги", status: "Активна", sessions: 12, next: "Завтра, 10:00" },
  { id: 3, name: "Ольга Мельник", goal: "Постава та мобільність", status: "Активна", sessions: 24, next: "Пт, 09:30" },
  { id: 4, name: "Ірина Савчук", goal: "Витривалість", status: "Пауза", sessions: 8, next: "Не заплановано" }
];
const sections: {name: Section; icon: typeof Activity; group: string}[] = [
  {name:"Огляд",icon:Activity,group:"РОБОЧИЙ ПРОСТІР"},
  {name:"Клієнти",icon:Users,group:"РОБОЧИЙ ПРОСТІР"},
  {name:"Бібліотека вправ",icon:Dumbbell,group:"ТРЕНУВАННЯ"},
  {name:"Програми",icon:ClipboardList,group:"ТРЕНУВАННЯ"},
  {name:"Результати",icon:TrendingUp,group:"АНАЛІТИКА"},
  {name:"Календар",icon:CalendarDays,group:"АНАЛІТИКА"},
  {name:"Google Таблиці",icon:FileSpreadsheet,group:"ІНТЕГРАЦІЇ"},
  {name:"ШІ-помічник",icon:BrainCircuit,group:"ІНСТРУМЕНТИ"}
];
export default function App({ userId }: { userId?: string }) {
  const [section,setSection] = useState<Section>("Огляд");
  const [clients,setClients] = useState(() => userId ? [] : initialClients);
  const [search,setSearch] = useState("");
  const [newName,setNewName] = useState("");
  const [showForm,setShowForm] = useState(false);
  const [prompt,setPrompt] = useState("");
  const [messages,setMessages] = useState(["Вітаю! Я допоможу аналізувати тренувальні дані та готувати чернетки програм. Наразі це демонстраційний режим."]);
  const [mobile,setMobile] = useState(false);
  const [selectedMetricsClient,setSelectedMetricsClient] = useState("");
  const [templateState,setTemplateState] = useState<"idle"|"loading"|"ready"|"error">("idle");
  const [templateMessage,setTemplateMessage] = useState("");
  const [showOAuthInfo,setShowOAuthInfo] = useState(false);
  const [oauthRequested,setOauthRequested] = useState(false);
  const filtered = useMemo(()=>clients.filter(c=>(c.name+" "+c.goal).toLowerCase().includes(search.toLowerCase())),[clients,search]);
  useEffect(() => {
    if (!userId || !supabase) return;
    let active = true;
    async function loadClients() {
      try {
        const { data: sessionData, error: sessionError } = await supabase!.auth.getSession();
        if (sessionError || !sessionData.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
        const response = await fetch("/api/clients", {
          headers: { Authorization: `Bearer ${sessionData.session.access_token}` },
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Не вдалося завантажити клієнтів.");
        if (active) setClients((payload.clients ?? []).map((row: any) => ({
          id: row.id, name: row.name, goal: row.goal || "Мету не вказано",
          status: row.status || "Активна", sessions: Number(row.sessions ?? 0),
          next: row.next || "Не заплановано",
        })));
      } catch (error) {
        if (active) window.alert(error instanceof Error ? error.message : "Помилка завантаження клієнтів.");
      }
    }
    void loadClients();
    return () => { active = false; };
  }, [userId]);
  async function addClient(){
    const name = newName.trim();
    if (!name) return;
    if (userId && supabase) {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !sessionData.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
        const response = await fetch("/api/clients", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sessionData.session.access_token}`,
          },
          body: JSON.stringify({ name }),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Не вдалося зберегти клієнта.");
        const row = payload.client;
        setClients(current => [{ id: row.id, name: row.name, goal: row.goal, status: row.status, sessions: row.sessions, next: row.next }, ...current]);
      } catch (error) {
        window.alert(error instanceof Error ? error.message : "Помилка збереження клієнта.");
        return;
      }
    } else {
      setClients(current => [...current,{id:Date.now(),name,goal:"Мету не вказано",status:"Новий",sessions:0,next:"Не заплановано"}]);
    }
    setNewName("");setShowForm(false);
  }
  async function createMetricsTemplate(){
    if (!userId || !supabase) { setTemplateState("error"); setTemplateMessage("Увійди до облікового запису тренера, щоб створити таблицю."); return; }
    setTemplateState("loading"); setTemplateMessage("");
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
      const response = await fetch("/api/sheets/template", { method: "POST", headers: { Authorization: `Bearer ${sessionData.session.access_token}` } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Не вдалося створити шаблон.");
      setTemplateState("ready");
      setTemplateMessage(payload.created ? "Шаблон створено у твоїй Google-таблиці." : "Шаблон уже існує — його можна використовувати.");
    } catch (error) {
      setTemplateState("error");
      setTemplateMessage(error instanceof Error ? error.message : "Помилка створення шаблону.");
    }
  }
  function send(){if(!prompt.trim())return;setMessages([...messages,prompt.trim(),"Демо-режим: після підключення бази даних я зможу використовувати реальні програми, вправи та показники обраного клієнта."]);setPrompt("");}
  const heading = section==="Огляд"?"Добрий вечір!":section;
  const todayLabel = new Intl.DateTimeFormat("uk-UA", { weekday: "long", day: "numeric", month: "long" }).format(new Date()).toLocaleUpperCase("uk-UA");
  return <div className="shell">
    <aside className={mobile?"sidebar open":"sidebar"}>
      <div className="brand"><div className="brand-icon"><Activity/></div><div><b>fitcoach<span>studio</span></b><small>ПАНЕЛЬ ТРЕНЕРА</small></div><button className="mobile-close" onClick={()=>setMobile(false)}><X/></button></div>
      <div className="workspace"><b>Моя студія</b><small>Особистий простір</small></div>
      {["РОБОЧИЙ ПРОСТІР","ТРЕНУВАННЯ","АНАЛІТИКА","ІНТЕГРАЦІЇ","ІНСТРУМЕНТИ"].map(group=><div className="nav-group" key={group}><small>{group}</small>{sections.filter(s=>s.group===group).map(s=>{const Icon=s.icon;return <button key={s.name} className={section===s.name?"nav active":"nav"} onClick={()=>{setSection(s.name);setMobile(false)}}><Icon size={18}/>{s.name}</button>})}</div>)}
      <div className="sidebar-help"><b>Потрібна допомога?</b><p>Підказки щодо роботи із системою</p><button onClick={()=>setSection("ШІ-помічник")}>Запитати помічника <ChevronRight size={14}/></button></div>
      <div className="trainer"><div className="avatar">Т</div><div><b>Тренер</b><small>Адміністратор</small></div></div>
    </aside>
    <main><header><button className="mobile-menu" onClick={()=>setMobile(true)}><Menu/></button><span>FitCoach Studio　›　<b>{section}</b></span><small>● {userId ? "Синхронізація з Google Sheets" : "Демо-режим · дані локальні"}</small></header>
      <div className="content">
        <div className="page-title"><div><small>{section==="Огляд"?todayLabel:"РОБОЧИЙ ПРОСТІР ТРЕНЕРА"}</small><h1>{heading}</h1><p>{section==="Огляд"?"Ось що сьогодні відбувається у твоїй тренувальній студії.":descriptions[section]}</p></div>{(section==="Огляд"||section==="Клієнти")&&<button className="primary" onClick={()=>setShowForm(true)}><Plus size={17}/> Додати клієнта</button>}</div>
        {section==="Огляд"&&<><div className="stats">{[["Усього клієнтів",clients.length,"У твоїй базі"],["Тренувань за тиждень",userId?"—":"14",userId?"Календар ще не підключено": "+3 порівняно з минулим тижнем"],["Активні програми",userId?"—":"9",userId?"Програми ще не підключено":"У 3 людей незабаром оновлення"],["Заповненість даних",userId?"—":"86%",userId?"Показник ще не розраховується":"За активними картками"]].map(([l,v,n],i)=><div className="stat" key={l}><div className="stat-icon">{[<Users/>,<CalendarDays/>,<Activity/>,<TrendingUp/>][i]}</div><span>{l}</span><strong>{v}</strong><small>{n}</small></div>)}</div><div className="panel"><div className="panel-head"><div><h2>Клієнти</h2><p>Швидкий доступ до карток</p></div><button className="link" onClick={()=>setSection("Клієнти")}>Усі клієнти <ChevronRight size={15}/></button></div><ClientTable clients={clients.slice(0,4)}/></div><div className="panel"><h2>Найближчі заняття</h2><p>Твій розклад на сьогодні</p><div className="events">{userId?<span>Календар тренувань ще не підключений до бази даних.</span>:<><span>10:00　Ольга Мельник　—　Мобільність і постава</span><span>13:30　Марія Бондар　—　Силове тренування</span><span>18:00　Анна Коваленко　—　Ноги та сідниці</span></>}</div></div></>}
        {section==="Клієнти"&&<div className="panel"><div className="toolbar"><div className="search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Пошук за ім’ям або метою..."/></div><span>{filtered.length} осіб</span></div><ClientTable clients={filtered}/>{!filtered.length&&<p>Нічого не знайдено. Спробуй змінити запит.</p>}</div>}
        {section==="Бібліотека вправ"&&<div className="cards">{exerciseList.map((e,i)=><div className="exercise" key={e[0]}><div className={"exercise-art art"+i}><Dumbbell size={30}/></div><b>{e[0]}</b><p>{e[1]}</p><small>{e[2]} · {e[3]}</small></div>)}</div>}
        {section==="Програми"&&<div className="cards">{programList.map((p,i)=><div className="panel" key={p[0]}><small>ПРОГРАМА 0{i+1}</small><h2>{p[0]}</h2><p>{p[1]}</p><b>{p[2]}</b><p>{p[3]}</p></div>)}</div>}
        {section==="Результати"&&<div className="panel"><h2>Динаміка показників</h2><p>Приклад відстеження результатів клієнта</p><div className="chart">{[72.4,71.8,71.2,70.4,69.8,69.2].map((v,i)=><div key={i}><span>{v} кг</span><i style={{height:(v-60)*7}}/><small>{["Лип","Сер","Вер","Жов","Лис","Гру"][i]}</small></div>)}</div><small>Усі значення демонстраційні.</small></div>}
        {section==="Календар"&&<div className="panel"><div className="panel-head"><h2>Листопад 2026</h2><span>Тиждень　⌄</span></div><div className="week">{["ПН 23","ВТ 24","СР 25","ЧТ 26","ПТ 27","СБ 28","НД 29"].map(d=><div key={d}><b>{d}</b>{d.includes("27")&&<><span>10:00 · Ольга</span><span>13:30 · Марія</span><span>18:00 · Анна</span></>}</div>)}</div><p>Загальний календар тренера та індивідуальні календарі клієнтів.</p></div>}
        {section==="Google Таблиці"&&<div className="sheets-workspace">
          <div className="sheets-intro"><div className="sheets-intro-icon"><FileSpreadsheet size={25}/></div><div><h2>Твої дані — в одному місці</h2><p>Підключай наявні таблиці або створюй шаблони вимірювань для контролю прогресу клієнтів.</p></div></div>
          <div className="sheets-grid">
            <section className="sheets-card">
              <div className="sheets-card-top"><div className="sheets-card-icon"><TrendingUp size={20}/></div><span className={templateState==="ready"?"connected-pill":"pending-pill"}>{templateState==="ready"?"Готово":"Шаблон показників"}</span></div>
              <h3>Шаблон фізичних показників</h3><p>Вага, об’єми тіла, силові показники, витривалість та нотатки тренера — в одному структурованому аркуші.</p>
              <div className="metric-chips"><span>Вага</span><span>Об’єми</span><span>Сила</span><span>Витривалість</span></div>
              <button className="primary" onClick={createMetricsTemplate} disabled={templateState==="loading"}>{templateState==="loading"?<LoaderCircle className="spin" size={16}/>:<Plus size={16}/>} {templateState==="loading"?"Створюємо...":"Створити шаблон"}</button>
              {templateMessage&&<div className={templateState==="error"?"inline-feedback error":"inline-feedback success"}>{templateState==="error"?<CircleAlert size={15}/>:<CheckCircle2 size={15}/>}<span>{templateMessage}</span></div>}
              <a className="sheet-link" href="https://docs.google.com/spreadsheets/d/1kDLvDEVQdOjhHT9iijwtrbT3NI84ypg7RsHIk84zhPM/edit" target="_blank" rel="noreferrer">Відкрити головну таблицю <ExternalLink size={13}/></a>
            </section>
            <section className="sheets-card">
              <div className="sheets-card-top"><div className="sheets-card-icon green"><Users size={20}/></div><span className="pending-pill">Потрібне OAuth-підключення</span></div>
              <h3>Індивідуальні таблиці</h3><p>Окремий Google Sheets для кожного клієнта: персональні вимірювання, дати та історія змін.</p>
              <label className="client-select-label" htmlFor="metrics-client">Оберіть клієнта</label>
              <select id="metrics-client" value={selectedMetricsClient} onChange={e=>setSelectedMetricsClient(e.target.value)}><option value="">Оберіть зі списку клієнтів</option>{clients.map(client=><option key={client.id} value={String(client.id)}>{client.name}</option>)}</select>
              <button className="secondary-action" onClick={()=>setShowOAuthInfo(true)} disabled={!selectedMetricsClient}><FileSpreadsheet size={16}/> Підключити таблицю клієнта</button>
              {!selectedMetricsClient&&<small className="field-hint">Спочатку обери клієнта зі списку вище.</small>}
              {oauthRequested&&<div className="inline-feedback success"><CheckCircle2 size={15}/><span>OAuth ще потрібно налаштувати для роботи з Google Drive.</span></div>}
            </section>
          </div>
          <div className="sheets-security"><CircleAlert size={17}/><div><b>Безпечне підключення Google</b><p>Створення загального шаблону працює через налаштований сервісний доступ. Для персональних таблиць потрібен Google OAuth — він надасть дозвіл працювати з файлами у твоєму Google-акаунті. Самостійне OAuth-підключення ще не налаштоване.</p></div></div>
        </div>}
        {showOAuthInfo&&<div className="backdrop" onClick={()=>setShowOAuthInfo(false)}><div className="modal oauth-modal" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setShowOAuthInfo(false)}><X/></button><div className="oauth-modal-icon"><UserRound/></div><h2>Підключення Google-акаунта</h2><p>Щоб створювати окремі таблиці у твоєму Google Drive, потрібно один раз налаштувати OAuth-доступ.</p><ul><li>Google OAuth Client ID</li><li>Google OAuth Client Secret</li><li>Redirect URI для FitCoach Studio</li><li>Дозволи на створення та редагування Google Sheets</li></ul><p className="oauth-note">Це ще не активовано в налаштуваннях проєкту. Вікно не запитує пароль Google і поки не змінює твій Drive.</p><button className="primary" onClick={()=>{setOauthRequested(true);setShowOAuthInfo(false)}}>Зрозуміло</button></div></div>}
        {section==="ШІ-помічник"&&<div className="panel chat"><div className="chat-title"><Sparkles/><div><b>FitCoach AI</b><small>Демонстраційний режим</small></div></div><div className="messages">{messages.map((m,i)=><p className={i%2?"user":""} key={i}>{m}</p>)}</div><div className="chat-input"><input value={prompt} onChange={e=>setPrompt(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send()} placeholder="Наприклад: склади програму на тиждень..."/><button className="primary" onClick={send}><ArrowUpRight/></button></div><small>ШІ не встановлює діагнози. Перевіряй рекомендації перед призначенням.</small></div>}
      </div>
    </main>
    {showForm&&<div className="backdrop" onClick={()=>setShowForm(false)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setShowForm(false)}><X/></button><h2>Новий клієнт</h2><p>Додай людину до своєї бази</p><label>Ім’я та прізвище</label><input autoFocus value={newName} onChange={e=>setNewName(e.target.value)} placeholder="Наприклад, Анна Іваненко" onKeyDown={e=>e.key==="Enter"&&addClient()}/><button className="primary" onClick={addClient}>Додати</button></div></div>}
  </div>;
}
function ClientTable({clients}:{clients:Client[]}){return <div className="table-wrap"><table><thead><tr><th>КЛІЄНТ</th><th>МЕТА</th><th>ЗАНЯТЬ</th><th>НАСТУПНЕ ТРЕНУВАННЯ</th><th>СТАТУС</th></tr></thead><tbody>{clients.map(c=><tr key={c.id}><td><b>{c.name}</b></td><td>{c.goal}</td><td>{c.sessions}</td><td>{c.next}</td><td><span className={c.status==="Активна"?"status":"status paused"}>{c.status}</span></td></tr>)}</tbody></table></div>}
const descriptions:Record<Section,string>={"Огляд":"Огляд тренерської студії.","Клієнти":"Картки клієнтів, їхні цілі та історія тренувань.","Бібліотека вправ":"Колекція рухів, технік і тренувальних підказок.","Програми":"Створюй плани, об’єднуй вправи в комплекси та призначай їх підопічним.","Результати":"Порівнюй вимірювання, фізичні показники та динаміку клієнтів.","Календар":"Загальний розклад тренера та індивідуальні календарі клієнтів.","Google Таблиці":"Підключення наявних таблиць і створення нових шаблонів.","ШІ-помічник":"Допомога з програмами, аналізом прогресу та плануванням тренувань."};
const exerciseList=[["Присідання з власною вагою","Ноги · сідниці","Початковий","Без обладнання"],["Сідничний місток","Сідниці · задня поверхня стегна","Початковий","Килимок"],["Тяга гантелей у нахилі","Спина · біцепс","Середній","Гантелі"],["Планка","Кор · стабілізація","Середній","Килимок"],["Зворотні випади","Ноги · баланс","Середній","Без обладнання"],["Жим гантелей лежачи","Груди · трицепс","Середній","Гантелі"]];
const programList=[["Силове тренування · усе тіло","3 тренування на тиждень","Анна Коваленко","8 вправ"],["Мобільність і постава","2 тренування на тиждень","Ольга Мельник","6 вправ"],["Зниження ваги · база","3 тренування на тиждень","Марія Бондар","10 вправ"]];
