import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import AuthScreen from "./components/AuthScreen";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import "./styles.css";

function Root() {
  const [session, setSession] = useState<any>(null);
  const [ready, setReady] = useState(!isSupabaseConfigured);

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) console.error("Supabase getSession:", error.message);
        setSession(data?.session ?? null);
      })
      .catch((error: unknown) => {
        console.error("Supabase session initialization failed:", error);
        if (mounted) setSession(null);
      })
      .finally(() => {
        if (mounted) setReady(true);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) setSession(nextSession);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  if (!isSupabaseConfigured) return <App />;
  if (!ready) return <div style={{minHeight:"100vh",display:"grid",placeItems:"center",color:"#796bdc"}}>Завантаження FitCoach Studio…</div>;
  if (!session) return <AuthScreen />;
  return <><div style={{position:"fixed",right:18,top:14,zIndex:20}}><button onClick={() => supabase?.auth.signOut()} style={{border:0,borderRadius:8,padding:"8px 12px",background:"#fff",color:"#796bdc",cursor:"pointer",boxShadow:"0 2px 12px #0001"}}>Вийти</button></div><App userId={session.user.id}/></>;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><Root /></React.StrictMode>
);
