import Link from "next/link";
import { SundialMark } from "@/components/Logo";
export default function NotFound() {
  return <div className="flex flex-col items-center gap-4 py-24 text-center"><SundialMark size={80} spin /><h1 className="text-4xl font-semibold">Lost track of time?</h1><p className="text-ink-2">This page doesn&apos;t exist.</p><Link href="/" className="btn btn-clay">Back home</Link></div>;
}
