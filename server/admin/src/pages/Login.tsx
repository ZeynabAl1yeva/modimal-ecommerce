import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Navigate } from "react-router-dom";
import { ArrowRight, Leaf, LockKeyhole } from "lucide-react";
import { useSession } from "../hooks/useSession";
import { Field } from "../components/UI";
import { message } from "../services/api";
const schema = z.object({
  email: z.email(),
  password: z.string().min(1, "Enter your password"),
});
export function Login() {
  const { user, login } = useSession(),
    [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  if (user) return <Navigate to="/" replace />;
  return (
    <div className="login">
      <div className="login-story">
        <div className="login-brand">modimal</div>
        <span className="eyebrow">THE CATALOG, CONSIDERED.</span>
        <h1>
          A little order.
          <br />A lot of possibility.
        </h1>
        <p>
          A thoughtful space to bring your collections to life, one detail at a
          time.
        </p>
        <div className="botanical">
          <Leaf size={220} strokeWidth={0.5} />
        </div>
        <span className="login-caption">
          YOUR WORKSPACE FOR EVERY NEW CHAPTER
        </span>
      </div>
      <div className="login-form">
        <div className="login-form-inner">
          <div className="login-lock">
            <LockKeyhole size={23} />
          </div>
          <span className="eyebrow">MODIMAL ADMINISTRATION</span>
          <h2>Welcome back.</h2>
          <p className="muted">
            Sign in to manage your catalog and collections.
          </p>
          <form
            onSubmit={handleSubmit(async (v) => {
              setError("");
              try {
                await login(v.email, v.password);
              } catch (e) {
                setError(message(e));
              }
            })}
          >
            <Field label="Email address" error={errors.email?.message}>
              <input
                type="email"
                autoComplete="username"
                {...register("email")}
                placeholder="you@example.com"
              />
            </Field>
            <Field label="Password" error={errors.password?.message}>
              <input
                type="password"
                autoComplete="current-password"
                {...register("password")}
                placeholder="Enter your password"
              />
            </Field>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <button className="btn full" disabled={isSubmitting}>
              {isSubmitting ? (
                "Signing in…"
              ) : (
                <>
                  Sign in to your workspace
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>
          <p className="login-help">
            First time here? Create your administrator account locally with{" "}
            <code>npm run admin:create</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
