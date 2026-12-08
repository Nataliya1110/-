import { useState } from "react";
import { Activity, LockKeyhole, Mail, Github } from "lucide-react";
import { supabase } from "../lib/supabase";

export default function AuthScreen() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [otp, setOtp] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setNotice("Підключення до Supabase не налаштовано. Звернися до адміністратора сайту.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        setConfirmationPending(!data.session);
        setNotice(data.session
          ? "Обліковий запис створено. Вітаємо у FitCoach Studio!"
          : "Ми надіслали лист для підтвердження адреси. Якщо посилання відкривається з помилкою, після налаштування листа з кодом введи одноразовий код нижче.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Не вдалося виконати запит. Спробуй ще раз.");
    } finally {
      setBusy(false);
    }
  }

  async function signInWithProvider(provider: "google" | "github") {
    if (!supabase) {
      setNotice("Підключення до Supabase не налаштовано.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Не вдалося увійти через вибраний сервіс.");
      setBusy(false);
    }
  }

  async function verifyEmailCode(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !email.trim() || !otp.trim()) return;
    setBusy(true);
    setNotice("");
    try {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: otp.trim(), type: "email" });
      if (error) throw error;
      setNotice("Адресу підтверджено. Тепер можна увійти до FitCoach Studio.");
      setConfirmationPending(false);
      setMode("login");
      setOtp("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Код не підійшов. Перевір лист і спробуй ще раз.");
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    if (!supabase) return;
    if (!email.trim()) {
      setNotice("Спочатку введи адресу електронної пошти.");
      return;
    }
    setResending(true);
    setNotice("");
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      setConfirmationPending(true);
      setNotice("Якщо для цієї адреси є непідтверджений обліковий запис, ми надіслали новий лист. Використовуй тільки найновіший лист і код із нього.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Не вдалося надіслати лист. Перевір адресу та спробуй ще раз.");
    } finally {
      setResending(false);
    }
  }

  return <main style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:20,background:"#f7f7fb",margin:0}}>
    <section style={{width:"min(430px,100%)",boxSizing:"border-box",background:"#fff",border:"1px solid #eeeef3",borderRadius:18,padding:30,boxShadow:"0 18px 60px #2720440d"}}>
      <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:26}}>
        <div style={{width:44,height:44,borderRadius:13,display:"grid",placeItems:"center",background:"#eeeaff",color:"#796bdc"}}><Activity/></div>
        <div><b style={{fontSize:19}}>fitcoach<span style={{color:"#887de0"}}>studio</span></b><small style={{display:"block",fontSize:9,letterSpacing:1,color:"#9da1ae"}}>ПАНЕЛЬ ТРЕНЕРА</small></div>
      </div>
      <h1 style={{fontSize:25,margin:"0 0 7px",color:"#303344"}}>{mode==="login"?"З поверненням!":"Створити акаунт"}</h1>
      <p style={{fontSize:13,color:"#8d92a0",margin:"0 0 22px"}}>{mode==="login"?"Увійди до свого робочого простору.":"Зареєструй тренерський профіль FitCoach Studio."}</p>
      <form onSubmit={submit} style={{display:"grid",gap:13}}>
        {mode==="signup"&&<label style={{fontSize:11,color:"#747989"}}>Ім’я та прізвище<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Твоє ім’я" style={fieldStyle}/></label>}
        <label style={{fontSize:11,color:"#747989"}}><Mail size={14} style={{verticalAlign:"middle",marginRight:5}}/>Електронна пошта<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" style={fieldStyle}/></label>
        <label style={{fontSize:11,color:"#747989"}}><LockKeyhole size={14} style={{verticalAlign:"middle",marginRight:5}}/>Пароль<input required type="password" minLength={8} autoComplete={mode==="login"?"current-password":"new-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Не менше 8 символів" style={fieldStyle}/></label>
        <button disabled={busy || resending} type="submit" style={{border:0,borderRadius:9,padding:13,background:"#796bdc",color:"#fff",fontWeight:700,cursor:"pointer",marginTop:5}}>{busy?"Зачекай...":mode==="login"?"Увійти":"Зареєструватися"}</button>
      </form>
      <div style={{display:"grid",gap:9,marginTop:16}}>
        <button type="button" disabled={busy} onClick={()=>signInWithProvider("google")} style={{display:"flex",alignItems:"center",justifyContent:"center",gap:10,width:"100%",border:"1px solid #e5e6ec",borderRadius:9,padding:12,background:"#fff",color:"#343746",fontWeight:650,cursor:"pointer"}}>
          <span aria-hidden="true" style={{fontSize:17,fontWeight:800,color:"#4285F4"}}>G</span>
          Продовжити з Google
        </button>
        <button type="button" disabled={busy} onClick={()=>signInWithProvider("github")} style={{display:"flex",alignItems:"center",justifyContent:"center",gap:9,width:"100%",border:"1px solid #e5e6ec",borderRadius:9,padding:12,background:"#fff",color:"#343746",fontWeight:650,cursor:"pointer"}}>
          <Github size={17}/>
          Продовжити з GitHub
        </button>
      </div>
      {confirmationPending&&<form onSubmit={verifyEmailCode} style={{display:"grid",gap:9,marginTop:14}}><label style={{fontSize:11,color:"#747989"}}>Одноразовий код із листа<input inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e=>setOtp(e.target.value)} placeholder="Введи код підтвердження" style={fieldStyle}/></label><button type="submit" disabled={busy || !otp.trim()} style={{border:0,borderRadius:9,padding:12,background:"#eeeaff",color:"#6558c7",fontWeight:700,cursor:"pointer"}}>{busy?"Перевіряємо...":"Підтвердити код"}</button></form>}
      <button type="button" disabled={resending || busy} onClick={resendConfirmation} style={{display:"block",width:"100%",border:0,background:"none",color:"#796bdc",fontSize:11,fontWeight:600,cursor:"pointer",padding:"13px 4px 0"}}>{resending?"Надсилаємо лист...":"Посилання недійсне? Надіслати лист підтвердження повторно"}</button>
      {notice&&<p role="status" aria-live="polite" style={{fontSize:12,lineHeight:1.5,color:"#686e7c",background:"#f6f5ff",padding:11,borderRadius:8,marginTop:15}}>{notice}</p>}
      <p style={{textAlign:"center",fontSize:12,color:"#8d92a0",margin:"22px 0 0"}}>{mode==="login"?"Ще немає акаунта?":"Вже маєш акаунт?"} <button onClick={()=>{setMode(mode==="login"?"signup":"login");setNotice("");}} style={{border:0,background:"none",color:"#796bdc",fontWeight:700,cursor:"pointer"}}>{mode==="login"?"Зареєструватися":"Увійти"}</button></p>
      <p style={{fontSize:10,color:"#a0a4b0",textAlign:"center",marginTop:20}}>Захищений вхід. Дані кожного тренера ізольовані політиками доступу Supabase.</p>
    </section>
  </main>;
}
const fieldStyle: React.CSSProperties = {display:"block",width:"100%",boxSizing:"border-box",marginTop:6,padding:"12px 13px",border:"1px solid #e8e8ef",borderRadius:8,fontSize:13,outlineColor:"#796bdc"};
