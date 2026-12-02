import React from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  className,
  children,
  ...props
}) => {
  const variants = {
    primary: "bg-brand-primary hover:bg-brand-hover text-white shadow-subtle",
    secondary: "bg-surface-elevated hover:bg-surface-border/80 text-text-primary border border-surface-border",
    outline: "bg-transparent hover:bg-surface-elevated text-text-primary border border-surface-border",
    ghost: "bg-transparent hover:bg-surface-elevated text-text-secondary hover:text-text-primary",
    danger: "bg-red-600/90 hover:bg-red-600 text-white",
  };
  const sizes = {
    sm: "px-3 py-1.5 text-xs rounded-lg gap-1.5",
    md: "px-4 py-2 text-xs font-semibold rounded-lg gap-2",
    lg: "px-5 py-2.5 text-sm font-semibold rounded-xl gap-2",
  };

  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && (
        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
      )}
      {children}
    </button>
  );
};

interface BadgeProps {
  variant?: "default" | "indigo" | "emerald" | "amber" | "red" | "muted" | "primary" | "success" | "warning";
  className?: string;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({ variant = "default", className, children }) => {
  const styles = {
    default: "bg-surface-elevated text-text-secondary border-surface-border",
    indigo: "bg-indigo-500/12 text-indigo-400 border-indigo-500/25",
    primary: "bg-indigo-500/12 text-indigo-400 border-indigo-500/25",
    emerald: "bg-emerald-500/12 text-emerald-400 border-emerald-500/25",
    success: "bg-emerald-500/12 text-emerald-400 border-emerald-500/25",
    amber: "bg-amber-500/12 text-amber-400 border-amber-500/25",
    warning: "bg-amber-500/12 text-amber-400 border-amber-500/25",
    red: "bg-red-500/12 text-red-400 border-red-500/25",
    muted: "bg-surface-elevated/60 text-text-muted border-surface-border",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border",
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
};

export const Card: React.FC<{
  className?: string;
  elevated?: boolean;
  children: React.ReactNode;
}> = ({ className, elevated = false, children }) => (
  <div
    className={cn(
      "rounded-xl border border-surface-border transition-colors",
      elevated ? "bg-surface-elevated shadow-card" : "bg-surface shadow-subtle",
      className
    )}
  >
    {children}
  </div>
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="bg-surface border border-surface-border rounded-2xl p-10 text-center max-w-lg mx-auto shadow-subtle">
    <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center mx-auto mb-4">
      {icon}
    </div>
    <h3 className="text-base font-semibold text-text-primary">{title}</h3>
    <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">{description}</p>
    {action && <div className="mt-5 flex justify-center">{action}</div>}
  </div>
);
