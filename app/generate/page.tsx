import { GenerateFlow } from "@/components/generate/GenerateFlow";

export default async function Page({searchParams}:{searchParams: Promise<{practice?: string|string[]}>}) {
  const {practice}=await searchParams;
  return <GenerateFlow practice={practice==="ai"}/>;
}
