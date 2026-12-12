"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { MobileFrame } from "@/components/layout/MobileFrame";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, TextInput } from "@/components/ui/FormField";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Toast } from "@/components/ui/Toast";
import { heroAssets } from "@/data/mock";

export function AdminLogin() {
  const router = useRouter();
  const [adminCode, setAdminCode] = useState("");
  const [toast, setToast] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function login() {
    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);

    let response: Response;

    try {
      response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: adminCode }),
      });
    } catch {
      setToast("后台木门暂时打不开，请稍后再试。");
      setIsSubmitting(false);
      return;
    }

    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      setToast(data?.message ?? "管理员口令不正确。");
      setIsSubmitting(false);
      return;
    }

    setToast("已进入管理员后台。");
    setIsSubmitting(false);
    router.refresh();
  }

  return (
    <MobileFrame bottomNav={false}>
      <Toast message={toast} onDismiss={() => setToast("")} />
      <main className="paper-texture motion-page bottom-safe grid min-h-[calc(100vh-72px)] items-center px-4 py-8">
        <Card className="mx-auto grid w-full max-w-5xl overflow-hidden p-0 lg:grid-cols-[0.95fr_1.05fr]">
          <Image
            alt="喵喵庙管理员入口"
            className="h-72 w-full object-cover object-top lg:h-full lg:min-h-[520px]"
            height={1672}
            priority
            sizes="(min-width: 1024px) 486px, calc(100vw - 32px)"
            src={heroAssets.admin}
            width={941}
          />
          <form
            className="flex flex-col justify-center gap-5 p-6 lg:p-10"
            onSubmit={(event) => {
              event.preventDefault();
              void login();
            }}
          >
            <input
              autoComplete="username"
              hidden
              name="username"
              readOnly
              type="text"
              value="admin"
            />
            <Badge>管理员入口</Badge>
            <SectionTitle
              description="后台只在管理员登录后显示。当前阶段通过服务端接口写入会话 Cookie，正式部署到 Cloudflare 后可继续替换为更完整的鉴权。"
              title="登录喵喵庙后台"
            />
            <Field hint="阶段演示口令仍可通过服务端环境变量替换" label="管理员口令">
              <TextInput
                autoComplete="current-password"
                name="adminCode"
                onChange={(event) => setAdminCode(event.target.value)}
                placeholder="请输入管理员口令"
                type="password"
                value={adminCode}
              />
            </Field>
            <Button className="w-full" disabled={isSubmitting} type="submit">
              {isSubmitting ? "正在开门..." : "进入后台"}
            </Button>
          </form>
        </Card>
      </main>
    </MobileFrame>
  );
}
