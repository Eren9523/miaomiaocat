"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useState } from "react";

import { MobileFrame } from "@/components/layout/MobileFrame";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Toast } from "@/components/ui/Toast";
import {
  adminGenerationRecords,
  adminStats,
  feedRecords,
  heroAssets,
  mockRepayments,
  mockWishes,
} from "@/data/mock";
import type { AuditStatus, FeedRecord, FeedStatus, Repayment, Wish } from "@/types";

export function AdminPage() {
  const router = useRouter();
  const [toast, setToast] = useState("");
  const [wishes, setWishes] = useState<Wish[]>(mockWishes);
  const [repayments, setRepayments] = useState<Repayment[]>(mockRepayments);
  const [feeds, setFeeds] = useState<FeedRecord[]>(feedRecords);
  const [denseMode, setDenseMode] = useState(true);

  async function logout() {
    await fetch("/api/admin/session", { method: "DELETE" });
    router.refresh();
  }

  function updateWish(id: string, auditStatus: AuditStatus) {
    setWishes((current) =>
      current.map((wish) => (wish.id === id ? { ...wish, auditStatus } : wish))
    );
    setToast("许愿状态已更新。");
  }

  function updateRepayment(id: string, auditStatus: AuditStatus) {
    setRepayments((current) =>
      current.map((repayment) =>
        repayment.id === id ? { ...repayment, auditStatus } : repayment
      )
    );
    setToast("还愿状态已更新。");
  }

  function updateFeed(id: string, status: FeedStatus) {
    setFeeds((current) =>
      current.map((feed) => (feed.id === id ? { ...feed, status } : feed))
    );
    setToast("投喂记录状态已更新。");
  }

  return (
    <MobileFrame bottomNav={false}>
      <Toast message={toast} onDismiss={() => setToast("")} />
      <main className="paper-texture motion-page bottom-safe space-y-5 px-4 pt-5">
        <Card className="overflow-hidden p-0 lg:grid lg:grid-cols-[0.85fr_1.15fr]">
          <Image
            alt="喵喵庙管理后台"
            className="h-64 w-full object-cover object-top lg:h-full lg:min-h-[360px]"
            height={1672}
            priority
            sizes="(min-width: 1200px) 478px, (min-width: 1024px) 41vw, calc(100vw - 32px)"
            src={heroAssets.admin}
            width={941}
          />
          <div className="space-y-3 p-5">
            <Badge>管理员后台</Badge>
            <SectionTitle
              description="当前为静态 mock 数据后台，登录态由 /api/admin/session 管理；正式上线时可接入 Cloudflare 服务端会话与数据库。"
              title="喵喵庙管理后台"
            />
            <Button onClick={logout} variant="secondary">
              退出后台
            </Button>
          </div>
        </Card>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {adminStats.map((stat) => (
            <Card className="p-4" key={stat.label}>
              <p className="text-xs font-bold text-[#92735a]">{stat.label}</p>
              <p className="mt-2 text-3xl font-black text-[#4a3020]">{stat.value}</p>
            </Card>
          ))}
        </section>

        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-black text-[#b8813d]">后台密度模式</p>
            <p className="text-sm leading-6 text-[#6f4b32]">
              紧凑表格适合桌面审核，卡片视图适合移动端临时查看。
            </p>
          </div>
          <Button onClick={() => setDenseMode((current) => !current)} variant="secondary">
            {denseMode ? "切换卡片视图" : "切换紧凑表格"}
          </Button>
        </Card>

        <AdminSection title="生成记录">
          {denseMode ? (
            <AdminTable>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>时间</th>
                  <th>场次</th>
                  <th>难度</th>
                  <th>题型</th>
                  <th>输入摘要</th>
                  <th>复制</th>
                </tr>
              </thead>
              <tbody>
                {adminGenerationRecords.map((record) => (
                  <tr key={record.id}>
                    <td>{record.id}</td>
                    <td>{record.time}</td>
                    <td>{record.examType}</td>
                    <td>{record.difficulty}</td>
                    <td>{record.questionType}</td>
                    <td>{record.inputSummary}</td>
                    <td>{record.copied ? "已复制" : "未复制"}</td>
                  </tr>
                ))}
              </tbody>
            </AdminTable>
          ) : (
            <div className="grid gap-3 lg:grid-cols-3">
              {adminGenerationRecords.map((record) => (
                <Card className="p-4" key={record.id}>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="font-black text-[#4a3020]">{record.id}</p>
                    <Badge>{record.time}</Badge>
                  </div>
                  <p className="text-sm leading-7 text-[#60422d]">{record.inputSummary}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge>{record.examType}</Badge>
                    <Badge>{record.difficulty}</Badge>
                    <Badge>{record.questionType}</Badge>
                    <Badge>{record.copied ? "已复制" : "未复制"}</Badge>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </AdminSection>

        <AdminSection title="许愿管理">
          {denseMode ? (
            <AdminTable>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>场次</th>
                  <th>昵称</th>
                  <th>内容</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {wishes.map((wish) => (
                  <tr key={wish.id}>
                    <td>{wish.id}</td>
                    <td>{wish.examType}</td>
                    <td>{wish.nickname}</td>
                    <td>{wish.content}</td>
                    <td>{wish.auditStatus}</td>
                    <td>
                      <InlineAdminActions
                        onApprove={() => updateWish(wish.id, "approved")}
                        onDelete={() => updateWish(wish.id, "deleted")}
                        onHide={() => updateWish(wish.id, "hidden")}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </AdminTable>
          ) : (
            <div className="grid gap-3 lg:grid-cols-3">
              {wishes.map((wish) => (
                <Card className="space-y-3 p-4" key={wish.id}>
                  <div className="flex items-center justify-between">
                    <p className="font-black text-[#4a3020]">#{wish.id}</p>
                    <Badge>{wish.auditStatus}</Badge>
                  </div>
                  <p className="text-sm leading-7 text-[#60422d]">{wish.content}</p>
                  <AdminActions
                    onApprove={() => updateWish(wish.id, "approved")}
                    onDelete={() => updateWish(wish.id, "deleted")}
                    onHide={() => updateWish(wish.id, "hidden")}
                    onFeature={() => updateWish(wish.id, "approved")}
                  />
                </Card>
              ))}
              </div>
          )}
        </AdminSection>

        <AdminSection title="还愿管理">
          {denseMode ? (
            <AdminTable>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>场次</th>
                  <th>内容</th>
                  <th>投喂</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {repayments.map((repayment) => (
                  <tr key={repayment.id}>
                    <td>{repayment.id}</td>
                    <td>{repayment.examType}</td>
                    <td>{repayment.content}</td>
                    <td>{repayment.fed ? "已添粮" : "只留言"}</td>
                    <td>{repayment.auditStatus}</td>
                    <td>
                      <InlineAdminActions
                        onApprove={() => updateRepayment(repayment.id, "approved")}
                        onDelete={() => updateRepayment(repayment.id, "deleted")}
                        onHide={() => updateRepayment(repayment.id, "hidden")}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </AdminTable>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {repayments.map((repayment) => (
                <Card className="space-y-3 p-4" key={repayment.id}>
                  <div className="flex items-center justify-between">
                    <p className="font-black text-[#4a3020]">#{repayment.id}</p>
                    <Badge>{repayment.auditStatus}</Badge>
                  </div>
                  <p className="text-sm leading-7 text-[#60422d]">{repayment.content}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button onClick={() => updateRepayment(repayment.id, "approved")} variant="teal">
                      通过
                    </Button>
                    <Button onClick={() => updateRepayment(repayment.id, "hidden")} variant="secondary">
                      隐藏
                    </Button>
                    <Button onClick={() => updateRepayment(repayment.id, "deleted")} variant="danger">
                      删除
                    </Button>
                    <Button
                      onClick={() =>
                        setRepayments((current) =>
                          current.map((item) =>
                            item.id === repayment.id ? { ...item, fed: true } : item
                          )
                        )
                      }
                      variant="secondary"
                    >
                      标记已投喂
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </AdminSection>

        <AdminSection title="投喂记录">
          {denseMode ? (
            <AdminTable>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>金额</th>
                  <th>方式</th>
                  <th>留言</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {feeds.map((feed) => (
                  <tr key={feed.id}>
                    <td>{feed.id}</td>
                    <td>¥{feed.amount}</td>
                    <td>{feed.method}</td>
                    <td>{feed.note}</td>
                    <td>{feed.status}</td>
                    <td>
                      <span className="flex gap-2">
                        <Button className="min-h-9 px-3 py-1 text-xs" onClick={() => updateFeed(feed.id, "confirmed")} variant="teal">
                          确认
                        </Button>
                        <Button className="min-h-9 px-3 py-1 text-xs" onClick={() => updateFeed(feed.id, "invalid")} variant="danger">
                          无效
                        </Button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </AdminTable>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {feeds.map((feed) => (
                <Card className="space-y-3 p-4" key={feed.id}>
                  <div className="flex items-center justify-between">
                    <p className="font-black text-[#4a3020]">¥{feed.amount}</p>
                    <Badge>{feed.status}</Badge>
                  </div>
                  <p className="text-sm leading-7 text-[#60422d]">
                    {feed.method}｜留言 {feed.messageId}｜{feed.note}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button onClick={() => updateFeed(feed.id, "confirmed")} variant="teal">
                      标记已确认
                    </Button>
                    <Button onClick={() => updateFeed(feed.id, "invalid")} variant="danger">
                      标记无效
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </AdminSection>
      </main>
    </MobileFrame>
  );
}

function AdminSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="ink-title text-2xl font-black">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function AdminTable({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-[28px] border border-[#eadbc5]/75 bg-white/58 shadow-[0_18px_44px_rgba(111,75,50,0.08)] backdrop-blur">
      <table className="admin-table min-w-full border-collapse text-left text-sm text-[#60422d]">
        {children}
      </table>
    </div>
  );
}

function InlineAdminActions({
  onApprove,
  onHide,
  onDelete,
}: {
  onApprove: () => void;
  onHide: () => void;
  onDelete: () => void;
}) {
  return (
    <span className="flex min-w-[180px] gap-2">
      <Button className="min-h-9 px-3 py-1 text-xs" onClick={onApprove} variant="teal">
        通过
      </Button>
      <Button className="min-h-9 px-3 py-1 text-xs" onClick={onHide} variant="secondary">
        隐藏
      </Button>
      <Button className="min-h-9 px-3 py-1 text-xs" onClick={onDelete} variant="danger">
        删除
      </Button>
    </span>
  );
}

function AdminActions({
  onApprove,
  onHide,
  onDelete,
  onFeature,
}: {
  onApprove: () => void;
  onHide: () => void;
  onDelete: () => void;
  onFeature: () => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button onClick={onApprove} variant="teal">通过</Button>
      <Button onClick={onHide} variant="secondary">隐藏</Button>
      <Button onClick={onDelete} variant="danger">删除</Button>
      <Button onClick={onFeature} variant="secondary">设为精选</Button>
    </div>
  );
}
