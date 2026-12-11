import React, { Suspense, lazy, useEffect, useRef } from "react";
import { t, LangToggle } from "./lib/i18n";
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { Bell, Home, Map as MapIcon, Plus, User, ListChecks, Settings, Users, BarChart3, ScrollText, QrCode, Eye, MessagesSquare, Flag } from "lucide-react";
import { auth, db, firebaseConfigured } from "./lib/firebase";
import { SessionProvider, useSession } from "./lib/session";
import { useLiveDoc, useLiveQuery, useSettings } from "./lib/data";
import { SUMMARY_VERSION, ensureAdminUid, expireOverdueInfo, rebuildSummaries } from "./lib/api";
import { CallButton, EmergencyProvider, Logo, Spinner, ToastProvider, useOnline } from "./components/ui";
import SetupPage from "./pages/SetupPage";
import LoginPage from "./pages/LoginPage";
import VerifyEmailPage, { ProfileBootstrap } from "./pages/VerifyEmailPage";
import HomePage from "./pages/HomePage";
import ReportPage from "./pages/ReportPage";
import CaseDetailPage from "./pages/CaseDetailPage";
const GuestPage = lazy(() => import("./pages/GuestPage"));
import MePage from "./pages/MePage";
import NotificationsPage from "./pages/NotificationsPage";
const MapPage = lazy(() => import("./pages/MapPage"));
const BoardPage = lazy(() => import("./pages/BoardPage"));
const PostPage = lazy(() => import("./pages/PostPage"));
const AdminQueuePage = lazy(() => import("./pages/admin/AdminQueuePage"));
const AdminCasePage = lazy(() => import("./pages/admin/AdminCasePage"));
const AdminSettingsPage = lazy(() => import("./pages/admin/AdminSettingsPage"));
const AdminUsersPage = lazy(() => import("./pages/admin/AdminUsersPage"));
const AdminStatsPage = lazy(() => import("./pages/admin/AdminStatsPage"));
const AdminAuditPage = lazy(() => import("./pages/admin/AdminAuditPage"));
const AdminQrPage = lazy(() => import("./pages/admin/AdminQrPage"));
const AdminMenuPage = lazy(() => import("./pages/admin/AdminMenuPage"));
const AdminReportsPage = lazy(() => import("./pages/admin/AdminReportsPage"));

