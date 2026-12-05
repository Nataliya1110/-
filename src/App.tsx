import { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase";
import { Activity, Users, CalendarDays, Dumbbell, ClipboardList, TrendingUp, FileSpreadsheet, BrainCircuit, Plus, Search, Menu, X, ChevronRight, ChevronLeft, Sparkles, ArrowUpRight, CheckCircle2, CircleAlert, ExternalLink, LoaderCircle, Clock, Pencil, Trash2 } from "lucide-react";

type Section = "Огляд" | "Клієнти" | "Бібліотека вправ" | "Програми" | "Результати" | "Календар" | "Google Таблиці" | "ШІ-помічник";
type Client = { id: string | number; name: string; goal: string; status: string; sessions: number; next: string; programId?: string };
type CalendarEvent = { id: string; clientId: string; clientName: string; title: string; date: string; time: string; duration: number; status: string; notes: string };
type ProgramExercise = { exerciseId: string; name: string; muscleGroup: string; sets: string; reps: string; rest: string };
type TrainingProgram = { id: string; name: string; status: string; clientId: string; startDate: string; endDate: string; description: string; exercises: ProgramExercise[] };
type Exercise = { id: string; name: string; muscleGroup: string; level: string; equipment: string; description: string };
type WorkoutSetDetail = { reps: number; weight: number };
type WorkoutEntry = { actualSets: number; setDetails: WorkoutSetDetail[] };
type WorkoutHistoryExercise = { exerciseId: string; exerciseName: string; plannedSets: number; actualSets: number; plannedReps: string; restSeconds: string; setDetails: WorkoutSetDetail[] };
type WorkoutHistory = { id: string; date: string; programId: string; programName: string; exercises: WorkoutHistoryExercise[]; totalPlannedSets: number; totalActualSets: number };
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
  const [attendance,setAttendance] = useState<Record<string,boolean>>({});
  const [attendanceSaving,setAttendanceSaving] = useState<string>("");
  const [search,setSearch] = useState("");
  const [newName,setNewName] = useState("");
  const [newGoal,setNewGoal] = useState("");
  const [newNext,setNewNext] = useState("");
  const [newSessions,setNewSessions] = useState(0);
  const [editingClient,setEditingClient] = useState<Client|null>(null);
  const [showForm,setShowForm] = useState(false);
  const [workoutModal,setWorkoutModal] = useState(false);
  const [workoutClient,setWorkoutClient] = useState<Client|null>(null);
  const [workoutDate,setWorkoutDate] = useState(localDate(new Date()));
  const [workoutSets,setWorkoutSets] = useState<Record<string,WorkoutEntry>>({});
  const [workoutSaving,setWorkoutSaving] = useState(false);
  const [workoutError,setWorkoutError] = useState("");
  const [prompt,setPrompt] = useState("");
  const [messages,setMessages] = useState(["Вітаю! Я допоможу аналізувати тренувальні дані та готувати чернетки програм. Наразі це демонстраційний режим."]);
  const [mobile,setMobile] = useState(false);
  const [selectedMetricsClient,setSelectedMetricsClient] = useState("");
  const [resultsClientId,setResultsClientId] = useState("");
  const [workoutHistory,setWorkoutHistory] = useState<WorkoutHistory[]>([]);
  const [resultsLoading,setResultsLoading] = useState(false);
  const [resultsError,setResultsError] = useState("");
  const [templateState,setTemplateState] = useState<"idle"|"loading"|"ready"|"error">("idle");
  const [templateMessage,setTemplateMessage] = useState("");
  const [clientSheetState,setClientSheetState] = useState<"idle"|"loading"|"ready"|"error">("idle");
  const [clientSheetMessage,setClientSheetMessage] = useState("");
  const [clientSheetUrl,setClientSheetUrl] = useState("");
  const [calendarEvents,setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [activePrograms,setActivePrograms] = useState<number | null>(-1);
  const [programs,setPrograms] = useState<TrainingProgram[]>([]);
  const [programLoading,setProgramLoading] = useState(false);
  const [programError,setProgramError] = useState("");
  const [programModal,setProgramModal] = useState(false);
  const [editingProgram,setEditingProgram] = useState<TrainingProgram|null>(null);
  const [programSaving,setProgramSaving] = useState(false);
  const [programForm,setProgramForm] = useState({name:"",clientId:"",status:"Активна",startDate:localDate(new Date()),endDate:"",description:"",exercises:[] as ProgramExercise[]});
  const [selectedProgramExercise,setSelectedProgramExercise] = useState("");
  const [calendarWeek,setCalendarWeek] = useState(0);
  const [calendarLoading,setCalendarLoading] = useState(false);
  const [calendarError,setCalendarError] = useState("");
  const [calendarModal,setCalendarModal] = useState(false);
  const [editingEvent,setEditingEvent] = useState<CalendarEvent|null>(null);
  const [eventForm,setEventForm] = useState({clientId:"",title:"",date:localDate(new Date()),time:"10:00",duration:"60",notes:""});
  const [eventSaving,setEventSaving] = useState(false);
  const [customExercises,setCustomExercises] = useState<Exercise[]>([]);
  const [exerciseLoading,setExerciseLoading] = useState(false);
  const [exerciseError,setExerciseError] = useState("");
  const [exerciseModal,setExerciseModal] = useState(false);
  const [editingExercise,setEditingExercise] = useState<Exercise|null>(null);
  const [exerciseSaving,setExerciseSaving] = useState(false);
  const [exerciseForm,setExerciseForm] = useState({name:"",muscleGroup:"",level:"Початковий",equipment:"Без обладнання",description:""});
  const filtered = useMemo(()=>clients.filter(c=>(c.name+" "+c.goal).toLowerCase().includes(search.toLowerCase())),[clients,search]);
  // До програми можна додавати як власні вправи тренера, так і вбудовані базові вправи.
  const availableProgramExercises: Exercise[] = useMemo(() => [
    ...customExercises,
    ...exerciseList.map((item, index) => ({
      id: `builtin_${index}`,
      name: item[0],
      muscleGroup: item[1],
      level: item[2],
      equipment: item[3],
      description: "",
    })),
  ], [customExercises]);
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
          next: row.next || "Не заплановано", programId: row.programId || "",
        })));
      } catch (error) {
        if (active) window.alert(error instanceof Error ? error.message : "Помилка завантаження клієнтів.");
      }
    }
    void loadClients();
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    if ((section !== "Клієнти" && section !== "Огляд") || !userId || !supabase) return;
    let active = true;
    async function loadAttendance() {
      try {
        const {data,error} = await supabase!.auth.getSession(); if(error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
        const response = await fetch("/api/attendance?date="+localDate(new Date()),{headers:{Authorization:"Bearer "+data.session.access_token}});
        const payload = await response.json(); if(!response.ok) throw new Error(payload.error || "Не вдалося завантажити відвідування.");
        if(active) setAttendance(Object.fromEntries((payload.attended ?? []).map((id:string)=>[id,true])));
      } catch(error) { if(active) window.alert(error instanceof Error ? error.message : "Помилка завантаження відвідувань."); }
    }
    void loadAttendance(); return () => { active = false; };
  }, [section,userId]);

  useEffect(() => {
    if ((section !== "Бібліотека вправ" && section !== "Програми") || !userId || !supabase) return;
    let active = true;
    setExerciseLoading(true);
    setExerciseError("");
    async function loadExercises() {
      try {
        const { data, error } = await supabase!.auth.getSession();
        if (error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
        const response = await fetch("/api/exercises", { headers: { Authorization: `Bearer ${data.session.access_token}` } });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Не вдалося завантажити власні вправи.");
        if (active) setCustomExercises(payload.exercises ?? []);
      } catch (error) {
        if (active) setExerciseError(error instanceof Error ? error.message : "Помилка завантаження вправ.");
      } finally { if (active) setExerciseLoading(false); }
    }
    void loadExercises();
    return () => { active = false; };
  }, [section, userId]);

  useEffect(() => {
    if ((section !== "Огляд" && section !== "Програми" && section !== "Клієнти" && section !== "Результати") || !userId || !supabase) return;
    let active = true;
    setProgramLoading(true);
    async function loadPrograms() {
      try {
        const { data, error } = await supabase!.auth.getSession();
        if (error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
        const response = await fetch("/api/programs", { headers: { Authorization: `Bearer ${data.session.access_token}` } });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Не вдалося завантажити програми.");
        if (active) { setPrograms(payload.programs ?? []); setActivePrograms(Number(payload.activeCount ?? 0)); setProgramError(""); }
      } catch (error) {
        if (active) { setActivePrograms(null); setProgramError(error instanceof Error ? error.message : "Не вдалося завантажити програми."); }
        console.error(error);
      } finally { if (active) setProgramLoading(false); }
    }
    void loadPrograms();
    return () => { active = false; };
  }, [section, userId]);

  useEffect(() => {
    if (section !== "Результати" || !userId || !supabase || !resultsClientId) {
      if (section === "Результати" && !resultsClientId) setWorkoutHistory([]);
      return;
    }
    let active = true;
    setResultsLoading(true);
    setResultsError("");
    async function loadWorkoutHistory() {
      try {
        const { data, error } = await supabase!.auth.getSession();
        if (error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
        const response = await fetch("/api/workouts?clientId=" + encodeURIComponent(resultsClientId), {
          headers: { Authorization: `Bearer ${data.session.access_token}` },
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Не вдалося завантажити результати клієнта.");
        if (active) setWorkoutHistory(payload.workouts ?? []);
      } catch (error) {
        if (active) setResultsError(error instanceof Error ? error.message : "Помилка завантаження результатів.");
      } finally {
        if (active) setResultsLoading(false);
      }
    }
    void loadWorkoutHistory();
    return () => { active = false; };
  }, [section, userId, resultsClientId]);

  async function exerciseRequest(method:string, body?:any) {
    if (!userId || !supabase) throw new Error("Увійди до облікового запису тренера.");
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
    const response = await fetch("/api/exercises", {
      method,
      headers: Object.assign({ Authorization: "Bearer " + data.session.access_token }, body ? { "Content-Type":"application/json" } : {}),
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Помилка роботи з бібліотекою вправ.");
    return payload;
  }
  function openExercise(exercise?:Exercise) {
    setEditingExercise(exercise ?? null);
    setExerciseForm(exercise ? { name:exercise.name, muscleGroup:exercise.muscleGroup, level:exercise.level, equipment:exercise.equipment, description:exercise.description } : { name:"", muscleGroup:"", level:"Початковий", equipment:"Без обладнання", description:"" });
    setExerciseError("");
    setExerciseModal(true);
  }
  async function saveExercise() {
    if (!exerciseForm.name.trim()) { setExerciseError("Вкажи назву вправи."); return; }
    setExerciseSaving(true); setExerciseError("");
    try {
      let saved:Exercise;
      if (userId && supabase) {
        const payload = await exerciseRequest(editingExercise ? "PUT" : "POST", { ...exerciseForm, ...(editingExercise ? { id:editingExercise.id } : {}) });
        saved = payload.exercise;
      } else {
        saved = { ...exerciseForm, id:editingExercise?.id ?? `demo_${Date.now()}` };
      }
      setCustomExercises(current => editingExercise ? current.map(item=>item.id===saved.id?saved:item) : [saved,...current]);
      setExerciseModal(false);
    } catch(error) { setExerciseError(error instanceof Error?error.message:"Не вдалося зберегти вправу."); }
    finally { setExerciseSaving(false); }
  }
  async function removeExercise(exercise:Exercise) {
    if (!window.confirm("Видалити вправу «"+exercise.name+"»?")) return;
    try {
      if (userId && supabase) await exerciseRequest("DELETE", { id:exercise.id });
      setCustomExercises(current=>current.filter(item=>item.id!==exercise.id));
    } catch(error) { setExerciseError(error instanceof Error?error.message:"Не вдалося видалити вправу."); }
  }

  async function programRequest(method:string, body?:any) {
    if (!userId || !supabase) throw new Error("Увійди до облікового запису тренера.");
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
    const response = await fetch("/api/programs", {
      method,
      headers: Object.assign({ Authorization: "Bearer " + data.session.access_token }, body ? { "Content-Type":"application/json" } : {}),
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Помилка роботи з програмами.");
    return payload;
  }
  function openProgram(program?:TrainingProgram) {
    setEditingProgram(program ?? null);
    setProgramForm(program ? { name:program.name, clientId:program.clientId, status:program.status, startDate:program.startDate, endDate:program.endDate, description:program.description, exercises:program.exercises ?? [] } : { name:"", clientId:"", status:"Активна", startDate:localDate(new Date()), endDate:"", description:"", exercises:[] });
    setProgramError("");
    setSelectedProgramExercise("");
    setProgramModal(true);
  }
  function addExerciseToProgram() {
    const selectedId = String(selectedProgramExercise).trim();
    if (!selectedId) { setProgramError("Спочатку обери вправу зі списку бібліотеки."); return; }
    const exercise = availableProgramExercises.find(item => String(item.id).trim() === selectedId);
    if (!exercise) {
      setProgramError("Не вдалося знайти обрану вправу. Онови список і спробуй ще раз.");
      return;
    }
    const exerciseId = String(exercise.id);
    if (programForm.exercises.some(item => String(item.exerciseId) === exerciseId)) { setProgramError("Ця вправа вже є у програмі."); return; }
    setProgramForm(current => ({ ...current, exercises: [...current.exercises, {
      exerciseId, name: exercise.name, muscleGroup: exercise.muscleGroup || "", sets: "3", reps: "12", rest: "60"
    }] }));
    setSelectedProgramExercise("");
    setProgramError("");
  }
  function updateProgramExercise(exerciseId:string, field:"sets"|"reps"|"rest", value:string) {
    setProgramForm(current => ({ ...current, exercises: current.exercises.map(item => item.exerciseId === exerciseId ? { ...item, [field]:value } : item) }));
  }
  async function saveProgram() {
    if (!programForm.name.trim()) { setProgramError("Вкажи назву програми."); return; }
    setProgramSaving(true); setProgramError("");
    try {
      const body = { ...programForm, ...(editingProgram ? { id:editingProgram.id } : {}) };
      let saved:TrainingProgram;
      if (userId && supabase) {
        const payload = await programRequest(editingProgram ? "PUT" : "POST", body);
        saved = payload.program;
      } else {
        saved = { ...body, id:editingProgram?.id ?? String(Date.now()), description:programForm.description, exercises:programForm.exercises };
      }
      const next = editingProgram ? programs.map(p => p.id===saved.id?saved:p) : [saved,...programs];
      setPrograms(next);
      setActivePrograms(next.filter(p=>p.status==="Активна").length);
      setProgramModal(false);
    } catch(error) { setProgramError(error instanceof Error?error.message:"Не вдалося зберегти програму."); }
    finally { setProgramSaving(false); }
  }
  async function removeProgram(program:TrainingProgram) {
    if (!window.confirm("Видалити програму «"+program.name+"»?")) return;
    try {
      if (userId && supabase) await programRequest("DELETE", { id:program.id });
      const next=programs.filter(item=>item.id!==program.id);
      setPrograms(next);
      setActivePrograms(next.filter(item=>item.status==="Активна").length);
    } catch(error) { setProgramError(error instanceof Error?error.message:"Не вдалося видалити програму."); }
  }

  async function calendarRequest(method:string, body?:any) {
    if (!userId || !supabase) throw new Error("Увійди до облікового запису тренера.");
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
    const response = await fetch("/api/calendar", {
      method,
      headers: Object.assign({ Authorization: "Bearer " + data.session.access_token }, body ? { "Content-Type":"application/json" } : {}),
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Помилка роботи з календарем.");
    return payload;
  }
  useEffect(() => {
    if ((section !== "Календар" && section !== "Огляд" && section !== "Клієнти") || !userId || !supabase) return;
    let active = true;
    setCalendarLoading(true); setCalendarError("");
    void calendarRequest("GET").then(payload => { if(active) setCalendarEvents(payload.events ?? []); })
      .catch(error => { if(active) setCalendarError(error instanceof Error ? error.message : "Не вдалося завантажити календар."); })
      .finally(() => { if(active) setCalendarLoading(false); });
    return () => { active = false; };
  }, [section,userId]);
  function openNewEvent(date=localDate(new Date())) {
    setEditingEvent(null);
    setEventForm({clientId:"",title:"",date,time:"10:00",duration:"60",notes:""});
    setCalendarError("");
    setCalendarModal(true);
  }
  function openEditEvent(event:CalendarEvent) {
    setEditingEvent(event);
    setEventForm({clientId:event.clientId,title:event.title,date:event.date,time:event.time,duration:String(event.duration),notes:event.notes});
    setCalendarError("");
    setCalendarModal(true);
  }
  async function saveEvent() {
    if (!eventForm.title.trim() || !eventForm.date || !eventForm.time) { setCalendarError("Заповни назву, дату та час тренування."); return; }
    const client = clients.find(item=>String(item.id)===eventForm.clientId);
    const body = Object.assign({},eventForm,{clientName:client?.name ?? "",duration:Number(eventForm.duration)||60},editingEvent?{id:editingEvent.id}:{});
    setEventSaving(true); setCalendarError("");
    try {
      if (userId && supabase) {
        const payload = await calendarRequest(editingEvent?"PUT":"POST",body);
        if(editingEvent) setCalendarEvents(current=>current.map(event=>event.id===editingEvent.id?payload.event:event));
        else setCalendarEvents(current=>[...current,payload.event]);
      } else {
        const localEvent:CalendarEvent=Object.assign({},body,{id:editingEvent?.id??String(Date.now()),status:"Заплановано"});
        if(editingEvent) setCalendarEvents(current=>current.map(event=>event.id===editingEvent.id?localEvent:event));
        else setCalendarEvents(current=>[...current,localEvent]);
      }
      setCalendarModal(false);
    } catch(error) { setCalendarError(error instanceof Error?error.message:"Не вдалося зберегти тренування."); }
    finally { setEventSaving(false); }
  }
  async function deleteEvent(event:CalendarEvent) {
    if(!window.confirm("Видалити тренування «"+event.title+"»?")) return;
    try {
      if(userId && supabase) await calendarRequest("DELETE",{id:event.id});
      setCalendarEvents(current=>current.filter(item=>item.id!==event.id));
    } catch(error) { setCalendarError(error instanceof Error?error.message:"Не вдалося видалити тренування."); }
  }

  async function removeClient(client: Client) {
    if (!window.confirm("Видалити клієнта «" + client.name + "»? Цю дію не можна скасувати.")) return;
    try {
      if (userId && supabase) {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
        const response = await fetch("/api/clients", {
          method: "DELETE",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
          body: JSON.stringify({ id: client.id }),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Не вдалося видалити клієнта.");
      }
      setClients(current => current.filter(item => String(item.id) !== String(client.id)));
      if (String(selectedMetricsClient) === String(client.id)) {
        setSelectedMetricsClient("");
        setClientSheetState("idle"); setClientSheetMessage(""); setClientSheetUrl("");
      }
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Помилка видалення клієнта.");
    }
  }

  async function toggleAttendance(client:Client, attended:boolean) {
    const key = String(client.id); const previous = Boolean(attendance[key]);
    setAttendance(current => ({...current,[key]:attended})); setAttendanceSaving(key);
    try {
      if (userId && supabase) {
        const {data,error} = await supabase.auth.getSession();
        if(error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
        const response = await fetch("/api/attendance",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({clientId:key,clientName:client.name,date:localDate(new Date()),attended})});
        const payload = await response.json(); if(!response.ok) throw new Error(payload.error || "Не вдалося зберегти відвідування.");
      }
    } catch(error) { setAttendance(current => ({...current,[key]:previous})); window.alert(error instanceof Error ? error.message : "Помилка збереження відвідування."); }
    finally { setAttendanceSaving(""); }
  }

  async function changeNextTraining(client:Client, value:string) {
    if (!value) return;
    const key=String(client.id);
    setAttendanceSaving("next:"+key);
    try {
      const [date,time]=value.split("T");
      const existing=calendarEvents.filter(event=>event.clientId===key && event.date>=localDate(new Date()) && event.status!=="Скасовано").sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))[0];
      const body={id:existing?.id,clientId:key,clientName:client.name,title:existing?.title||"Тренування",date,time,duration:existing?.duration||60,notes:existing?.notes||""};
      if(userId && supabase) {
        const payload=await calendarRequest(existing?"PUT":"POST",body);
        setCalendarEvents(current=>existing?current.map(event=>event.id===existing.id?payload.event:event):[...current,payload.event]);
      } else {
        const localEvent:CalendarEvent={...body,id:existing?.id||String(Date.now()),status:"Заплановано"};
        setCalendarEvents(current=>existing?current.map(event=>event.id===existing.id?localEvent:event):[...current,localEvent]);
      }
    } catch(error) {
      window.alert(error instanceof Error?error.message:"Не вдалося змінити наступне тренування.");
    } finally { setAttendanceSaving(""); }
  }

  function openClientEditor(client?:Client){
    setEditingClient(client ?? null);
    setNewName(client?.name ?? "");
    setNewGoal(client?.goal === "Мету не вказано" ? "" : client?.goal ?? "");
    setNewNext("");
    setNewSessions(client?.sessions ?? 0);
    setShowForm(true);
  }
  async function addClient(){
    const name = newName.trim();
    if (!name) return;
    const nextValue = newNext ? new Date(newNext).toLocaleString("uk-UA", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" }) : (editingClient?.next ?? "Не заплановано");
    const sessionsValue = Math.max(0, Math.floor(Number(newSessions) || 0));
    const body = { id: editingClient?.id, name, goal: newGoal.trim(), sessions: sessionsValue, next: nextValue, programId: editingClient?.programId || "" };
    try {
      let saved:Client;
      if (userId && supabase) {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !sessionData.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
        const response = await fetch("/api/clients", {
          method: editingClient ? "PUT" : "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionData.session.access_token}` },
          body: JSON.stringify(body),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Не вдалося зберегти клієнта.");
        const row = payload.client;
        saved = { id:row.id, name:row.name, goal:row.goal, status:row.status, sessions:row.sessions, next:row.next, programId:row.programId || "" };
      } else {
        saved = { id:editingClient?.id ?? Date.now(), name, goal:newGoal.trim()||"Мету не вказано", status:editingClient?.status ?? "Новий", sessions:sessionsValue, next:nextValue, programId: editingClient?.programId || "" };
      }
      setClients(current => editingClient ? current.map(item=>String(item.id)===String(saved.id)?saved:item) : [saved,...current]);
      setNewName(""); setNewGoal(""); setNewNext(""); setNewSessions(0); setEditingClient(null); setShowForm(false);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Помилка збереження клієнта.");
    }
  }
  async function assignClientProgram(client:Client, programId:string) {
    const program = programs.find(item => item.id === programId);
    const previous = client.programId || "";
    setClients(current => current.map(item => String(item.id) === String(client.id) ? { ...item, programId } : item));
    try {
      if (userId && supabase) {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
        const response = await fetch("/api/clients", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
          body: JSON.stringify({ id: client.id, name: client.name, goal: client.goal === "Мету не вказано" ? "" : client.goal, sessions: client.sessions, next: client.next, programId }),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Не вдалося призначити програму.");
      }
    } catch(error) {
      setClients(current => current.map(item => String(item.id) === String(client.id) ? { ...item, programId: previous } : item));
      window.alert(error instanceof Error ? error.message : "Помилка призначення програми.");
    }
  }

  function openWorkoutLog(client:Client) {
    const program = programs.find(item => item.id === client.programId);
    if (!program) { window.alert("Спочатку признач клієнту програму тренувань."); return; }
    setWorkoutClient(client);
    setWorkoutDate(localDate(new Date()));
    setWorkoutSets(Object.fromEntries(program.exercises.map(exercise => { const count=Math.max(0,Number(exercise.sets)||0); return [exercise.exerciseId,{actualSets:count,setDetails:Array.from({length:count},()=>({reps:0,weight:0}))}]; })));
    setWorkoutError("");
    setWorkoutModal(true);
  }

  async function saveWorkoutLog() {
    if (!workoutClient) return;
    const program = programs.find(item => item.id === workoutClient.programId);
    if (!program) { setWorkoutError("Програму клієнта не знайдено. Признач програму повторно."); return; }
    if (!workoutDate || !program.exercises.length) { setWorkoutError("Перевір дату та наявність вправ у програмі."); return; }
    const exercises = program.exercises.map(exercise => ({
      exerciseId: exercise.exerciseId, name: exercise.name,
      plannedSets: Math.max(0, Number(exercise.sets) || 0),
      actualSets: Math.max(0, Math.min(50, Math.floor(Number(workoutSets[exercise.exerciseId]?.actualSets) || 0))),
      setDetails: (workoutSets[exercise.exerciseId]?.setDetails ?? []).slice(0, Math.max(0, Math.min(50, Math.floor(Number(workoutSets[exercise.exerciseId]?.actualSets) || 0)))).map(set => ({ reps: Math.max(0,Math.min(500,Math.floor(Number(set.reps)||0))), weight: Math.max(0,Math.min(1000,Number(set.weight)||0)) })),
    }));
    setWorkoutSaving(true); setWorkoutError("");
    try {
      if (userId && supabase) {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
        const response = await fetch("/api/workouts", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
          body: JSON.stringify({ clientId: workoutClient.id, programId: program.id, date: workoutDate, exercises }),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Не вдалося зберегти виконання тренування.");
      }
      setWorkoutModal(false);
      window.alert("Фактичне виконання тренування збережено.");
    } catch(error) {
      setWorkoutError(error instanceof Error ? error.message : "Помилка збереження тренування.");
    } finally { setWorkoutSaving(false); }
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
  async function createClientSheet(){
    if (!userId || !supabase) { setClientSheetState("error"); setClientSheetMessage("Увійди до облікового запису тренера, щоб створити аркуш."); return; }
    if (!selectedMetricsClient) return;
    setClientSheetState("loading"); setClientSheetMessage(""); setClientSheetUrl("");
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session?.access_token) throw new Error("Сесія завершилася. Увійди повторно.");
      const response = await fetch("/api/sheets/client", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
        body: JSON.stringify({ clientId: selectedMetricsClient }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Не вдалося створити аркуш клієнта.");
      setClientSheetState("ready");
      setClientSheetMessage(payload.created ? "Персональний аркуш створено у головній Google-таблиці." : "Аркуш цього клієнта вже існує.");
      setClientSheetUrl(payload.url);
    } catch (error) {
      setClientSheetState("error");
      setClientSheetMessage(error instanceof Error ? error.message : "Помилка підключення Google Sheets.");
    }
  }
  function send(){if(!prompt.trim())return;setMessages([...messages,prompt.trim(),"Демо-режим: після підключення бази даних я зможу використовувати реальні програми, вправи та показники обраного клієнта."]);setPrompt("");}
  const currentWeek = weekDates(0);
  const weekStart = localDate(currentWeek[0]);
  const weekEnd = localDate(currentWeek[6]);
  const trainingsThisWeek = calendarEvents.filter(event => event.date >= weekStart && event.date <= weekEnd && event.status !== "Скасовано").length;
  const completeness = clients.length ? Math.round(clients.reduce((total, client) => total + [Boolean(client.name.trim()), Boolean(client.goal.trim() && client.goal !== "Мету не вказано"), Boolean(client.status.trim())].filter(Boolean).length, 0) / (clients.length * 3) * 100) : 0;
  const upcomingEvents = calendarEvents.filter(event => event.date >= localDate(new Date()) && event.status !== "Скасовано").sort((a,b) => (a.date+a.time).localeCompare(b.date+b.time)).slice(0,3);
  const now = new Date();
  const currentHour = now.getHours();
  const greetingOptions = currentHour < 5
    ? ["Доброї ночі, тренере! Навіть зірки знають: ви — топ ⭐", "Нічний режим увімкнено. А ваша мотивація — ні 😎", "Доброї ночі, легендо! Відпочинок теж частина прогресу."]
    : currentHour < 12
      ? ["Доброго ранку, найкращий тренере! Кава вже нервує ☕", "Прокидайся, зірко фітнесу! Світ сам себе не прокачає 💪", "Доброго ранку, босе! Сьогодні відмовки не пройдуть 😏", "Ранок добрий, тренере. А хто сьогодні зробить цей день легендарним?"]
      : currentHour < 18
        ? ["Добрий день, тренере №1! М'язи вже чекають на ваші рішення 💪", "Вітаю, головний по мотивації! Підопічні в надійних руках 😎", "Добрий день, фітнес-легендо! Менше магії — більше повторень 😉", "На зв'язку найкращий тренер! Час перетворювати плани на результат."]
        : ["Добрий вечір, легендо! Ще трохи — і можна пишатися собою 🌙", "Вечір добрий, тренере! Сьогодні ви знову були сильнішими за диван 😄", "Добрий вечір, босе! День майже закрито, а ваша форма — ні 😉", "Вітаю, зірко фітнесу! Час підбити підсумки й видихнути."];
  const greetingDateKey = localDate(now).replace(/-/g, "");
  const greetingIndex = [...greetingDateKey].reduce((sum, digit) => sum + Number(digit), 0) % greetingOptions.length;
  const greeting = greetingOptions[greetingIndex];
  const heading = section==="Огляд"?greeting:section;
  const dailySlogans = [
    "Твоє тіло все пам’ятає. Особливо ті тренування, які ти «почнеш з понеділка».",
    "М’язи не ростуть від планів. На жаль, календар це теж знає.",
    "Сьогодні чудовий день, щоб стати сильнішим. Відмовки теж у чудовій формі.",
    "Не чекай мотивації. Вона, як прес, сама не з’явиться.",
    "Біль від тренування минає. Жаль, що сором за пропущене — ні.",
    "Тренування не питає, чи є настрій. Воно просто чекає у календарі.",
    "Твій головний суперник сьогодні — кнопка «ще п’ять хвилин».",
    "Результат любить регулярність. На відміну від натхнення, яке постійно у відпустці.",
    "План був ідеальний. Тепер залишилося зробити хоч щось із нього.",
    "Сильні люди теж втомлюються. Просто вони не називають розминку тренуванням."
  ];
  const dateKey = localDate(new Date()).replace(/-/g, "");
  const sloganIndex = [...dateKey].reduce((sum, digit) => sum + Number(digit), 0) % dailySlogans.length;
  const dailySlogan = dailySlogans[sloganIndex];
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
        <div className="page-title"><div><small>{section==="Огляд"?todayLabel:"РОБОЧИЙ ПРОСТІР ТРЕНЕРА"}</small><h1>{heading}</h1><p>{section==="Огляд"?"Ось що сьогодні відбувається у твоїй тренувальній студії.":descriptions[section]}</p>{section==="Огляд"&&<div className="daily-slogan"><div className="slogan-icon"><Sparkles size={20}/></div><div className="slogan-copy"><small>ТРЕНЕРСЬКА МУДРІСТЬ ДНЯ <span>✦</span></small><strong>{dailySlogan}</strong></div><div className="slogan-mark">“</div></div>}</div>{(section==="Огляд"||section==="Клієнти")&&<button className="primary" onClick={()=>openClientEditor()}><Plus size={17}/> Додати клієнта</button>}</div>
        {section==="Огляд"&&<><div className="stats">{[["Усього клієнтів",clients.length,"У твоїй базі"],["Тренувань за тиждень",userId?(calendarLoading?"…":trainingsThisWeek):"14",userId?"Поточний календарний тиждень":"+3 порівняно з минулим тижнем"],["Активні програми",userId?(activePrograms === -1 ? "…" : activePrograms ?? "—"):"9",userId?(activePrograms === -1 ? "Завантажуємо…" : activePrograms === null ? "Не вдалося завантажити" : "За аркушем «Програми»"):"У 3 людей незабаром оновлення"],["Заповненість даних",userId?`${completeness}%`:"86%",userId?"За ім’ям, метою та статусом клієнтів":"За активними картками"]].map(([l,v,n],i)=><button type="button" className="stat stat-action" key={l} onClick={()=>setSection(["Клієнти","Календар","Програми","Клієнти"][i])} aria-label={`Відкрити розділ: ${l}`}><div className="stat-icon">{[<Users/>,<CalendarDays/>,<Activity/>,<TrendingUp/>][i]}</div><span>{l}</span><strong>{v}</strong><small>{n}</small></button>)}</div><div className="panel"><div className="panel-head"><div><h2>Клієнти</h2><p>Швидкий доступ до карток</p></div><button className="link" onClick={()=>setSection("Клієнти")}>Усі клієнти <ChevronRight size={15}/></button></div><ClientTable clients={clients.slice(0,4)} events={calendarEvents} programs={programs} onAssignProgram={assignClientProgram} onRecordWorkout={openWorkoutLog} useCalendar={Boolean(userId)} attendance={attendance} onAttendance={toggleAttendance} attendanceSaving={attendanceSaving} onNextTraining={changeNextTraining}/></div><div className="panel"><h2>Найближчі заняття</h2><p>Твій розклад на сьогодні</p><div className="events">{userId?(calendarLoading?<span>Завантажуємо розклад…</span>:upcomingEvents.length?upcomingEvents.map(event=><span key={event.id}>{event.date}　{event.time}　{event.clientName||"Без клієнта"}　—　{event.title}</span>):<span>На найближчий час тренувань немає.</span>):<><span>10:00　Ольга Мельник　—　Мобільність і постава</span><span>13:30　Марія Бондар　—　Силове тренування</span><span>18:00　Анна Коваленко　—　Ноги та сідниці</span></>}</div></div></>}
        {section==="Клієнти"&&<div className="panel"><div className="toolbar"><div className="search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Пошук за ім’ям або метою..."/></div><span>{filtered.length} осіб</span><button className="primary" onClick={()=>openClientEditor()}><Plus size={15}/> Додати клієнта</button></div><ClientTable clients={filtered} events={calendarEvents} programs={programs} onAssignProgram={assignClientProgram} onRecordWorkout={openWorkoutLog} useCalendar={Boolean(userId)} attendance={attendance} onAttendance={toggleAttendance} attendanceSaving={attendanceSaving} onNextTraining={changeNextTraining}/>{!filtered.length&&<p>Нічого не знайдено. Спробуй змінити запит.</p>}</div>}
        {section==="Бібліотека вправ"&&<div className="exercise-library">
          <div className="panel exercise-library-head"><div><h2>Бібліотека вправ</h2><p>Готові вправи та твоя персональна колекція. Додавай власні рухи й описи.</p></div><button className="primary" onClick={()=>openExercise()}><Plus size={16}/> Додати вправу</button></div>
          {exerciseError&&<div className="inline-feedback error"><CircleAlert size={15}/>{exerciseError}</div>}
          {exerciseLoading&&<div className="calendar-loading"><LoaderCircle className="spin"/> Завантажуємо твої вправи…</div>}
          <div className="exercise-section-title"><b>ТВОЯ КОЛЕКЦІЯ</b><span>{customExercises.length} вправ</span></div>
          {customExercises.length ? <div className="cards">{customExercises.map((exercise,i)=><div className="exercise custom-exercise" key={exercise.id}><div className={"exercise-art art"+(i%6)}><Dumbbell size={30}/></div><b>{exercise.name}</b><p>{exercise.muscleGroup||"Групу м’язів не вказано"}</p><small>{exercise.level} · {exercise.equipment||"Обладнання не вказано"}</small>{exercise.description&&<p className="exercise-description">{exercise.description}</p>}<div className="exercise-actions"><button className="secondary-action" onClick={()=>openExercise(exercise)}><Pencil size={13}/> Редагувати</button><button className="calendar-icon-button" onClick={()=>removeExercise(exercise)} aria-label={"Видалити вправу "+exercise.name}><Trash2 size={14}/></button></div></div>)}</div> : !exerciseLoading&&<div className="panel calendar-empty">Тут поки немає твоїх вправ. Натисни «Додати вправу» — і створи власну бібліотеку.</div>}
          <div className="exercise-section-title"><b>БАЗОВІ ВПРАВИ</b><span>{exerciseList.length} вправ</span></div>
          <div className="cards">{exerciseList.map((e,i)=><div className="exercise" key={e[0]}><div className={"exercise-art art"+i}><Dumbbell size={30}/></div><b>{e[0]}</b><p>{e[1]}</p><small>{e[2]} · {e[3]}</small></div>)}</div>
        </div>}
        {section==="Програми"&&<div className="programs-workspace">
          <div className="panel panel-head"><div><h2>Твої тренувальні програми</h2><p>{userId?"Програми зберігаються у Google Sheets":"Демо-режим · зміни лише в поточній сесії"}</p></div><button className="primary" onClick={()=>openProgram()}><Plus size={16}/> Створити програму</button></div>
          {programError&&<div className="inline-feedback error"><CircleAlert size={15}/>{programError}</div>}
          {programLoading&&<div className="calendar-loading"><LoaderCircle className="spin"/> Завантажуємо програми…</div>}
          <div className="cards">{(userId?programs:programs.length?programs:[]).map((program,i)=><div className="panel program-card" key={program.id}><div className="program-card-top"><small>ПРОГРАМА {String(i+1).padStart(2,"0")}</small><span className={program.status==="Активна"?"connected-pill":"pending-pill"}>{program.status}</span></div><h2>{program.name}</h2><p>{program.description||"Опис програми не додано."}</p><div className="program-exercise-summary"><b>{program.exercises?.length ?? 0} вправ</b>{(program.exercises ?? []).slice(0,3).map(item=><span key={item.exerciseId}>{item.name}</span>)}</div><small>{program.clientId ? "Клієнта призначено" : "Без призначення клієнта"}</small><p>{program.startDate||"Без дати початку"}{program.endDate?" — "+program.endDate:""}</p><div className="program-card-actions"><button className="secondary-action" onClick={()=>openProgram(program)}><Pencil size={14}/> Редагувати</button><button className="calendar-icon-button" onClick={()=>removeProgram(program)} aria-label="Видалити програму"><Trash2 size={15}/></button></div></div>)}</div>
          {!programs.length&&!programLoading&&<div className="panel calendar-empty">Поки немає збережених програм. Створи першу програму, щоб вона з’явилася тут.</div>}
        </div>}
        {programModal&&<div className="backdrop" onClick={()=>setProgramModal(false)}><div className="modal event-modal" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setProgramModal(false)}><X/></button><h2>{editingProgram?"Редагувати програму":"Нова тренувальна програма"}</h2><p>Заповни основні параметри та признач клієнта.</p><label>Назва програми</label><input value={programForm.name} onChange={e=>setProgramForm(v=>({...v,name:e.target.value}))} placeholder="Наприклад, Сила та витривалість"/><label>Клієнт</label><select value={programForm.clientId} onChange={e=>setProgramForm(v=>({...v,clientId:e.target.value}))}><option value="">Без призначення</option>{clients.map(client=><option key={client.id} value={String(client.id)}>{client.name}</option>)}</select><label>Статус</label><select value={programForm.status} onChange={e=>setProgramForm(v=>({...v,status:e.target.value}))}><option>Активна</option><option>На паузі</option><option>Завершена</option></select><div className="event-fields"><div><label>Початок</label><input type="date" value={programForm.startDate} onChange={e=>setProgramForm(v=>({...v,startDate:e.target.value}))}/></div><div><label>Завершення</label><input type="date" value={programForm.endDate} onChange={e=>setProgramForm(v=>({...v,endDate:e.target.value}))}/></div></div><div className="program-exercise-builder">
          <div className="program-exercise-heading"><div><h3>Вправи програми</h3><p>Додавай вправи з власної бібліотеки та налаштовуй навантаження.</p></div><span>{programForm.exercises.length}</span></div>
          <div className="program-exercise-add"><select value={selectedProgramExercise} disabled={exerciseLoading} onChange={e=>{setSelectedProgramExercise(e.target.value);setProgramError("");}}><option value="">{exerciseLoading?"Завантажуємо бібліотеку…":"Оберіть вправу з бібліотеки"}</option>{availableProgramExercises.map(exercise=><option key={exercise.id} value={String(exercise.id)}>{exercise.name}{exercise.muscleGroup?" · "+exercise.muscleGroup:""}</option>)}</select><button type="button" className="secondary-action" onClick={addExerciseToProgram} disabled={!selectedProgramExercise || exerciseLoading}><Plus size={15}/> Додати</button></div>
          {exerciseLoading&&<p className="program-exercise-empty">Завантажуємо вправи з бібліотеки…</p>}{exerciseError&&<div className="inline-feedback error">{exerciseError}</div>}{!exerciseLoading&&!availableProgramExercises.length&&<p className="program-exercise-empty">Наразі немає доступних вправ.</p>}
          {programForm.exercises.map((item,index)=><div className="program-exercise-row" key={item.exerciseId}><div className="program-exercise-name"><b>{index+1}. {item.name}</b><small>{item.muscleGroup||"Групу м’язів не вказано"}</small><button type="button" className="program-exercise-remove" onClick={()=>setProgramForm(current=>({...current,exercises:current.exercises.filter(ex=>ex.exerciseId!==item.exerciseId)}))}>Видалити</button></div><label>Підходи<input type="number" min="1" max="20" value={item.sets} onChange={e=>updateProgramExercise(item.exerciseId,"sets",e.target.value)}/></label><label>Повторення<input value={item.reps} onChange={e=>updateProgramExercise(item.exerciseId,"reps",e.target.value)} placeholder="12 або 30 с"/></label><label>Відпочинок, с<input type="number" min="0" max="600" value={item.rest} onChange={e=>updateProgramExercise(item.exerciseId,"rest",e.target.value)}/></label></div>)}
        </div><label>Опис та примітки</label><textarea value={programForm.description} onChange={e=>setProgramForm(v=>({...v,description:e.target.value}))} placeholder="Мета, частота тренувань, особливості програми..."/>{programError&&<div className="inline-feedback error">{programError}</div>}<button className="primary event-save" onClick={saveProgram} disabled={programSaving}>{programSaving?<LoaderCircle className="spin"/>:<CheckCircle2 size={16}/>} {programSaving?"Зберігаємо...":"Зберегти програму"}</button></div></div>}
        {section==="Результати"&&<div className="results-workspace">
          <div className="panel results-toolbar">
            <div><h2>Результати тренувань</h2><p>Обери клієнта, щоб переглянути всі зафіксовані заняття та виконані програми.</p></div>
            <label htmlFor="results-client">Клієнт
              <select id="results-client" value={resultsClientId} onChange={e=>setResultsClientId(e.target.value)}>
                <option value="">Оберіть клієнта</option>{clients.map(client=><option key={client.id} value={String(client.id)}>{client.name}</option>)}
              </select>
            </label>
          </div>
          {resultsError&&<div className="inline-feedback error"><CircleAlert size={15}/>{resultsError}</div>}
          {!resultsClientId&&<div className="panel results-empty"><Users size={25}/><b>Оберіть клієнта</b><p>Після вибору тут з’явиться історія його фактично виконаних тренувань.</p></div>}
          {resultsClientId&&resultsLoading&&<div className="calendar-loading"><LoaderCircle className="spin"/> Завантажуємо результати клієнта…</div>}
          {resultsClientId&&!resultsLoading&&!resultsError&&<div className="results-summary">
            <div className="results-stat"><small>ЗАФІКСОВАНО ЗАНЯТЬ</small><b>{workoutHistory.length}</b></div>
            <div className="results-stat"><small>ВИКОНАНО ПІДХОДІВ</small><b>{workoutHistory.reduce((sum,item)=>sum+item.totalActualSets,0)}</b></div>
            <div className="results-stat"><small>ПРОГРАМ У ІСТОРІЇ</small><b>{new Set(workoutHistory.map(item=>item.programId)).size}</b></div>
          </div>}
          {resultsClientId&&!resultsLoading&&!resultsError&&!workoutHistory.length&&<div className="panel results-empty"><TrendingUp size={25}/><b>Поки немає зафіксованих результатів</b><p>Запиши фактичне виконання тренування у вкладці «Клієнти» — після цього воно з’явиться тут.</p></div>}
          {resultsClientId&&!resultsLoading&&!resultsError&&workoutHistory.length>0&&<div className="results-history">
            <div className="results-history-heading"><h3>Виконані тренування та програми</h3><span>{workoutHistory.length} записів</span></div>
            {workoutHistory.map(workout=><article className="panel results-workout-card" key={workout.id}>
              <div className="results-workout-top"><div><small>{new Date(workout.date+"T12:00:00").toLocaleDateString("uk-UA",{day:"numeric",month:"long",year:"numeric"})}</small><h3>{workout.programName}</h3></div><span>{workout.totalActualSets}/{workout.totalPlannedSets} підходів</span></div>
              <div className="results-exercises">{workout.exercises.map((exercise,index)=><div className="results-exercise" key={exercise.exerciseId+"-"+index}><div><b>{exercise.exerciseName}</b><small>План: {exercise.plannedSets} підходи × {exercise.plannedReps||"—"} повторень</small></div><strong>{exercise.actualSets} / {exercise.plannedSets} підходів</strong><div className="results-set-details">{exercise.setDetails?.length ? exercise.setDetails.map((set,setIndex)=><span key={setIndex}>Підхід {setIndex+1}: {set.reps} повт. · {set.weight} кг</span>) : <span>Повторення та вага не записані</span>}</div></div>)}</div>
            </article>)}
          </div>}
        </div>}
        {section==="Календар"&&<div className="panel calendar-panel">
          <div className="calendar-toolbar"><div><h2>{weekDates(calendarWeek)[0].toLocaleDateString("uk-UA",{month:"long",year:"numeric"})}</h2><p>{userId?"Розклад зберігається у Google Sheets":"Демо-календар · зміни лише в поточній сесії"}</p></div><div className="calendar-actions"><button className="calendar-icon-button" onClick={()=>setCalendarWeek(v=>v-1)} aria-label="Попередній тиждень"><ChevronLeft size={17}/></button><button className="calendar-today" onClick={()=>setCalendarWeek(0)}>Сьогодні</button><button className="calendar-icon-button" onClick={()=>setCalendarWeek(v=>v+1)} aria-label="Наступний тиждень"><ChevronRight size={17}/></button><button className="primary" onClick={()=>openNewEvent()}><Plus size={16}/> Додати тренування</button></div></div>
          {calendarError&&<div className="inline-feedback error"><CircleAlert size={15}/>{calendarError}</div>}
          {calendarLoading&&<div className="calendar-loading"><LoaderCircle className="spin"/> Завантажуємо розклад...</div>}
          <div className="calendar-week-grid">{weekDates(calendarWeek).map((day,i)=>{const key=localDate(day);const events=calendarEvents.filter(event=>event.date===key).sort((a,b)=>a.time.localeCompare(b.time));return <div className={"calendar-day "+(key===localDate(new Date())?"today":"")} key={key}><div className="calendar-day-heading"><small>{["ПН","ВТ","СР","ЧТ","ПТ","СБ","НД"][i]}</small><b>{day.getDate()}</b></div><button className="add-day-event" onClick={()=>openNewEvent(key)} title="Додати тренування">+</button>{events.map(event=><div className="calendar-event" key={event.id}><b>{event.time} · {event.title}</b><small>{event.clientName||"Без клієнта"} · {event.duration} хв</small><div className="calendar-event-actions"><button onClick={()=>openEditEvent(event)} aria-label="Редагувати"><Pencil size={12}/></button><button onClick={()=>deleteEvent(event)} aria-label="Видалити"><Trash2 size={12}/></button></div></div>)}</div>})}</div>
          <div className="calendar-foot"><Clock size={14}/> Натисни «+» у потрібному дні, щоб додати заняття. Олівець дозволяє змінити час, клієнта або опис.</div>
          {!calendarEvents.length&&!calendarLoading&&<p className="calendar-empty">Поки немає запланованих тренувань. Додай перше заняття.</p>}
        </div>}
        {calendarModal&&<div className="backdrop" onClick={()=>setCalendarModal(false)}><div className="modal event-modal" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setCalendarModal(false)}><X/></button><h2>{editingEvent?"Редагувати тренування":"Нове тренування"}</h2><p>Заповни деталі заняття у своєму розкладі.</p><label>Клієнт</label><select value={eventForm.clientId} onChange={e=>setEventForm(v=>({...v,clientId:e.target.value}))}><option value="">Без прив’язки до клієнта</option>{clients.map(client=><option key={client.id} value={String(client.id)}>{client.name}</option>)}</select><label>Назва тренування</label><input value={eventForm.title} onChange={e=>setEventForm(v=>({...v,title:e.target.value}))} placeholder="Наприклад, Силове тренування"/><div className="event-fields"><div><label>Дата</label><input type="date" value={eventForm.date} onChange={e=>setEventForm(v=>({...v,date:e.target.value}))}/></div><div><label>Час</label><input type="time" value={eventForm.time} onChange={e=>setEventForm(v=>({...v,time:e.target.value}))}/></div></div><label>Тривалість</label><select value={eventForm.duration} onChange={e=>setEventForm(v=>({...v,duration:e.target.value}))}><option value="30">30 хв</option><option value="45">45 хв</option><option value="60">60 хв</option><option value="75">75 хв</option><option value="90">90 хв</option><option value="120">120 хв</option></select><label>Нотатки</label><textarea value={eventForm.notes} onChange={e=>setEventForm(v=>({...v,notes:e.target.value}))} placeholder="Додаткові деталі заняття"/>{calendarError&&<div className="inline-feedback error">{calendarError}</div>}<button className="primary event-save" onClick={saveEvent} disabled={eventSaving}>{eventSaving?<LoaderCircle className="spin"/>:<CheckCircle2 size={16}/>} {eventSaving?"Зберігаємо...":"Зберегти тренування"}</button></div></div>}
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
              <div className="sheets-card-top"><div className="sheets-card-icon green"><Users size={20}/></div><span className={clientSheetState==="ready"?"connected-pill":"pending-pill"}>{clientSheetState==="ready"?"Підключено":"Аркуш клієнта"}</span></div>
              <h3>Персональні показники клієнта</h3><p>Створи окремий аркуш для кожного клієнта в уже підключеній головній таблиці. У ньому можна вести вагу, об’єми, силу, витривалість і нотатки.</p>
              <label className="client-select-label" htmlFor="metrics-client">Оберіть клієнта</label>
              <select id="metrics-client" value={selectedMetricsClient} onChange={e=>{setSelectedMetricsClient(e.target.value);setClientSheetState("idle");setClientSheetMessage("");setClientSheetUrl("");}}><option value="">Оберіть зі списку клієнтів</option>{clients.map(client=><option key={client.id} value={String(client.id)}>{client.name}</option>)}</select>
              <button className="secondary-action" onClick={createClientSheet} disabled={!selectedMetricsClient||clientSheetState==="loading"}>{clientSheetState==="loading"?<LoaderCircle className="spin" size={16}/>:<FileSpreadsheet size={16}/>} {clientSheetState==="loading"?"Створюємо аркуш...":"Створити аркуш клієнта"}</button>
              {!selectedMetricsClient&&<small className="field-hint">Спочатку обери клієнта зі списку вище.</small>}
              {clientSheetMessage&&<div className={clientSheetState==="error"?"inline-feedback error":"inline-feedback success"}>{clientSheetState==="error"?<CircleAlert size={15}/>:<CheckCircle2 size={15}/>}<span>{clientSheetMessage}</span></div>}
              {clientSheetUrl&&<a className="sheet-link" href={clientSheetUrl} target="_blank" rel="noreferrer">Відкрити аркуш клієнта <ExternalLink size={13}/></a>}
            </section>
          </div>
          <div className="sheets-security"><FileSpreadsheet size={17}/><div><b>Основне сховище — Google Таблиці</b><p>Дані клієнтів, вправ, програм, календаря та показників зберігаються у твоїй головній Google-таблиці. Для роботи потрібні email і приватний ключ сервісного акаунта у Vercel та доступ редактора до таблиці. Статус доступу перевіряється під час роботи з даними.</p></div></div>
        </div>}

        {section==="ШІ-помічник"&&<div className="panel chat"><div className="chat-title"><Sparkles/><div><b>FitCoach AI</b><small>Демонстраційний режим</small></div></div><div className="messages">{messages.map((m,i)=><p className={i%2?"user":""} key={i}>{m}</p>)}</div><div className="chat-input"><input value={prompt} onChange={e=>setPrompt(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send()} placeholder="Наприклад: склади програму на тиждень..."/><button className="primary" onClick={send}><ArrowUpRight/></button></div><small>ШІ не встановлює діагнози. Перевіряй рекомендації перед призначенням.</small></div>}
      </div>
    </main>
    {exerciseModal&&<div className="backdrop" onClick={()=>setExerciseModal(false)}><div className="modal event-modal exercise-modal" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setExerciseModal(false)}><X/></button><h2>{editingExercise?"Редагувати вправу":"Нова вправа"}</h2><p>Додай вправу до своєї персональної бібліотеки.</p><label>Назва вправи *</label><input autoFocus value={exerciseForm.name} onChange={e=>setExerciseForm(v=>({...v,name:e.target.value}))} placeholder="Наприклад, Румунська тяга з гантелями"/><label>Група м’язів</label><input value={exerciseForm.muscleGroup} onChange={e=>setExerciseForm(v=>({...v,muscleGroup:e.target.value}))} placeholder="Наприклад, сідниці · задня поверхня стегна"/><label>Рівень складності</label><select value={exerciseForm.level} onChange={e=>setExerciseForm(v=>({...v,level:e.target.value}))}><option>Початковий</option><option>Середній</option><option>Просунутий</option></select><label>Обладнання</label><input value={exerciseForm.equipment} onChange={e=>setExerciseForm(v=>({...v,equipment:e.target.value}))} placeholder="Гантелі, штанга, килимок або без обладнання"/><label>Техніка виконання та примітки</label><textarea value={exerciseForm.description} onChange={e=>setExerciseForm(v=>({...v,description:e.target.value}))} placeholder="Опиши техніку, дихання, важливі підказки тренера..."/>{exerciseError&&<div className="inline-feedback error">{exerciseError}</div>}<button className="primary event-save" onClick={saveExercise} disabled={exerciseSaving||!exerciseForm.name.trim()}>{exerciseSaving?<LoaderCircle className="spin"/>:<CheckCircle2 size={16}/>} {exerciseSaving?"Зберігаємо...":"Зберегти вправу"}</button></div></div>}
    {workoutModal&&workoutClient&&(()=>{const program=programs.find(item=>item.id===workoutClient.programId);return <div className="backdrop" onClick={()=>setWorkoutModal(false)}><div className="modal event-modal workout-modal" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setWorkoutModal(false)}><X/></button><h2>Фактичне виконання</h2><p><b>{workoutClient.name}</b> · {program?.name}</p><label>Дата тренування</label><input type="date" value={workoutDate} onChange={e=>setWorkoutDate(e.target.value)}/><div className="workout-exercise-list">{(program?.exercises??[]).map((exercise,index)=>{const entry=workoutSets[exercise.exerciseId]??{actualSets:0,setDetails:[]};return <div className="workout-exercise-row workout-exercise-performance" key={exercise.exerciseId}><div className="workout-exercise-heading"><div><b>{index+1}. {exercise.name}</b><small>План: {exercise.sets} підходи × {exercise.reps} повторень</small></div><label>Кількість підходів<input type="number" min="0" max="50" step="1" value={entry.actualSets} onChange={e=>{const count=Math.max(0,Math.min(50,Math.floor(Number(e.target.value)||0)));setWorkoutSets(current=>({...current,[exercise.exerciseId]:{actualSets:count,setDetails:Array.from({length:count},(_,i)=>current[exercise.exerciseId]?.setDetails[i]??({reps:0,weight:0}))}}));}}/></label></div>{entry.actualSets>0&&<div className="workout-set-grid"><div className="workout-set-header"><span>КІЛЬКІСТЬ ПОВТОРЕНЬ</span><span>ВАГА, КГ</span></div>{Array.from({length:entry.actualSets},(_,setIndex)=>{const detail=entry.setDetails[setIndex]??{reps:0,weight:0};return <div className="workout-set-input-row workout-set-input-row-compact" key={setIndex}><input aria-label={`Кількість повторень, ${exercise.name}`} type="number" min="0" max="500" step="1" placeholder="12" value={detail.reps||""} onChange={e=>setWorkoutSets(current=>({...current,[exercise.exerciseId]:{...current[exercise.exerciseId],setDetails:current[exercise.exerciseId].setDetails.map((set,i)=>i===setIndex?{...set,reps:Math.max(0,Math.min(500,Math.floor(Number(e.target.value)||0)))}:set)}}))}/><input aria-label={`Вага в кг, ${exercise.name}`} type="number" min="0" max="1000" step="0.5" placeholder="кг" value={detail.weight||""} onChange={e=>setWorkoutSets(current=>({...current,[exercise.exerciseId]:{...current[exercise.exerciseId],setDetails:current[exercise.exerciseId].setDetails.map((set,i)=>i===setIndex?{...set,weight:Math.max(0,Math.min(1000,Number(e.target.value)||0))}:set)}}))}/></div>})}</div>}</div>})}</div>{workoutError&&<div className="inline-feedback error">{workoutError}</div>}<button className="primary event-save" onClick={saveWorkoutLog} disabled={workoutSaving||!program?.exercises.length}>{workoutSaving?<LoaderCircle className="spin"/>:<CheckCircle2 size={16}/>} {workoutSaving?"Зберігаємо...":"Зберегти результат тренування"}</button></div></div>})()}
    {showForm&&<div className="backdrop" onClick={()=>{setShowForm(false);setEditingClient(null);}}><div className="modal event-modal" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>{setShowForm(false);setEditingClient(null);}}><X/></button><h2>{editingClient?"Редагувати клієнта":"Новий клієнт"}</h2><p>Зміни мету, кількість проведених занять та дані клієнта.</p><label>Ім’я та прізвище</label><input autoFocus value={newName} onChange={e=>setNewName(e.target.value)} placeholder="Наприклад, Анна Іваненко"/><label>Мета клієнта</label><input value={newGoal} onChange={e=>setNewGoal(e.target.value)} placeholder="Наприклад, зниження ваги, набір м’язів"/><label>Кількість проведених занять</label><input id="client-sessions" type="number" min="0" step="1" value={newSessions} onChange={e=>setNewSessions(Math.max(0,Number(e.target.value)||0))}/><label>Наступне тренування</label><input type="datetime-local" value={newNext} onChange={e=>setNewNext(e.target.value)}/><small className="field-hint">Якщо дату не змінюєш, попередній запис залишиться без змін.</small><button className="primary event-save" onClick={addClient} disabled={!newName.trim()}>{editingClient?"Зберегти зміни":"Додати клієнта"}</button></div></div>}
  </div>;
}
function localDate(date:Date){const y=date.getFullYear();const m=String(date.getMonth()+1).padStart(2,"0");const d=String(date.getDate()).padStart(2,"0");return y+"-"+m+"-"+d;}
function weekDates(offset:number){const today=new Date();const monday=new Date(today);monday.setHours(0,0,0,0);monday.setDate(today.getDate()-((today.getDay()+6)%7)+offset*7);return Array.from({length:7},(_,i)=>{const day=new Date(monday);day.setDate(monday.getDate()+i);return day;});}
function ClientTable({clients,events=[],programs=[],onAssignProgram,onRecordWorkout,useCalendar=false,attendance={},onAttendance,attendanceSaving="",onNextTraining}:{clients:Client[];events?:CalendarEvent[];programs?:TrainingProgram[];onAssignProgram:(client:Client,programId:string)=>void;onRecordWorkout:(client:Client)=>void;useCalendar?:boolean;attendance:Record<string,boolean>;onAttendance:(client:Client,attended:boolean)=>void;attendanceSaving?:string;onNextTraining:(client:Client,value:string)=>void}){const today=localDate(new Date());function nextEvent(client:Client){return events.filter(event=>event.clientId===String(client.id)&&event.date>=today&&event.status!=="Скасовано").sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))[0];}function nextValue(client:Client){const event=nextEvent(client);return event?`${event.date}T${event.time}`:"";}return <div className="table-wrap client-table-wrap"><table className="client-table"><thead><tr><th>ПІБ КЛІЄНТА</th><th>ПРОГРАМА</th><th>БУВ СЬОГОДНІ</th><th>НАСТУПНЕ ТРЕНУВАННЯ</th></tr></thead><tbody>{clients.map(c=>{const assigned=programs.find(program=>program.id===c.programId);return <tr key={c.id}><td data-label="Клієнт"><button type="button" className="client-name-button" onClick={()=>openClientEditor(c)}>{c.name}</button></td><td data-label="Програма"><div className="client-program-cell"><select aria-label={`Програма для ${c.name}`} value={c.programId||""} onChange={e=>onAssignProgram(c,e.target.value)}><option value="">Не призначена</option>{programs.map(program=><option key={program.id} value={program.id}>{program.name}</option>)}</select>{assigned&&<button type="button" className="secondary-action client-workout-button" onClick={()=>onRecordWorkout(c)}>Фіксувати тренування</button>}</div></td><td data-label="Відвідування"><label className="attendance-check"><input type="checkbox" checked={Boolean(attendance[String(c.id)])} disabled={attendanceSaving===String(c.id)} onChange={e=>onAttendance(c,e.target.checked)}/><span>{attendance[String(c.id)]?"Був / була":"Відмітити"}</span></label></td><td data-label="Наступне тренування"><input className="next-training-input" type="datetime-local" aria-label={`Наступне тренування для ${c.name}`} value={nextValue(c)} disabled={attendanceSaving==="next:"+String(c.id)} onChange={e=>onNextTraining(c,e.target.value)}/></td></tr>})}</tbody></table></div>}
const descriptions:Record<Section,string>={"Огляд":"Огляд тренерської студії.","Клієнти":"Картки клієнтів, їхні цілі та історія тренувань.","Бібліотека вправ":"Колекція рухів, технік і тренувальних підказок.","Програми":"Створюй плани, об’єднуй вправи в комплекси та призначай їх підопічним.","Результати":"Порівнюй вимірювання, фізичні показники та динаміку клієнтів.","Календар":"Загальний розклад тренера та індивідуальні календарі клієнтів.","Google Таблиці":"Підключення наявних таблиць і створення нових шаблонів.","ШІ-помічник":"Допомога з програмами, аналізом прогресу та плануванням тренувань."};
const exerciseList=[["Присідання з власною вагою","Ноги · сідниці","Початковий","Без обладнання"],["Сідничний місток","Сідниці · задня поверхня стегна","Початковий","Килимок"],["Тяга гантелей у нахилі","Спина · біцепс","Середній","Гантелі"],["Планка","Кор · стабілізація","Середній","Килимок"],["Зворотні випади","Ноги · баланс","Середній","Без обладнання"],["Жим гантелей лежачи","Груди · трицепс","Середній","Гантелі"]];

