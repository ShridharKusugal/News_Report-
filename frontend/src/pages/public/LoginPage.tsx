import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { api, extractApiError } from "../../services/api";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";

const loginSchema = z.object({
  email_or_username: z.string().min(2, "Enter your email or username"),
  password: z.string().min(4, "Enter your password"),
});

type LoginForm = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const { data: demoInfo } = useQuery({
    queryKey: ["demo-info"],
    queryFn: async () =>
      (await api.get<{ demo_mode: boolean; accounts: { role: string; email: string; password: string }[] }>("/api/auth/demo-info")).data,
  });

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginForm) => {
    try {
      const user = await login(values.email_or_username, values.password);
      pushToast({ type: "success", title: `Welcome back, ${user.full_name}` });
      if (user.roles.includes("admin")) navigate("/admin");
      else if (user.roles.includes("editor")) navigate("/editor");
      else if (user.roles.includes("presenter")) navigate("/presenter");
      else navigate("/dashboard");
    } catch (err) {
      pushToast({ type: "error", title: "Sign in failed", message: extractApiError(err) });
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
      <div className="md:col-span-7 bg-white border-t-4 border-[#D71920] border border-[#DDDDDD] p-8 shadow-sm">
        <div className="text-xs font-black uppercase tracking-widest text-[#D71920]">SOCH TAK Authentication</div>
        <h1 className="text-2xl font-black text-[#111111] mt-1 mb-6">Sign In to SOCH TAK Newsroom</h1>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-[#333333] mb-1">Email or Username</label>
            <input
              {...register("email_or_username")}
              className="w-full bg-[#F2F2F2] border border-[#CCCCCC] px-3.5 py-2.5 text-sm text-[#111111]"
              placeholder="user@fnn24x7.local"
            />
            {errors.email_or_username && <p className="text-xs text-[#D71920] mt-1">{errors.email_or_username.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-[#333333] mb-1">Password</label>
            <input
              type="password"
              {...register("password")}
              className="w-full bg-[#F2F2F2] border border-[#CCCCCC] px-3.5 py-2.5 text-sm text-[#111111]"
            />
            {errors.password && <p className="text-xs text-[#D71920] mt-1">{errors.password.message}</p>}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase tracking-wider py-3"
          >
            {isSubmitting ? "Signing In..." : "Sign In"}
          </button>
        </form>

        <p className="text-xs text-[#555555] mt-6">
          New to SOCH TAK?{" "}
          <Link to="/register" className="text-[#D71920] font-bold hover:underline">
            Register an account
          </Link>
        </p>
      </div>

      {demoInfo?.demo_mode && (
        <div className="md:col-span-5 bg-[#091526] border border-[#243B55] p-6 space-y-3">
          <div className="text-xs font-black uppercase tracking-wider text-[#F4C542]">
            Demo Mode Accounts
          </div>
          <p className="text-xs text-[#E8EDF3]/75">
            Click any role below to fill credentials for local testing:
          </p>
          <div className="space-y-2">
            {demoInfo.accounts.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setValue("email_or_username", acc.email);
                  setValue("password", acc.password);
                }}
                className="w-full text-left bg-[#0D1B2A] hover:bg-[#13263B] border border-[#1E324A] p-3 text-xs"
              >
                <div className="font-bold text-white">{acc.role}</div>
                <div className="font-mono-tech text-[11px] text-[#E8EDF3]/70 mt-0.5">{acc.email}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