export default function App() {
  if (!firebaseConfigured) return <SetupPage />;
  return (
    <BrowserRouter>
      <ToastProvider>
        <EmergencyProvider>
          <SessionProvider>
            <Gate />
          </SessionProvider>
        </EmergencyProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

function Gate() {
  const s = useSession();
  const loc = useLocation();
  // ออกจากระบบที่หน้าบัญชี/แจ้งเตือนแล้ว ไม่ต้องจำหน้านั้นไว้ (กลับมาเข้าใหม่ให้ไปหน้าแรก)
  const next = ["/me", "/notifications", "/profile/setup"].includes(loc.pathname) ? "%2F" : encodeURIComponent(loc.pathname + loc.search);
  if (s.loading) return <Spinner label={t("กำลังเปิด RangPing")} />;

  if (!s.user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/guest" element={<Shell guest><Suspense fallback={<Spinner />}><GuestPage /></Suspense></Shell>} />
        <Route path="/q" element={<Navigate to="/login?next=%2Freport" replace />} />
        <Route path="*" element={<Navigate to={`/login?next=${next}`} replace />} />
      </Routes>
    );
  }
  if (s.suspended) return <Suspended />;
  if (!s.profile) {
    // ผู้ใช้ใหม่: ยืนยันอีเมลก่อน แล้วระบบสร้างโปรไฟล์ให้เองและพาเข้าหน้าหลัก (เบอร์มือถือขอตอนแจ้งเรื่องครั้งแรก)
    const needsVerify = auth.currentUser?.providerData.some((p) => p.providerId === "password") && !s.emailVerified;
    return needsVerify ? <VerifyEmailPage /> : <ProfileBootstrap />;
  }
  const admin = s.isAdmin && !s.asReporter;
  return (
    <Shell admin={admin}>
      <AdminBootstrap />
      <Routes>
        <Route path="/login" element={<Navigate to={new URLSearchParams(loc.search).get("next") || "/"} replace />} />
        <Route path="/profile/setup" element={<Navigate to="/" replace />} />
        <Route path="/q" element={<Navigate to="/report" replace />} />
        <Route path="/" element={admin ? <Navigate to="/admin" replace /> : <HomePage />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/report" element={<ReportPage />} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/cases/:id" element={<CaseDetailPage />} />
        <Route path="/board" element={<BoardPage />} />
        <Route path="/board/:id" element={<PostPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/me" element={<MePage />} />
        <Route path="/guest" element={<GuestPage />} />
        {s.isAdmin && <>
          <Route path="/admin" element={<AdminQueuePage />} />
          <Route path="/admin/menu" element={<AdminMenuPage />} />
          <Route path="/admin/cases/:id" element={<AdminCasePage />} />
          <Route path="/admin/settings" element={<AdminSettingsPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/stats" element={<AdminStatsPage />} />
          <Route path="/admin/audit" element={<AdminAuditPage />} />
          <Route path="/admin/qr" element={<AdminQrPage />} />
          <Route path="/admin/reports" element={<AdminReportsPage />} />
        </>}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}

// ผู้ดูแลระบบเปิดแอป: ซิงก์ adminUid และปิดเรื่องที่หมดเวลารอข้อมูล (แทนงานตามเวลา ซึ่ง Spark ไม่มี)
function AdminBootstrap() {
  const s = useSession();
  const settings = useSettings();
  const ran = useRef(false);
  const rebuilt = useRef(false);
  const settingsDoc = useLiveDoc(["settings", "public"], [], { enabled: s.isAdmin });
  // หลังเปลี่ยนโครงสรุปสำหรับผู้เยี่ยมชม: สร้างใหม่จากเรื่องเดิมครั้งเดียว (รอให้อ่านตั้งค่าเสร็จก่อน)
  useEffect(() => {
    if (!s.isAdmin || rebuilt.current || settingsDoc.loading) return;
    if (settingsDoc.data?.summaryVersion === SUMMARY_VERSION) return;
    rebuilt.current = true;
    rebuildSummaries(s.user.uid).catch(() => { rebuilt.current = false; });
  }, [s.isAdmin, s.user, settingsDoc.loading, settingsDoc.data]);
  useEffect(() => {
    if (!s.isAdmin || ran.current) return;
    ran.current = true;
    ensureAdminUid(s.user.uid, settings).catch(() => {});
    expireOverdueInfo(s.user.uid, settings).catch(() => {});
  }, [s.isAdmin, s.user, settings]);
  return null;
}

function useUnread(uid) {
  const q = useLiveQuery(() => query(collection(db, "notifications"), where("uid", "==", uid), orderBy("createdAt", "desc"), limit(50)), [uid], { enabled: Boolean(uid) });
  return q.docs.filter((n) => !n.readAt).length;
}

function Shell({ children, admin = false, guest = false }) {
  const s = useSession();
  const settings = useSettings();
  const online = useOnline();
  const unread = useUnread(guest ? null : s.user?.uid);
  const reporterNav = [
    { to: "/home", icon: Home, label: "หน้าแรก", match: ["/home", "/"] },
    { to: "/map", icon: MapIcon, label: "แผนที่" },
    { to: "/report", icon: Plus, label: "แจ้งปัญหา", cta: true },
    { to: "/board", icon: MessagesSquare, label: "พูดคุย" },
    { to: "/notifications", icon: Bell, label: "แจ้งเตือน", badge: unread },
    { to: "/me", icon: User, label: "ฉัน" },
  ];
  const adminNav = [
    { to: "/admin", icon: ListChecks, label: "คิวเรื่อง" },
    { to: "/map", icon: MapIcon, label: "แผนที่" },
    { to: "/report", icon: Plus, label: "แจ้งปัญหา", cta: true },
    { to: "/board", icon: MessagesSquare, label: "พูดคุย" },
    { to: "/notifications", icon: Bell, label: "แจ้งเตือน", badge: unread },
    { to: "/admin/menu", icon: Settings, label: "จัดการ" },
  ];
  const nav = admin ? adminNav : reporterNav;
  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-in">
          <Link to={guest ? "/guest" : "/"} className="brand"><Logo /><span>RangPing<small>{admin ? t("ผู้ดูแลระบบ") : t("แจ้งปัญหาในมหาวิทยาลัยรังสิต")}</small></span></Link>
          <span className="grow" />
          <LangToggle />
          <CallButton />
          {!guest && <NavLink to="/notifications" className="icon-btn" aria-label={t("แจ้งเตือน {n} รายการใหม่", { n: unread })}><Bell size={22} />{unread > 0 && <span className="dot">{unread > 9 ? "9+" : unread}</span>}</NavLink>}
          {!guest && <NavLink to="/me" className="icon-btn" aria-label={t("บัญชีของฉัน")}><User size={22} /></NavLink>}
          {guest && <Link to="/login" className="btn small primary">{t("เข้าสู่ระบบ")}</Link>}
        </div>
      </header>
      {!online && <div className="banner offline">{t("ออฟไลน์อยู่ ข้อมูลที่เห็นอาจไม่ใช่ล่าสุด")}</div>}
      {s.isAdmin && s.asReporter && <div className="banner">{t("กำลังดูหน้าจอแบบผู้แจ้ง (สิทธิ์จริงไม่เปลี่ยน)")} <button className="btn small ghost" onClick={() => s.setViewAs(null)}>{t("กลับเป็นผู้ดูแลระบบ")}</button></div>}
      {!s.isAdmin && settings.adminAway?.enabled && <div className="banner">{settings.adminAway.message || t("ผู้ดูแลระบบไม่อยู่ชั่วคราว หากเร่งด่วนกดปุ่มโทรด่วน")}</div>}
      <div className="layout">
        {!guest && (
          <nav className="sidebar" aria-label={t("เมนูหลัก")}>
            <NavLink to="/report" className="btn signal side-cta"><Plus size={20} /> {t("แจ้งปัญหา")}</NavLink>
            <NavLink to="/board" className="btn side-cta"><MessagesSquare size={20} /> {t("พูดคุย")}</NavLink>
            {nav.filter((n) => !n.cta && n.to !== "/board").map((n) => <NavLink key={n.to} to={n.to} end className={({ isActive }) => (isActive ? "active" : "")}><n.icon size={20} />{t(n.label)}{n.badge ? <span className="badge urgent plain" style={{ marginLeft: "auto" }}>{n.badge}</span> : null}</NavLink>)}
            {admin && <>
              <div className="side-group">{t("จัดการระบบ")}</div>
              <NavLink to="/admin/settings"><Settings size={20} />{t("ตั้งค่าข้อมูล")}</NavLink>
              <NavLink to="/admin/users"><Users size={20} />{t("ผู้ใช้")}</NavLink>
              <NavLink to="/admin/stats"><BarChart3 size={20} />{t("สถิติ")}</NavLink>
              <NavLink to="/admin/audit"><ScrollText size={20} />{t("บันทึกการใช้งาน")}</NavLink>
              <NavLink to="/admin/reports"><Flag size={20} />{t("รายงานเนื้อหา")}</NavLink>
              <NavLink to="/admin/qr"><QrCode size={20} />{t("QR สำหรับพิมพ์")}</NavLink>
              <button className="navlike" onClick={() => s.setViewAs("reporter")}><Eye size={20} />{t("ดูแบบผู้แจ้ง")}</button>
            </>}
          </nav>
        )}
        <main className="main" id="main"><Suspense fallback={<Spinner />}>{children}</Suspense></main>
      </div>
      {!guest && (
        <nav className="bottomnav" aria-label={t("เมนูหลัก")}>
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to !== "/board"} className={({ isActive }) => `${isActive ? "active" : ""} ${n.cta ? "ping-cta" : ""}`}>
              {n.cta ? <span className="disc ping-ring"><n.icon size={26} /></span> : <span style={{ position: "relative" }}><n.icon size={22} />{n.badge ? <span className="dot" style={{ position: "absolute", top: -6, right: -10, minWidth: 16, height: 16, borderRadius: 8, background: "var(--urgent)", color: "#fff", fontSize: 10, lineHeight: "16px", textAlign: "center", padding: "0 3px" }}>{n.badge > 9 ? "9+" : n.badge}</span> : null}</span>}
              <span>{t(n.label)}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}

function Suspended() {
  return <div className="auth-main"><div className="auth-card panel center"><Logo size={56} /><h1>{t("บัญชีนี้ถูกระงับ")}</h1><p className="muted">{t("ติดต่อผู้ดูแลระบบหากคิดว่าเป็นความผิดพลาด หากมีเหตุด่วนใช้ปุ่มโทรด่วน")}</p><CallButton /></div></div>;
}
