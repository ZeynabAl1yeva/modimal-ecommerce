import { useState, useEffect } from "react";
import { NavLink, Outlet, useLocation, Link } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  Layers,
  FolderHeart,
  Users,
  Images,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Leaf,
} from "lucide-react";
import { useSession } from "../hooks/useSession";
import { useToast } from "../components/UI";
import { message } from "../services/api";
const nav = [
  ["", "Overview", LayoutDashboard],
  ["products", "Products", Package],
  ["bundles", "Bundles", Package],
  ["categories", "Categories", Layers],
  ["collections", "Collections", FolderHeart],
  ["users", "Users", Users],
  ["media", "Media library", Images],
  ["settings", "Settings", Settings],
] as const;
export function AdminLayout() {
  const [mobile, setMobile] = useState(
    () => window.matchMedia("(max-width:700px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(max-width:700px)");
    const update = () => setMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [open, setOpen] = useState(false),
    { user, logout } = useSession(),
    location = useLocation(),
    toast = useToast();
  const page = location.pathname.split("/")[1] || "";
  const title = nav.find((n) => n[0] === page)?.[1] || "Product editor";
  return (
    <div className="app-shell">
      <aside
        inert={mobile && !open}
        aria-hidden={mobile && !open}
        className={"sidebar " + (open ? "open" : "")}
      >
        <Link to="/" className="brand">
          modimal<span>ADMINISTRATION</span>
        </Link>
        <button
          className="mobile-close"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        >
          <X />
        </button>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {nav.map(([path, label, Icon]) => (
            <NavLink
              end={path === ""}
              key={path}
              to={"/" + path}
              onClick={() => setOpen(false)}
            >
              <Icon size={19} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-note">
          <Leaf size={25} />
          <strong>Made for a considered catalog.</strong>
          <p>Your products, thoughtfully managed.</p>
        </div>
        <div className="sidebar-foot">
          <span className="status-dot" />
          Catalog management
        </div>
      </aside>
      {open && <div className="nav-scrim" onClick={() => setOpen(false)} />}
      <div className="main-shell">
        <header className="topbar">
          <div className="flex">
            <button
              className="mobile-menu"
              aria-label="Open navigation"
              onClick={() => setOpen(true)}
            >
              <Menu />
            </button>
            <div className="breadcrumbs">
              <Link to="/">Workspace</Link>
              <ChevronRight size={13} />
              <span>{title}</span>
              {page === "products" &&
                location.pathname.split("/").length > 2 && (
                  <>
                    <ChevronRight size={13} />
                    <span>Editor</span>
                  </>
                )}
            </div>
          </div>
          <div className="profile">
            <div className="avatar">{user?.name.charAt(0).toUpperCase()}</div>
            <div>
              <strong>{user?.name}</strong>
              <span>Administrator</span>
            </div>
            <button
              title="Sign out"
              aria-label="Sign out"
              onClick={() =>
                void logout().catch((e) => toast(message(e), true))
              }
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main>
          <Outlet />
        </main>
        <footer className="footer">
          <span>modimal / administration</span>
          <span>Thoughtful essentials. Clear operations.</span>
        </footer>
      </div>
    </div>
  );
}
