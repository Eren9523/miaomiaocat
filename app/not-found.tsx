import { ButtonLink } from "@/components/ui/Button";
import { APP_NAME } from "@/lib/brand";

export default function NotFound() {
  return (
    <div className="app-shell grid min-h-screen place-items-center px-6">
      <div className="motion-page w-full max-w-[390px] rounded-[34px] border border-[#eadbc5] bg-[#fffdf8]/92 p-6 text-center shadow-[0_24px_80px_rgba(111,75,50,0.16)]">
        <div className="float-soft mx-auto grid h-20 w-20 place-items-center rounded-full bg-[#fff1d2] text-4xl">
          鲤
        </div>
        <h1 className="ink-title mt-5 text-3xl font-black">这张鱼签漂远了</h1>
        <p className="mt-3 text-sm leading-7 text-[#795d46]">
          没找到这个页面。先回到{APP_NAME}首页，重新选择生成模板或去锦鲤池看看。
        </p>
        <div className="mt-6 grid gap-3">
          <ButtonLink href="/">回到首页</ButtonLink>
          <ButtonLink href="/generate" variant="secondary">
            去生成模板
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
