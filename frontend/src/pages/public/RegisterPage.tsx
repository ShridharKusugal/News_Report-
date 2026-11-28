import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { extractApiError } from "../../services/api";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";

const registerSchema = z.object({
  full_name: z.string().min(2, "Full name is required"),
  username: z
    .string()
    .min(3, "Minimum 3 characters")
    .regex(/^[a-zA-Z0-9_.-]+$/, "Letters, numbers, _, ., - only"),
  email: z.string().email("Valid email required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  apply_as_presenter: z.boolean().optional(),
  presenter_primary_role: z.string().optional(),
  presenter_bio: z.string().optional(),
});

type RegisterForm = z.infer<typeof registerSchema>;

export const RegisterPage: React.FC = () => {
  const { register: registerUser } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { apply_as_presenter: false, presenter_primary_role: "Field Reporter" },
  });

  const applyPresenter = watch("apply_as_presenter");

  const onSubmit = async (values: RegisterForm) => {
    try {
      await registerUser(values);
      pushToast({
        type: "success",
        title: "Account created",
        message: values.apply_as_presenter
          ? "Your presenter application is pending administrator approval."
          : "Welcome to FNN 24×7.",
      });
      navigate("/dashboard");
    } catch (err) {
      pushToast({ type: "error", title: "Registration failed", message: extractApiError(err) });
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <div className="bg-[#0D1B2A] border border-[#1E324A] p-8">
        <div className="text-xs font-black uppercase tracking-widest text-[#F4C542]">FNN 24×7 Onboarding</div>
        <h1 className="text-2xl font-bold text-white mt-1 mb-6">Create Newsroom Account</h1>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Full Name</label>
              <input {...register("full_name")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
              {errors.full_name && <p className="text-xs text-[#D71920] mt-1">{errors.full_name.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Username</label>
              <input {...register("username")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
              {errors.username && <p className="text-xs text-[#D71920] mt-1">{errors.username.message}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Email</label>
            <input type="email" {...register("email")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
            {errors.email && <p className="text-xs text-[#D71920] mt-1">{errors.email.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Password (min 8 chars)</label>
            <input type="password" {...register("password")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
            {errors.password && <p className="text-xs text-[#D71920] mt-1">{errors.password.message}</p>}
          </div>

          <div className="bg-[#07111F] border border-[#1E324A] p-4 space-y-3">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-white cursor-pointer">
              <input type="checkbox" {...register("apply_as_presenter")} />
              Apply to appear on camera as a Human Presenter / Reporter
            </label>

            {applyPresenter && (
              <div className="space-y-3 pt-2 border-t border-[#1E324A]">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Primary Broadcast Role</label>
                  <select
                    {...register("presenter_primary_role")}
                    className="w-full bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-sm text-white"
                  >
                    <option>Main News Anchor</option>
                    <option>Co-Anchor</option>
                    <option>Breaking News Anchor</option>
                    <option>Field Reporter</option>
                    <option>Sports Presenter</option>
                    <option>Entertainment Presenter</option>
                    <option>Interview Host</option>
                    <option>Debate Moderator</option>
                    <option>Panelist</option>
                    <option>Special Correspondent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Short Biography</label>
                  <textarea
                    rows={2}
                    {...register("presenter_bio")}
                    placeholder="Describe your deadpan comedic news style..."
                    className="w-full bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-black uppercase tracking-wider py-3"
          >
            {isSubmitting ? "Creating Account..." : "Create Account"}
          </button>
        </form>

        <p className="text-xs text-[#E8EDF3]/70 mt-6">
          Already registered?{" "}
          <Link to="/login" className="text-[#F4C542] font-bold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
