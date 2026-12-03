import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, ExternalLink } from "lucide-react";
import { useSession } from "../hooks/useSession";
import { Field, useToast } from "../components/UI";
export function Settings() {
  const { user, expiresAt } = useSession(),
    toast = useToast(),
    [size, setSize] = useState(
      localStorage.getItem("modimal-page-size") || "20",
    );
  const health = useQuery({
    queryKey: ["health"],
    queryFn: async ({ signal }) => {
      const r = await fetch("/api/ready", { signal });
      if (!r.ok) throw new Error("API unavailable");
      return r.json();
    },
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">WORKSPACE</span>
          <h1>Settings</h1>
          <p>Your account, local preferences and connection details.</p>
        </div>
      </div>
      <div className="settings-grid">
        <section className="panel form-section">
          <h2>Administrator profile</h2>
          <dl>
            <dt>Name</dt>
            <dd>{user?.name}</dd>
            <dt>Email</dt>
            <dd>{user?.email}</dd>
            <dt>Role</dt>
            <dd>{user?.role}</dd>
            <dt>Session expires</dt>
            <dd>{new Date(expiresAt).toLocaleString()}</dd>
          </dl>
          <p className="hint">
            <ShieldCheck size={16} />
            Your session uses a short-lived HttpOnly cookie. Signing out revokes
            all admin sessions for your account.
          </p>
        </section>
        <section className="panel form-section">
          <h2>Display preferences</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              localStorage.setItem("modimal-page-size", size);
              toast("Preferences saved on this browser");
            }}
          >
            <Field label="Records per page">
              <select value={size} onChange={(e) => setSize(e.target.value)}>
                <option value="12">12</option>
                <option value="20">20</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </select>
            </Field>
            <button className="btn">Save preferences</button>
          </form>
        </section>
        <section className="panel form-section">
          <h2>API connection</h2>
          <dl>
            <dt>API path</dt>
            <dd>/api (same-origin proxy)</dd>
            <dt>Connection</dt>
            <dd>
              {health.isLoading
                ? "Checking…"
                : health.isError
                  ? "Unable to connect"
                  : "Database ready"}
            </dd>
          </dl>
          <button
            className="btn secondary"
            onClick={() => void health.refetch()}
          >
            Check connection
          </button>
          <a
            className="text-link"
            href="/api/docs/"
            target="_blank"
            rel="noreferrer"
          >
            Open API documentation
            <ExternalLink size={15} />
          </a>
        </section>
        <section className="panel form-section">
          <h2>Catalog rules</h2>
          <p className="muted">
            Inventory is tracked per product. Images are stored locally.
            Assigned category, collection and Modiweek day slugs are protected
            from removal or renaming.
          </p>
          <p className="muted">
            Admin accounts are created or promoted through{" "}
            <code>npm run admin:create</code>. User deletion and role changes
            are unavailable in this interface.
          </p>
        </section>
      </div>
    </>
  );
}
