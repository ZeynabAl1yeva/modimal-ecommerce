import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import axios from "axios";
import { useQueryClient } from "@tanstack/react-query";
import { api, setCsrf, message } from "../services/api";
import type { User } from "../types";
type Session = { user: User; csrfToken: string; expiresAt: number };
type Auth = {
  user: User | null;
  loading: boolean;
  expiresAt: number;
  error: string;
  retrySession: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};
const Context = createContext<Auth>(null!);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null),
    [loading, setLoading] = useState(true),
    [expiresAt, setExpires] = useState(0),
    [error, setError] = useState(""),
    [restore, setRestore] = useState(0);
  const query = useQueryClient(),
    controller = useRef<AbortController | null>(null);
  const apply = (s: Session) => {
    setUser(s.user);
    setCsrf(s.csrfToken);
    setExpires(s.expiresAt);
    setError("");
    setLoading(false);
  };
  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    controller.current = abort;
    setLoading(!user);
    setError("");
    const restoreSession = (attempt = 0): Promise<void> =>
      api<Session>("/auth/me", "GET", undefined, abort.signal)
        .then((r) => {
          if (!abort.signal.aborted) apply(r.data);
        })
        .catch((e) => {
          if (abort.signal.aborted || axios.isCancel(e)) return;
          if (axios.isAxiosError(e) && e.response?.status === 401) {
            setUser(null);
            setCsrf("");
          } else {
            setError(message(e));
            if (attempt < 3)
              timer = setTimeout(
                () => void restoreSession(attempt + 1),
                1000 * 2 ** attempt,
              );
          }
        })
        .finally(() => {
          if (!abort.signal.aborted) setLoading(false);
        });
    void restoreSession();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [restore]);
  useEffect(() => {
    const clear = () => {
      controller.current?.abort();
      setUser(null);
      setCsrf("");
      setExpires(0);
      setError("");
      setLoading(false);
      query.clear();
    };
    window.addEventListener("session-expired", clear);
    return () => window.removeEventListener("session-expired", clear);
  }, [query]);
  useEffect(() => {
    if (!expiresAt || !user) return;
    const refresh = () => setRestore((v) => v + 1);
    const timer = setTimeout(
      refresh,
      Math.max(1000, Math.min(15 * 60 * 1000, expiresAt - Date.now())),
    );
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [expiresAt, user]);
  return (
    <Context.Provider
      value={{
        user,
        loading,
        expiresAt,
        error,
        retrySession: () => setRestore((v) => v + 1),
        login: async (email, password) => {
          controller.current?.abort();
          const r = await api<Session>("/auth/login", "POST", {
            email,
            password,
          });
          apply(r.data);
        },
        logout: async () => {
          await api("/auth/logout", "POST", {});
          controller.current?.abort();
          setUser(null);
          setExpires(0);
          setCsrf("");
          setError("");
          query.clear();
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useSession = () => useContext(Context);
