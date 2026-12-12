import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { onIdTokenChanged, signOut } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db, firebaseConfigured } from "./firebase";
import { SESSION_MS } from "./constants";
import { purgeOldDraft } from "./draft";

const SessionContext = createContext(null);
export const useSession = () => useContext(SessionContext);

// คงการเข้าสู่ระบบ 9 ชั่วโมงนับจากเวลาเข้าสู่ระบบ (AC-24, AC-25)
export function SessionProvider({ children }) {
  const [state, setState] = useState({ loading: firebaseConfigured, user: null, profile: null, authTime: null, expired: false });
  const [viewAs, setViewAsState] = useState(() => { try { return sessionStorage.getItem("rp_viewAs") || null; } catch { return null; } });
  const setViewAs = (v) => { setViewAsState(v); try { v ? sessionStorage.setItem("rp_viewAs", v) : sessionStorage.removeItem("rp_viewAs"); } catch { /* ไม่จำค่าก็ใช้ได้ */ } }; // ผู้ดูแลระบบสลับดูหน้าจอแบบ "reporter" (ไม่เปลี่ยนสิทธิ์จริง)
  const timer = useRef(null);

  useEffect(() => {
    purgeOldDraft();
    if (!firebaseConfigured) return;
    let unsubProfile = null;
    const unsub = onIdTokenChanged(auth, async (user) => {
      unsubProfile?.(); unsubProfile = null;
      clearTimeout(timer.current);
      if (!user) { setState((s) => ({ loading: false, user: null, profile: null, authTime: null, expired: s.expired })); return; }
      const token = await user.getIdTokenResult();
      const authTime = new Date(token.authTime).getTime();
      const remaining = authTime + SESSION_MS - Date.now();
      if (remaining <= 0) { await signOut(auth); setState({ loading: false, user: null, profile: null, authTime: null, expired: true }); return; }
      timer.current = setTimeout(async () => {
        window.dispatchEvent(new Event("rp:session-expiring")); // ให้ฟอร์มบันทึก draft ก่อนออก
        await signOut(auth);
        setState((s) => ({ ...s, expired: true }));
      }, Math.min(remaining, 2_147_000_000));
      // ต่ออายุโทเคนทุกชั่วโมงไม่ต้องแสดงหน้าโหลดใหม่ (กันฟอร์มที่กรอกอยู่หาย)
      setState((s) => ({ ...s, loading: s.profile?.id !== user.uid, user, authTime, emailVerified: user.emailVerified, expired: false }));
      // เอกสารที่ "ไม่มี" จากแคชในเครื่อง (เช่น เปิดแท็บใหม่) ยังไม่ใช่คำตอบ: รอเซิร์ฟเวอร์ก่อนจึงไม่พาไปสร้างโปรไฟล์ซ้ำ
      const waitServer = setTimeout(() => setState((s) => (s.loading ? { ...s, loading: false, profile: null } : s)), 6000);
      unsubProfile = onSnapshot(doc(db, "users", user.uid), { includeMetadataChanges: true },
        (snap) => {
          if (!snap.exists() && snap.metadata.fromCache) return;
          clearTimeout(waitServer);
          setState((s) => ({ ...s, loading: false, profile: snap.exists() ? { id: snap.id, ...snap.data() } : null }));
        },
        () => setState((s) => ({ ...s, loading: false, profile: null })));
    });
    return () => { unsub(); unsubProfile?.(); clearTimeout(timer.current); };
  }, []);

  // setTimeout หยุดนับตอนคอมพิวเตอร์ sleep: ตรวจซ้ำเมื่อกลับมาที่แท็บ
  useEffect(() => {
    if (!state.authTime) return;
    const check = async () => {
      if (document.visibilityState === "hidden" || state.authTime + SESSION_MS > Date.now()) return;
      window.dispatchEvent(new Event("rp:session-expiring"));
      await signOut(auth);
      setState((s) => ({ ...s, expired: true }));
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => { document.removeEventListener("visibilitychange", check); window.removeEventListener("focus", check); };
  }, [state.authTime]);

  const isAdmin = state.profile?.role === "admin" && state.profile?.status === "active";
  const value = {
    ...state,
    isAdmin,
    suspended: state.profile?.status === "suspended",
    viewAs, setViewAs,
    asReporter: isAdmin && viewAs === "reporter",
    refresh: async () => { await auth.currentUser?.reload(); await auth.currentUser?.getIdToken(true); setState((s) => ({ ...s, emailVerified: auth.currentUser?.emailVerified })); },
    sessionEndsAt: state.authTime ? state.authTime + SESSION_MS : null,
  };
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
