"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { MobileFrame } from "@/components/layout/MobileFrame";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, TextArea, TextInput } from "@/components/ui/FormField";
import { Modal } from "@/components/ui/Modal";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Toast } from "@/components/ui/Toast";
import { heroAssets, mockRepayments, mockWishes } from "@/data/mock";
import { validateNickname, validateRepayment, validateWish } from "@/lib/validate";
import type { ExamType, Repayment, Wish } from "@/types";

type Filter = "all" | "CET-4" | "CET-6" | "repaid";

const filters: Array<{ label: string; value: Filter }> = [
  { label: "全部", value: "all" },
  { label: "四级", value: "CET-4" },
  { label: "六级", value: "CET-6" },
  { label: "已还愿", value: "repaid" },
];

export function PondPage() {
  const router = useRouter();
  const [wishes, setWishes] = useState<Wish[]>(mockWishes);
  const [repayments, setRepayments] = useState<Repayment[]>(mockRepayments);
  const [filter, setFilter] = useState<Filter>("all");
  const [wishOpen, setWishOpen] = useState(false);
  const [repayOpen, setRepayOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [wishForm, setWishForm] = useState({
    nickname: "",
    examType: "CET-4" as ExamType,
    content: "",
    isPublic: true,
  });
  const [repayForm, setRepayForm] = useState({
    wishId: "",
    content: "",
    withFeed: false,
  });

  const visibleWishes = wishes.filter((wish) => {
    if (filter === "repaid") return false;
    if (filter === "all") return true;
    return wish.examType === filter;
  });
  const visibleRepayments = repayments.filter((repayment) => {
    if (filter === "all" || filter === "repaid") return true;
    return repayment.examType === filter;
  });

  function submitWish() {
    const nickname = validateNickname(wishForm.nickname);
    if (!nickname.ok) {
      setToast(nickname.message);
      return;
    }

    const content = validateWish(wishForm.content);
    if (!content.ok) {
      setToast(content.message);
      return;
    }

    const id = `CET-${String(Math.floor(Math.random() * 9000) + 1000)}`;
    setWishes((current) => [
      {
        id,
        nickname: wishForm.nickname.trim() || "匿名考生",
        examType: wishForm.examType,
        content: wishForm.content.trim(),
        status: "wishing",
        auditStatus: wishForm.isPublic ? "approved" : "pending",
        date: "刚刚",
        likes: 0,
      },
      ...current,
    ]);
    setWishOpen(false);
    setWishForm({ nickname: "", examType: "CET-4", content: "", isPublic: true });
    setToast("愿望已经放进锦鲤池。");
  }

  function submitRepayment() {
    const content = validateRepayment(repayForm.content);
    if (!content.ok) {
      setToast(content.message);
      return;
    }

    const sourceWish = wishes.find((wish) => wish.id === repayForm.wishId);
    const repayment: Repayment = {
      id: `R-${String(Math.floor(Math.random() * 9000) + 1000)}`,
      wishId: repayForm.wishId || undefined,
      nickname: "匿名考生",
      examType: sourceWish?.examType ?? "CET-4",
      originalWish: sourceWish?.content ?? "考前许下的小愿望。",
      content: repayForm.content.trim(),
      auditStatus: "approved",
      fed: repayForm.withFeed,
      date: "刚刚",
      likes: 0,
    };

    setRepayments((current) => [repayment, ...current]);
    setRepayOpen(false);
    setRepayForm({ wishId: "", content: "", withFeed: false });

    if (repayForm.withFeed) {
      router.push("/feed");
      return;
    }

    setToast("还愿留言已经放进池边木牌。");
  }

  return (
    <MobileFrame>
      <Toast message={toast} onDismiss={() => setToast("")} />
      <main className="paper-texture motion-page bottom-safe space-y-5 px-4 pt-5 lg:space-y-8">
        <Card className="overflow-hidden p-0 lg:grid lg:min-h-[560px] lg:grid-cols-[1.08fr_0.92fr]">
          <PondScene
            wishes={wishes.slice(0, 3)}
            onLeafClick={(wish) => {
              setToast(`拾起愿叶：${wish.content}`);
            }}
          />
          <div className="space-y-5 p-5 lg:flex lg:flex-col lg:justify-center lg:p-8">
            <SectionTitle
              description="许愿只是给自己一点考前安慰，真正有用的是你背下来的句子。不过，写下愿望也没坏处。"
              title="猫猫养了一池作文锦鲤"
            />
            <div className="grid grid-cols-2 gap-3">
              <Button onClick={() => setWishOpen(true)}>我要许愿</Button>
              <Button onClick={() => setRepayOpen(true)} variant="teal">
                我要还愿
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold text-[#795d46]">
              <div className="liquid-glass rounded-2xl p-3">
                <p className="text-xl font-black text-[#4a3020]">{wishes.length}</p>
                许愿中
              </div>
              <div className="liquid-glass rounded-2xl p-3">
                <p className="text-xl font-black text-[#4a3020]">{repayments.length}</p>
                已还愿
              </div>
              <div className="liquid-glass rounded-2xl p-3">
                <p className="text-xl font-black text-[#4a3020]">0</p>
                真实信息
              </div>
            </div>
            <p className="rounded-3xl border border-[#d8e9e4] bg-[#f3fbf8]/80 p-4 text-xs leading-6 text-[#2d5f54]">
              点击池面上的愿叶，可以拾起一条考前小愿望；下方还可以按四级、六级和已还愿筛选。
            </p>
          </div>
        </Card>

        <div className="flex gap-2 overflow-x-auto pb-1 lg:justify-center">
          {filters.map((item) => (
            <button
              className={`liquid-glass liquid-choice tap-surface min-h-11 shrink-0 rounded-full px-5 text-sm font-bold ${
                filter === item.value
                  ? "is-active"
                  : ""
              }`}
              key={item.value}
              onClick={() => setFilter(item.value)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>

        {visibleWishes.length === 0 && visibleRepayments.length === 0 ? (
          <Card className="space-y-3 text-center">
            <h2 className="ink-title text-2xl font-black">池子现在还很安静</h2>
            <p className="text-sm leading-7 text-[#795d46]">
              来写下第一条愿望吧，猫猫会帮你把它挂在池边。
            </p>
            <Button onClick={() => setWishOpen(true)}>我要许愿</Button>
          </Card>
        ) : null}

        <section className="grid gap-3 lg:grid-cols-2">
          {visibleWishes.map((wish) => (
            <WishCard key={wish.id} wish={wish} />
          ))}
          {visibleRepayments.map((repayment) => (
            <RepaymentCard key={repayment.id} repayment={repayment} />
          ))}
        </section>
      </main>

      <Modal onClose={() => setWishOpen(false)} open={wishOpen} title="写下新愿望">
        <div className="space-y-4">
          <p className="liquid-glass rounded-2xl p-3 text-xs leading-6 text-[#8b684b]">
            请不要填写真实姓名、手机号、学校、准考证号等隐私信息。公开后其他用户可以看到你的昵称和留言内容。
          </p>
          <Field label="昵称（可不填）">
            <TextInput
              maxLength={12}
              onChange={(event) => setWishForm({ ...wishForm, nickname: event.target.value })}
              placeholder="匿名考生"
              value={wishForm.nickname}
            />
          </Field>
          <Field label="考试类型">
            <select
              className="field-glass min-h-12 w-full rounded-2xl px-4 text-sm"
              onChange={(event) =>
                setWishForm({ ...wishForm, examType: event.target.value as ExamType })
              }
              value={wishForm.examType}
            >
              <option value="CET-4">四级</option>
              <option value="CET-6">六级</option>
            </select>
          </Field>
          <Field hint={`${wishForm.content.length}/100`} label="愿望内容">
            <TextArea
              maxLength={100}
              onChange={(event) => setWishForm({ ...wishForm, content: event.target.value })}
              rows={4}
              value={wishForm.content}
            />
          </Field>
          <label className="field-glass flex min-h-12 items-center justify-between rounded-2xl px-4 text-sm font-bold text-[#6f4b32]">
            是否公开
            <input
              checked={wishForm.isPublic}
              onChange={(event) => setWishForm({ ...wishForm, isPublic: event.target.checked })}
              type="checkbox"
            />
          </label>
          <Button className="w-full" onClick={submitWish}>放进锦鲤池</Button>
        </div>
      </Modal>

      <Modal onClose={() => setRepayOpen(false)} open={repayOpen} title="回来还愿">
        <div className="space-y-4">
          <p className="liquid-glass rounded-2xl p-3 text-xs leading-6 text-[#8b684b]">
            请不要填写真实姓名、手机号、学校、准考证号等隐私信息。还愿只是感谢和记录，不影响任何功能。
          </p>
          <Field label="原许愿 ID（可选）">
            <TextInput
              onChange={(event) => setRepayForm({ ...repayForm, wishId: event.target.value })}
              placeholder="例如 CET-0428"
              value={repayForm.wishId}
            />
          </Field>
          <Field hint={`${repayForm.content.length}/200`} label="还愿内容">
            <TextArea
              maxLength={200}
              onChange={(event) => setRepayForm({ ...repayForm, content: event.target.value })}
              rows={4}
              value={repayForm.content}
            />
          </Field>
          <label className="field-glass flex min-h-12 items-center justify-between rounded-2xl px-4 text-sm font-bold text-[#6f4b32]">
            留言并给锦鲤添粮
            <input
              checked={repayForm.withFeed}
              onChange={(event) => setRepayForm({ ...repayForm, withFeed: event.target.checked })}
              type="checkbox"
            />
          </label>
          <Button className="w-full" onClick={submitRepayment}>提交还愿</Button>
        </div>
      </Modal>
    </MobileFrame>
  );
}

const wishLeafPositions = [
  { left: "18%", top: "34%", rotate: "-14deg" },
  { left: "42%", top: "55%", rotate: "9deg" },
  { left: "68%", top: "42%", rotate: "-6deg" },
] as const;

function PondScene({
  wishes,
  onLeafClick,
}: {
  wishes: Wish[];
  onLeafClick: (wish: Wish) => void;
}) {
  return (
    <div className="pond-surface relative min-h-[430px] overflow-hidden lg:min-h-full">
      <Image
        alt="猫猫在中式庭院侧院给锦鲤投喂鱼粮"
        className="object-cover object-center"
        fill
        priority
        sizes="(max-width: 768px) 100vw, 58vw"
        src={heroAssets.pond}
      />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_48%_56%,rgba(255,255,255,0)_0,rgba(255,255,255,0)_48%,rgba(255,255,255,0.58)_100%)]" />
      <div className="pointer-events-none absolute left-6 top-6 rounded-full border border-white/72 bg-white/68 px-4 py-2 text-xs font-black text-[#6f4b32] shadow-[0_12px_26px_rgba(111,75,50,0.12)] backdrop-blur">
        愿叶从侧院水口漂入
      </div>
      <div className="pointer-events-none absolute bottom-6 right-6 rounded-full border border-white/72 bg-white/68 px-4 py-2 text-xs font-black text-[#2d5f54] shadow-[0_12px_26px_rgba(111,75,50,0.12)] backdrop-blur">
        锦鲤池实时预览
      </div>
      {wishes.map((wish, index) => (
        <WishLeafButton
          key={wish.id}
          position={wishLeafPositions[index % wishLeafPositions.length]}
          wish={wish}
          onClick={() => onLeafClick(wish)}
        />
      ))}
    </div>
  );
}

function WishLeafButton({
  wish,
  position,
  onClick,
}: {
  wish: Wish;
  position: (typeof wishLeafPositions)[number];
  onClick: () => void;
}) {
  return (
    <button
      aria-label={`拾起${wish.nickname}的愿叶`}
      className="wish-leaf tap-surface absolute z-10 min-h-12 w-28 px-4 py-3 text-left text-[11px] font-black leading-4 text-[#5b321f] focus:outline-none focus:ring-4 focus:ring-[#f8d99b]/45"
      onClick={onClick}
      style={{
        left: position.left,
        top: position.top,
        transform: `rotate(${position.rotate})`,
      }}
      type="button"
    >
      <span className="leaf-copy block">{wish.content}</span>
    </button>
  );
}

function WishCard({ wish }: { wish: Wish }) {
  return (
    <Card className="space-y-3 bg-[linear-gradient(135deg,#fffdf8,#fff7e6)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-black text-[#4a3020]">鱼签 #{wish.id}</p>
          <p className="text-xs font-bold text-[#92735a]">
            {wish.examType === "CET-4" ? "四级" : "六级"}｜许愿中
          </p>
        </div>
        <Badge>许愿中</Badge>
      </div>
      <p className="text-sm leading-7 text-[#60422d]">{wish.content}</p>
      <div className="flex items-center justify-between text-xs font-bold text-[#9a7656]">
        <span>{wish.date}</span>
        <span>喜欢 {wish.likes}</span>
      </div>
    </Card>
  );
}

function RepaymentCard({ repayment }: { repayment: Repayment }) {
  return (
    <Card className="space-y-3 border-[#efc0a4] bg-[linear-gradient(135deg,#fff8ef,#fff0e6)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-black text-[#4a3020]">锦鲤 #{repayment.id}</p>
          <p className="text-xs font-bold text-[#92735a]">
            {repayment.examType === "CET-4" ? "四级" : "六级"}｜已还愿
          </p>
        </div>
        <Badge className="border-[#efc0a4] bg-white text-[#cf6a3a]">已还愿</Badge>
      </div>
      <div className="rounded-2xl bg-white/70 p-3 text-xs leading-6 text-[#8b684b]">
        原愿望：{repayment.originalWish}
      </div>
      <p className="text-sm leading-7 text-[#60422d]">还愿：{repayment.content}</p>
      <div className="flex items-center justify-between text-xs font-bold text-[#9a7656]">
        <span>{repayment.date}</span>
        <span>{repayment.fed ? "已添粮" : "只留言"}</span>
      </div>
    </Card>
  );
}
