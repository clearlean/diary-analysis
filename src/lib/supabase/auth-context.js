"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "./client";

const AuthContext = createContext(null);

export function AuthProvider({ children, initialUser }) {
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState(initialUser ?? null);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, [supabase]);

  return (
    <AuthContext.Provider value={{ supabase, user }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
