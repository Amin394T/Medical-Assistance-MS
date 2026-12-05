"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

import { notificationEventName } from "@/app/_library/notifications";
import type { Notification, NotificationType } from "@/app/_library/notifications";

type Toast = { id: number; message: string; type: NotificationType };

export function NotificationToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const timers = new Map<number, number>();
    let nextId = 0;
    const onNotification = (event: Event) => {
      const { message, type } = (event as CustomEvent<Notification>).detail;
      const id = ++nextId;
      setToasts((current) => [...current, { id, message, type }]);
      timers.set(id, window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
        timers.delete(id);
      }, type === "error" ? 6000 : 3000));
    };
    window.addEventListener(notificationEventName, onNotification);
    return () => {
      window.removeEventListener(notificationEventName, onNotification);
      timers.forEach(window.clearTimeout);
    };
  }, []);

  return <div className="pointer-events-none fixed right-5 top-5 z-100 flex w-[min(24rem,calc(100vw-2.5rem))] flex-col gap-3">
    {toasts.map((toast) => {
      const success = toast.type === "success";
      const Icon = success ? CheckCircle2 : AlertCircle;
      return <div key={toast.id} role={success ? "status" : "alert"} className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${success ? "border-emerald-200 bg-white text-emerald-800" : "border-rose-200 bg-white text-rose-800"}`}>
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${success ? "text-emerald-600" : "text-rose-600"}`} />
        <span className="min-w-0 whitespace-pre-line wrap-break-word">{toast.message}</span>
      </div>;
    })}
  </div>;
}
