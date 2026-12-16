import { Suspense } from "react";
import Chat from "@/components/Chat";

export const metadata = { title: "Talk · Sundial" };

export default function AppPage() {
  return <Suspense><Chat /></Suspense>;
}
