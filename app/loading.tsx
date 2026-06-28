export default function Loading() {
  return (
    <div className="app-shell grid min-h-screen place-items-center px-6">
      <div className="motion-page w-full max-w-[360px] rounded-[34px] border border-[#eadbc5] bg-[#fffdf8]/92 p-6 text-center shadow-[0_24px_80px_rgba(111,75,50,0.16)]">
        <div className="float-soft mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#fff1d2] text-3xl">
          喵
        </div>
        <h1 className="ink-title mt-4 text-2xl font-black">猫猫正在铺纸</h1>
        <p className="mt-2 text-sm leading-7 text-[#795d46]">
          稍等一下，锦鲤池正在把页面叠好。
        </p>
        <div className="mt-5 h-3 overflow-hidden rounded-full bg-[#f4dfbe]">
          <div className="swim-line h-full w-2/3 rounded-full bg-[#86c5b5]" />
        </div>
      </div>
    </div>
  );
}
